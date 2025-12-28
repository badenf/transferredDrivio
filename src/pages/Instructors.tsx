import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Search, MapPin, Star, Car, Filter, X, Globe, User, Heart } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

interface Instructor {
  id: string;
  user_id: string;
  bio: string | null;
  hourly_rate: number;
  transmission_type: string;
  vehicle_make: string | null;
  vehicle_model: string | null;
  years_experience: number | null;
  areas_covered: string[];
  certifications: string[] | null;
  gender: string | null;
  languages: string[] | null;
  profile: {
    full_name: string;
    avatar_url: string | null;
  } | null;
  average_rating: number | null;
  review_count: number;
  is_favourite?: boolean;
}

export default function Instructors() {
  const { user, userRole } = useAuth();
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [favourites, setFavourites] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [searchLocation, setSearchLocation] = useState('');
  const [transmissionFilter, setTransmissionFilter] = useState<string>('all');
  const [priceRange, setPriceRange] = useState([15, 100]);
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Get unique languages from all instructors
  const allLanguages = [...new Set(instructors.flatMap(i => i.languages || ['English']))].sort();

  useEffect(() => {
    fetchInstructors();
    if (user && userRole === 'learner') {
      fetchFavourites();
    }
  }, [user, userRole]);

  const fetchInstructors = async () => {
    try {
      // Fetch instructor profiles
      const { data: instructorData, error } = await supabase
        .from('instructor_profiles')
        .select('*')
        .eq('is_available', true);

      if (error) throw error;

      // Fetch all profiles for the instructors
      const userIds = (instructorData || []).map(i => i.user_id);
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('user_id, full_name, avatar_url')
        .in('user_id', userIds);

      const profilesMap = new Map(
        (profilesData || []).map(p => [p.user_id, p])
      );

      // Fetch reviews for each instructor
      const instructorsWithReviews = await Promise.all(
        (instructorData || []).map(async (instructor) => {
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

      setInstructors(instructorsWithReviews);
    } catch (error) {
      console.error('Error fetching instructors:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchFavourites = async () => {
    if (!user) return;
    try {
      const { data } = await supabase
        .from('favourites')
        .select('instructor_id')
        .eq('learner_id', user.id);
      
      setFavourites(new Set((data || []).map(f => f.instructor_id)));
    } catch (error) {
      console.error('Error fetching favourites:', error);
    }
  };

  const toggleFavourite = async (e: React.MouseEvent, instructorId: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!user) {
      toast.error('Please sign in to save favourites');
      return;
    }
    
    if (userRole !== 'learner') {
      toast.error('Only learners can save favourites');
      return;
    }

    const isFavourite = favourites.has(instructorId);
    
    try {
      if (isFavourite) {
        await supabase
          .from('favourites')
          .delete()
          .eq('learner_id', user.id)
          .eq('instructor_id', instructorId);
        
        setFavourites(prev => {
          const next = new Set(prev);
          next.delete(instructorId);
          return next;
        });
        toast.success('Removed from favourites');
      } else {
        await supabase
          .from('favourites')
          .insert({ learner_id: user.id, instructor_id: instructorId });
        
        setFavourites(prev => new Set(prev).add(instructorId));
        toast.success('Added to favourites');
      }
    } catch (error) {
      console.error('Error toggling favourite:', error);
      toast.error('Failed to update favourites');
    }
  };

  const filteredInstructors = instructors.filter((instructor) => {
    // Location filter
    if (searchLocation) {
      const locationMatch = instructor.areas_covered.some((area) =>
        area.toLowerCase().includes(searchLocation.toLowerCase())
      );
      if (!locationMatch) return false;
    }

    // Transmission filter
    if (transmissionFilter !== 'all') {
      if (instructor.transmission_type !== transmissionFilter && instructor.transmission_type !== 'both') {
        return false;
      }
    }

    // Price filter
    if (instructor.hourly_rate < priceRange[0] || instructor.hourly_rate > priceRange[1]) {
      return false;
    }

    // Rating filter
    if (ratingFilter !== 'all') {
      const minRating = parseFloat(ratingFilter);
      if (!instructor.average_rating || instructor.average_rating < minRating) {
        return false;
      }
    }

    // Gender filter
    if (genderFilter !== 'all') {
      if (instructor.gender !== genderFilter) {
        return false;
      }
    }

    // Language filter
    if (languageFilter !== 'all') {
      const languages = instructor.languages || ['English'];
      if (!languages.includes(languageFilter)) {
        return false;
      }
    }

    return true;
  });

  const activeFilterCount = [
    transmissionFilter !== 'all',
    priceRange[0] !== 15 || priceRange[1] !== 100,
    ratingFilter !== 'all',
    genderFilter !== 'all',
    languageFilter !== 'all',
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setTransmissionFilter('all');
    setPriceRange([15, 100]);
    setRatingFilter('all');
    setGenderFilter('all');
    setLanguageFilter('all');
    setSearchLocation('');
  };

  const FilterContent = () => (
    <div className="space-y-6">
      <div className="space-y-2">
        <label className="text-sm font-medium">Transmission Type</label>
        <Select value={transmissionFilter} onValueChange={setTransmissionFilter}>
          <SelectTrigger>
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
            <SelectItem value="automatic">Automatic</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">
          Price Range: £{priceRange[0]} - £{priceRange[1]}/hr
        </label>
        <Slider
          value={priceRange}
          onValueChange={setPriceRange}
          min={15}
          max={100}
          step={5}
          className="mt-2"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Minimum Rating</label>
        <Select value={ratingFilter} onValueChange={setRatingFilter}>
          <SelectTrigger>
            <SelectValue placeholder="Any rating" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any rating</SelectItem>
            <SelectItem value="4.5">4.5+ stars</SelectItem>
            <SelectItem value="4">4+ stars</SelectItem>
            <SelectItem value="3.5">3.5+ stars</SelectItem>
            <SelectItem value="3">3+ stars</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Instructor Gender</label>
        <Select value={genderFilter} onValueChange={setGenderFilter}>
          <SelectTrigger>
            <SelectValue placeholder="Any gender" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any gender</SelectItem>
            <SelectItem value="male">Male</SelectItem>
            <SelectItem value="female">Female</SelectItem>
            <SelectItem value="other">Other</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Language</label>
        <Select value={languageFilter} onValueChange={setLanguageFilter}>
          <SelectTrigger>
            <SelectValue placeholder="Any language" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any language</SelectItem>
            {allLanguages.map((lang) => (
              <SelectItem key={lang} value={lang}>
                {lang}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button
        variant="outline"
        className="w-full"
        onClick={clearAllFilters}
      >
        <X className="mr-2 h-4 w-4" />
        Clear All Filters
      </Button>
    </div>
  );

  return (
    <Layout>
      <div className="bg-muted/30 py-8">
        <div className="container mx-auto px-4">
          <h1 className="mb-2 text-3xl font-bold">Find Your Instructor</h1>
          <p className="text-muted-foreground">
            Discover qualified driving instructors in your area
          </p>

          {/* Search Bar */}
          <div className="mt-6 flex flex-col gap-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by town or city..."
                value={searchLocation}
                onChange={(e) => setSearchLocation(e.target.value)}
                className="pl-10"
              />
            </div>
            
            {/* Desktop Filters */}
            <div className="hidden gap-4 lg:flex">
              <Select value={transmissionFilter} onValueChange={setTransmissionFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Transmission" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="manual">Manual</SelectItem>
                  <SelectItem value="automatic">Automatic</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Mobile Filter Button */}
            <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" className="lg:hidden">
                  <Filter className="mr-2 h-4 w-4" />
                  Filters
                  {activeFilterCount > 0 && (
                    <Badge variant="secondary" className="ml-2">
                      {activeFilterCount}
                    </Badge>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Filters</SheetTitle>
                </SheetHeader>
                <div className="mt-6">
                  <FilterContent />
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="grid gap-8 lg:grid-cols-4">
          {/* Desktop Sidebar Filters */}
          <div className="hidden lg:block">
            <Card>
              <CardContent className="p-6">
                <h3 className="mb-4 font-heading font-semibold">Filters</h3>
                <FilterContent />
              </CardContent>
            </Card>
          </div>

          {/* Results */}
          <div className="lg:col-span-3">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {filteredInstructors.length} instructor{filteredInstructors.length !== 1 ? 's' : ''} found
              </p>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              </div>
            ) : filteredInstructors.length === 0 ? (
              <Card className="py-12 text-center">
                <CardContent>
                  <p className="text-muted-foreground">
                    No instructors found matching your criteria.
                  </p>
                  <Button
                    variant="link"
                    onClick={clearAllFilters}
                  >
                    Clear all filters
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredInstructors.map((instructor) => (
                  <Link key={instructor.id} to={`/instructor/${instructor.id}`}>
                    <Card className="h-full transition-all hover:shadow-card">
                      <CardContent className="p-6">
                        <div className="mb-4 flex items-start gap-4">
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                            {instructor.profile?.avatar_url ? (
                              <img
                                src={instructor.profile.avatar_url}
                                alt={instructor.profile.full_name}
                                className="h-full w-full rounded-full object-cover"
                              />
                            ) : (
                              <span className="text-xl font-bold">
                                {instructor.profile?.full_name?.charAt(0) || 'I'}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="truncate font-heading font-semibold">
                                {instructor.profile?.full_name || 'Instructor'}
                              </h3>
                              {user && userRole === 'learner' && (
                                <button
                                  onClick={(e) => toggleFavourite(e, instructor.id)}
                                  className="shrink-0 p-1 transition-colors hover:text-destructive"
                                >
                                  <Heart
                                    className={`h-5 w-5 ${
                                      favourites.has(instructor.id)
                                        ? 'fill-destructive text-destructive'
                                        : 'text-muted-foreground'
                                    }`}
                                  />
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Star className="h-4 w-4 fill-warning text-warning" />
                              <span>
                                {instructor.average_rating
                                  ? instructor.average_rating.toFixed(1)
                                  : 'New'}
                              </span>
                              <span>({instructor.review_count} reviews)</span>
                            </div>
                          </div>
                        </div>

                        <div className="mb-4 flex flex-wrap gap-2">
                          <Badge variant="secondary" className="capitalize">
                            <Car className="mr-1 h-3 w-3" />
                            {instructor.transmission_type}
                          </Badge>
                          {instructor.years_experience && instructor.years_experience > 0 && (
                            <Badge variant="outline">
                              {instructor.years_experience} yrs exp
                            </Badge>
                          )}
                        </div>

                        {instructor.areas_covered.length > 0 && (
                          <div className="mb-4 flex items-start gap-1 text-sm text-muted-foreground">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                            <span className="line-clamp-1">
                              {instructor.areas_covered.slice(0, 3).join(', ')}
                              {instructor.areas_covered.length > 3 && '...'}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-between border-t border-border pt-4">
                          <div className="font-heading text-lg font-bold text-primary">
                            £{Number(instructor.hourly_rate).toFixed(0)}/hr
                          </div>
                          <Button size="sm">View Profile</Button>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
