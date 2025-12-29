import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export interface PackageCredit {
  id: string;
  instructor_id: string;
  lessons_remaining: number;
  lessons_used: number;
  total_paid: number;
  purchased_at: string;
  expires_at: string | null;
  package: {
    name: string;
    lesson_count: number;
  };
  instructor: {
    id: string;
    hourly_rate: number;
    profile: {
      full_name: string;
      avatar_url: string | null;
    } | null;
  };
}

export interface InstructorCredits {
  instructor_id: string;
  instructor_name: string;
  avatar_url: string | null;
  total_credits: number;
  packages: PackageCredit[];
}

export function usePackageCredits() {
  const { user } = useAuth();
  const [credits, setCredits] = useState<InstructorCredits[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCredits, setTotalCredits] = useState(0);

  const fetchCredits = useCallback(async () => {
    if (!user) {
      setCredits([]);
      setTotalCredits(0);
      setLoading(false);
      return;
    }

    try {
      // Fetch active package purchases with remaining lessons
      const { data: purchases, error } = await supabase
        .from('package_purchases')
        .select(`
          id,
          instructor_id,
          lessons_remaining,
          lessons_used,
          total_paid,
          purchased_at,
          expires_at,
          package_id
        `)
        .eq('learner_id', user.id)
        .eq('status', 'active')
        .gt('lessons_remaining', 0)
        .order('purchased_at', { ascending: true });

      if (error) throw error;

      if (!purchases || purchases.length === 0) {
        setCredits([]);
        setTotalCredits(0);
        setLoading(false);
        return;
      }

      // Get unique instructor IDs and package IDs
      const instructorIds = [...new Set(purchases.map(p => p.instructor_id))];
      const packageIds = [...new Set(purchases.map(p => p.package_id))];

      // Fetch instructor profiles
      const { data: instructorProfiles } = await supabase
        .from('instructor_profiles')
        .select('id, user_id, hourly_rate')
        .in('id', instructorIds);

      const userIds = (instructorProfiles || []).map(i => i.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name, avatar_url')
        .in('user_id', userIds);

      // Fetch package details
      const { data: packages } = await supabase
        .from('lesson_packages')
        .select('id, name, lesson_count')
        .in('id', packageIds);

      // Create lookup maps
      const profilesMap = new Map(
        (profiles || []).map(p => [p.user_id, p])
      );
      const instructorsMap = new Map(
        (instructorProfiles || []).map(i => [
          i.id,
          {
            ...i,
            profile: profilesMap.get(i.user_id) || null
          }
        ])
      );
      const packagesMap = new Map(
        (packages || []).map(p => [p.id, p])
      );

      // Format purchases with instructor and package info
      const formattedPurchases: PackageCredit[] = purchases.map(purchase => ({
        id: purchase.id,
        instructor_id: purchase.instructor_id,
        lessons_remaining: purchase.lessons_remaining,
        lessons_used: purchase.lessons_used,
        total_paid: purchase.total_paid,
        purchased_at: purchase.purchased_at,
        expires_at: purchase.expires_at,
        package: packagesMap.get(purchase.package_id) || { name: 'Package', lesson_count: 0 },
        instructor: instructorsMap.get(purchase.instructor_id) || {
          id: purchase.instructor_id,
          hourly_rate: 0,
          profile: null
        }
      }));

      // Group by instructor
      const groupedByInstructor = formattedPurchases.reduce((acc, credit) => {
        const existing = acc.find(g => g.instructor_id === credit.instructor_id);
        if (existing) {
          existing.packages.push(credit);
          existing.total_credits += credit.lessons_remaining;
        } else {
          acc.push({
            instructor_id: credit.instructor_id,
            instructor_name: credit.instructor?.profile?.full_name || 'Instructor',
            avatar_url: credit.instructor?.profile?.avatar_url || null,
            total_credits: credit.lessons_remaining,
            packages: [credit]
          });
        }
        return acc;
      }, [] as InstructorCredits[]);

      const total = groupedByInstructor.reduce((sum, g) => sum + g.total_credits, 0);

      setCredits(groupedByInstructor);
      setTotalCredits(total);
    } catch (error) {
      console.error('Error fetching package credits:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchCredits();
  }, [fetchCredits]);

  const getCreditsForInstructor = useCallback((instructorId: string): number => {
    const instructorCredits = credits.find(c => c.instructor_id === instructorId);
    return instructorCredits?.total_credits || 0;
  }, [credits]);

  const getPackagesForInstructor = useCallback((instructorId: string): PackageCredit[] => {
    const instructorCredits = credits.find(c => c.instructor_id === instructorId);
    return instructorCredits?.packages || [];
  }, [credits]);

  return {
    credits,
    totalCredits,
    loading,
    refetch: fetchCredits,
    getCreditsForInstructor,
    getPackagesForInstructor
  };
}
