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
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const path = url.pathname.split("/").pop();

    console.log("Google Calendar Auth - Path:", path);

    if (path === "initiate") {
      return handleInitiate(req);
    } else if (path === "callback") {
      return handleCallback(req);
    } else if (path === "disconnect") {
      return handleDisconnect(req);
    } else if (path === "status") {
      return handleStatus(req);
    }

    return new Response(JSON.stringify({ error: "Invalid endpoint" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Google Calendar Auth Error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function handleInitiate(req: Request) {
  const { redirectUrl } = await req.json();
  
  // Get user from auth header
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: userError } = await supabase.auth.getUser(token);
  
  if (userError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Store the redirect URL and user ID in state (base64 encoded)
  const state = btoa(JSON.stringify({ userId: user.id, redirectUrl }));

  const scopes = [
    "https://www.googleapis.com/auth/calendar",
    "https://www.googleapis.com/auth/calendar.events",
  ].join(" ");

  // The callback URL should be the edge function callback endpoint
  const callbackUrl = `${SUPABASE_URL}/functions/v1/google-calendar-auth/callback`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", callbackUrl);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", scopes);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("state", state);

  console.log("Generated auth URL for user:", user.id);

  return new Response(JSON.stringify({ authUrl: authUrl.toString() }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function handleCallback(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  console.log("Callback received - code:", !!code, "state:", !!state, "error:", error);

  if (error) {
    console.error("OAuth error:", error);
    return new Response(`<html><body><script>window.close();</script>Authorization failed: ${error}</body></html>`, {
      headers: { "Content-Type": "text/html" },
    });
  }

  if (!code || !state) {
    return new Response("<html><body><script>window.close();</script>Missing code or state</body></html>", {
      headers: { "Content-Type": "text/html" },
    });
  }

  try {
    const { userId, redirectUrl } = JSON.parse(atob(state));
    
    // Exchange code for tokens
    const callbackUrl = `${SUPABASE_URL}/functions/v1/google-calendar-auth/callback`;
    
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        code,
        grant_type: "authorization_code",
        redirect_uri: callbackUrl,
      }),
    });

    const tokenData = await tokenResponse.json();

    if (tokenData.error) {
      console.error("Token exchange error:", tokenData);
      return new Response(`<html><body><script>window.close();</script>Token exchange failed: ${tokenData.error}</body></html>`, {
        headers: { "Content-Type": "text/html" },
      });
    }

    console.log("Token exchange successful");

    // Get user's primary calendar
    const calendarResponse = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const calendarData = await calendarResponse.json();

    // Store tokens in database
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get instructor profile ID
    const { data: instructorProfile } = await supabase
      .from("instructor_profiles")
      .select("id")
      .eq("user_id", userId)
      .single();

    if (!instructorProfile) {
      return new Response("<html><body><script>window.close();</script>Instructor profile not found</body></html>", {
        headers: { "Content-Type": "text/html" },
      });
    }

    // Upsert calendar connection
    const expiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();

    const { error: upsertError } = await supabase
      .from("calendar_connections")
      .upsert({
        instructor_id: instructorProfile.id,
        provider: "google",
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token,
        token_expires_at: expiresAt,
        calendar_id: calendarData.id || "primary",
        is_active: true,
      }, {
        onConflict: "instructor_id,provider",
      });

    if (upsertError) {
      console.error("Database error:", upsertError);
      return new Response(`<html><body><script>window.close();</script>Failed to save connection: ${upsertError.message}</body></html>`, {
        headers: { "Content-Type": "text/html" },
      });
    }

    console.log("Calendar connection saved for instructor:", instructorProfile.id);

    // Redirect back to the app
    const successUrl = new URL(redirectUrl);
    successUrl.searchParams.set("calendar_connected", "google");

    return new Response(null, {
      status: 302,
      headers: { Location: successUrl.toString() },
    });
  } catch (error: unknown) {
    console.error("Callback processing error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(`<html><body><script>window.close();</script>Error: ${message}</body></html>`, {
      headers: { "Content-Type": "text/html" },
    });
  }
}

async function handleDisconnect(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: userError } = await supabase.auth.getUser(token);

  if (userError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Get instructor profile
  const { data: instructorProfile } = await supabase
    .from("instructor_profiles")
    .select("id")
    .eq("user_id", user.id)
    .single();

  if (!instructorProfile) {
    return new Response(JSON.stringify({ error: "Instructor profile not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Delete the connection
  const { error: deleteError } = await supabase
    .from("calendar_connections")
    .delete()
    .eq("instructor_id", instructorProfile.id)
    .eq("provider", "google");

  if (deleteError) {
    console.error("Delete error:", deleteError);
    return new Response(JSON.stringify({ error: "Failed to disconnect" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  console.log("Google Calendar disconnected for instructor:", instructorProfile.id);

  return new Response(JSON.stringify({ success: true }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function handleStatus(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: userError } = await supabase.auth.getUser(token);

  if (userError || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Get instructor profile
  const { data: instructorProfile } = await supabase
    .from("instructor_profiles")
    .select("id")
    .eq("user_id", user.id)
    .single();

  if (!instructorProfile) {
    return new Response(JSON.stringify({ connected: false }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Check for active connection
  const { data: connection } = await supabase
    .from("calendar_connections")
    .select("id, calendar_id, is_active, created_at")
    .eq("instructor_id", instructorProfile.id)
    .eq("provider", "google")
    .eq("is_active", true)
    .single();

  return new Response(JSON.stringify({ 
    connected: !!connection,
    calendarId: connection?.calendar_id,
    connectedAt: connection?.created_at,
  }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
