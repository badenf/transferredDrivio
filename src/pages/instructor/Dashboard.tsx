import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Calendar, Clock, Users, Star, Settings, MessageSquare, Check, X, CalendarDays, RefreshCw, Repeat, Bell, DollarSign, CreditCard, Pencil } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { syncCalendarEvent } from '@/hooks/useCalendarSync';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { LessonCalendar } from '@/components/calendar/LessonCalendar';
import { RescheduleDialog } from '@/components/booking/RescheduleDialog';
import { CancelBookingDialog } from '@/components/booking/CancelBookingDialog';
import { EditBookingDialog } from '@/components/booking/EditBookingDialog';
import { StripeConnectCard } from '@/components/payments/StripeConnectCard';
import { EarningsOverview } from '@/components/payments/EarningsOverview';
import { InstructorCreditsCard } from '@/components/credits/InstructorCreditsCard';
import { usePlatformSettings } from '@/hooks/usePlatformSettings';
import { EmbeddedMessages } from '@/components/messages/EmbeddedMessages';

interface Booking {
  id: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  total_price: number;
  learner_message: string | null;
  instructor_id: string;
  learner_id: string;
  recurring_group_id: string | null;
  recurrence_type: string | null;
  paid_at: string | null;
  learner: {
    full_name: string;
    email: string;
  } | null;
}

interface WaitingListEntry {
  id: string;
  preferred_date: string;
  preferred_time: string;
  message: string | null;
  status: string;
  created_at: string;
  learner: {
    full_name: string;
    email: string;
  } | null;
}

interface DashboardStats {
  totalBookings: number;
  pendingBookings: number;
  completedLessons: number;
  averageRating: number | null;
  totalEarnings: number;
}

