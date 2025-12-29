import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Calendar, Clock, Search, Star, MessageSquare, X, User, Upload, Camera, CalendarDays, RefreshCw, Repeat, Bell, Trash2, Heart, MapPin, Car, Ticket } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { usePackageCredits } from '@/hooks/usePackageCredits';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { LessonCalendar } from '@/components/calendar/LessonCalendar';
import { RescheduleDialog } from '@/components/booking/RescheduleDialog';
import { CancelBookingDialog } from '@/components/booking/CancelBookingDialog';
import { LearnerCredits } from '@/components/credits/LearnerCredits';
import { EmbeddedMessages } from '@/components/messages/EmbeddedMessages';

interface Booking {
  id: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  total_price: number;
  instructor_id: string;
  recurring_group_id: string | null;
  recurrence_type: string | null;
  instructor: {
    id: string;
    user_id: string;
    profile: {
      full_name: string;
    } | null;
  } | null;
  has_review: boolean;
}

interface WaitingListEntry {
  id: string;
  instructor_id: string;
  preferred_date: string;
  preferred_time: string;
  message: string | null;
  status: string;
  created_at: string;
  instructor_name: string;
}

interface FavouriteInstructor {
  id: string;
  instructor_id: string;
  instructor: {
    id: string;
    hourly_rate: number;
    transmission_type: string;
    areas_covered: string[];
    years_experience: number | null;
    profile: {
      full_name: string;
      avatar_url: string | null;
    } | null;
    average_rating: number | null;
    review_count: number;
  };
}

