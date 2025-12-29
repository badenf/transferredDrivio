import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface BookingData {
  instructorId: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  totalPrice: number;
  learnerMessage?: string;
  recurringGroupId?: string;
  recurrenceType?: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Authenticate user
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

    const { bookings } = await req.json() as { bookings: BookingData[] };
    
    if (!bookings || bookings.length === 0) {
      return new Response(JSON.stringify({ error: "No bookings provided" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const instructorId = bookings[0].instructorId;
    const creditsNeeded = bookings.length;

    console.log(`Processing ${creditsNeeded} credit booking(s) for instructor ${instructorId}`);

    // Find available package purchases for this instructor
    const { data: packages, error: packagesError } = await supabaseClient
      .from("package_purchases")
      .select("id, lessons_remaining, lessons_used")
      .eq("learner_id", user.id)
      .eq("instructor_id", instructorId)
      .eq("status", "active")
      .gt("lessons_remaining", 0)
      .order("purchased_at", { ascending: true }); // Use oldest packages first

    if (packagesError) {
      console.error("Error fetching packages:", packagesError);
      return new Response(JSON.stringify({ error: "Failed to fetch package credits" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Calculate total available credits
    const totalAvailableCredits = packages?.reduce((sum, pkg) => sum + pkg.lessons_remaining, 0) || 0;

    if (totalAvailableCredits < creditsNeeded) {
      return new Response(JSON.stringify({ 
        error: `Not enough credits. You have ${totalAvailableCredits} credits but need ${creditsNeeded}.` 
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Deduct credits from packages (FIFO - oldest first)
    let creditsToDeduct = creditsNeeded;
    const packageUpdates: { id: string; lessons_remaining: number; lessons_used: number }[] = [];
    
    for (const pkg of packages!) {
      if (creditsToDeduct <= 0) break;

      const deductFromThis = Math.min(pkg.lessons_remaining, creditsToDeduct);
      packageUpdates.push({
        id: pkg.id,
        lessons_remaining: pkg.lessons_remaining - deductFromThis,
        lessons_used: pkg.lessons_used + deductFromThis
      });
      creditsToDeduct -= deductFromThis;
    }

    // Create bookings with status 'approved' (already paid via credits)
    const bookingInserts = bookings.map(booking => ({
      instructor_id: booking.instructorId,
      learner_id: user.id,
      booking_date: booking.bookingDate,
      start_time: booking.startTime,
      end_time: booking.endTime,
      total_price: booking.totalPrice,
      learner_message: booking.learnerMessage || null,
      recurring_group_id: booking.recurringGroupId || null,
      recurrence_type: booking.recurrenceType || null,
      status: "approved",
      paid_at: new Date().toISOString(),
      package_purchase_id: packageUpdates[0]?.id || null // Link to primary package used
    }));

    // Insert bookings
    const { data: createdBookings, error: bookingError } = await supabaseClient
      .from("bookings")
      .insert(bookingInserts)
      .select("id");

    if (bookingError) {
      console.error("Error creating bookings:", bookingError);
      return new Response(JSON.stringify({ error: "Failed to create bookings" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update package credits
    for (const update of packageUpdates) {
      const { error: updateError } = await supabaseClient
        .from("package_purchases")
        .update({
          lessons_remaining: update.lessons_remaining,
          lessons_used: update.lessons_used
        })
        .eq("id", update.id);

      if (updateError) {
        console.error("Error updating package:", updateError);
        // Note: Bookings already created, but package update failed
        // In production, you'd want to use a transaction here
      }
    }

    console.log(`Successfully created ${createdBookings?.length} booking(s) using ${creditsNeeded} credit(s)`);

    return new Response(JSON.stringify({
      success: true,
      bookingIds: createdBookings?.map(b => b.id) || [],
      creditsUsed: creditsNeeded,
      message: `Successfully booked ${creditsNeeded} lesson${creditsNeeded > 1 ? 's' : ''} using your credits!`
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error: unknown) {
    console.error("Error processing credit booking:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
