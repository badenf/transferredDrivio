import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Helper logging function for debugging
const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[STRIPE-WEBHOOK] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    logStep("Function started");

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2023-10-16",
    });

    const body = await req.text();
    const signature = req.headers.get("stripe-signature");

    let event: Stripe.Event;

    // Verify webhook signature if webhook secret is set
    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    logStep("Webhook secret check", { hasSecret: !!webhookSecret, hasSignature: !!signature });

    if (webhookSecret && signature) {
      try {
        event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
        logStep("Webhook signature verified successfully");
      } catch (err) {
        logStep("ERROR: Webhook signature verification failed", { error: err instanceof Error ? err.message : String(err) });
        return new Response(JSON.stringify({ error: "Invalid signature" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else {
      event = JSON.parse(body);
      logStep("Parsed event without signature verification");
    }

    logStep("Event received", { type: event.type, id: event.id });

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    switch (event.type) {
      case "payment_intent.succeeded": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        console.log("Payment succeeded:", paymentIntent.id);

        // Handle multiple booking IDs (comma-separated)
        const bookingIdsStr = paymentIntent.metadata.booking_ids || paymentIntent.metadata.booking_id;
        if (bookingIdsStr) {
          const bookingIds = bookingIdsStr.split(",").filter(Boolean);
          
          // Update all bookings payment status
          for (const bookingId of bookingIds) {
            await supabaseClient
              .from("bookings")
              .update({
                stripe_payment_intent_id: paymentIntent.id,
                paid_at: new Date().toISOString(),
                status: "approved",
              })
              .eq("id", bookingId.trim());
          }

          // Update transaction status
          await supabaseClient
            .from("transactions")
            .update({
              status: "paid",
              paid_at: new Date().toISOString(),
            })
            .eq("stripe_payment_intent_id", paymentIntent.id);

          console.log("Bookings and transactions updated for:", bookingIds);
        }
        break;
      }

      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        logStep("Checkout session completed", { 
          sessionId: session.id, 
          paymentStatus: session.payment_status,
          metadata: session.metadata 
        });

        // Check if this is a package purchase
        if (session.metadata?.type === "package_purchase" && session.payment_status === "paid") {
          const { package_id, instructor_id, learner_id, lesson_count } = session.metadata;
          logStep("Processing package purchase", { package_id, instructor_id, learner_id, lesson_count });
          
          // Get the package details
          const { data: pkg, error: pkgError } = await supabaseClient
            .from("lesson_packages")
            .select("*")
            .eq("id", package_id)
            .single();

          if (pkgError) {
            logStep("ERROR: Failed to fetch package", { error: pkgError.message });
          }

          if (pkg) {
            // Create package purchase record
            const { data: purchaseData, error: purchaseError } = await supabaseClient
              .from("package_purchases")
              .insert({
                package_id,
                instructor_id,
                learner_id,
                lessons_remaining: parseInt(lesson_count),
                total_paid: session.amount_total ? session.amount_total / 100 : 0,
                stripe_payment_intent_id: session.payment_intent as string,
                status: "active",
              })
              .select()
              .single();

            if (purchaseError) {
              logStep("ERROR: Failed to create package purchase", { error: purchaseError.message });
            } else {
              logStep("Package purchase created successfully", { purchaseId: purchaseData?.id, package_id, learner_id, instructor_id });
            }
          }
        }

        // Handle regular booking checkout completion
        const bookingIdsStr = session.metadata?.booking_ids;
        if (bookingIdsStr && session.payment_status === "paid") {
          const bookingIds = bookingIdsStr.split(",").filter(Boolean);
          logStep("Processing booking checkout", { bookingIds });
          
          for (const bookingId of bookingIds) {
            const { error: bookingError } = await supabaseClient
              .from("bookings")
              .update({
                paid_at: new Date().toISOString(),
                status: "approved",
              })
              .eq("id", bookingId.trim())
              .eq("status", "pending");

            if (bookingError) {
              logStep("ERROR: Failed to update booking", { bookingId, error: bookingError.message });
            }
          }

          logStep("Checkout completed, bookings updated", { bookingIds });
        }
        break;
      }

      case "payment_intent.payment_failed": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        console.log("Payment failed:", paymentIntent.id);

        // Update transaction status
        await supabaseClient
          .from("transactions")
          .update({ status: "failed" })
          .eq("stripe_payment_intent_id", paymentIntent.id);
        break;
      }

      case "account.updated": {
        const account = event.data.object as Stripe.Account;
        console.log("Connect account updated:", account.id);

        // Check if account is fully onboarded
        if (account.details_submitted && account.charges_enabled) {
          await supabaseClient
            .from("instructor_profiles")
            .update({ stripe_connect_onboarded: true })
            .eq("stripe_connect_account_id", account.id);

          console.log("Instructor onboarding complete for:", account.id);
        }
        break;
      }

      case "transfer.created": {
        const transfer = event.data.object as Stripe.Transfer;
        console.log("Transfer created:", transfer.id);

        // Update transaction with transfer ID
        if (transfer.source_transaction) {
          await supabaseClient
            .from("transactions")
            .update({
              stripe_transfer_id: transfer.id,
              transferred_at: new Date().toISOString(),
            })
            .eq("stripe_payment_intent_id", transfer.source_transaction);
        }
        break;
      }

      default:
        console.log("Unhandled event type:", event.type);
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Webhook error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