export default function LearnerDashboard() {
  const { user, userRole, loading } = useAuth();
  const { totalCredits } = usePackageCredits();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>([]);
  const [favourites, setFavourites] = useState<FavouriteInstructor[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  // Profile photo state
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Review state
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [selectedBookingForReview, setSelectedBookingForReview] = useState<Booking | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Reschedule state
  const [rescheduleDialogOpen, setRescheduleDialogOpen] = useState(false);
  const [selectedBookingForReschedule, setSelectedBookingForReschedule] = useState<Booking | null>(null);

  // Cancel state
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [selectedBookingForCancel, setSelectedBookingForCancel] = useState<Booking | null>(null);

  useEffect(() => {
    if (!loading && (!user || userRole !== 'learner')) {
      navigate('/auth');
    }
  }, [user, userRole, loading, navigate]);

  useEffect(() => {
    if (user) {
      fetchBookings();
      fetchProfile();
      fetchWaitingList();
      fetchFavourites();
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
    if (!user) return;

    const channel = supabase
      .channel('learner-bookings')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bookings',
          filter: `learner_id=eq.${user.id}`,
        },
        (payload) => {
          console.log('Booking update received:', payload);
          fetchBookings();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  // Real-time subscription for messages
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('learner-messages')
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

  const fetchProfile = async () => {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('avatar_url')
        .eq('user_id', user!.id)
        .maybeSingle();

      if (data?.avatar_url) {
        setAvatarUrl(data.avatar_url);
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    }
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be less than 5MB');
      return;
    }

    setIsUploadingAvatar(true);

    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `${user.id}/avatar.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('user_id', user.id);

      if (updateError) throw updateError;

      setAvatarUrl(publicUrl);
      toast.success('Profile photo updated!');
    } catch (error) {
      console.error('Error uploading avatar:', error);
      toast.error('Failed to upload photo');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const fetchBookings = async () => {
    try {
      // Fetch bookings without nested profile query (no FK between instructor_profiles and profiles)
      const { data: bookingsData, error: bookingsError } = await supabase
        .from('bookings')
        .select(`
          *,
          instructor:instructor_profiles!bookings_instructor_id_fkey(
            id,
            user_id
          )
        `)
        .eq('learner_id', user!.id)
        .order('booking_date', { ascending: false });

      if (bookingsError) throw bookingsError;

      // Get unique instructor user_ids to fetch their profiles
      const instructorUserIds = [...new Set(
        (bookingsData || [])
          .map(b => Array.isArray(b.instructor) ? b.instructor[0]?.user_id : b.instructor?.user_id)
          .filter(Boolean)
      )];

      // Fetch instructor profiles separately
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', instructorUserIds);

      const profilesMap = new Map(
        (profilesData || []).map(p => [p.user_id, p])
      );

      // Check which bookings have reviews
      const { data: reviews } = await supabase
        .from('reviews')
        .select('booking_id')
        .eq('learner_id', user!.id);

      const reviewedBookingIds = new Set(reviews?.map((r) => r.booking_id) || []);

      const formattedBookings = (bookingsData || []).map((booking) => {
        const instructor = Array.isArray(booking.instructor) 
          ? booking.instructor[0] 
          : booking.instructor;
        
        return {
          ...booking,
          instructor: instructor ? {
            ...instructor,
            profile: profilesMap.get(instructor.user_id) || null,
          } : null,
          has_review: reviewedBookingIds.has(booking.id),
        };
      });

      setBookings(formattedBookings);
    } catch (error) {
      console.error('Error fetching bookings:', error);
      toast.error('Failed to load bookings');
    } finally {
      setLoadingData(false);
    }
  };

  const fetchWaitingList = async () => {
    try {
      const { data: waitingListData, error } = await supabase
        .from('waiting_list')
        .select('*')
        .eq('learner_id', user!.id)
        .eq('status', 'waiting')
        .order('preferred_date', { ascending: true });

      if (error) throw error;

      // Fetch instructor names
      const instructorIds = [...new Set(waitingListData?.map(w => w.instructor_id) || [])];
      const { data: instructorProfiles } = await supabase
        .from('instructor_profiles')
        .select('id, user_id')
        .in('id', instructorIds);

      const userIds = instructorProfiles?.map(i => i.user_id) || [];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', userIds);

      const instructorNameMap = new Map<string, string>();
      instructorProfiles?.forEach(ip => {
        const profile = profiles?.find(p => p.user_id === ip.user_id);
        if (profile) {
          instructorNameMap.set(ip.id, profile.full_name);
        }
      });

      const formattedWaitingList = (waitingListData || []).map(entry => ({
        ...entry,
        instructor_name: instructorNameMap.get(entry.instructor_id) || 'Instructor',
      }));

      setWaitingList(formattedWaitingList);
    } catch (error) {
      console.error('Error fetching waiting list:', error);
    }
  };

  const fetchFavourites = async () => {
    if (!user) return;
    try {
      // Fetch favourites
      const { data: favouritesData, error } = await supabase
        .from('favourites')
        .select('id, instructor_id')
        .eq('learner_id', user.id);

      if (error) throw error;

      if (!favouritesData?.length) {
        setFavourites([]);
        return;
      }

      const instructorIds = favouritesData.map(f => f.instructor_id);
      
      // Fetch instructor profiles
      const { data: instructorProfiles } = await supabase
        .from('instructor_profiles')
        .select('*')
        .in('id', instructorIds);

      // Fetch user profiles for names
      const userIds = (instructorProfiles || []).map(i => i.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name, avatar_url')
        .in('user_id', userIds);

      const profilesMap = new Map(
        (profiles || []).map(p => [p.user_id, p])
      );

      // Fetch reviews for ratings
      const instructorsWithDetails = await Promise.all(
        (instructorProfiles || []).map(async (instructor) => {
          const { data: reviews } = await supabase
            .from('reviews')
            .select('rating')
            .eq('instructor_id', instructor.id);

          const reviewCount = reviews?.length || 0;
          const averageRating = reviewCount > 0
            ? reviews!.reduce((acc, r) => acc + r.rating, 0) / reviewCount
            : null;

          return {
            ...instructor,
            profile: profilesMap.get(instructor.user_id) || null,
            average_rating: averageRating,
            review_count: reviewCount,
          };
        })
      );

      const formattedFavourites = favouritesData.map(fav => ({
        id: fav.id,
        instructor_id: fav.instructor_id,
        instructor: instructorsWithDetails.find(i => i.id === fav.instructor_id) as any,
      })).filter(f => f.instructor);

      setFavourites(formattedFavourites);
    } catch (error) {
      console.error('Error fetching favourites:', error);
    }
  };

  const handleRemoveFavourite = async (favouriteId: string) => {
    try {
      const { error } = await supabase
        .from('favourites')
        .delete()
        .eq('id', favouriteId);

      if (error) throw error;

      toast.success('Removed from favourites');
      fetchFavourites();
    } catch (error) {
      console.error('Error removing favourite:', error);
      toast.error('Failed to remove from favourites');
    }
  };

  const handleRemoveFromWaitingList = async (entryId: string) => {
    try {
      const { error } = await supabase
        .from('waiting_list')
        .delete()
        .eq('id', entryId);

      if (error) throw error;

      toast.success('Removed from waiting list');
      fetchWaitingList();
    } catch (error) {
      console.error('Error removing from waiting list:', error);
      toast.error('Failed to remove from waiting list');
    }
  };

  const openCancelDialog = (booking: Booking) => {
    setSelectedBookingForCancel(booking);
    setCancelDialogOpen(true);
  };

  const handleSubmitReview = async () => {
    if (!selectedBookingForReview || !selectedBookingForReview.instructor) return;

    setIsSubmittingReview(true);

    try {
      const { error } = await supabase.from('reviews').insert({
        booking_id: selectedBookingForReview.id,
        instructor_id: selectedBookingForReview.instructor.id,
        learner_id: user!.id,
        rating: reviewRating,
        comment: reviewComment || null,
      });

      if (error) throw error;

      toast.success('Review submitted successfully!');
      setReviewDialogOpen(false);
      setSelectedBookingForReview(null);
      setReviewRating(5);
      setReviewComment('');
      fetchBookings();
    } catch (error) {
      console.error('Error submitting review:', error);
      toast.error('Failed to submit review');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const upcomingBookings = bookings.filter((b) =>
    ['pending', 'approved'].includes(b.status)
  );
  const pastBookings = bookings.filter((b) =>
    ['completed', 'declined', 'cancelled'].includes(b.status)
  );

  // Count bookings in each recurring group
  const getRecurringCount = (groupId: string | null): number => {
    if (!groupId) return 0;
    return bookings.filter(b => b.recurring_group_id === groupId).length;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return <Badge variant="outline">Pending</Badge>;
      case 'approved':
        return <Badge className="bg-success">Confirmed</Badge>;
      case 'completed':
        return <Badge className="bg-primary">Completed</Badge>;
      case 'declined':
        return <Badge variant="destructive">Declined</Badge>;
      case 'cancelled':
        return <Badge variant="secondary">Cancelled</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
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
          <div className="flex items-center gap-4">
            {/* Profile Photo */}
            <div className="relative">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-muted">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-8 w-8 text-muted-foreground" />
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingAvatar}
                className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md hover:bg-primary/90 disabled:opacity-50"
              >
                {isUploadingAvatar ? (
                  <div className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <div>
              <h1 className="text-3xl font-bold">My Lessons</h1>
              <p className="text-muted-foreground">Manage your driving lessons</p>
            </div>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" asChild>
              <Link to="/messages">
                <MessageSquare className="mr-2 h-4 w-4" />
                Messages
              </Link>
            </Button>
            <Button asChild>
              <Link to="/instructors">
                <Search className="mr-2 h-4 w-4" />
                Find Instructor
              </Link>
            </Button>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Calendar className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Upcoming</p>
                  <p className="text-2xl font-bold">{upcomingBookings.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-success/10 text-success">
                  <Clock className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Completed</p>
                  <p className="text-2xl font-bold">
                    {bookings.filter((b) => b.status === 'completed').length}
                  </p>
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
                  <p className="text-sm text-muted-foreground">Reviews Given</p>
                  <p className="text-2xl font-bold">
                    {bookings.filter((b) => b.has_review).length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-warning/10 text-warning">
                  <Ticket className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Credits</p>
                  <p className="text-2xl font-bold">{totalCredits}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bookings Tabs */}
        <Tabs defaultValue="calendar">
          <TabsList className="w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="calendar" className="px-4">
              <CalendarDays className="mr-2 h-4 w-4" />
              Calendar
            </TabsTrigger>
            <TabsTrigger value="upcoming" className="px-4">
              Upcoming
              {upcomingBookings.length > 0 && (
                <Badge className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs">
                  {upcomingBookings.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="past" className="px-4">Past Lessons</TabsTrigger>
            <TabsTrigger value="credits" className="px-4">
              <Ticket className="mr-2 h-4 w-4" />
              Credits
              {totalCredits > 0 && (
                <Badge className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs">
                  {totalCredits}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="favourites" className="px-4">
              <Heart className="mr-2 h-4 w-4" />
              Favourites
              {favourites.length > 0 && (
                <Badge className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs">
                  {favourites.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="waiting-list" className="px-4">
              <Bell className="mr-2 h-4 w-4" />
              Waiting List
              {waitingList.length > 0 && (
                <Badge className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs">
                  {waitingList.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="messages" className="px-4">
              <MessageSquare className="mr-2 h-4 w-4" />
              Messages
              {unreadCount > 0 && (
                <Badge className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs">
                  {unreadCount}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="calendar" className="mt-6">
            <LessonCalendar bookings={bookings} viewType="learner" />
          </TabsContent>

          <TabsContent value="upcoming" className="mt-6">
            {upcomingBookings.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <p className="mb-4 text-muted-foreground">No upcoming lessons</p>
                  <Button asChild>
                    <Link to="/instructors">Find an Instructor</Link>
                  </Button>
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
                              {booking.instructor?.profile?.full_name || 'Instructor'}
                            </h3>
                            {getStatusBadge(booking.status)}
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
                        <div className="flex items-center gap-4">
                          <p className="font-semibold text-primary">
                            £{Number(booking.total_price).toFixed(0)}
                          </p>
                          <div className="flex gap-2">
                            <Button variant="outline" size="sm" asChild>
                              <Link to={`/messages?recipient=${booking.instructor?.user_id}`}>Message</Link>
                            </Button>
                            {['pending', 'approved'].includes(booking.status) && (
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
                            )}
                            {booking.status === 'pending' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openCancelDialog(booking)}
                              >
                                <X className="mr-1 h-4 w-4" />
                                Cancel
                              </Button>
                            )}
                          </div>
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
                  <p className="text-muted-foreground">No past lessons yet</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {pastBookings.map((booking) => (
                  <Card key={booking.id}>
                    <CardContent className="p-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex-1">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">
                              {booking.instructor?.profile?.full_name || 'Instructor'}
                            </h3>
                            {getStatusBadge(booking.status)}
                            {booking.recurring_group_id && (
                              <Badge variant="secondary" className="gap-1">
                                <Repeat className="h-3 w-3" />
                                {getRecurringCount(booking.recurring_group_id)}x {booking.recurrence_type}
                              </Badge>
                            )}
                            {booking.has_review && (
                              <Badge variant="outline" className="gap-1">
                                <Star className="h-3 w-3 fill-warning text-warning" />
                                Reviewed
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
                        <div className="flex items-center gap-4">
                          <p className="font-semibold text-primary">
                            £{Number(booking.total_price).toFixed(0)}
                          </p>
                          {booking.status === 'completed' && !booking.has_review && (
                            <Dialog
                              open={reviewDialogOpen && selectedBookingForReview?.id === booking.id}
                              onOpenChange={(open) => {
                                setReviewDialogOpen(open);
                                if (open) setSelectedBookingForReview(booking);
                              }}
                            >
                              <DialogTrigger asChild>
                                <Button size="sm">
                                  <Star className="mr-1 h-4 w-4" />
                                  Leave Review
                                </Button>
                              </DialogTrigger>
                              <DialogContent>
                                <DialogHeader>
                                  <DialogTitle>Review Your Lesson</DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4">
                                  <div>
                                    <p className="mb-2 text-sm font-medium">Rating</p>
                                    <div className="flex gap-1">
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                          key={star}
                                          onClick={() => setReviewRating(star)}
                                          className="p-1"
                                        >
                                          <Star
                                            className={cn(
                                              'h-8 w-8 transition-colors',
                                              star <= reviewRating
                                                ? 'fill-warning text-warning'
                                                : 'text-muted-foreground/30'
                                            )}
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  <div>
                                    <label className="mb-2 block text-sm font-medium">
                                      Comment (optional)
                                    </label>
                                    <Textarea
                                      value={reviewComment}
                                      onChange={(e) => setReviewComment(e.target.value)}
                                      placeholder="Share your experience with this instructor..."
                                      rows={4}
                                      maxLength={500}
                                    />
                                  </div>

                                  <Button
                                    className="w-full"
                                    onClick={handleSubmitReview}
                                    disabled={isSubmittingReview}
                                  >
                                    {isSubmittingReview ? 'Submitting...' : 'Submit Review'}
                                  </Button>
                                </div>
                              </DialogContent>
                            </Dialog>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="credits" className="mt-6">
            <LearnerCredits />
          </TabsContent>

          <TabsContent value="favourites" className="mt-6">
            {favourites.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Heart className="mx-auto mb-4 h-12 w-12 text-muted-foreground/30" />
                  <p className="mb-2 text-muted-foreground">No favourite instructors yet</p>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Save instructors you like to easily find them later
                  </p>
                  <Button asChild>
                    <Link to="/instructors">Find Instructors</Link>
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {favourites.map((favourite) => (
                  <Card key={favourite.id} className="relative">
                    <button
                      onClick={() => handleRemoveFavourite(favourite.id)}
                      className="absolute right-3 top-3 z-10 p-1.5 rounded-full bg-background/80 hover:bg-destructive/10 transition-colors"
                    >
                      <Heart className="h-5 w-5 fill-destructive text-destructive" />
                    </button>
                    <Link to={`/instructor/${favourite.instructor_id}`}>
                      <CardContent className="p-6">
                        <div className="mb-4 flex items-start gap-4">
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                            {favourite.instructor.profile?.avatar_url ? (
                              <img
                                src={favourite.instructor.profile.avatar_url}
                                alt={favourite.instructor.profile.full_name}
                                className="h-full w-full rounded-full object-cover"
                              />
                            ) : (
                              <span className="text-xl font-bold">
                                {favourite.instructor.profile?.full_name?.charAt(0) || 'I'}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate font-heading font-semibold">
                              {favourite.instructor.profile?.full_name || 'Instructor'}
                            </h3>
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Star className="h-4 w-4 fill-warning text-warning" />
                              <span>
                                {favourite.instructor.average_rating
                                  ? favourite.instructor.average_rating.toFixed(1)
                                  : 'New'}
                              </span>
                              <span>({favourite.instructor.review_count} reviews)</span>
                            </div>
                          </div>
                        </div>

                        <div className="mb-4 flex flex-wrap gap-2">
                          <Badge variant="secondary" className="capitalize">
                            <Car className="mr-1 h-3 w-3" />
                            {favourite.instructor.transmission_type}
                          </Badge>
                          {favourite.instructor.years_experience && favourite.instructor.years_experience > 0 && (
                            <Badge variant="outline">
                              {favourite.instructor.years_experience} yrs exp
                            </Badge>
                          )}
                        </div>

                        {favourite.instructor.areas_covered.length > 0 && (
                          <div className="mb-4 flex items-start gap-1 text-sm text-muted-foreground">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                            <span className="line-clamp-1">
                              {favourite.instructor.areas_covered.slice(0, 3).join(', ')}
                              {favourite.instructor.areas_covered.length > 3 && '...'}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-between border-t border-border pt-4">
                          <div className="font-heading text-lg font-bold text-primary">
                            £{Number(favourite.instructor.hourly_rate).toFixed(0)}/hr
                          </div>
                          <Button size="sm">View Profile</Button>
                        </div>
                      </CardContent>
                    </Link>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="waiting-list" className="mt-6">
            {waitingList.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Bell className="mx-auto mb-4 h-12 w-12 text-muted-foreground/30" />
                  <p className="mb-2 text-muted-foreground">No waiting list entries</p>
                  <p className="text-sm text-muted-foreground">
                    When a slot you want is fully booked, you can join the waiting list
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
                            <h3 className="font-semibold">{entry.instructor_name}</h3>
                            <Badge variant="outline" className="gap-1">
                              <Bell className="h-3 w-3" />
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
                            <p className="mt-2 text-sm text-muted-foreground">
                              "{entry.message}"
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" asChild>
                            <Link to={`/instructors/${entry.instructor_id}`}>
                              View Instructor
                            </Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRemoveFromWaitingList(entry.id)}
                          >
                            <Trash2 className="mr-1 h-4 w-4" />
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
        </Tabs>

        {/* Reschedule Dialog */}
        {selectedBookingForReschedule && (
          <RescheduleDialog
            open={rescheduleDialogOpen}
            onOpenChange={(open) => {
              setRescheduleDialogOpen(open);
              if (!open) setSelectedBookingForReschedule(null);
            }}
            bookingId={selectedBookingForReschedule.id}
            instructorId={selectedBookingForReschedule.instructor_id}
            instructorName={selectedBookingForReschedule.instructor?.profile?.full_name || 'Instructor'}
            onReschedule={fetchBookings}
          />
        )}

        {/* Cancel Dialog */}
        {selectedBookingForCancel && (
          <CancelBookingDialog
            open={cancelDialogOpen}
            onOpenChange={(open) => {
              setCancelDialogOpen(open);
              if (!open) setSelectedBookingForCancel(null);
            }}
            bookingId={selectedBookingForCancel.id}
            recurringGroupId={selectedBookingForCancel.recurring_group_id}
            onCancel={fetchBookings}
          />
        )}
      </div>
    </Layout>
  );
}
