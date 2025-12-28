import { useState } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, User } from 'lucide-react';
import { format, isSameDay } from 'date-fns';

interface BaseBooking {
  id: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  total_price: number;
  learner_message?: string | null;
}

interface InstructorBooking extends BaseBooking {
  learner: {
    full_name: string;
    email: string;
  } | null;
}

interface LearnerBooking extends BaseBooking {
  instructor: {
    id: string;
    user_id: string;
    profile: {
      full_name: string;
    } | null;
  } | null;
}

type Booking = InstructorBooking | LearnerBooking;

interface LessonCalendarProps {
  bookings: Booking[];
  viewType: 'instructor' | 'learner';
}

function isInstructorBooking(booking: Booking): booking is InstructorBooking {
  return 'learner' in booking;
}

export function LessonCalendar({ bookings, viewType }: LessonCalendarProps) {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());

  // Get dates that have bookings
  const bookedDates = bookings
    .filter(b => ['approved', 'pending'].includes(b.status))
    .map(b => new Date(b.booking_date));

  // Get lessons for selected date
  const selectedDateLessons = selectedDate
    ? bookings.filter(b => 
        isSameDay(new Date(b.booking_date), selectedDate) &&
        ['approved', 'pending'].includes(b.status)
      )
    : [];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-success text-success-foreground';
      case 'pending':
        return 'bg-warning text-warning-foreground';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  const getPersonName = (booking: Booking) => {
    if (viewType === 'instructor' && isInstructorBooking(booking)) {
      return booking.learner?.full_name || 'Learner';
    } else if (!isInstructorBooking(booking)) {
      return booking.instructor?.profile?.full_name || 'Instructor';
    }
    return 'Unknown';
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Calendar</CardTitle>
        </CardHeader>
        <CardContent>
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            modifiers={{
              booked: bookedDates,
            }}
            modifiersClassNames={{
              booked: 'bg-primary/20 font-semibold',
            }}
            className="rounded-md border"
          />
          <div className="mt-4 flex gap-4 text-sm">
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-primary/20" />
              <span className="text-muted-foreground">Has lessons</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {selectedDate
              ? format(selectedDate, 'EEEE, MMMM d, yyyy')
              : 'Select a date'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {selectedDateLessons.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              No lessons scheduled for this day
            </p>
          ) : (
            <div className="space-y-3">
              {selectedDateLessons
                .sort((a, b) => a.start_time.localeCompare(b.start_time))
                .map((lesson) => (
                  <div
                    key={lesson.id}
                    className="rounded-lg border bg-card p-4 transition-colors hover:bg-accent/5"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">
                          {lesson.start_time.slice(0, 5)} - {lesson.end_time.slice(0, 5)}
                        </span>
                      </div>
                      <Badge className={getStatusColor(lesson.status)}>
                        {lesson.status}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <User className="h-4 w-4" />
                      <span>{getPersonName(lesson)}</span>
                    </div>
                    {lesson.learner_message && (
                      <p className="mt-2 text-sm italic text-muted-foreground">
                        "{lesson.learner_message}"
                      </p>
                    )}
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
