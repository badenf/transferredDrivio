import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Calendar } from '@/components/ui/calendar';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { MapPin, Star, Car, Clock, Award, MessageSquare, Calendar as CalendarIcon, ChevronLeft, Repeat, Bell, Heart, CreditCard, Loader2, Shield, CheckCircle2, Ticket } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCheckout } from '@/hooks/useCheckout';
import { usePackageCredits } from '@/hooks/usePackageCredits';
import { useGoogleCalendarEvents } from '@/hooks/useGoogleCalendarEvents';
import { toast } from 'sonner';
import { format, addDays, addWeeks, isSameDay, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { CancellationPolicy } from '@/components/payments/CancellationPolicy';
import { LessonPackages } from '@/components/payments/LessonPackages';

interface InstructorData {
  id: string;
  user_id: string;
  bio: string | null;
  hourly_rate: number;
  transmission_type: string;
  vehicle_make: string | null;
  vehicle_model: string | null;
  vehicle_year: number | null;
  years_experience: number | null;
  areas_covered: string[];
  certifications: string[] | null;
  adi_badge_number: string | null;
  adi_verification_status: string;
  profile: {
    full_name: string;
    avatar_url: string | null;
    phone: string | null;
  } | null;
}

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  learner: {
    full_name: string;
  } | null;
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
  available: boolean;
}

interface ExistingBooking {
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
}

