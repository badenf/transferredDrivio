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
    const { instructorId, startDate, endDate } = await req.json();

    console.log("Fetching Google Calendar events for instructor:", instructorId);
    console.log("Date range:", startDate, "to", endDate);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get instructor's Google Calendar connection
    const { data: calendarConnection, error: connectionError } = await supabase
      .from("calendar_connections")
      .select("*")
      .eq("instructor_id", instructorId)
      .eq("provider", "google")
      .eq("is_active", true)
      .single();

    if (connectionError || !calendarConnection) {
      console.log("No Google Calendar connection found for instructor:", instructorId);
      return new Response(JSON.stringify({ events: [], connected: false }), {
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
        return new Response(JSON.stringify({ events: [], connected: false, reason: "Token refresh failed" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Fetch events from Google Calendar
    const timeMin = new Date(startDate).toISOString();
    const timeMax = new Date(endDate).toISOString();

    const response = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarConnection.calendar_id)}/events?` +
      new URLSearchParams({
        timeMin,
        timeMax,
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
      }),
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      console.error("Google Calendar API error:", errorData);
      return new Response(JSON.stringify({ events: [], connected: true, error: errorData.error?.message }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    
    // Transform events to a simpler format with busy times
    const busySlots = (data.items || [])
      .filter((event: any) => {
        // Skip all-day events (they don't have dateTime)
        if (!event.start?.dateTime || !event.end?.dateTime) return false;
        // Skip events that were created by our system (they have our booking ID)
        // These are already tracked in our bookings table
        if (event.description?.includes("Driving lesson booking")) return false;
        // Skip cancelled events
        if (event.status === "cancelled") return false;
        return true;
      })
      .map((event: any) => ({
        id: event.id,
        title: event.summary || "Busy",
        start: event.start.dateTime,
        end: event.end.dateTime,
        isExternal: true,
      }));

    console.log(`Found ${busySlots.length} external busy slots`);

    return new Response(JSON.stringify({ events: busySlots, connected: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error fetching calendar events:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message, events: [] }), {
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
      await supabase
        .from("calendar_connections")
        .update({ is_active: false })
        .eq("id", connection.id);
      return null;
    }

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
