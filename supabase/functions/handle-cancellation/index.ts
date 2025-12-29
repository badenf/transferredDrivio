import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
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
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);

    if (userError || !user) {
      console.error("Auth error:", userError);
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { bookingId } = await req.json();
    console.log("Processing cancellation for booking:", bookingId);

    // Get booking details with transaction and package purchase info
    const { data: booking, error: bookingError } = await supabaseClient
      .from("bookings")
      .select("*, transactions(*), package_purchase_id")
      .eq("id", bookingId)
      .single();

    if (bookingError || !booking) {
      console.error("Booking error:", bookingError);
      return new Response(JSON.stringify({ error: "Booking not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if this booking was paid with credits
    if (booking.package_purchase_id) {
      console.log("Booking was paid with credits, restoring credit to package:", booking.package_purchase_id);

      // Restore the credit to the package
      const { data: packagePurchase, error: pkgError } = await supabaseClient
        .from("package_purchases")
        .select("lessons_remaining, lessons_used")
        .eq("id", booking.package_purchase_id)
        .single();

      if (!pkgError && packagePurchase) {
        await supabaseClient
          .from("package_purchases")
          .update({
            lessons_remaining: packagePurchase.lessons_remaining + 1,
            lessons_used: Math.max(0, packagePurchase.lessons_used - 1)
          })
          .eq("id", booking.package_purchase_id);

        console.log("Credit restored successfully");
      }

      // Update booking status to cancelled
      await supabaseClient
        .from("bookings")
        .update({ status: "cancelled" })
        .eq("id", bookingId);

      return new Response(JSON.stringify({
        success: true,
        refundAmount: 0,
        chargeAmount: 0,
        cancellationType: "credit_restored",
        message: "Booking cancelled and credit restored to your package."
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Regular Stripe payment cancellation flow
    // Get platform settings
    const { data: settings } = await supabaseClient
      .from("platform_settings")
      .select("key, value");

    const settingsMap: Record<string, string> = settings?.reduce((acc, s) => ({ ...acc, [s.key]: s.value }), {}) || {};
    const cancellationWindowHours = parseInt(settingsMap["cancellation_window_hours"] || "24");
    const lateCancellationCharge = parseFloat(settingsMap["late_cancellation_charge"] || "50");

    // Calculate time until lesson
    const lessonDateTime = new Date(`${booking.booking_date}T${booking.start_time}`);
    const now = new Date();
    const hoursUntilLesson = (lessonDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);

    console.log("Hours until lesson:", hoursUntilLesson, "Window:", cancellationWindowHours);

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2023-10-16",
    });

    let refundAmount = 0;
    let chargeAmount = 0;
    const transaction = booking.transactions?.[0];

    if (transaction && transaction.stripe_payment_intent_id) {
      const lessonPrice = transaction.lesson_price * 100; // Convert to pence

      if (hoursUntilLesson >= cancellationWindowHours) {
        // Full refund - within free cancellation window
        refundAmount = lessonPrice;
        console.log("Full refund - within cancellation window");

        await stripe.refunds.create({
          payment_intent: transaction.stripe_payment_intent_id,
        });
      } else if (hoursUntilLesson > 0) {
        // Late cancellation - partial refund
        chargeAmount = Math.round(lessonPrice * (lateCancellationCharge / 100));
        refundAmount = lessonPrice - chargeAmount;
        console.log("Late cancellation - partial refund:", refundAmount / 100, "charge:", chargeAmount / 100);

        await stripe.refunds.create({
          payment_intent: transaction.stripe_payment_intent_id,
          amount: refundAmount,
        });
      } else {
        // No-show or past lesson - no refund
        chargeAmount = lessonPrice;
        console.log("No-show - no refund");
      }

      // Update transaction status
      await supabaseClient
        .from("transactions")
        .update({
          status: "cancelled",
          updated_at: new Date().toISOString(),
        })
        .eq("id", transaction.id);
    }

    // Update booking status
    await supabaseClient
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("id", bookingId);

    return new Response(JSON.stringify({
      success: true,
      refundAmount: refundAmount / 100,
      chargeAmount: chargeAmount / 100,
      cancellationType: hoursUntilLesson >= cancellationWindowHours ? "free" :
        hoursUntilLesson > 0 ? "late" : "no_show",
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error processing cancellation:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});