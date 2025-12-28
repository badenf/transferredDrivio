import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ChevronLeft, Plus, Trash2, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { format, addDays } from 'date-fns';
import { cn } from '@/lib/utils';

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIME_SLOTS = Array.from({ length: 14 }, (_, i) => {
  const hour = i + 7; // 7 AM to 8 PM
  return `${hour.toString().padStart(2, '0')}:00`;
});

interface AvailabilitySlot {
  id?: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

interface BlockedDate {
  id?: string;
  blocked_date: string;
  reason?: string;
}

export default function InstructorAvailability() {
  const { user, userRole, loading } = useAuth();
  const navigate = useNavigate();

  const [instructorProfileId, setInstructorProfileId] = useState<string | null>(null);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [blockedDates, setBlockedDates] = useState<BlockedDate[]>([]);
  const [selectedBlockDates, setSelectedBlockDates] = useState<Date[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    if (!loading && (!user || userRole !== 'instructor')) {
      navigate('/auth');
    }
  }, [user, userRole, loading, navigate]);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    try {
      // Get instructor profile
      const { data: profile, error: profileError } = await supabase
        .from('instructor_profiles')
        .select('id')
        .eq('user_id', user!.id)
        .single();

      if (profileError) throw profileError;
      setInstructorProfileId(profile.id);

      // Fetch availability
      const { data: availabilityData } = await supabase
        .from('availability_slots')
        .select('*')
        .eq('instructor_id', profile.id)
        .eq('is_recurring', true);

      setAvailability(availabilityData || []);

      // Fetch blocked dates
      const { data: blockedData } = await supabase
        .from('blocked_dates')
        .select('*')
        .eq('instructor_id', profile.id);

      setBlockedDates(blockedData || []);
      setSelectedBlockDates(
        (blockedData || []).map((bd) => new Date(bd.blocked_date))
      );
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load availability data');
    } finally {
      setLoadingData(false);
    }
  };

  const addAvailabilitySlot = (dayOfWeek: number) => {
    setAvailability([
      ...availability,
      { day_of_week: dayOfWeek, start_time: '09:00', end_time: '17:00' },
    ]);
  };

  const updateSlot = (index: number, field: 'start_time' | 'end_time', value: string) => {
    const updated = [...availability];
    updated[index] = { ...updated[index], [field]: value };
    setAvailability(updated);
  };

  const removeSlot = (index: number) => {
    setAvailability(availability.filter((_, i) => i !== index));
  };

  const toggleBlockedDate = (date: Date) => {
    const exists = selectedBlockDates.some(
      (d) => d.toDateString() === date.toDateString()
    );

    if (exists) {
      setSelectedBlockDates(
        selectedBlockDates.filter((d) => d.toDateString() !== date.toDateString())
      );
    } else {
      setSelectedBlockDates([...selectedBlockDates, date]);
    }
  };

  const handleSave = async () => {
    if (!instructorProfileId) return;

    setIsSaving(true);

    try {
      // Delete existing availability and blocked dates
      await supabase
        .from('availability_slots')
        .delete()
        .eq('instructor_id', instructorProfileId);

      await supabase
        .from('blocked_dates')
        .delete()
        .eq('instructor_id', instructorProfileId);

      // Insert new availability slots
      if (availability.length > 0) {
        const slotsToInsert = availability.map((slot) => ({
          instructor_id: instructorProfileId,
          day_of_week: slot.day_of_week,
          start_time: slot.start_time,
          end_time: slot.end_time,
          is_recurring: true,
        }));

        const { error: slotError } = await supabase
          .from('availability_slots')
          .insert(slotsToInsert);

        if (slotError) throw slotError;
      }

      // Insert blocked dates
      if (selectedBlockDates.length > 0) {
        const blockedToInsert = selectedBlockDates.map((date) => ({
          instructor_id: instructorProfileId,
          blocked_date: format(date, 'yyyy-MM-dd'),
        }));

        const { error: blockedError } = await supabase
          .from('blocked_dates')
          .insert(blockedToInsert);

        if (blockedError) throw blockedError;
      }

      toast.success('Availability saved successfully!');
    } catch (error) {
      console.error('Error saving availability:', error);
      toast.error('Failed to save availability');
    } finally {
      setIsSaving(false);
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
      <div className="container mx-auto max-w-4xl px-4 py-8">
        <Button variant="ghost" className="mb-6" onClick={() => navigate('/instructor/dashboard')}>
          <ChevronLeft className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Button>

        <div className="mb-8">
          <h1 className="text-3xl font-bold">Manage Availability</h1>
          <p className="text-muted-foreground">
            Set your weekly schedule and block out dates when you're unavailable
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Weekly Schedule */}
          <Card>
            <CardHeader>
              <CardTitle>Weekly Schedule</CardTitle>
              <CardDescription>
                Set your regular availability for each day of the week
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {DAYS_OF_WEEK.map((day, dayIndex) => {
                const daySlots = availability.filter((s) => s.day_of_week === dayIndex);

                return (
                  <div key={day} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="font-medium">{day}</h4>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => addAvailabilitySlot(dayIndex)}
                      >
                        <Plus className="mr-1 h-4 w-4" />
                        Add
                      </Button>
                    </div>

                    {daySlots.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Not available</p>
                    ) : (
                      <div className="space-y-2">
                        {daySlots.map((slot, slotIndex) => {
                          const globalIndex = availability.findIndex(
                            (s) =>
                              s === slot ||
                              (s.day_of_week === slot.day_of_week &&
                                s.start_time === slot.start_time &&
                                s.end_time === slot.end_time)
                          );

                          return (
                            <div key={slotIndex} className="flex items-center gap-2">
                              <Select
                                value={slot.start_time}
                                onValueChange={(value) =>
                                  updateSlot(globalIndex, 'start_time', value)
                                }
                              >
                                <SelectTrigger className="w-24">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {TIME_SLOTS.map((time) => (
                                    <SelectItem key={time} value={time}>
                                      {time}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <span className="text-muted-foreground">to</span>
                              <Select
                                value={slot.end_time}
                                onValueChange={(value) =>
                                  updateSlot(globalIndex, 'end_time', value)
                                }
                              >
                                <SelectTrigger className="w-24">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {TIME_SLOTS.map((time) => (
                                    <SelectItem key={time} value={time}>
                                      {time}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => removeSlot(globalIndex)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Block Dates */}
          <Card>
            <CardHeader>
              <CardTitle>Block Dates</CardTitle>
              <CardDescription>
                Click on dates to block them for holidays or time off
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Calendar
                mode="multiple"
                selected={selectedBlockDates}
                onSelect={(dates) => setSelectedBlockDates(dates || [])}
                disabled={(date) => date < new Date()}
                className="rounded-md border pointer-events-auto"
                modifiers={{
                  blocked: selectedBlockDates,
                }}
                modifiersClassNames={{
                  blocked: 'bg-destructive/20 text-destructive',
                }}
              />

              {selectedBlockDates.length > 0 && (
                <div className="mt-4">
                  <h4 className="mb-2 text-sm font-medium">Blocked Dates:</h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedBlockDates
                      .sort((a, b) => a.getTime() - b.getTime())
                      .map((date, index) => (
                        <Badge
                          key={index}
                          variant="secondary"
                          className="cursor-pointer"
                          onClick={() => toggleBlockedDate(date)}
                        >
                          {format(date, 'MMM d, yyyy')}
                          <span className="ml-1">×</span>
                        </Badge>
                      ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Save Button */}
        <div className="mt-6 flex justify-end gap-4">
          <Button variant="outline" onClick={() => navigate('/instructor/dashboard')}>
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
                Save Availability
              </>
            )}
          </Button>
        </div>
      </div>
    </Layout>
  );
}
