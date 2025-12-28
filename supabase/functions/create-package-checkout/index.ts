import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const logStep = (step: string, details?: Record<string, unknown>) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[CREATE-PACKAGE-CHECKOUT] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    logStep("Function started");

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
      logStep("Auth error", { error: userError?.message });
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    logStep("User authenticated", { userId: user.id, email: user.email });

    const { packageId, instructorId, totalAmount, packageName, lessonCount } = await req.json();
    logStep("Request data", { packageId, instructorId, totalAmount, packageName, lessonCount });

    // Get instructor's Connect account
    const { data: instructor, error: instructorError } = await supabaseAdmin
      .from("instructor_profiles")
      .select("id, stripe_connect_account_id, user_id")
      .eq("id", instructorId)
      .single();

    if (instructorError || !instructor) {
      logStep("Instructor error", { error: instructorError?.message });
      return new Response(JSON.stringify({ error: "Instructor not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get instructor name
    const { data: instructorProfile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("user_id", instructor.user_id)
      .single();

    const instructorName = instructorProfile?.full_name || "Instructor";

    if (!instructor.stripe_connect_account_id) {
      logStep("No Connect account");
      return new Response(JSON.stringify({ error: "Instructor has not connected their payment account yet." }), {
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

    const amountInPence = Math.round(totalAmount * 100);
    const commissionAmount = Math.round(amountInPence * (baseCommission / 100));

    logStep("Commission calculation", { baseCommission, commissionAmount });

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

    // Create Stripe Checkout session with Connect
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email!,
      line_items: [
        {
          price_data: {
            currency: "gbp",
            product_data: {
              name: `${packageName} - ${lessonCount} Lessons`,
              description: `Lesson package with ${instructorName}`,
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
          type: "package_purchase",
          package_id: packageId,
          instructor_id: instructorId,
          learner_id: user.id,
          lesson_count: lessonCount.toString(),
        },
      },
      success_url: `${origin}/payment-success?package=${packageId}&instructor=${instructorId}`,
      cancel_url: `${origin}/payment-cancelled?instructor=${instructorId}`,
      metadata: {
        type: "package_purchase",
        package_id: packageId,
        instructor_id: instructorId,
        learner_id: user.id,
        lesson_count: lessonCount.toString(),
      },
    });

    logStep("Checkout session created", { sessionId: session.id });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error creating package checkout:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
