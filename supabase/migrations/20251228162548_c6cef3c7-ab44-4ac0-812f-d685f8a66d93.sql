-- Create favourites table for learners to save their preferred instructors
CREATE TABLE public.favourites (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  learner_id uuid NOT NULL,
  instructor_id uuid NOT NULL REFERENCES public.instructor_profiles(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(learner_id, instructor_id)
);

-- Enable Row Level Security
ALTER TABLE public.favourites ENABLE ROW LEVEL SECURITY;

-- Learners can view their own favourites
CREATE POLICY "Learners can view their own favourites"
ON public.favourites
FOR SELECT
USING (auth.uid() = learner_id);

-- Learners can add favourites
CREATE POLICY "Learners can add favourites"
ON public.favourites
FOR INSERT
WITH CHECK (auth.uid() = learner_id);

-- Learners can remove their own favourites
CREATE POLICY "Learners can remove their own favourites"
ON public.favourites
FOR DELETE
USING (auth.uid() = learner_id);