export default function InstructorDashboard() {
  const { user, userRole, loading } = useAuth();
  const navigate = useNavigate();
  const { settings: platformSettings } = usePlatformSettings();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    totalBookings: 0,
    pendingBookings: 0,
    completedLessons: 0,
    averageRating: null,
    totalEarnings: 0,
  });
  const [instructorProfileId, setInstructorProfileId] = useState<string | null>(null);
  const [instructorProfile, setInstructorProfile] = useState<{
    stripe_connect_onboarded: boolean;
    completed_lessons_count: number;
  } | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Reschedule state
  const [rescheduleDialogOpen, setRescheduleDialogOpen] = useState(false);
  const [selectedBookingForReschedule, setSelectedBookingForReschedule] = useState<Booking | null>(null);

  // Cancel/Decline state
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [selectedBookingForCancel, setSelectedBookingForCancel] = useState<Booking | null>(null);

  // Edit past booking state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedBookingForEdit, setSelectedBookingForEdit] = useState<Booking | null>(null);

  useEffect(() => {
    if (!loading && (!user || userRole !== 'instructor')) {
      navigate('/auth');
    }
  }, [user, userRole, loading, navigate]);

  useEffect(() => {
    if (user) {
      fetchDashboardData();
      fetchUnreadMessages();
    }
  }, [user]);

  const fetchUnreadMessages = async () => {
    try {
      const { count } = await supabase
        .from('messages')
        .select('*', { count: 'exact', head: true })
        .eq('receiver_id', user!.id)
        .eq('is_read', false);
      
      setUnreadCount(count || 0);
    } catch (error) {
      console.error('Error fetching unread messages:', error);
    }
  };

  // Real-time subscription for bookings
  useEffect(() => {
    if (!instructorProfileId) return;

    const channel = supabase
      .channel('instructor-bookings')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bookings',
          filter: `instructor_id=eq.${instructorProfileId}`,
        },
        (payload) => {
          console.log('Booking update received:', payload);
          fetchDashboardData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [instructorProfileId]);

  // Real-time subscription for messages
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('instructor-messages')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `receiver_id=eq.${user.id}`,
        },
        () => {
          fetchUnreadMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const fetchDashboardData = async () => {
    try {
      // Get instructor profile with payment fields
      const { data: profile, error: profileError } = await supabase
        .from('instructor_profiles')
        .select('id, stripe_connect_onboarded, completed_lessons_count')
        .eq('user_id', user!.id)
        .single();

      if (profileError) throw profileError;
      setInstructorProfileId(profile.id);
      setInstructorProfile({
        stripe_connect_onboarded: profile.stripe_connect_onboarded || false,
        completed_lessons_count: profile.completed_lessons_count || 0,
      });

      // Fetch bookings
      const { data: bookingsData, error: bookingsError } = await supabase
        .from('bookings')
        .select('*')
        .eq('instructor_id', profile.id)
        .order('booking_date', { ascending: true });

      if (bookingsError) throw bookingsError;

      // Fetch learner profiles separately
      const learnerIds = [...new Set((bookingsData || []).map(b => b.learner_id))];
      const { data: learnerProfiles } = await supabase
        .from('profiles')
        .select('user_id, full_name, email')
        .in('user_id', learnerIds);

      const learnerMap = new Map(
        (learnerProfiles || []).map(p => [p.user_id, { full_name: p.full_name, email: p.email }])
      );

      const formattedBookings = (bookingsData || []).map(booking => ({
        ...booking,
        learner: learnerMap.get(booking.learner_id) || null,
      }));

      setBookings(formattedBookings);

      // Calculate stats
      const pendingCount = formattedBookings.filter(b => b.status === 'pending').length;
      const completedCount = formattedBookings.filter(b => b.status === 'completed').length;
      const totalEarnings = formattedBookings
        .filter(b => b.status === 'completed')
        .reduce((acc, b) => acc + Number(b.total_price), 0);

      // Fetch reviews for average rating
      const { data: reviews } = await supabase
        .from('reviews')
        .select('rating')
        .eq('instructor_id', profile.id);

      const avgRating = reviews && reviews.length > 0
        ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length
        : null;

      setStats({
        totalBookings: formattedBookings.length,
        pendingBookings: pendingCount,
        completedLessons: completedCount,
        averageRating: avgRating,
        totalEarnings,
      });

      // Fetch waiting list
      const { data: waitingListData } = await supabase
        .from('waiting_list')
        .select('*')
        .eq('instructor_id', profile.id)
        .eq('status', 'waiting')
        .order('created_at', { ascending: true });

      // Fetch learner profiles for waiting list
      if (waitingListData && waitingListData.length > 0) {
        const learnerIds = waitingListData.map(w => w.learner_id);
        const { data: learnerProfiles } = await supabase
          .from('profiles')
          .select('user_id, full_name, email')
          .in('user_id', learnerIds);

        const learnerMap = new Map(
          (learnerProfiles || []).map(p => [p.user_id, { full_name: p.full_name, email: p.email }])
        );

        const formattedWaitingList = waitingListData.map(entry => ({
          ...entry,
          learner: learnerMap.get(entry.learner_id) || null,
        }));

        setWaitingList(formattedWaitingList);
      } else {
        setWaitingList([]);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoadingData(false);
    }
  };

  const handleBookingAction = async (bookingId: string, action: 'approved' | 'declined') => {
    try {
      const { error } = await supabase
        .from('bookings')
        .update({ status: action })
        .eq('id', bookingId);

      if (error) throw error;

      // Sync to Google Calendar
      if (action === 'approved') {
        syncCalendarEvent({ bookingId, action: 'create' });
      } else if (action === 'declined') {
        syncCalendarEvent({ bookingId, action: 'delete' });
      }

      toast.success(`Booking ${action}!`);
      fetchDashboardData();
    } catch (error) {
      console.error('Error updating booking:', error);
      toast.error('Failed to update booking');
    }
  };

  const handleMarkComplete = async (bookingId: string) => {
    try {
      // Call the edge function to process lesson completion
      // This updates booking status, transaction status, and instructor stats
      const { data, error } = await supabase.functions.invoke('process-lesson-completion', {
        body: { bookingId },
      });

      if (error) throw error;

      if (data?.error) {
        throw new Error(data.error);
      }

      toast.success('Lesson marked as complete!');
      fetchDashboardData();
    } catch (error) {
      console.error('Error completing booking:', error);
      toast.error('Failed to complete booking');
    }
  };

  const handleRemoveFromWaitingList = async (entryId: string) => {
    try {
      const { error } = await supabase
        .from('waiting_list')
        .update({ status: 'expired' })
        .eq('id', entryId);

      if (error) throw error;

      toast.success('Removed from waiting list');
      fetchDashboardData();
    } catch (error) {
      console.error('Error removing from waiting list:', error);
      toast.error('Failed to remove from waiting list');
    }
  };

  const pendingBookings = bookings.filter(b => b.status === 'pending');
  const upcomingBookings = bookings.filter(b => b.status === 'approved');
  const pastBookings = bookings.filter(b => ['completed', 'declined', 'cancelled'].includes(b.status));

  // Count bookings in each recurring group
  const getRecurringCount = (groupId: string | null): number => {
    if (!groupId) return 0;
    return bookings.filter(b => b.recurring_group_id === groupId).length;
  };

  if (loading || loadingData) {
    return (
      <Layout showFooter={false}>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout showFooter={false}>
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold">Instructor Dashboard</h1>
            <p className="text-muted-foreground">Manage your lessons and availability</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" asChild>
              <Link to="/instructor/availability">
                <Calendar className="mr-2 h-4 w-4" />
                Set Availability
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/messages">
                <MessageSquare className="mr-2 h-4 w-4" />
                Messages
              </Link>
            </Button>
            <Button asChild>
              <Link to="/instructor/profile">
                <Settings className="mr-2 h-4 w-4" />
                Edit Profile
              </Link>
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Users className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Bookings</p>
                  <p className="text-2xl font-bold">{stats.totalBookings}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-warning/10 text-warning">
                  <Clock className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Pending</p>
                  <p className="text-2xl font-bold">{stats.pendingBookings}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-success/10 text-success">
                  <Check className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Completed</p>
                  <p className="text-2xl font-bold">{stats.completedLessons}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <Star className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Rating</p>
                  <p className="text-2xl font-bold">
                    {stats.averageRating ? stats.averageRating.toFixed(1) : 'N/A'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {instructorProfileId && (
            <InstructorCreditsCard instructorId={instructorProfileId} />
          )}
        </div>

        {/* Bookings Tabs */}
        <Tabs defaultValue="calendar">
          <TabsList className="w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="calendar" className="px-4">
              <CalendarDays className="mr-2 h-4 w-4" />
              Calendar
            </TabsTrigger>
            <TabsTrigger value="pending" className="px-4">
              Pending
              {pendingBookings.length > 0 && (
                <Badge className="ml-2 h-5 w-5 rounded-full p-0 text-xs">
                  {pendingBookings.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="upcoming" className="px-4">Upcoming</TabsTrigger>
            <TabsTrigger value="waiting" className="px-4">
              <Bell className="mr-2 h-4 w-4" />
              Waiting List
              {waitingList.length > 0 && (
                <Badge className="ml-2 h-5 w-5 rounded-full p-0 text-xs" variant="secondary">
                  {waitingList.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="messages" className="px-4">
              <MessageSquare className="mr-2 h-4 w-4" />
              Messages
              {unreadCount > 0 && (
                <Badge className="ml-2 h-5 w-5 rounded-full p-0 text-xs">
                  {unreadCount}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="earnings" className="px-4">
              <DollarSign className="mr-2 h-4 w-4" />
              Earnings
            </TabsTrigger>
            <TabsTrigger value="past" className="px-4">Past</TabsTrigger>
          </TabsList>

          <TabsContent value="calendar" className="mt-6">
            <LessonCalendar bookings={bookings} viewType="instructor" />
          </TabsContent>

          <TabsContent value="pending" className="mt-6">
            {pendingBookings.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <p className="text-muted-foreground">No pending booking requests</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {pendingBookings.map((booking) => (
                  <Card key={booking.id}>
                    <CardContent className="p-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex-1">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">
                              {booking.learner?.full_name || 'Learner'}
                            </h3>
                            <Badge variant="outline">Pending</Badge>
                            {booking.paid_at ? (
                              <Badge variant="outline" className="gap-1 border-green-500 text-green-600">
                                <CreditCard className="h-3 w-3" />
                                Paid
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="gap-1 border-orange-500 text-orange-600">
                                <CreditCard className="h-3 w-3" />
                                Unpaid
                              </Badge>
                            )}
                            {booking.recurring_group_id && (
                              <Badge variant="secondary" className="gap-1">
                                <Repeat className="h-3 w-3" />
                                {getRecurringCount(booking.recurring_group_id)}x {booking.recurrence_type}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" />
                              {format(new Date(booking.booking_date), 'EEE, MMM d, yyyy')}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-4 w-4" />
                              {booking.start_time.slice(0, 5)} - {booking.end_time.slice(0, 5)}
                            </span>
                          </div>
                          {booking.learner_message && (
                            <p className="mt-2 text-sm italic text-muted-foreground">
                              "{booking.learner_message}"
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedBookingForCancel(booking);
                              setCancelDialogOpen(true);
                            }}
                          >
                            <X className="mr-1 h-4 w-4" />
                            Decline
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleBookingAction(booking.id, 'approved')}
                          >
                            <Check className="mr-1 h-4 w-4" />
                            Approve
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="upcoming" className="mt-6">
            {upcomingBookings.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <p className="text-muted-foreground">No upcoming lessons</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {upcomingBookings.map((booking) => (
                  <Card key={booking.id}>
                    <CardContent className="p-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex-1">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">
                              {booking.learner?.full_name || 'Learner'}
                            </h3>
                            <Badge className="bg-success">Confirmed</Badge>
                            {booking.paid_at ? (
                              <Badge variant="outline" className="gap-1 border-green-500 text-green-600">
                                <CreditCard className="h-3 w-3" />
                                Paid
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="gap-1 border-orange-500 text-orange-600">
                                <CreditCard className="h-3 w-3" />
                                Unpaid
                              </Badge>
                            )}
                            {booking.recurring_group_id && (
                              <Badge variant="secondary" className="gap-1">
                                <Repeat className="h-3 w-3" />
                                {getRecurringCount(booking.recurring_group_id)}x {booking.recurrence_type}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" />
                              {format(new Date(booking.booking_date), 'EEE, MMM d, yyyy')}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-4 w-4" />
                              {booking.start_time.slice(0, 5)} - {booking.end_time.slice(0, 5)}
                            </span>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" asChild>
                            <Link to={`/messages?recipient=${booking.learner_id}`}>Message</Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedBookingForReschedule(booking);
                              setRescheduleDialogOpen(true);
                            }}
                          >
                            <RefreshCw className="mr-1 h-4 w-4" />
                            Reschedule
                          </Button>
                          <Button size="sm" onClick={() => handleMarkComplete(booking.id)}>
                            Mark Complete
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="past" className="mt-6">
            {pastBookings.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <p className="text-muted-foreground">No past lessons</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {pastBookings.map((booking) => (
                  <Card key={booking.id}>
                    <CardContent className="p-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex-1">
                          <div className="mb-2 flex items-center gap-2">
                            <h3 className="font-semibold">
                              {booking.learner?.full_name || 'Learner'}
                            </h3>
                            <Badge
                              variant={booking.status === 'completed' ? 'default' : 'secondary'}
                              className={booking.status === 'completed' ? 'bg-success' : ''}
                            >
                              {booking.status}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" />
                              {format(new Date(booking.booking_date), 'EEE, MMM d, yyyy')}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-4 w-4" />
                              {booking.start_time.slice(0, 5)} - {booking.end_time.slice(0, 5)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <p className="font-semibold text-primary">
                            £{Number(booking.total_price).toFixed(0)}
                          </p>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedBookingForEdit(booking);
                              setEditDialogOpen(true);
                            }}
                          >
                            <Pencil className="mr-1 h-4 w-4" />
                            Edit
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="waiting" className="mt-6">
            {waitingList.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Bell className="mx-auto mb-4 h-12 w-12 text-muted-foreground/50" />
                  <p className="text-muted-foreground">No one on the waiting list</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Learners can join your waiting list when your slots are fully booked
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {waitingList.map((entry) => (
                  <Card key={entry.id}>
                    <CardContent className="p-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex-1">
                          <div className="mb-2 flex items-center gap-2">
                            <h3 className="font-semibold">
                              {entry.learner?.full_name || 'Learner'}
                            </h3>
                            <Badge variant="outline">
                              <Bell className="mr-1 h-3 w-3" />
                              Waiting
                            </Badge>
                          </div>
                          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" />
                              {format(new Date(entry.preferred_date), 'EEE, MMM d, yyyy')}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-4 w-4" />
                              {entry.preferred_time.slice(0, 5)}
                            </span>
                          </div>
                          {entry.message && (
                            <p className="mt-2 text-sm italic text-muted-foreground">
                              "{entry.message}"
                            </p>
                          )}
                          <p className="mt-1 text-xs text-muted-foreground">
                            Joined {format(new Date(entry.created_at), 'MMM d, yyyy')}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" asChild>
                            <Link to="/messages">Contact</Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRemoveFromWaitingList(entry.id)}
                          >
                            <X className="mr-1 h-4 w-4" />
                            Remove
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="messages" className="mt-6">
            <EmbeddedMessages />
          </TabsContent>

          <TabsContent value="earnings" className="mt-6">
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-1">
                <StripeConnectCard
                  isOnboarded={instructorProfile?.stripe_connect_onboarded || false}
                  completedLessons={instructorProfile?.completed_lessons_count || 0}
                  freeThreshold={platformSettings.freeThreshold}
                  onRefresh={fetchDashboardData}
                />
              </div>
              <div className="lg:col-span-2">
                {instructorProfileId && (
                  <EarningsOverview instructorId={instructorProfileId} />
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* Reschedule Dialog */}
        {selectedBookingForReschedule && instructorProfileId && (
          <RescheduleDialog
            open={rescheduleDialogOpen}
            onOpenChange={(open) => {
              setRescheduleDialogOpen(open);
              if (!open) setSelectedBookingForReschedule(null);
            }}
            bookingId={selectedBookingForReschedule.id}
            instructorId={instructorProfileId}
            instructorName="your schedule"
            onReschedule={fetchDashboardData}
          />
        )}

        {/* Cancel/Decline Dialog */}
        {selectedBookingForCancel && (
          <CancelBookingDialog
            open={cancelDialogOpen}
            onOpenChange={(open) => {
              setCancelDialogOpen(open);
              if (!open) setSelectedBookingForCancel(null);
            }}
            bookingId={selectedBookingForCancel.id}
            recurringGroupId={selectedBookingForCancel.recurring_group_id}
            onCancel={fetchDashboardData}
          />
        )}

        {/* Edit Past Booking Dialog */}
        {selectedBookingForEdit && (
          <EditBookingDialog
            open={editDialogOpen}
            onOpenChange={(open) => {
              setEditDialogOpen(open);
              if (!open) setSelectedBookingForEdit(null);
            }}
            bookingId={selectedBookingForEdit.id}
            currentStatus={selectedBookingForEdit.status}
            onUpdate={fetchDashboardData}
          />
        )}
      </div>
    </Layout>
  );
}
