import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { bookingId, action } = await req.json();

    console.log("Sync calendar event - bookingId:", bookingId, "action:", action);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get booking with instructor and learner details
    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .select(`
        *,
        instructor:instructor_profiles!bookings_instructor_id_fkey(
          id,
          user_id
        )
      `)
      .eq("id", bookingId)
      .single();

    if (bookingError || !booking) {
      console.error("Booking not found:", bookingError);
      return new Response(JSON.stringify({ error: "Booking not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get learner profile
    const { data: learnerProfile } = await supabase
      .from("profiles")
      .select("full_name, email, phone")
      .eq("user_id", booking.learner_id)
      .single();

    // Check if instructor has Google Calendar connected
    const { data: calendarConnection } = await supabase
      .from("calendar_connections")
      .select("*")
      .eq("instructor_id", booking.instructor.id)
      .eq("provider", "google")
      .eq("is_active", true)
      .single();

    if (!calendarConnection) {
      console.log("No Google Calendar connection for instructor:", booking.instructor.id);
      return new Response(JSON.stringify({ synced: false, reason: "No calendar connected" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Refresh token if needed
    let accessToken = calendarConnection.access_token;
    const tokenExpiresAt = new Date(calendarConnection.token_expires_at);
    
    if (tokenExpiresAt <= new Date()) {
      console.log("Token expired, refreshing...");
      accessToken = await refreshGoogleToken(supabase, calendarConnection);
      if (!accessToken) {
        return new Response(JSON.stringify({ synced: false, reason: "Token refresh failed" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Prepare event data
    const eventDateTime = `${booking.booking_date}T${booking.start_time}`;
    const eventEndDateTime = `${booking.booking_date}T${booking.end_time}`;
    
    const event = {
      summary: `Driving Lesson with ${learnerProfile?.full_name || "Learner"}`,
      description: `Driving lesson booking\n\nLearner: ${learnerProfile?.full_name || "Unknown"}\nPhone: ${learnerProfile?.phone || "Not provided"}\n\n${booking.learner_message ? `Learner's note: ${booking.learner_message}` : ""}`,
      start: {
        dateTime: eventDateTime,
        timeZone: "Europe/London",
      },
      end: {
        dateTime: eventEndDateTime,
        timeZone: "Europe/London",
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: "popup", minutes: 60 },
          { method: "popup", minutes: 30 },
        ],
      },
    };

    let result;

    if (action === "create" || (action === "update" && !booking.google_event_id)) {
      // Create new event
      result = await createGoogleEvent(accessToken, calendarConnection.calendar_id, event);
      
      if (result.id) {
        // Update booking with event ID
        await supabase
          .from("bookings")
          .update({ google_event_id: result.id })
          .eq("id", bookingId);
        
        console.log("Created Google Calendar event:", result.id);
      }
    } else if (action === "update" && booking.google_event_id) {
      // Update existing event
      result = await updateGoogleEvent(accessToken, calendarConnection.calendar_id, booking.google_event_id, event);
      console.log("Updated Google Calendar event:", booking.google_event_id);
    } else if (action === "delete" && booking.google_event_id) {
      // Delete event
      await deleteGoogleEvent(accessToken, calendarConnection.calendar_id, booking.google_event_id);
      
      // Clear the event ID from booking
      await supabase
        .from("bookings")
        .update({ google_event_id: null })
        .eq("id", bookingId);
      
      console.log("Deleted Google Calendar event:", booking.google_event_id);
      result = { deleted: true };
    }

    return new Response(JSON.stringify({ synced: true, result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Sync error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function refreshGoogleToken(supabase: any, connection: any): Promise<string | null> {
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        refresh_token: connection.refresh_token,
        grant_type: "refresh_token",
      }),
    });

    const data = await response.json();

    if (data.error) {
      console.error("Token refresh error:", data);
      // If refresh token is invalid, deactivate the connection
      await supabase
        .from("calendar_connections")
        .update({ is_active: false })
        .eq("id", connection.id);
      return null;
    }

    // Update the access token in database
    const expiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();
    
    await supabase
      .from("calendar_connections")
      .update({
        access_token: data.access_token,
        token_expires_at: expiresAt,
      })
      .eq("id", connection.id);

    return data.access_token;
  } catch (error) {
    console.error("Token refresh error:", error);
    return null;
  }
}

async function createGoogleEvent(accessToken: string, calendarId: string, event: any) {
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(event),
    }
  );

  const data = await response.json();
  if (data.error) {
    console.error("Create event error:", data.error);
    throw new Error(data.error.message);
  }
  return data;
}

async function updateGoogleEvent(accessToken: string, calendarId: string, eventId: string, event: any) {
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(event),
    }
  );

  const data = await response.json();
  if (data.error) {
    console.error("Update event error:", data.error);
    throw new Error(data.error.message);
  }
  return data;
}

async function deleteGoogleEvent(accessToken: string, calendarId: string, eventId: string) {
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok && response.status !== 404) {
    const data = await response.json();
    console.error("Delete event error:", data.error);
    throw new Error(data.error?.message || "Failed to delete event");
  }
}
