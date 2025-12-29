-- Fix PUBLIC_DATA_EXPOSURE: User Email Addresses Publicly Exposed
-- Drop the overly permissive existing policy
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;

-- Policy 1: Users can always view their own full profile
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT
USING (auth.uid() = user_id);

-- Policy 2: Authenticated users can view instructor profiles (for marketplace)
-- This exposes basic info but restricts to authenticated users viewing instructors only
CREATE POLICY "Authenticated users can view instructor profiles"
ON public.profiles FOR SELECT
USING (
  auth.uid() IS NOT NULL 
  AND user_id IN (SELECT user_id FROM instructor_profiles)
);

-- Policy 3: Users with bookings can view their counterpart's profile
-- Learners can see their instructor's profile, instructors can see their learner's profile
CREATE POLICY "Booking participants can view each other profiles"
ON public.profiles FOR SELECT
USING (
  auth.uid() IS NOT NULL
  AND (
    -- Learner can see instructor's profile via bookings
    user_id IN (
      SELECT ip.user_id 
      FROM bookings b
      JOIN instructor_profiles ip ON ip.id = b.instructor_id
      WHERE b.learner_id = auth.uid()
    )
    OR
    -- Instructor can see learner's profile via bookings
    user_id IN (
      SELECT b.learner_id
      FROM bookings b
      JOIN instructor_profiles ip ON ip.id = b.instructor_id
      WHERE ip.user_id = auth.uid()
    )
  )
);