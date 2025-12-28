import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Use anon key for auth operations
    const supabaseAuth = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    // Use service role key for database operations (bypasses RLS)
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseAuth.auth.getUser(token);

    if (userError || !user) {
      console.error("Auth error:", userError);
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { bookingIds, instructorId, totalAmount, instructorName } = await req.json();
    console.log("Creating checkout session for bookings:", bookingIds, "amount:", totalAmount);

    // Get instructor's Connect account
    const { data: instructor, error: instructorError } = await supabaseAdmin
      .from("instructor_profiles")
      .select("id, stripe_connect_account_id, completed_lessons_count, subscription_tier")
      .eq("id", instructorId)
      .single();

    if (instructorError || !instructor) {
      console.error("Instructor error:", instructorError);
      return new Response(JSON.stringify({ error: "Instructor not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!instructor.stripe_connect_account_id) {
      return new Response(JSON.stringify({ error: "Instructor has not connected their payment account yet. Please contact them or try another instructor." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get platform settings for commission calculation
    const { data: settings } = await supabaseAdmin
      .from("platform_settings")
      .select("key, value");

    const settingsMap: Record<string, string> = settings?.reduce((acc, s) => ({ ...acc, [s.key]: s.value }), {}) || {};
    const baseCommission = parseFloat(settingsMap["base_commission_rate"] || "15");
    const freeThreshold = parseInt(settingsMap["free_lesson_threshold"] || "5");
    const proCommission = parseFloat(settingsMap["pro_commission_rate"] || "10");

    // Calculate commission rate
    let commissionRate = baseCommission;
    if (instructor.completed_lessons_count < freeThreshold) {
      commissionRate = 0;
    } else if (instructor.subscription_tier === "pro") {
      commissionRate = proCommission;
    }

    const amountInPence = Math.round(totalAmount * 100);
    const commissionAmount = Math.round(amountInPence * (commissionRate / 100));
    const instructorPayout = amountInPence - commissionAmount;

    console.log("Commission calculation:", { commissionRate, commissionAmount, instructorPayout });

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2023-10-16",
    });

    // Check if customer exists
    const customers = await stripe.customers.list({ email: user.email!, limit: 1 });
    let customerId: string | undefined;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
    }

    const origin = req.headers.get("origin") || "http://localhost:5173";
    const bookingIdsParam = Array.isArray(bookingIds) ? bookingIds.join(",") : bookingIds;
    const lessonCount = Array.isArray(bookingIds) ? bookingIds.length : 1;

    // Create Stripe Checkout session with Connect
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email!,
      line_items: [
        {
          price_data: {
            currency: "gbp",
            product_data: {
              name: `Driving Lesson${lessonCount > 1 ? 's' : ''} with ${instructorName}`,
              description: lessonCount > 1 ? `${lessonCount} lessons` : "1 hour driving lesson",
            },
            unit_amount: amountInPence,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      payment_intent_data: {
        application_fee_amount: commissionAmount,
        transfer_data: {
          destination: instructor.stripe_connect_account_id,
        },
        metadata: {
          booking_ids: bookingIdsParam,
          instructor_id: instructorId,
          learner_id: user.id,
          commission_rate: commissionRate.toString(),
        },
      },
      success_url: `${origin}/payment-success?booking_ids=${bookingIdsParam}`,
      cancel_url: `${origin}/payment-cancelled?instructor=${instructorId}`,
      metadata: {
        booking_ids: bookingIdsParam,
        instructor_id: instructorId,
        learner_id: user.id,
      },
    });

    console.log("Checkout session created:", session.id);

    // Create transaction records for each booking
    const bookingIdArray = Array.isArray(bookingIds) ? bookingIds : [bookingIds];
    const pricePerLesson = totalAmount / bookingIdArray.length;
    const commissionPerLesson = (commissionAmount / 100) / bookingIdArray.length;
    const payoutPerLesson = (instructorPayout / 100) / bookingIdArray.length;

    for (const bookingId of bookingIdArray) {
      const { error: txError } = await supabaseAdmin.from("transactions").insert({
        booking_id: bookingId,
        instructor_id: instructorId,
        learner_id: user.id,
        lesson_price: pricePerLesson,
        commission_rate: commissionRate,
        commission_amount: commissionPerLesson,
        instructor_payout: payoutPerLesson,
        status: "pending",
        stripe_payment_intent_id: session.payment_intent as string,
      });
      if (txError) {
        console.error("Error creating transaction:", txError);
      }
    }

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error creating checkout session:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
