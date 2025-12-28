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
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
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

    const { bookingId, instructorId, amount } = await req.json();
    console.log("Creating payment intent for booking:", bookingId, "amount:", amount);

    // Get instructor's Connect account
    const { data: instructor, error: instructorError } = await supabaseClient
      .from("instructor_profiles")
      .select("id, stripe_connect_account_id, completed_lessons_count, subscription_tier, user_id")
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
      return new Response(JSON.stringify({ error: "Instructor has not connected their payment account" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get platform settings for commission calculation
    const { data: settings } = await supabaseClient
      .from("platform_settings")
      .select("key, value");

    const settingsMap: Record<string, string> = settings?.reduce((acc, s) => ({ ...acc, [s.key]: s.value }), {}) || {};
    const baseCommission = parseFloat(settingsMap["base_commission_rate"] || "15");
    const freeThreshold = parseInt(settingsMap["free_lesson_threshold"] || "5");
    const proCommission = parseFloat(settingsMap["pro_commission_rate"] || "10");

    // Calculate commission rate
    let commissionRate = baseCommission;
    if (instructor.completed_lessons_count < freeThreshold) {
      commissionRate = 0; // Free lessons for new instructors
    } else if (instructor.subscription_tier === "pro") {
      commissionRate = proCommission;
    }

    const amountInPence = Math.round(amount * 100);
    const commissionAmount = Math.round(amountInPence * (commissionRate / 100));
    const instructorPayout = amountInPence - commissionAmount;

    console.log("Commission calculation:", { commissionRate, commissionAmount, instructorPayout });

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2023-10-16",
    });

    // Create payment intent with transfer to connected account
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInPence,
      currency: "gbp",
      automatic_payment_methods: { enabled: true },
      transfer_data: {
        destination: instructor.stripe_connect_account_id,
        amount: instructorPayout,
      },
      metadata: {
        booking_id: bookingId,
        instructor_id: instructorId,
        learner_id: user.id,
        commission_rate: commissionRate.toString(),
        commission_amount: commissionAmount.toString(),
      },
    });

    console.log("Payment intent created:", paymentIntent.id);

    // Create transaction record
    const { error: txError } = await supabaseClient
      .from("transactions")
      .insert({
        booking_id: bookingId,
        instructor_id: instructorId,
        learner_id: user.id,
        lesson_price: amount,
        commission_rate: commissionRate,
        commission_amount: commissionAmount / 100,
        instructor_payout: instructorPayout / 100,
        status: "pending",
        stripe_payment_intent_id: paymentIntent.id,
      });

    if (txError) {
      console.error("Transaction insert error:", txError);
    }

    return new Response(JSON.stringify({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      commissionRate,
      commissionAmount: commissionAmount / 100,
      instructorPayout: instructorPayout / 100,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error creating payment intent:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