export default function InstructorProfile() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, userRole } = useAuth();
  const { loading: checkoutLoading, redirectToCheckout } = useCheckout();
  const { getCreditsForInstructor, getPackagesForInstructor, refetch: refetchCredits } = usePackageCredits();
  const { fetchEvents: fetchGoogleEvents, isSlotBlockedByGoogle, isConnected: isGoogleCalendarConnected } = useGoogleCalendarEvents();

  const [instructor, setInstructor] = useState<InstructorData | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [blockedDates, setBlockedDates] = useState<BlockedDate[]>([]);
  const [existingBookings, setExistingBookings] = useState<ExistingBooking[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [bookingMessage, setBookingMessage] = useState('');
  const [bookingDialogOpen, setBookingDialogOpen] = useState(false);
  const [isBooking, setIsBooking] = useState(false);

  // Recurring booking state
  const [isRecurring, setIsRecurring] = useState(true);
  const [recurrenceType, setRecurrenceType] = useState<'weekly' | 'biweekly'>('weekly');
  const [recurrenceWeeks, setRecurrenceWeeks] = useState(4);

  // Waiting list state
  const [waitingListDialogOpen, setWaitingListDialogOpen] = useState(false);
  const [waitingListSlot, setWaitingListSlot] = useState<{ date: Date; time: string } | null>(null);
  const [waitingListMessage, setWaitingListMessage] = useState('');
  const [isJoiningWaitingList, setIsJoiningWaitingList] = useState(false);

  // Favourite state
  const [isFavourite, setIsFavourite] = useState(false);

  // Payment method state
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'credit'>('card');

  useEffect(() => {
    if (id) {
      fetchInstructorData();
      // Fetch Google Calendar events for the next 60 days
      fetchGoogleEvents(id, new Date(), addDays(new Date(), 60));
      if (user && userRole === 'learner') {
        fetchFavouriteStatus();
      }
    }
  }, [id, user, userRole]);

  const fetchFavouriteStatus = async () => {
    if (!user || !id) return;
    try {
      const { data } = await supabase
        .from('favourites')
        .select('id')
        .eq('learner_id', user.id)
        .eq('instructor_id', id)
        .maybeSingle();
      
      setIsFavourite(!!data);
    } catch (error) {
      console.error('Error fetching favourite status:', error);
    }
  };

  const toggleFavourite = async () => {
    if (!user) {
      toast.error('Please sign in to save favourites');
      return;
    }
    
    if (userRole !== 'learner') {
      toast.error('Only learners can save favourites');
      return;
    }

    try {
      if (isFavourite) {
        await supabase
          .from('favourites')
          .delete()
          .eq('learner_id', user.id)
          .eq('instructor_id', id);
        
        setIsFavourite(false);
        toast.success('Removed from favourites');
      } else {
        await supabase
          .from('favourites')
          .insert({ learner_id: user.id, instructor_id: id });
        
        setIsFavourite(true);
        toast.success('Added to favourites');
      }
    } catch (error) {
      console.error('Error toggling favourite:', error);
      toast.error('Failed to update favourites');
    }
  };

  const fetchInstructorData = async () => {
    try {
      // Fetch instructor profile
      const { data: instructorData, error: instructorError } = await supabase
        .from('instructor_profiles')
        .select('*')
        .eq('id', id)
        .single();

      if (instructorError) throw instructorError;

      // Fetch the user's profile separately
      const { data: profileData } = await supabase
        .from('profiles')
        .select('full_name, avatar_url, phone')
        .eq('user_id', instructorData.user_id)
        .maybeSingle();

      const formattedInstructor = {
        ...instructorData,
        profile: profileData,
      };

      setInstructor(formattedInstructor);

      // Fetch reviews
      const { data: reviewsData } = await supabase
        .from('reviews')
        .select('*')
        .eq('instructor_id', id)
        .order('created_at', { ascending: false });

      // Fetch learner profiles for reviews
      const learnerIds = (reviewsData || []).map(r => r.learner_id);
      const { data: learnerProfiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', learnerIds);

      const learnerMap = new Map(
        (learnerProfiles || []).map(p => [p.user_id, p])
      );

      const formattedReviews = (reviewsData || []).map(review => ({
        ...review,
        learner: learnerMap.get(review.learner_id) || null,
      }));

      setReviews(formattedReviews);

      // Fetch availability
      const { data: availabilityData } = await supabase
        .from('availability_slots')
        .select('*')
        .eq('instructor_id', id)
        .eq('is_recurring', true);

      setAvailability(availabilityData || []);

      // Fetch blocked dates
      const { data: blockedData } = await supabase
        .from('blocked_dates')
        .select('blocked_date')
        .eq('instructor_id', id);

      setBlockedDates(blockedData || []);

      // Fetch existing bookings (pending, approved) to exclude booked slots
      const { data: bookingsData } = await supabase
        .from('bookings')
        .select('booking_date, start_time, end_time, status')
        .eq('instructor_id', id)
        .in('status', ['pending', 'approved']);

      setExistingBookings(bookingsData || []);
    } catch (error) {
      console.error('Error fetching instructor:', error);
      toast.error('Failed to load instructor profile');
    } finally {
      setLoading(false);
    }
  };

  const getAverageRating = () => {
    if (reviews.length === 0) return null;
    return reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length;
  };

  const isSlotBooked = (date: Date, slotStart: string): boolean => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const slotEnd = `${(parseInt(slotStart.split(':')[0]) + 1).toString().padStart(2, '0')}:00`;
    
    // Check existing bookings in our system
    const hasBooking = existingBookings.some(
      (booking) =>
        booking.booking_date === dateStr &&
        booking.start_time === slotStart + ':00'
    );
    
    // Check Google Calendar for external events blocking this slot
    const blockedByGoogle = isSlotBlockedByGoogle(date, slotStart, slotEnd);
    
    return hasBooking || blockedByGoogle;
  };

  const getAllSlotsForDate = (date: Date): (TimeSlot & { booked: boolean; blockedByGoogle?: boolean })[] => {
    const dayOfWeek = date.getDay();
    const daySlots = availability.filter((s) => s.day_of_week === dayOfWeek);

    if (daySlots.length === 0) return [];

    // Generate hourly slots from availability (including booked ones)
    const slots: (TimeSlot & { booked: boolean; blockedByGoogle?: boolean })[] = [];
    daySlots.forEach((slot) => {
      const startHour = parseInt(slot.start_time.split(':')[0]);
      const endHour = parseInt(slot.end_time.split(':')[0]);

      for (let hour = startHour; hour < endHour; hour++) {
        const slotStart = `${hour.toString().padStart(2, '0')}:00`;
        const slotEnd = `${(hour + 1).toString().padStart(2, '0')}:00`;
        const isBooked = isSlotBooked(date, slotStart);
        const blockedByGoogle = isSlotBlockedByGoogle(date, slotStart, slotEnd);
        
        slots.push({
          start: slotStart,
          end: slotEnd,
          available: !isBooked && !blockedByGoogle,
          booked: isBooked || blockedByGoogle,
          blockedByGoogle,
        });
      }
    });

    return slots;
  };

  const getAvailableSlotsForDate = (date: Date): TimeSlot[] => {
    return getAllSlotsForDate(date).filter(s => !s.booked);
  };

  const isDateBlocked = (date: Date) => {
    return blockedDates.some((bd) => {
      const blockedDate = parseISO(bd.blocked_date);
      return isSameDay(date, blockedDate);
    });
  };

  // Check if a recurring slot is available
  const isRecurringSlotAvailable = (startDate: Date, slot: TimeSlot): boolean => {
    const interval = recurrenceType === 'weekly' ? 1 : 2;
    
    for (let i = 0; i < recurrenceWeeks; i++) {
      const checkDate = addWeeks(startDate, i * interval);
      const dayOfWeek = checkDate.getDay();
      
      // Check if instructor has availability on this day
      const daySlots = availability.filter((s) => s.day_of_week === dayOfWeek);
      if (daySlots.length === 0) return false;
      
      // Check if the slot time is within any availability window
      const slotHour = parseInt(slot.start.split(':')[0]);
      const hasTimeSlot = daySlots.some((s) => {
        const startHour = parseInt(s.start_time.split(':')[0]);
        const endHour = parseInt(s.end_time.split(':')[0]);
        return slotHour >= startHour && slotHour < endHour;
      });
      if (!hasTimeSlot) return false;
      
      // Check if the date is blocked
      if (isDateBlocked(checkDate)) return false;
      
      // Check if the slot is already booked
      if (isSlotBooked(checkDate, slot.start)) return false;
    }
    
    return true;
  };

  const getRecurringDates = (): Date[] => {
    if (!selectedDate) return [];
    const dates: Date[] = [];
    const interval = recurrenceType === 'weekly' ? 1 : 2;
    
    for (let i = 0; i < recurrenceWeeks; i++) {
      dates.push(addWeeks(selectedDate, i * interval));
    }
    
    return dates;
  };

  const handleBooking = async () => {
    if (!user || !selectedDate || !selectedSlot || !instructor) return;

    if (userRole !== 'learner') {
      toast.error('Only learners can book lessons');
      return;
    }

    setIsBooking(true);

    try {
      const lessonsCount = isRecurring ? recurrenceWeeks : 1;
      const availableCredits = getCreditsForInstructor(instructor.id);

      // If using credits, validate we have enough
      if (paymentMethod === 'credit') {
        if (availableCredits < lessonsCount) {
          toast.error(`Not enough credits. You have ${availableCredits} but need ${lessonsCount}.`);
          setIsBooking(false);
          return;
        }

        // Check availability for recurring
        if (isRecurring && !isRecurringSlotAvailable(selectedDate, selectedSlot)) {
          toast.error('Some dates in your recurring booking are not available.');
          setIsBooking(false);
          return;
        }

        // Build booking data for credit payment
        const bookingsData = isRecurring
          ? getRecurringDates().map((date) => ({
              instructorId: instructor.id,
              bookingDate: format(date, 'yyyy-MM-dd'),
              startTime: selectedSlot.start,
              endTime: selectedSlot.end,
              totalPrice: instructor.hourly_rate,
              learnerMessage: bookingMessage || undefined,
              recurringGroupId: crypto.randomUUID(),
              recurrenceType: recurrenceType
            }))
          : [{
              instructorId: instructor.id,
              bookingDate: format(selectedDate, 'yyyy-MM-dd'),
              startTime: selectedSlot.start,
              endTime: selectedSlot.end,
              totalPrice: instructor.hourly_rate,
              learnerMessage: bookingMessage || undefined
            }];

        // Use package credits via edge function
        const { data, error } = await supabase.functions.invoke('use-package-credit', {
          body: { bookings: bookingsData }
        });

        if (error) throw error;
        if (data.error) throw new Error(data.error);

        toast.success(data.message || 'Booking confirmed using your credits!');
        refetchCredits();
        setBookingDialogOpen(false);
        setSelectedSlot(null);
        setBookingMessage('');
        fetchInstructorData(); // Refresh bookings
        return;
      }

      // Card payment flow (existing logic)
      let bookingIds: string[] = [];
      let totalAmount = 0;

      if (isRecurring) {
        if (!isRecurringSlotAvailable(selectedDate, selectedSlot)) {
          toast.error('Some dates in your recurring booking are not available. Please choose a different time or reduce the number of weeks.');
          setIsBooking(false);
          return;
        }

        const recurringGroupId = crypto.randomUUID();
        const bookingsData = getRecurringDates().map((date) => ({
          instructor_id: instructor.id,
          learner_id: user.id,
          booking_date: format(date, 'yyyy-MM-dd'),
          start_time: selectedSlot.start,
          end_time: selectedSlot.end,
          total_price: instructor.hourly_rate,
          learner_message: bookingMessage || null,
          recurring_group_id: recurringGroupId,
          recurrence_type: recurrenceType,
          status: 'pending' as const,
        }));

        const { data: createdBookings, error } = await supabase
          .from('bookings')
          .insert(bookingsData)
          .select('id');
        
        if (error) throw error;
        
        bookingIds = createdBookings?.map(b => b.id) || [];
        totalAmount = instructor.hourly_rate * recurrenceWeeks;
      } else {
        const { data: createdBooking, error } = await supabase
          .from('bookings')
          .insert({
            instructor_id: instructor.id,
            learner_id: user.id,
            booking_date: format(selectedDate, 'yyyy-MM-dd'),
            start_time: selectedSlot.start,
            end_time: selectedSlot.end,
            total_price: instructor.hourly_rate,
            learner_message: bookingMessage || null,
            status: 'pending' as const,
          })
          .select('id')
          .single();

        if (error) throw error;
        
        bookingIds = [createdBooking.id];
        totalAmount = instructor.hourly_rate;
      }

      toast.info('Redirecting to payment...');
      await redirectToCheckout(
        bookingIds,
        instructor.id,
        totalAmount,
        instructor.profile?.full_name || 'Instructor'
      );
    } catch (error) {
      console.error('Error creating booking:', error);
      toast.error('Failed to create booking. Please try again.');
      setIsBooking(false);
    }
  };

  const handleJoinWaitingList = async () => {
    if (!user || !waitingListSlot || !instructor) return;

    if (userRole !== 'learner') {
      toast.error('Only learners can join the waiting list');
      return;
    }

    setIsJoiningWaitingList(true);

    try {
      const { error } = await supabase.from('waiting_list').insert({
        instructor_id: instructor.id,
        learner_id: user.id,
        preferred_date: format(waitingListSlot.date, 'yyyy-MM-dd'),
        preferred_time: waitingListSlot.time,
        message: waitingListMessage || null,
      });

      if (error) throw error;

      toast.success("You've been added to the waiting list! We'll notify you if a slot opens up.");
      setWaitingListDialogOpen(false);
      setWaitingListSlot(null);
      setWaitingListMessage('');
    } catch (error) {
      console.error('Error joining waiting list:', error);
      toast.error('Failed to join waiting list');
    } finally {
      setIsJoiningWaitingList(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </Layout>
    );
  }

  if (!instructor) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-12 text-center">
          <h1 className="mb-4 text-2xl font-bold">Instructor Not Found</h1>
          <p className="mb-6 text-muted-foreground">
            The instructor you're looking for doesn't exist or has been removed.
          </p>
          <Button asChild>
            <Link to="/instructors">Browse Instructors</Link>
          </Button>
        </div>
      </Layout>
    );
  }

  const averageRating = getAverageRating();

  return (
    <Layout>
      <div className="container mx-auto px-4 py-8">
        <Button
          variant="default"
          className="mb-6"
          onClick={() => {
            // If there's browser history, go back; otherwise go to instructors list
            if (window.history.length > 1) {
              navigate(-1);
            } else {
              navigate('/instructors');
            }
          }}
        >
          <ChevronLeft className="mr-2 h-4 w-4" />
          Back
        </Button>

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Main Content */}
          <div className="lg:col-span-2">
            {/* Profile Header */}
            <Card className="mb-6">
              <CardContent className="p-6">
                <div className="flex flex-col gap-6 sm:flex-row">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    {instructor.profile?.avatar_url ? (
                      <img
                        src={instructor.profile.avatar_url}
                        alt={instructor.profile.full_name}
                        className="h-full w-full rounded-2xl object-cover"
                      />
                    ) : (
                      <span className="text-4xl font-bold">
                        {instructor.profile?.full_name?.charAt(0) || 'I'}
                      </span>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <h1 className="text-2xl font-bold">
                          {instructor.profile?.full_name || 'Instructor'}
                        </h1>
                        {instructor.adi_verification_status === 'verified' && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
                                <CheckCircle2 className="h-4 w-4" />
                              </div>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p className="font-medium">Verified ADI Instructor</p>
                              <p className="text-xs text-muted-foreground">
                                ADI Badge: {instructor.adi_badge_number}
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                      {user && userRole === 'learner' && (
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={toggleFavourite}
                          className="shrink-0"
                        >
                          <Heart
                            className={`h-5 w-5 ${
                              isFavourite
                                ? 'fill-destructive text-destructive'
                                : 'text-muted-foreground'
                            }`}
                          />
                        </Button>
                      )}
                    </div>
                    <div className="mb-3 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <Star className="h-4 w-4 fill-warning text-warning" />
                        <span className="font-medium text-foreground">
                          {averageRating ? averageRating.toFixed(1) : 'New'}
                        </span>
                        <span>({reviews.length} reviews)</span>
                      </div>
                      {instructor.years_experience && (
                        <div className="flex items-center gap-1">
                          <Clock className="h-4 w-4" />
                          {instructor.years_experience} years experience
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="secondary" className="capitalize">
                        <Car className="mr-1 h-3 w-3" />
                        {instructor.transmission_type}
                      </Badge>
                      {instructor.vehicle_make && instructor.vehicle_model && (
                        <Badge variant="outline">
                          {instructor.vehicle_make} {instructor.vehicle_model}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Tabs */}
            <Tabs defaultValue="about">
              <TabsList className="w-full justify-start">
                <TabsTrigger value="about">About</TabsTrigger>
                <TabsTrigger value="reviews">Reviews ({reviews.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="about" className="mt-6">
                <div className="space-y-6">
                  {instructor.bio && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">About Me</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground">{instructor.bio}</p>
                      </CardContent>
                    </Card>
                  )}

                  {instructor.areas_covered.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Areas Covered</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-wrap gap-2">
                          {instructor.areas_covered.map((area, index) => (
                            <Badge key={index} variant="outline">
                              <MapPin className="mr-1 h-3 w-3" />
                              {area}
                            </Badge>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {instructor.certifications && instructor.certifications.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Qualifications</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-wrap gap-2">
                          {instructor.certifications.map((cert, index) => (
                            <Badge key={index} variant="secondary">
                              <Award className="mr-1 h-3 w-3" />
                              {cert}
                            </Badge>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Lesson Packages */}
                  {user && userRole === 'learner' && (
                    <LessonPackages hourlyRate={instructor.hourly_rate} instructorId={instructor.id} />
                  )}
                </div>
              </TabsContent>

              <TabsContent value="reviews" className="mt-6">
                {reviews.length === 0 ? (
                  <Card>
                    <CardContent className="py-12 text-center">
                      <p className="text-muted-foreground">No reviews yet</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {reviews.map((review) => (
                      <Card key={review.id}>
                        <CardContent className="p-4">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="font-medium">
                              {review.learner?.full_name || 'Anonymous'}
                            </span>
                            <div className="flex items-center gap-1">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={cn(
                                    'h-4 w-4',
                                    i < review.rating
                                      ? 'fill-warning text-warning'
                                      : 'text-muted-foreground/30'
                                  )}
                                />
                              ))}
                            </div>
                          </div>
                          {review.comment && (
                            <p className="text-sm text-muted-foreground">{review.comment}</p>
                          )}
                          <p className="mt-2 text-xs text-muted-foreground">
                            {format(new Date(review.created_at), 'MMM d, yyyy')}
                          </p>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>

          {/* Sidebar - Booking */}
          <div>
            <Card className="sticky top-24">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-2xl font-bold text-primary">
                    £{Number(instructor.hourly_rate).toFixed(0)}
                    <span className="text-base font-normal text-muted-foreground">/hour</span>
                  </CardTitle>
                </div>
                {user && userRole === 'learner' && (
                  <Button variant="outline" className="w-full" asChild>
                    <Link to={`/messages?recipient=${instructor.user_id}`}>
                      <MessageSquare className="mr-2 h-4 w-4" />
                      Message Instructor
                    </Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {availability.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center">
                    <CalendarIcon className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
                    <h4 className="mb-1 font-medium">No Availability Set</h4>
                    <p className="text-sm text-muted-foreground">
                      This instructor hasn't set up their availability yet. Please check back later or contact them directly.
                    </p>
                    {instructor.profile?.phone && (
                      <Button variant="outline" className="mt-4" asChild>
                        <a href={`tel:${instructor.profile.phone}`}>
                          <MessageSquare className="mr-2 h-4 w-4" />
                          Contact Instructor
                        </a>
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <div>
                      <h4 className="mb-2 font-medium">Select a Date</h4>
                      <Calendar
                        mode="single"
                        selected={selectedDate}
                        onSelect={setSelectedDate}
                        disabled={(date) =>
                          date < new Date() ||
                          date > addDays(new Date(), 60) ||
                          isDateBlocked(date) ||
                          getAllSlotsForDate(date).length === 0
                        }
                        className="rounded-md border pointer-events-auto"
                      />
                    </div>

                {selectedDate && (
                  <div>
                    <h4 className="mb-2 font-medium">Time Slots</h4>
                    <div className="grid grid-cols-2 gap-2">
                      {getAllSlotsForDate(selectedDate).map((slot, index) => (
                        <div key={index} className="relative">
                          {slot.booked ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full opacity-60"
                              onClick={() => {
                                if (user) {
                                  setWaitingListSlot({ date: selectedDate, time: slot.start });
                                  setWaitingListDialogOpen(true);
                                }
                              }}
                              disabled={!user}
                            >
                              <span className="line-through">{slot.start}</span>
                              <Bell className="ml-1 h-3 w-3" />
                            </Button>
                          ) : (
                            <Button
                              variant={selectedSlot?.start === slot.start ? 'default' : 'outline'}
                              size="sm"
                              onClick={() => setSelectedSlot(slot)}
                              className="w-full"
                            >
                              {slot.start}
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                    {getAllSlotsForDate(selectedDate).length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        No slots available for this date
                      </p>
                    )}
                    {getAllSlotsForDate(selectedDate).some(s => s.booked) && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        <Bell className="mr-1 inline h-3 w-3" />
                        Click booked slots to join waiting list
                      </p>
                    )}
                  </div>
                )}

                <Dialog open={bookingDialogOpen} onOpenChange={setBookingDialogOpen}>
                  <DialogTrigger asChild>
                    <Button
                      className="w-full"
                      disabled={!selectedDate || !selectedSlot || !user}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {!user ? 'Sign in to Book' : 'Request Booking'}
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Confirm Booking Request</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      {/* Recurring option */}
                      <div className="rounded-lg border p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Repeat className="h-4 w-4 text-primary" />
                            <Label className="font-medium">Recurring Lessons</Label>
                          </div>
                          <Button
                            variant={isRecurring ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setIsRecurring(!isRecurring)}
                          >
                            {isRecurring ? 'Enabled' : 'Disabled'}
                          </Button>
                        </div>
                        
                        {isRecurring && (
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label className="text-xs text-muted-foreground">Frequency</Label>
                              <Select
                                value={recurrenceType}
                                onValueChange={(v) => setRecurrenceType(v as 'weekly' | 'biweekly')}
                              >
                                <SelectTrigger className="mt-1">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="weekly">Weekly</SelectItem>
                                  <SelectItem value="biweekly">Every 2 weeks</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label className="text-xs text-muted-foreground">Duration</Label>
                              <Select
                                value={recurrenceWeeks.toString()}
                                onValueChange={(v) => setRecurrenceWeeks(parseInt(v))}
                              >
                                <SelectTrigger className="mt-1">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="2">2 weeks</SelectItem>
                                  <SelectItem value="4">4 weeks</SelectItem>
                                  <SelectItem value="6">6 weeks</SelectItem>
                                  <SelectItem value="8">8 weeks</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="rounded-lg bg-muted p-4">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-muted-foreground">
                              {isRecurring ? 'Starting Date' : 'Date'}
                            </p>
                            <p className="font-medium">
                              {selectedDate && format(selectedDate, 'EEEE, MMM d, yyyy')}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Time</p>
                            <p className="font-medium">
                              {selectedSlot?.start} - {selectedSlot?.end}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Instructor</p>
                            <p className="font-medium">{instructor.profile?.full_name}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">
                              {isRecurring ? 'Total Price' : 'Price'}
                            </p>
                            <p className="font-medium">
                              £{isRecurring 
                                ? (Number(instructor.hourly_rate) * recurrenceWeeks).toFixed(0)
                                : Number(instructor.hourly_rate).toFixed(0)
                              }
                              {isRecurring && (
                                <span className="text-xs text-muted-foreground">
                                  {' '}({recurrenceWeeks} lessons)
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        
                        {isRecurring && selectedDate && (
                          <div className="mt-3 border-t pt-3">
                            <p className="mb-2 text-xs font-medium text-muted-foreground">Scheduled Dates:</p>
                            <div className="flex flex-wrap gap-1">
                              {getRecurringDates().map((date, i) => (
                                <Badge key={i} variant="outline" className="text-xs">
                                  {format(date, 'MMM d')}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Payment Method Selection */}
                      {(() => {
                        const lessonsCount = isRecurring ? recurrenceWeeks : 1;
                        const availableCredits = getCreditsForInstructor(instructor.id);
                        const hasEnoughCredits = availableCredits >= lessonsCount;
                        
                        return hasEnoughCredits ? (
                          <div className="rounded-lg border p-4">
                            <Label className="mb-3 block font-medium">Payment Method</Label>
                            <RadioGroup
                              value={paymentMethod}
                              onValueChange={(v) => setPaymentMethod(v as 'card' | 'credit')}
                              className="space-y-3"
                            >
                              <div className={cn(
                                "flex items-center space-x-3 rounded-lg border p-3 cursor-pointer transition-colors",
                                paymentMethod === 'credit' ? "border-primary bg-primary/5" : "border-muted"
                              )}>
                                <RadioGroupItem value="credit" id="credit" />
                                <Label htmlFor="credit" className="flex flex-1 cursor-pointer items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <Ticket className="h-4 w-4 text-primary" />
                                    <span>Use Credits</span>
                                    <Badge variant="secondary" className="text-xs">
                                      {availableCredits} available
                                    </Badge>
                                  </div>
                                  <span className="font-semibold text-primary">
                                    {lessonsCount} credit{lessonsCount > 1 ? 's' : ''}
                                  </span>
                                </Label>
                              </div>
                              <div className={cn(
                                "flex items-center space-x-3 rounded-lg border p-3 cursor-pointer transition-colors",
                                paymentMethod === 'card' ? "border-primary bg-primary/5" : "border-muted"
                              )}>
                                <RadioGroupItem value="card" id="card" />
                                <Label htmlFor="card" className="flex flex-1 cursor-pointer items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <CreditCard className="h-4 w-4" />
                                    <span>Pay with Card</span>
                                  </div>
                                  <span className="font-semibold">
                                    £{isRecurring 
                                      ? (Number(instructor.hourly_rate) * recurrenceWeeks).toFixed(0)
                                      : Number(instructor.hourly_rate).toFixed(0)
                                    }
                                  </span>
                                </Label>
                              </div>
                            </RadioGroup>
                          </div>
                        ) : null;
                      })()}

                      <div>
                        <label className="mb-2 block text-sm font-medium">
                          Message to instructor (optional)
                        </label>
                        <Textarea
                          value={bookingMessage}
                          onChange={(e) => setBookingMessage(e.target.value)}
                          placeholder="Introduce yourself or ask any questions..."
                          rows={3}
                        />
                      </div>

                      <Button
                        className="w-full"
                        onClick={handleBooking}
                        disabled={isBooking || checkoutLoading}
                      >
                        {isBooking || checkoutLoading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Processing...
                          </>
                        ) : paymentMethod === 'credit' ? (
                          <>
                            <Ticket className="mr-2 h-4 w-4" />
                            {isRecurring 
                              ? `Use ${recurrenceWeeks} Credits & Book`
                              : 'Use 1 Credit & Book'
                            }
                          </>
                        ) : (
                          <>
                            <CreditCard className="mr-2 h-4 w-4" />
                            {isRecurring 
                              ? `Pay £${(Number(instructor.hourly_rate) * recurrenceWeeks).toFixed(0)} & Book`
                              : `Pay £${Number(instructor.hourly_rate).toFixed(0)} & Book`
                            }
                          </>
                        )}
                      </Button>

                      <CancellationPolicy />

                      <p className="text-center text-xs text-muted-foreground">
                        {paymentMethod === 'credit' 
                          ? 'Your booking will be confirmed immediately using your pre-purchased credits.'
                          : 'Secure payment powered by Stripe. Your booking will be confirmed after payment.'
                        }
                      </p>
                    </div>
                  </DialogContent>
                </Dialog>

                {!user && (
                  <p className="text-center text-sm text-muted-foreground">
                    <Link to="/auth" className="text-primary hover:underline">
                      Sign in
                    </Link>{' '}
                    to book a lesson
                  </p>
                )}

                <Button variant="outline" className="w-full" asChild>
                  <Link to={user ? '/messages' : '/auth'}>
                    <MessageSquare className="mr-2 h-4 w-4" />
                    Message Instructor
                  </Link>
                </Button>

                {/* Waiting List Dialog */}
                <Dialog open={waitingListDialogOpen} onOpenChange={setWaitingListDialogOpen}>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Join Waiting List</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <p className="text-sm text-muted-foreground">
                        This slot is currently booked. We'll notify you if it becomes available.
                      </p>
                      
                      <div className="rounded-lg bg-muted p-4">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-muted-foreground">Date</p>
                            <p className="font-medium">
                              {waitingListSlot?.date && format(waitingListSlot.date, 'EEEE, MMM d, yyyy')}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Time</p>
                            <p className="font-medium">{waitingListSlot?.time}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Instructor</p>
                            <p className="font-medium">{instructor.profile?.full_name}</p>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="mb-2 block text-sm font-medium">
                          Message (optional)
                        </label>
                        <Textarea
                          value={waitingListMessage}
                          onChange={(e) => setWaitingListMessage(e.target.value)}
                          placeholder="Let the instructor know about your availability preferences..."
                          rows={3}
                        />
                      </div>

                      <Button
                        className="w-full"
                        onClick={handleJoinWaitingList}
                        disabled={isJoiningWaitingList}
                      >
                        <Bell className="mr-2 h-4 w-4" />
                        {isJoiningWaitingList ? 'Joining...' : 'Join Waiting List'}
                      </Button>

                      <p className="text-center text-xs text-muted-foreground">
                        You'll be notified when this slot becomes available.
                      </p>
                    </div>
                  </DialogContent>
                </Dialog>
                  </>
                )}
              </CardContent>
            </Card>

          </div>
        </div>
      </div>
    </Layout>
  );
}
