import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Search, Calendar, CreditCard, Star, Shield, Clock, Car, Users } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export default function Index() {
  const { user, userRole, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      if (userRole === 'instructor') {
        navigate('/instructor/dashboard');
      } else if (userRole === 'learner') {
        navigate('/learner/dashboard');
      }
    }
  }, [user, userRole, loading, navigate]);
  const features = [
    {
      icon: Search,
      title: 'Find Your Instructor',
      description: 'Search by location, transmission type, and availability to find the perfect match.',
    },
    {
      icon: Calendar,
      title: 'Easy Booking',
      description: 'View real-time availability and book lessons that fit your schedule.',
    },
    {
      icon: CreditCard,
      title: 'Secure Payments',
      description: 'Pay online with confidence through our secure payment system.',
    },
    {
      icon: Star,
      title: 'Verified Reviews',
      description: 'Read honest reviews from real learners to make informed decisions.',
    },
  ];

  const stats = [
    { value: '500+', label: 'Verified Instructors' },
    { value: '10,000+', label: 'Lessons Booked' },
    { value: '4.8', label: 'Average Rating' },
    { value: '95%', label: 'Pass Rate' },
  ];

  const benefits = [
    {
      icon: Shield,
      title: 'Verified Instructors',
      description: 'All instructors are verified and certified driving professionals.',
    },
    {
      icon: Clock,
      title: 'Flexible Scheduling',
      description: 'Book lessons when it suits you, including evenings and weekends.',
    },
    {
      icon: Users,
      title: 'Direct Communication',
      description: 'Message your instructor directly through our platform.',
    },
  ];

  return (
    <Layout>
      {/* Hero Section */}
      <section className="gradient-hero relative overflow-hidden pb-20 pt-16 lg:pb-32 lg:pt-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="animate-fade-in mb-6 text-4xl font-bold tracking-tight text-foreground md:text-5xl lg:text-6xl">
              Start Your Driving Journey With{' '}
              <span className="text-primary">Confidence</span>
            </h1>
            <p className="animate-fade-in mb-8 text-lg text-muted-foreground md:text-xl" style={{ animationDelay: '0.1s' }}>
              Connect with friendly, qualified driving instructors in your area. 
              Book lessons that fit your schedule and learn at your own pace.
            </p>
            <div className="animate-fade-in flex flex-col justify-center gap-4 sm:flex-row" style={{ animationDelay: '0.2s' }}>
              <Button size="lg" asChild className="text-lg">
                <Link to="/instructors">
                  <Search className="mr-2 h-5 w-5" />
                  Find an Instructor
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="text-lg">
                <Link to="/auth?mode=signup&role=instructor">
                  <Car className="mr-2 h-5 w-5" />
                  Become an Instructor
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Decorative elements */}
        <div className="absolute -bottom-1 left-0 right-0 h-16 bg-gradient-to-t from-background to-transparent" />
      </section>

      {/* Stats Section */}
      <section className="border-b border-border bg-card py-12">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
            {stats.map((stat, index) => (
              <div key={index} className="text-center">
                <div className="mb-1 font-heading text-3xl font-bold text-primary md:text-4xl">
                  {stat.value}
                </div>
                <div className="text-sm text-muted-foreground">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">How It Works</h2>
            <p className="text-lg text-muted-foreground">
              Getting started with DriveMate is easy. Here's how to book your first lesson.
            </p>
          </div>

          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            {features.map((feature, index) => (
              <Card key={index} className="group relative overflow-hidden border-0 shadow-card transition-all hover:shadow-elevated">
                <CardContent className="p-6">
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <feature.icon className="h-6 w-6" />
                  </div>
                  <h3 className="mb-2 font-heading text-lg font-semibold">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="gradient-warm py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <h2 className="mb-6 text-3xl font-bold md:text-4xl">
                Why Choose DriveMate?
              </h2>
              <p className="mb-8 text-lg text-muted-foreground">
                We make learning to drive a stress-free experience. Our platform connects you with 
                the best local instructors and makes booking simple.
              </p>
              <div className="space-y-6">
                {benefits.map((benefit, index) => (
                  <div key={index} className="flex gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                      <benefit.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="mb-1 font-heading font-semibold">{benefit.title}</h3>
                      <p className="text-sm text-muted-foreground">{benefit.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative">
              <Card className="overflow-hidden border-0 shadow-elevated">
                <CardContent className="p-0">
                  <div className="aspect-[4/3] bg-gradient-to-br from-primary/20 to-accent/20 p-8">
                    <div className="flex h-full flex-col items-center justify-center text-center">
                      <Car className="mb-4 h-16 w-16 text-primary" />
                      <h3 className="mb-2 font-heading text-xl font-bold">Ready to Start?</h3>
                      <p className="mb-4 text-muted-foreground">
                        Join thousands of learners who found their perfect instructor
                      </p>
                      <Button asChild>
                        <Link to="/auth?mode=signup">Create Free Account</Link>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <Card className="gradient-primary overflow-hidden border-0">
            <CardContent className="p-8 md:p-12">
              <div className="mx-auto max-w-2xl text-center text-primary-foreground">
                <h2 className="mb-4 text-3xl font-bold md:text-4xl">
                  Ready to Hit the Road?
                </h2>
                <p className="mb-8 text-lg opacity-90">
                  Whether you're a learner looking for lessons or an instructor ready to teach, 
                  DriveMate has you covered.
                </p>
                <div className="flex flex-col justify-center gap-4 sm:flex-row">
                  <Button size="lg" variant="secondary" asChild>
                    <Link to="/instructors">Find an Instructor</Link>
                  </Button>
                  <Button size="lg" variant="outline" className="border-primary-foreground/30 bg-primary-foreground text-primary hover:bg-primary-foreground/90" asChild>
                    <Link to="/auth?mode=signup&role=instructor">List Your Services</Link>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </Layout>
  );
}
