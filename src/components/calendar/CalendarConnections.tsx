import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Calendar, Check, Loader2, Unlink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

interface CalendarStatus {
  connected: boolean;
  calendarId?: string;
  connectedAt?: string;
}

export function CalendarConnections() {
  const [googleStatus, setGoogleStatus] = useState<CalendarStatus>({ connected: false });
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  useEffect(() => {
    checkConnectionStatus();
    
    // Check URL params for callback result
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('calendar_connected') === 'google') {
      toast.success('Google Calendar connected successfully!');
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
      checkConnectionStatus();
    }
  }, []);

  const checkConnectionStatus = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data, error } = await supabase.functions.invoke('google-calendar-auth/status', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) throw error;
      setGoogleStatus(data);
    } catch (error) {
      console.error('Error checking calendar status:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const connectGoogleCalendar = async () => {
    setIsConnecting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error('Please sign in to connect your calendar');
        return;
      }

      const redirectUrl = window.location.origin + window.location.pathname;

      const { data, error } = await supabase.functions.invoke('google-calendar-auth/initiate', {
        body: { redirectUrl },
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) throw error;

      if (data.authUrl) {
        window.location.href = data.authUrl;
      }
    } catch (error) {
      console.error('Error connecting Google Calendar:', error);
      toast.error('Failed to connect Google Calendar');
      setIsConnecting(false);
    }
  };

  const disconnectGoogleCalendar = async () => {
    setIsDisconnecting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { error } = await supabase.functions.invoke('google-calendar-auth/disconnect', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) throw error;

      setGoogleStatus({ connected: false });
      toast.success('Google Calendar disconnected');
    } catch (error) {
      console.error('Error disconnecting Google Calendar:', error);
      toast.error('Failed to disconnect Google Calendar');
    } finally {
      setIsDisconnecting(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '';
    return new Date(dateString).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="h-5 w-5" />
          Calendar Sync
        </CardTitle>
        <CardDescription>
          Connect your calendar to automatically sync your driving lesson bookings
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Google Calendar */}
        <div className="flex items-center justify-between rounded-lg border p-4">
          <div className="flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-100">
              <svg className="h-6 w-6" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            </div>
            <div>
              <h4 className="font-medium">Google Calendar</h4>
              {googleStatus.connected ? (
                <p className="text-sm text-muted-foreground">
                  Connected since {formatDate(googleStatus.connectedAt)}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Sync lessons with your Google Calendar
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {googleStatus.connected ? (
              <>
                <Badge variant="outline" className="gap-1 border-green-200 bg-green-50 text-green-700">
                  <Check className="h-3 w-3" />
                  Connected
                </Badge>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isDisconnecting}
                    >
                      {isDisconnecting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Unlink className="h-4 w-4" />
                      )}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Disconnect Google Calendar?</AlertDialogTitle>
                      <AlertDialogDescription>
                        New bookings will no longer sync to your Google Calendar. Existing calendar events will not be removed.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={disconnectGoogleCalendar}>
                        Disconnect
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </>
            ) : (
              <Button
                onClick={connectGoogleCalendar}
                disabled={isConnecting}
                variant="outline"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  'Connect'
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Outlook Calendar - Coming Soon */}
        <div className="flex items-center justify-between rounded-lg border border-dashed p-4 opacity-60">
          <div className="flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
              <svg className="h-6 w-6" viewBox="0 0 24 24">
                <path
                  fill="#0078D4"
                  d="M24 7.387v10.478c0 .23-.08.424-.238.576-.158.152-.354.228-.586.228h-8.547V6.583h8.547c.232 0 .428.076.586.228.158.152.238.346.238.576z"
                />
                <path
                  fill="#0364B8"
                  d="M24 7.387v10.478c0 .23-.08.424-.238.576-.158.152-.354.228-.586.228h-8.547V6.583h8.547c.232 0 .428.076.586.228.158.152.238.346.238.576z"
                />
                <path
                  fill="#28A8EA"
                  d="M14.629 18.669v-12.086c0-.255.088-.47.264-.644.176-.175.393-.262.649-.262h8.22c.232 0 .43.076.595.228.164.152.247.346.247.576v10.41c0 .23-.083.424-.247.576-.164.152-.363.228-.595.228h-8.547c-.256 0-.473-.086-.649-.262-.176-.175-.264-.389-.264-.644z"
                />
                <path
                  fill="#0078D4"
                  d="M0 5.677v12.646c0 .232.08.428.24.587.16.16.354.239.587.239h8.546V4.851H.827c-.233 0-.428.08-.587.24-.16.16-.24.354-.24.586z"
                />
              </svg>
            </div>
            <div>
              <h4 className="font-medium">Outlook Calendar</h4>
              <p className="text-sm text-muted-foreground">
                Coming soon
              </p>
            </div>
          </div>
          <Badge variant="secondary">Coming Soon</Badge>
        </div>

        <p className="text-xs text-muted-foreground">
          When connected, approved bookings will automatically appear in your calendar with lesson details and reminders.
        </p>
      </CardContent>
    </Card>
  );
}
