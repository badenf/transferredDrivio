import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { format, addDays } from 'date-fns';

export interface GoogleCalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  isExternal: boolean;
}

interface UseGoogleCalendarEventsReturn {
  events: GoogleCalendarEvent[];
  isLoading: boolean;
  isConnected: boolean;
  fetchEvents: (instructorId: string, startDate: Date, endDate: Date) => Promise<void>;
  isSlotBlockedByGoogle: (date: Date, startTime: string, endTime: string) => boolean;
}

export function useGoogleCalendarEvents(): UseGoogleCalendarEventsReturn {
  const [events, setEvents] = useState<GoogleCalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  const fetchEvents = useCallback(async (instructorId: string, startDate: Date, endDate: Date) => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('fetch-google-calendar-events', {
        body: {
          instructorId,
          startDate: format(startDate, 'yyyy-MM-dd'),
          endDate: format(addDays(endDate, 1), 'yyyy-MM-dd'), // Include end date
        },
      });

      if (error) {
        console.error('Error fetching Google Calendar events:', error);
        return;
      }

      setEvents(data.events || []);
      setIsConnected(data.connected || false);
    } catch (error) {
      console.error('Error fetching Google Calendar events:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const isSlotBlockedByGoogle = useCallback((date: Date, startTime: string, endTime: string): boolean => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const slotStart = new Date(`${dateStr}T${startTime}`);
    const slotEnd = new Date(`${dateStr}T${endTime}`);

    return events.some((event) => {
      const eventStart = new Date(event.start);
      const eventEnd = new Date(event.end);

      // Check if there's any overlap
      return slotStart < eventEnd && slotEnd > eventStart;
    });
  }, [events]);

  return {
    events,
    isLoading,
    isConnected,
    fetchEvents,
    isSlotBlockedByGoogle,
  };
}
