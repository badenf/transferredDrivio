import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle, Calendar, Clock, MapPin, User, Package } from "lucide-react";
import { format } from "date-fns";

interface BookingDetails {
  id: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  total_price: number;
  status: string;
  instructor: {
    full_name: string;
    areas_covered: string[];
  };
}

interface PackageDetails {
  packageName: string;
  lessonCount: number;
  instructorName: string;
}

const PaymentSuccess = () => {
  const [searchParams] = useSearchParams();
  const [bookings, setBookings] = useState<BookingDetails[]>([]);
  const [packageDetails, setPackageDetails] = useState<PackageDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDetails = async () => {
      const bookingIds = searchParams.get("booking_ids")?.split(",") || [];
      const packageId = searchParams.get("package");
      const instructorId = searchParams.get("instructor");

      // Handle package purchase
      if (packageId && instructorId) {
        const { data: pkg } = await supabase
          .from("lesson_packages")
          .select("name, lesson_count")
          .eq("id", packageId)
          .single();

        const { data: instructorProfile } = await supabase
          .from("instructor_profiles")
          .select("user_id")
          .eq("id", instructorId)
          .single();

        let instructorName = "Instructor";
        if (instructorProfile) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("full_name")
            .eq("user_id", instructorProfile.user_id)
            .single();
          instructorName = profile?.full_name || "Instructor";
        }

        if (pkg) {
          setPackageDetails({
            packageName: pkg.name,
            lessonCount: pkg.lesson_count,
            instructorName,
          });
        }

        setLoading(false);
        return;
      }

      // Handle booking purchase
      if (bookingIds.length === 0) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("bookings")
        .select(`
          id,
          booking_date,
          start_time,
          end_time,
          total_price,
          status,
          instructor_id
        `)
        .in("id", bookingIds);

      if (error || !data) {
        console.error("Error fetching bookings:", error);
        setLoading(false);
        return;
      }

      const instructorIds = [...new Set(data.map(b => b.instructor_id))];
      const { data: instructorProfiles } = await supabase
        .from("instructor_profiles")
        .select("id, user_id, areas_covered")
        .in("id", instructorIds);

      const userIds = instructorProfiles?.map(p => p.user_id) || [];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, full_name")
        .in("user_id", userIds);

      const bookingsWithInstructor = data.map(booking => {
        const instructorProfile = instructorProfiles?.find(p => p.id === booking.instructor_id);
        const profile = profiles?.find(p => p.user_id === instructorProfile?.user_id);
        return {
          ...booking,
          instructor: {
            full_name: profile?.full_name || "Instructor",
            areas_covered: instructorProfile?.areas_covered || [],
          },
        };
      });

      setBookings(bookingsWithInstructor);
      setLoading(false);
    };

    fetchDetails();
  }, [searchParams]);

  const totalAmount = bookings.reduce((sum, b) => sum + Number(b.total_price), 0);

  return (
    <Layout>
      <div className="container mx-auto px-4 py-12 max-w-2xl">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 mb-4">
            <CheckCircle className="h-8 w-8 text-green-600" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Payment Successful!</h1>
          <p className="text-muted-foreground">
            {packageDetails
              ? "Your lesson package has been purchased successfully!"
              : "Your booking has been confirmed. You'll receive a confirmation email shortly."}
          </p>
        </div>

        {loading ? (
          <Card>
            <CardContent className="p-6">
              <div className="animate-pulse space-y-4">
                <div className="h-4 bg-muted rounded w-3/4"></div>
                <div className="h-4 bg-muted rounded w-1/2"></div>
              </div>
            </CardContent>
          </Card>
        ) : packageDetails ? (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Package className="h-5 w-5" />
                  Package Details
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-3 p-4 rounded-lg bg-muted/50 border">
                  <div className="flex items-center gap-2 text-foreground">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{packageDetails.packageName}</span>
                  </div>
                  <div className="flex items-center gap-2 text-foreground">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span>{packageDetails.instructorName}</span>
                  </div>
                  <div className="flex items-center gap-2 text-foreground">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span>{packageDetails.lessonCount} lessons available</span>
                  </div>
                </div>
                <p className="mt-4 text-sm text-muted-foreground text-center">
                  Book your lessons from the instructor's profile. Your package credits will be applied automatically.
                </p>
              </CardContent>
            </Card>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button asChild className="flex-1">
                <Link to="/learner/dashboard">View My Dashboard</Link>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <Link to="/instructors">Book a Lesson</Link>
              </Button>
            </div>
          </div>
        ) : bookings.length > 0 ? (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Booking Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {bookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="flex flex-col gap-3 p-4 rounded-lg bg-muted/50 border"
                  >
                    <div className="flex items-center gap-2 text-foreground">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{booking.instructor.full_name}</span>
                    </div>
                    <div className="flex items-center gap-2 text-foreground">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <span>{format(new Date(booking.booking_date), "EEEE, MMMM d, yyyy")}</span>
                    </div>
                    <div className="flex items-center gap-2 text-foreground">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <span>
                        {booking.start_time.slice(0, 5)} - {booking.end_time.slice(0, 5)}
                      </span>
                    </div>
                    {booking.instructor.areas_covered.length > 0 && (
                      <div className="flex items-center gap-2 text-foreground">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        <span>{booking.instructor.areas_covered[0]}</span>
                      </div>
                    )}
                    <div className="text-right font-semibold text-primary">
                      £{Number(booking.total_price).toFixed(2)}
                    </div>
                  </div>
                ))}

                {bookings.length > 1 && (
                  <div className="flex justify-between items-center pt-4 border-t">
                    <span className="font-semibold">Total Paid</span>
                    <span className="text-xl font-bold text-primary">
                      £{totalAmount.toFixed(2)}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button asChild className="flex-1">
                <Link to="/learner/dashboard">View My Bookings</Link>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <Link to="/instructors">Book Another Lesson</Link>
              </Button>
            </div>
          </div>
        ) : (
          <Card>
            <CardContent className="p-6 text-center">
              <p className="text-muted-foreground mb-4">
                Your payment was successful. Check your dashboard for details.
              </p>
              <Button asChild>
                <Link to="/learner/dashboard">Go to Dashboard</Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
};

export default PaymentSuccess;
