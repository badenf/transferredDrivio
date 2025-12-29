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
    // Authentication check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      console.error("No authorization header provided");
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Verify user token
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);

    if (userError || !user) {
      console.error("User verification failed:", userError);
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("Authenticated user:", user.id);

    const { bookingId } = await req.json();
    console.log("Processing lesson completion for booking:", bookingId);

    // Get booking details
    const { data: booking, error: bookingError } = await supabaseClient
      .from("bookings")
      .select("*, instructor_profiles!inner(id, user_id, completed_lessons_count)")
      .eq("id", bookingId)
      .single();

    if (bookingError || !booking) {
      console.error("Booking error:", bookingError);
      return new Response(JSON.stringify({ error: "Booking not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Authorization check: Only the instructor who owns this booking can mark it complete
    const isInstructor = booking.instructor_profiles.user_id === user.id;
    
    // Also check if user is admin
    const { data: adminRole } = await supabaseClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    const isAdmin = !!adminRole;

    if (!isInstructor && !isAdmin) {
      console.error("User not authorized. User:", user.id, "Instructor user_id:", booking.instructor_profiles.user_id);
      return new Response(JSON.stringify({ error: "Forbidden: Only the instructor or admin can mark this lesson complete" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("Authorization passed. isInstructor:", isInstructor, "isAdmin:", isAdmin);

    // Update booking status to completed
    const { error: updateBookingError } = await supabaseClient
      .from("bookings")
      .update({ status: "completed" })
      .eq("id", bookingId);

    if (updateBookingError) {
      console.error("Error updating booking:", updateBookingError);
    }

    // Update transaction status
    const { error: updateTxError } = await supabaseClient
      .from("transactions")
      .update({
        status: "completed",
        transferred_at: new Date().toISOString(),
      })
      .eq("booking_id", bookingId);

    if (updateTxError) {
      console.error("Error updating transaction:", updateTxError);
    }

    // Increment instructor's completed lessons count
    const { error: updateInstructorError } = await supabaseClient
      .from("instructor_profiles")
      .update({
        completed_lessons_count: (booking.instructor_profiles.completed_lessons_count || 0) + 1,
      })
      .eq("id", booking.instructor_id);

    if (updateInstructorError) {
      console.error("Error updating instructor:", updateInstructorError);
    }

    console.log("Lesson completion processed successfully");

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error processing lesson completion:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
