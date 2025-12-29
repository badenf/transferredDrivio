import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { supabase } from '@/integrations/supabase/client';
import { useGoogleCalendarEvents } from '@/hooks/useGoogleCalendarEvents';
import { toast } from 'sonner';
import { format, addDays, isSameDay, parseISO } from 'date-fns';

interface RescheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  instructorId: string;
  instructorName: string;
  onReschedule: () => void;
}

interface AvailabilitySlot {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

interface BlockedDate {
  blocked_date: string;
}

interface TimeSlot {
  start: string;
  end: string;
}

interface ExistingBooking {
  booking_date: string;
  start_time: string;
  status: string;
}

export function RescheduleDialog({
  open,
  onOpenChange,
  bookingId,
  instructorId,
  instructorName,
  onReschedule,
}: RescheduleDialogProps) {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [blockedDates, setBlockedDates] = useState<BlockedDate[]>([]);
  const [existingBookings, setExistingBookings] = useState<ExistingBooking[]>([]);
  const [loading, setLoading] = useState(false);
  const [isRescheduling, setIsRescheduling] = useState(false);
  
  const { fetchEvents: fetchGoogleEvents, isSlotBlockedByGoogle } = useGoogleCalendarEvents();

  useEffect(() => {
    if (open && instructorId) {
      fetchAvailability();
      // Fetch Google Calendar events for the next 60 days
      fetchGoogleEvents(instructorId, new Date(), addDays(new Date(), 60));
    }
  }, [open, instructorId]);

  const fetchAvailability = async () => {
    setLoading(true);
    try {
      const [availabilityRes, blockedRes, bookingsRes] = await Promise.all([
        supabase
          .from('availability_slots')
          .select('*')
          .eq('instructor_id', instructorId)
          .eq('is_recurring', true),
        supabase
          .from('blocked_dates')
          .select('blocked_date')
          .eq('instructor_id', instructorId),
        supabase
          .from('bookings')
          .select('booking_date, start_time, status')
          .eq('instructor_id', instructorId)
          .in('status', ['pending', 'approved'])
          .neq('id', bookingId), // Exclude current booking
      ]);

      setAvailability(availabilityRes.data || []);
      setBlockedDates(blockedRes.data || []);
      setExistingBookings(bookingsRes.data || []);
    } catch (error) {
      console.error('Error fetching availability:', error);
    } finally {
      setLoading(false);
    }
  };

  const isSlotBooked = (date: Date, slotStart: string): boolean => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const slotEnd = `${(parseInt(slotStart.split(':')[0]) + 1).toString().padStart(2, '0')}:00`;
    
    // Check existing bookings
    const hasBooking = existingBookings.some(
      (booking) =>
        booking.booking_date === dateStr &&
        booking.start_time === slotStart + ':00'
    );
    
    // Check Google Calendar
    const blockedByGoogle = isSlotBlockedByGoogle(date, slotStart, slotEnd);
    
    return hasBooking || blockedByGoogle;
  };

  const getAvailableSlotsForDate = (date: Date): TimeSlot[] => {
    const dayOfWeek = date.getDay();
    const daySlots = availability.filter((s) => s.day_of_week === dayOfWeek);

    if (daySlots.length === 0) return [];

    const slots: TimeSlot[] = [];
    daySlots.forEach((slot) => {
      const startHour = parseInt(slot.start_time.split(':')[0]);
      const endHour = parseInt(slot.end_time.split(':')[0]);

      for (let hour = startHour; hour < endHour; hour++) {
        const slotStart = `${hour.toString().padStart(2, '0')}:00`;
        const slotEnd = `${(hour + 1).toString().padStart(2, '0')}:00`;
        const isBooked = isSlotBooked(date, slotStart);
        const blockedByGoogle = isSlotBlockedByGoogle(date, slotStart, slotEnd);

        if (!isBooked && !blockedByGoogle) {
          slots.push({
            start: slotStart,
            end: slotEnd,
          });
        }
      }
    });

    return slots;
  };

  const isDateBlocked = (date: Date) => {
    return blockedDates.some((bd) => {
      const blockedDate = parseISO(bd.blocked_date);
      return isSameDay(date, blockedDate);
    });
  };

  const handleReschedule = async () => {
    if (!selectedDate || !selectedSlot) return;

    setIsRescheduling(true);

    try {
      const { error } = await supabase
        .from('bookings')
        .update({
          booking_date: format(selectedDate, 'yyyy-MM-dd'),
          start_time: selectedSlot.start,
          end_time: selectedSlot.end,
          status: 'pending', // Reset to pending for instructor approval
        })
        .eq('id', bookingId);

      if (error) throw error;

      toast.success('Booking rescheduled! The instructor will review your new time.');
      onOpenChange(false);
      setSelectedDate(undefined);
      setSelectedSlot(null);
      onReschedule();
    } catch (error) {
      console.error('Error rescheduling booking:', error);
      toast.error('Failed to reschedule booking');
    } finally {
      setIsRescheduling(false);
    }
  };

  const availableSlots = selectedDate ? getAvailableSlotsForDate(selectedDate) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reschedule Lesson</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Select a new date and time for your lesson with {instructorName}
            </p>

            <div>
              <h4 className="mb-2 font-medium">Select a Date</h4>
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(date) => {
                  setSelectedDate(date);
                  setSelectedSlot(null);
                }}
                disabled={(date) =>
                  date < new Date() ||
                  date > addDays(new Date(), 60) ||
                  isDateBlocked(date) ||
                  getAvailableSlotsForDate(date).length === 0
                }
                className="rounded-md border"
              />
            </div>

            {selectedDate && (
              <div>
                <h4 className="mb-2 font-medium">Available Times</h4>
                {availableSlots.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {availableSlots.map((slot, index) => (
                      <Button
                        key={index}
                        variant={selectedSlot?.start === slot.start ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setSelectedSlot(slot)}
                      >
                        {slot.start}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No available slots for this date
                  </p>
                )}
              </div>
            )}

            {selectedDate && selectedSlot && (
              <div className="rounded-lg bg-muted p-4">
                <p className="text-sm text-muted-foreground">New booking time:</p>
                <p className="font-medium">
                  {format(selectedDate, 'EEEE, MMM d, yyyy')} at {selectedSlot.start} - {selectedSlot.end}
                </p>
              </div>
            )}

            <Button
              className="w-full"
              onClick={handleReschedule}
              disabled={!selectedDate || !selectedSlot || isRescheduling}
            >
              {isRescheduling ? 'Rescheduling...' : 'Confirm Reschedule'}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              The booking will be set to pending for instructor approval.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
