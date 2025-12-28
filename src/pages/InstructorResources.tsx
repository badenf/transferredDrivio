import { Link } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  Car, 
  DollarSign, 
  Calendar, 
  Users, 
  Shield, 
  Clock, 
  Star, 
  TrendingUp, 
  MessageSquare, 
  CreditCard,
  CheckCircle,
  Award,
  Headphones,
  BookOpen,
  BarChart3,
  Smartphone
} from 'lucide-react';

export default function InstructorResources() {
  const benefits = [
    {
      icon: DollarSign,
      title: 'Competitive Earnings',
      description: 'Set your own rates and keep more of what you earn. No hidden fees or commission cuts eating into your income.',
    },
    {
      icon: Calendar,
      title: 'Flexible Schedule',
      description: 'Work when you want. Set your availability and manage your calendar with complete control over your time.',
    },
    {
      icon: Users,
      title: 'Grow Your Client Base',
      description: 'Access thousands of learners actively searching for instructors in your area.',
    },
    {
      icon: Shield,
      title: 'Secure Payments',
      description: 'Get paid on time, every time. Our secure payment system ensures reliable transactions.',
    },
    {
      icon: MessageSquare,
      title: 'Direct Communication',
      description: 'Message learners directly through our platform. Build relationships and manage bookings easily.',
    },
    {
      icon: BarChart3,
      title: 'Business Insights',
      description: 'Track your bookings, earnings, and reviews with our comprehensive dashboard analytics.',
    },
  ];

  const features = [
    {
      icon: Smartphone,
      title: 'Easy-to-Use Dashboard',
      description: 'Manage all your bookings, availability, and messages from one intuitive dashboard.',
    },
    {
      icon: Star,
      title: 'Build Your Reputation',
      description: 'Collect verified reviews from your students to showcase your teaching quality.',
    },
    {
      icon: Clock,
      title: 'Recurring Lessons',
      description: 'Set up weekly or bi-weekly recurring lessons with regular students.',
    },
    {
      icon: CreditCard,
      title: 'Integrated Payments',
      description: 'Accept payments directly through the platform with secure Stripe integration.',
    },
  ];

  const howItWorks = [
    {
      step: 1,
      title: 'Create Your Profile',
      description: 'Sign up and build your instructor profile. Add your qualifications, experience, vehicle details, and set your hourly rate.',
    },
    {
      step: 2,
      title: 'Set Your Availability',
      description: 'Define when you\'re available for lessons. Set recurring weekly schedules or specific dates as needed.',
    },
    {
      step: 3,
      title: 'Receive Bookings',
      description: 'Learners find you through our search and request lessons. Review and approve bookings that fit your schedule.',
    },
    {
      step: 4,
      title: 'Teach & Get Paid',
      description: 'Deliver great lessons, collect reviews, and get paid securely through our platform.',
    },
  ];

  const faqs = [
    {
      question: 'How much does it cost to join?',
      answer: 'Signing up as an instructor is completely free. We only take a small platform fee when you complete paid lessons.',
    },
    {
      question: 'What qualifications do I need?',
      answer: 'You must be a certified driving instructor with a valid ADI (Approved Driving Instructor) badge or PDI (Potential Driving Instructor) license.',
    },
    {
      question: 'How do I receive payments?',
      answer: 'Payments are processed securely through Stripe. Once a lesson is completed, funds are transferred to your connected bank account.',
    },
    {
      question: 'Can I set my own rates?',
      answer: 'Absolutely! You have full control over your hourly rate. Set prices that reflect your experience and local market.',
    },
    {
      question: 'How do learners find me?',
      answer: 'Learners search by location, availability, transmission type, and other filters. A complete profile with good reviews helps you stand out.',
    },
    {
      question: 'What support is available?',
      answer: 'Our support team is here to help with any questions. We also provide resources and tips to help you succeed on the platform.',
    },
  ];

  const testimonials = [
    {
      name: 'James Mitchell',
      location: 'Manchester',
      quote: 'DriveMate has transformed my business. I\'ve doubled my student base in just 6 months and the booking system saves me hours every week.',
      rating: 5,
    },
    {
      name: 'Sarah Thompson',
      location: 'Birmingham',
      quote: 'The flexibility is amazing. I can set my own schedule, and the direct messaging makes communicating with students so easy.',
      rating: 5,
    },
    {
      name: 'David Chen',
      location: 'London',
      quote: 'Finally, a platform that understands what instructors need. The dashboard is intuitive and payments are always on time.',
      rating: 5,
    },
  ];

  return (
    <Layout>
      {/* Hero Section */}
      <section className="gradient-hero relative overflow-hidden pb-20 pt-16 lg:pb-32 lg:pt-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm font-medium text-primary">
              <Award className="h-4 w-4" />
              Join 500+ Verified Instructors
            </div>
            <h1 className="animate-fade-in mb-6 text-4xl font-bold tracking-tight text-foreground md:text-5xl lg:text-6xl">
              Grow Your Driving Instruction{' '}
              <span className="text-primary">Business</span>
            </h1>
            <p className="animate-fade-in mb-8 text-lg text-muted-foreground md:text-xl" style={{ animationDelay: '0.1s' }}>
              Join DriveMate and connect with thousands of learners in your area. 
              Set your own rates, manage your schedule, and focus on what you do best – teaching.
            </p>
            <div className="animate-fade-in flex flex-col justify-center gap-4 sm:flex-row" style={{ animationDelay: '0.2s' }}>
              <Button size="lg" asChild className="text-lg">
                <Link to="/auth?mode=signup&role=instructor">
                  <Car className="mr-2 h-5 w-5" />
                  Get Started Free
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="text-lg">
                <Link to="/instructors">
                  See Other Instructors
                </Link>
              </Button>
            </div>
          </div>
        </div>
        <div className="absolute -bottom-1 left-0 right-0 h-16 bg-gradient-to-t from-background to-transparent" />
      </section>

      {/* Benefits Section */}
      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">Why Instructors Love DriveMate</h2>
            <p className="text-lg text-muted-foreground">
              Everything you need to manage and grow your driving instruction business.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {benefits.map((benefit, index) => (
              <Card key={index} className="group border-0 shadow-card transition-all hover:shadow-elevated">
                <CardContent className="p-6">
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <benefit.icon className="h-6 w-6" />
                  </div>
                  <h3 className="mb-2 font-heading text-lg font-semibold">{benefit.title}</h3>
                  <p className="text-sm text-muted-foreground">{benefit.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="gradient-warm py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">How It Works</h2>
            <p className="text-lg text-muted-foreground">
              Get started in minutes and begin growing your business today.
            </p>
          </div>

          <div className="mx-auto max-w-4xl">
            <div className="grid gap-8 md:grid-cols-2">
              {howItWorks.map((item, index) => (
                <div key={index} className="flex gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-lg font-bold text-primary-foreground">
                    {item.step}
                  </div>
                  <div>
                    <h3 className="mb-2 font-heading text-lg font-semibold">{item.title}</h3>
                    <p className="text-muted-foreground">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <h2 className="mb-6 text-3xl font-bold md:text-4xl">
                Powerful Tools for Modern Instructors
              </h2>
              <p className="mb-8 text-lg text-muted-foreground">
                Our platform is designed by instructors, for instructors. Every feature is built to make your life easier.
              </p>
              <div className="space-y-6">
                {features.map((feature, index) => (
                  <div key={index} className="flex gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <feature.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="mb-1 font-heading font-semibold">{feature.title}</h3>
                      <p className="text-sm text-muted-foreground">{feature.description}</p>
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
                      <TrendingUp className="mb-4 h-16 w-16 text-primary" />
                      <h3 className="mb-2 font-heading text-xl font-bold">Average Instructor Stats</h3>
                      <div className="mt-4 grid grid-cols-2 gap-6">
                        <div>
                          <p className="font-heading text-3xl font-bold text-primary">£45</p>
                          <p className="text-sm text-muted-foreground">Avg. Hourly Rate</p>
                        </div>
                        <div>
                          <p className="font-heading text-3xl font-bold text-primary">25+</p>
                          <p className="text-sm text-muted-foreground">Lessons/Week</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="bg-muted/50 py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">What Instructors Say</h2>
            <p className="text-lg text-muted-foreground">
              Hear from instructors who have grown their business with DriveMate.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {testimonials.map((testimonial, index) => (
              <Card key={index} className="border-0 shadow-card">
                <CardContent className="p-6">
                  <div className="mb-4 flex gap-1">
                    {[...Array(testimonial.rating)].map((_, i) => (
                      <Star key={i} className="h-5 w-5 fill-warning text-warning" />
                    ))}
                  </div>
                  <p className="mb-4 italic text-muted-foreground">"{testimonial.quote}"</p>
                  <div>
                    <p className="font-semibold">{testimonial.name}</p>
                    <p className="text-sm text-muted-foreground">{testimonial.location}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">Frequently Asked Questions</h2>
            <p className="text-lg text-muted-foreground">
              Everything you need to know about joining DriveMate.
            </p>
          </div>

          <div className="mx-auto max-w-3xl">
            <div className="grid gap-4 md:grid-cols-2">
              {faqs.map((faq, index) => (
                <Card key={index} className="border shadow-sm">
                  <CardContent className="p-6">
                    <h3 className="mb-2 font-heading font-semibold">{faq.question}</h3>
                    <p className="text-sm text-muted-foreground">{faq.answer}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Resources Section */}
      <section className="gradient-warm py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">Instructor Resources</h2>
            <p className="text-lg text-muted-foreground">
              Access guides, tips, and support to help you succeed.
            </p>
          </div>

          <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-3">
            <Card className="border-0 shadow-card transition-all hover:shadow-elevated">
              <CardContent className="p-6 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <BookOpen className="h-7 w-7" />
                </div>
                <h3 className="mb-2 font-heading font-semibold">Getting Started Guide</h3>
                <p className="text-sm text-muted-foreground">
                  Step-by-step instructions to set up your profile and start receiving bookings.
                </p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-card transition-all hover:shadow-elevated">
              <CardContent className="p-6 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <TrendingUp className="h-7 w-7" />
                </div>
                <h3 className="mb-2 font-heading font-semibold">Marketing Tips</h3>
                <p className="text-sm text-muted-foreground">
                  Learn how to optimise your profile and attract more students.
                </p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-card transition-all hover:shadow-elevated">
              <CardContent className="p-6 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Headphones className="h-7 w-7" />
                </div>
                <h3 className="mb-2 font-heading font-semibold">Support Centre</h3>
                <p className="text-sm text-muted-foreground">
                  Get help from our team and find answers to common questions.
                </p>
              </CardContent>
            </Card>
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
                  Ready to Grow Your Business?
                </h2>
                <p className="mb-8 text-lg opacity-90">
                  Join hundreds of instructors who have transformed their business with DriveMate. 
                  Sign up today – it's free to get started.
                </p>
                <div className="flex flex-col justify-center gap-4 sm:flex-row">
                  <Button size="lg" variant="secondary" asChild>
                    <Link to="/auth?mode=signup&role=instructor">
                      <CheckCircle className="mr-2 h-5 w-5" />
                      Create Free Account
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" className="border-primary-foreground/30 bg-primary-foreground text-primary hover:bg-primary-foreground/90" asChild>
                    <Link to="/instructors">See Other Instructors</Link>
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
