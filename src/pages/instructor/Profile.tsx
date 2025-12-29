import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { ChevronLeft, Plus, X, Save, Upload, User, Eye } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { z } from 'zod';
import { AdiVerificationCard } from '@/components/adi/AdiVerificationCard';
import { CalendarConnections } from '@/components/calendar/CalendarConnections';

const profileSchema = z.object({
  bio: z.string().max(1000, 'Bio must be less than 1000 characters').optional(),
  hourly_rate: z.number().min(10, 'Minimum rate is £10').max(200, 'Maximum rate is £200'),
  transmission_type: z.enum(['manual', 'automatic', 'both']),
  vehicle_make: z.string().max(50).optional(),
  vehicle_model: z.string().max(50).optional(),
  vehicle_year: z.number().min(1990).max(new Date().getFullYear() + 1).optional().nullable(),
  years_experience: z.number().min(0).max(50).optional(),
  is_available: z.boolean(),
});

export default function InstructorProfileEdit() {
  const { user, userRole, loading } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    bio: '',
    hourly_rate: 40,
    transmission_type: 'manual' as 'manual' | 'automatic' | 'both',
    vehicle_make: '',
    vehicle_model: '',
    vehicle_year: null as number | null,
    years_experience: 0,
    certifications: [] as string[],
    areas_covered: [] as string[],
    is_available: true,
    gender: '' as string,
    languages: ['English'] as string[],
    adi_badge_number: null as string | null,
    adi_verification_status: 'unverified',
    adi_verification_notes: null as string | null,
  });

  const [newCertification, setNewCertification] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newLanguage, setNewLanguage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [instructorProfileId, setInstructorProfileId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && (!user || userRole !== 'instructor')) {
      navigate('/auth');
    }
  }, [user, userRole, loading, navigate]);

  useEffect(() => {
    if (user) {
      fetchProfile();
    }
  }, [user]);

  const fetchProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('instructor_profiles')
        .select('*')
        .eq('user_id', user!.id)
        .single();

      if (error) throw error;

      if (data) {
        setInstructorProfileId(data.id);
        setProfile({
          bio: data.bio || '',
          hourly_rate: Number(data.hourly_rate),
          transmission_type: data.transmission_type as 'manual' | 'automatic' | 'both',
          vehicle_make: data.vehicle_make || '',
          vehicle_model: data.vehicle_model || '',
          vehicle_year: data.vehicle_year,
          years_experience: data.years_experience || 0,
          certifications: data.certifications || [],
          areas_covered: data.areas_covered || [],
          is_available: data.is_available ?? true,
          gender: data.gender || '',
          languages: data.languages || ['English'],
          adi_badge_number: data.adi_badge_number || null,
          adi_verification_status: data.adi_verification_status || 'unverified',
          adi_verification_notes: data.adi_verification_notes || null,
        });
      }

      // Fetch user profile for avatar
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('avatar_url')
        .eq('user_id', user!.id)
        .maybeSingle();

      if (userProfile?.avatar_url) {
        setAvatarUrl(userProfile.avatar_url);
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      toast.error('Failed to load profile');
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be less than 5MB');
      return;
    }

    setIsUploadingAvatar(true);

    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `${user.id}/avatar.${fileExt}`;

      // Upload the file
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Get the public URL
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      // Update profile with new avatar URL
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

  const handleSave = async () => {
    try {
      const validationResult = profileSchema.safeParse(profile);
      if (!validationResult.success) {
        toast.error(validationResult.error.errors[0].message);
        return;
      }

      setIsSaving(true);

      const { error } = await supabase
        .from('instructor_profiles')
        .update({
          bio: profile.bio || null,
          hourly_rate: profile.hourly_rate,
          transmission_type: profile.transmission_type,
          vehicle_make: profile.vehicle_make || null,
          vehicle_model: profile.vehicle_model || null,
          vehicle_year: profile.vehicle_year,
          years_experience: profile.years_experience,
          certifications: profile.certifications,
          areas_covered: profile.areas_covered,
          is_available: profile.is_available,
          gender: profile.gender || null,
          languages: profile.languages,
        })
        .eq('user_id', user!.id);

      if (error) throw error;

      toast.success('Profile updated successfully!');
    } catch (error) {
      console.error('Error saving profile:', error);
      toast.error('Failed to save profile');
    } finally {
      setIsSaving(false);
    }
  };

  const addCertification = () => {
    if (newCertification.trim() && !profile.certifications.includes(newCertification.trim())) {
      setProfile({
        ...profile,
        certifications: [...profile.certifications, newCertification.trim()],
      });
      setNewCertification('');
    }
  };

  const removeCertification = (cert: string) => {
    setProfile({
      ...profile,
      certifications: profile.certifications.filter((c) => c !== cert),
    });
  };

  const addArea = () => {
    if (newArea.trim() && !profile.areas_covered.includes(newArea.trim())) {
      setProfile({
        ...profile,
        areas_covered: [...profile.areas_covered, newArea.trim()],
      });
      setNewArea('');
    }
  };

  const removeArea = (area: string) => {
    setProfile({
      ...profile,
      areas_covered: profile.areas_covered.filter((a) => a !== area),
    });
  };

  const addLanguage = () => {
    if (newLanguage.trim() && !profile.languages.includes(newLanguage.trim())) {
      setProfile({
        ...profile,
        languages: [...profile.languages, newLanguage.trim()],
      });
      setNewLanguage('');
    }
  };

  const removeLanguage = (lang: string) => {
    setProfile({
      ...profile,
      languages: profile.languages.filter((l) => l !== lang),
    });
  };

  if (loading || loadingProfile) {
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
      <div className="container mx-auto max-w-3xl px-4 py-8">
        <Button variant="ghost" className="mb-6" onClick={() => navigate(-1)}>
          <ChevronLeft className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Button>

        <div className="mb-8">
          <h1 className="text-3xl font-bold">Edit Your Profile</h1>
          <p className="text-muted-foreground">
            Keep your profile up to date to attract more learners
          </p>
        </div>

        <div className="space-y-6">
          {/* Profile Photo */}
          <Card>
            <CardHeader>
              <CardTitle>Profile Photo</CardTitle>
              <CardDescription>Upload a professional photo to help learners recognize you</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-6">
                <div className="relative">
                  <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-muted">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt="Profile"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="h-12 w-12 text-muted-foreground" />
                    )}
                  </div>
                  {isUploadingAvatar && (
                    <div className="absolute inset-0 flex items-center justify-center rounded-full bg-background/80">
                      <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    </div>
                  )}
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingAvatar}
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    {avatarUrl ? 'Change Photo' : 'Upload Photo'}
                  </Button>
                  <p className="mt-2 text-xs text-muted-foreground">
                    JPG, PNG or WebP. Max 5MB.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Availability Toggle */}
          <Card>
            <CardContent className="flex items-center justify-between p-6">
              <div>
                <h3 className="font-semibold">Available for Bookings</h3>
                <p className="text-sm text-muted-foreground">
                  Turn off if you're not accepting new bookings
                </p>
              </div>
              <Switch
                checked={profile.is_available}
                onCheckedChange={(checked) =>
                  setProfile({ ...profile, is_available: checked })
                }
              />
            </CardContent>
          </Card>

          {/* ADI Verification */}
          {user && (
            <AdiVerificationCard
              userId={user.id}
              adiBadgeNumber={profile.adi_badge_number}
              adiVerificationStatus={profile.adi_verification_status}
              adiVerificationNotes={profile.adi_verification_notes}
              onUpdate={fetchProfile}
            />
          )}

          {/* Basic Info */}
          <Card>
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
              <CardDescription>Tell learners about yourself</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="bio">About Me</Label>
                <Textarea
                  id="bio"
                  value={profile.bio}
                  onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                  placeholder="Tell learners about your teaching style, experience, and what makes you a great instructor..."
                  rows={4}
                  maxLength={1000}
                />
                <p className="text-xs text-muted-foreground">
                  {profile.bio.length}/1000 characters
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="hourly_rate">Hourly Rate (£)</Label>
                  <Input
                    id="hourly_rate"
                    type="number"
                    min={10}
                    max={200}
                    value={profile.hourly_rate}
                    onChange={(e) =>
                      setProfile({ ...profile, hourly_rate: Number(e.target.value) })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="years_experience">Years of Experience</Label>
                  <Input
                    id="years_experience"
                    type="number"
                    min={0}
                    max={50}
                    value={profile.years_experience}
                    onChange={(e) =>
                      setProfile({ ...profile, years_experience: Number(e.target.value) })
                    }
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="transmission">Transmission Type</Label>
                  <Select
                    value={profile.transmission_type}
                    onValueChange={(value: 'manual' | 'automatic' | 'both') =>
                      setProfile({ ...profile, transmission_type: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">Manual</SelectItem>
                      <SelectItem value="automatic">Automatic</SelectItem>
                      <SelectItem value="both">Both</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="gender">Gender</Label>
                  <Select
                    value={profile.gender}
                    onValueChange={(value) =>
                      setProfile({ ...profile, gender: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select gender" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                      <SelectItem value="prefer_not_to_say">Prefer not to say</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Languages */}
          <Card>
            <CardHeader>
              <CardTitle>Languages</CardTitle>
              <CardDescription>Languages you can teach in</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  value={newLanguage}
                  onChange={(e) => setNewLanguage(e.target.value)}
                  placeholder="e.g. Spanish, Punjabi, Urdu"
                  onKeyPress={(e) => e.key === 'Enter' && addLanguage()}
                />
                <Button type="button" variant="outline" onClick={addLanguage}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.languages.map((lang, index) => (
                  <Badge key={index} variant="secondary" className="gap-1 pr-1">
                    {lang}
                    <button
                      onClick={() => removeLanguage(lang)}
                      className="ml-1 rounded-full p-0.5 hover:bg-muted"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
              {profile.languages.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Add at least one language
                </p>
              )}
            </CardContent>
          </Card>

          {/* Vehicle Info */}
          <Card>
            <CardHeader>
              <CardTitle>Vehicle Details</CardTitle>
              <CardDescription>Information about your teaching vehicle</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="vehicle_make">Make</Label>
                  <Input
                    id="vehicle_make"
                    value={profile.vehicle_make}
                    onChange={(e) => setProfile({ ...profile, vehicle_make: e.target.value })}
                    placeholder="e.g. Ford"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="vehicle_model">Model</Label>
                  <Input
                    id="vehicle_model"
                    value={profile.vehicle_model}
                    onChange={(e) => setProfile({ ...profile, vehicle_model: e.target.value })}
                    placeholder="e.g. Fiesta"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="vehicle_year">Year</Label>
                  <Input
                    id="vehicle_year"
                    type="number"
                    min={1990}
                    max={new Date().getFullYear() + 1}
                    value={profile.vehicle_year || ''}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        vehicle_year: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="e.g. 2022"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Certifications */}
          <Card>
            <CardHeader>
              <CardTitle>Qualifications & Certifications</CardTitle>
              <CardDescription>List your driving instructor qualifications</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  value={newCertification}
                  onChange={(e) => setNewCertification(e.target.value)}
                  placeholder="e.g. ADI Qualified"
                  onKeyPress={(e) => e.key === 'Enter' && addCertification()}
                />
                <Button type="button" variant="outline" onClick={addCertification}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.certifications.map((cert, index) => (
                  <Badge key={index} variant="secondary" className="gap-1 pr-1">
                    {cert}
                    <button
                      onClick={() => removeCertification(cert)}
                      className="ml-1 rounded-full p-0.5 hover:bg-muted"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Areas Covered */}
          <Card>
            <CardHeader>
              <CardTitle>Areas Covered</CardTitle>
              <CardDescription>Towns and cities where you offer lessons</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value)}
                  placeholder="e.g. Manchester"
                  onKeyPress={(e) => e.key === 'Enter' && addArea()}
                />
                <Button type="button" variant="outline" onClick={addArea}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.areas_covered.map((area, index) => (
                  <Badge key={index} variant="outline" className="gap-1 pr-1">
                    {area}
                    <button
                      onClick={() => removeArea(area)}
                      className="ml-1 rounded-full p-0.5 hover:bg-muted"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
              {profile.areas_covered.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Add at least one area to appear in search results
                </p>
              )}
            </CardContent>
          </Card>

          {/* Calendar Sync */}
          <CalendarConnections />

          {/* Save Button */}
          <div className="flex justify-end gap-4">
            {instructorProfileId && (
              <Button
                variant="outline"
                onClick={() => window.open(`/instructor/${instructorProfileId}`, '_blank')}
              >
                <Eye className="mr-2 h-4 w-4" />
                Preview Listing
              </Button>
            )}
            <Button variant="outline" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? (
                <>
                  <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
