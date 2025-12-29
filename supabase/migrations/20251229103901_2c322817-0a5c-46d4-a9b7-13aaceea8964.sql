-- Add ADI verification columns to instructor_profiles
ALTER TABLE public.instructor_profiles 
ADD COLUMN IF NOT EXISTS adi_badge_number text,
ADD COLUMN IF NOT EXISTS adi_verification_status text NOT NULL DEFAULT 'unverified',
ADD COLUMN IF NOT EXISTS adi_verified_at timestamp with time zone,
ADD COLUMN IF NOT EXISTS adi_verification_notes text;

-- Add check constraint for adi_verification_status values
ALTER TABLE public.instructor_profiles 
DROP CONSTRAINT IF EXISTS check_adi_verification_status;

ALTER TABLE public.instructor_profiles 
ADD CONSTRAINT check_adi_verification_status 
CHECK (adi_verification_status IN ('unverified', 'pending', 'verified', 'rejected'));

-- Create index for faster lookups of pending verifications
CREATE INDEX IF NOT EXISTS idx_instructor_profiles_adi_status 
ON public.instructor_profiles(adi_verification_status) 
WHERE adi_verification_status = 'pending';

-- Update RLS policy for instructor_profiles to allow admins to update verification status
DROP POLICY IF EXISTS "Admins can update verification status" ON public.instructor_profiles;
CREATE POLICY "Admins can update verification status"
ON public.instructor_profiles
FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

-- Allow admins to view all instructor profiles (they already can via existing policy, but this is explicit for admin-specific features)
DROP POLICY IF EXISTS "Admins can view all instructor profiles" ON public.instructor_profiles;
CREATE POLICY "Admins can view all instructor profiles"
ON public.instructor_profiles
FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));