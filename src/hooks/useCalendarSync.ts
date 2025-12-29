import { supabase } from '@/integrations/supabase/client';

interface SyncCalendarEventParams {
  bookingId: string;
  action: 'create' | 'update' | 'delete';
}

export async function syncCalendarEvent({ bookingId, action }: SyncCalendarEventParams) {
  try {
    const { data, error } = await supabase.functions.invoke('sync-calendar-event', {
      body: { bookingId, action },
    });

    if (error) {
      console.error('Calendar sync error:', error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error('Calendar sync error:', error);
    return { success: false, error };
  }
}

export function useCalendarSync() {
  const syncBookingToCalendar = async (bookingId: string, action: 'create' | 'update' | 'delete') => {
    return syncCalendarEvent({ bookingId, action });
  };

  return { syncBookingToCalendar };
}
