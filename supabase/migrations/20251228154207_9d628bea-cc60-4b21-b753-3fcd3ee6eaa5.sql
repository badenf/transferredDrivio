-- Add gender and languages fields to instructor_profiles
ALTER TABLE public.instructor_profiles
ADD COLUMN IF NOT EXISTS gender TEXT,
ADD COLUMN IF NOT EXISTS languages TEXT[] DEFAULT '{English}'::text[];