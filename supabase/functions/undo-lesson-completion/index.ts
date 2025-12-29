import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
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

    const { bookingId, newStatus } = await req.json();
    console.log("Undoing lesson completion for booking:", bookingId, "to status:", newStatus);

    if (!bookingId || !newStatus) {
      return new Response(JSON.stringify({ error: "Missing bookingId or newStatus" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate new status
    const validStatuses = ["approved", "pending", "cancelled"];
    if (!validStatuses.includes(newStatus)) {
      return new Response(JSON.stringify({ error: "Invalid status. Must be approved, pending, or cancelled" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get booking details with instructor profile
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

    // Authorization check: Only the instructor who owns this booking or admin can undo
    const isInstructor = booking.instructor_profiles.user_id === user.id;
    
    // Check if user is admin
    const { data: adminRole } = await supabaseClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    const isAdmin = !!adminRole;

    if (!isInstructor && !isAdmin) {
      console.error("User not authorized. User:", user.id, "Instructor user_id:", booking.instructor_profiles.user_id);
      return new Response(JSON.stringify({ error: "Forbidden: Only the instructor or admin can undo lesson completion" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("Authorization passed. isInstructor:", isInstructor, "isAdmin:", isAdmin);

    // Only allow undoing completed bookings
    if (booking.status !== "completed") {
      return new Response(JSON.stringify({ error: "Can only undo completed bookings" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update booking status
    const { error: updateBookingError } = await supabaseClient
      .from("bookings")
      .update({ status: newStatus })
      .eq("id", bookingId);

    if (updateBookingError) {
      console.error("Error updating booking:", updateBookingError);
      return new Response(JSON.stringify({ error: "Failed to update booking" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // If reverting to approved/pending, revert the transaction status too
    if (newStatus === "approved" || newStatus === "pending") {
      const { error: updateTxError } = await supabaseClient
        .from("transactions")
        .update({
          status: "pending",
          transferred_at: null,
        })
        .eq("booking_id", bookingId);

      if (updateTxError) {
        console.error("Error updating transaction:", updateTxError);
      }

      // Decrement instructor's completed lessons count
      const currentCount = booking.instructor_profiles.completed_lessons_count || 0;
      const newCount = Math.max(0, currentCount - 1);
      
      const { error: updateInstructorError } = await supabaseClient
        .from("instructor_profiles")
        .update({ completed_lessons_count: newCount })
        .eq("id", booking.instructor_id);

      if (updateInstructorError) {
        console.error("Error updating instructor:", updateInstructorError);
      }

      console.log("Decremented instructor lesson count from", currentCount, "to", newCount);
    }

    // If setting to cancelled, also update transaction to cancelled
    if (newStatus === "cancelled") {
      const { error: updateTxError } = await supabaseClient
        .from("transactions")
        .update({
          status: "cancelled",
          transferred_at: null,
        })
        .eq("booking_id", bookingId);

      if (updateTxError) {
        console.error("Error updating transaction:", updateTxError);
      }

      // Decrement instructor's completed lessons count
      const currentCount = booking.instructor_profiles.completed_lessons_count || 0;
      const newCount = Math.max(0, currentCount - 1);
      
      const { error: updateInstructorError } = await supabaseClient
        .from("instructor_profiles")
        .update({ completed_lessons_count: newCount })
        .eq("id", booking.instructor_id);

      if (updateInstructorError) {
        console.error("Error updating instructor:", updateInstructorError);
      }
    }

    console.log("Lesson completion undone successfully, new status:", newStatus);

    return new Response(JSON.stringify({ success: true, newStatus }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error undoing lesson completion:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
