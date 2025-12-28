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
    console.log("Checking Connect account status");

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Get the user from the JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      throw new Error("No authorization header");
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);

    if (userError || !user) {
      throw new Error("Invalid user token");
    }

    console.log("Checking status for user:", user.id);

    // Get instructor profile
    const { data: profile, error: profileError } = await supabaseClient
      .from("instructor_profiles")
      .select("id, stripe_connect_account_id, stripe_connect_onboarded")
      .eq("user_id", user.id)
      .single();

    if (profileError || !profile) {
      throw new Error("Instructor profile not found");
    }

    // If no Stripe account, return not onboarded
    if (!profile.stripe_connect_account_id) {
      console.log("No Stripe Connect account found");
      return new Response(JSON.stringify({ 
        isOnboarded: false,
        hasAccount: false 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check Stripe account status
    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2023-10-16",
    });

    const account = await stripe.accounts.retrieve(profile.stripe_connect_account_id);
    console.log("Stripe account status:", {
      id: account.id,
      details_submitted: account.details_submitted,
      charges_enabled: account.charges_enabled,
    });

    const isOnboarded = account.details_submitted && account.charges_enabled;

    // Update database if status changed
    if (isOnboarded && !profile.stripe_connect_onboarded) {
      console.log("Updating onboarded status in database");
      await supabaseClient
        .from("instructor_profiles")
        .update({ stripe_connect_onboarded: true })
        .eq("id", profile.id);
    }

    return new Response(JSON.stringify({ 
      isOnboarded,
      hasAccount: true,
      detailsSubmitted: account.details_submitted,
      chargesEnabled: account.charges_enabled,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error checking Connect status:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
