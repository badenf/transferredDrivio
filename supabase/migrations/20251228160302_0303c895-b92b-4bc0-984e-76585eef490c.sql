-- Create waiting list table
CREATE TABLE public.waiting_list (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  instructor_id uuid NOT NULL,
  learner_id uuid NOT NULL,
  preferred_date date NOT NULL,
  preferred_time time without time zone NOT NULL,
  message text,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'notified', 'booked', 'expired')),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  notified_at timestamp with time zone
);

-- Enable RLS
ALTER TABLE public.waiting_list ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Learners can view their own waiting list entries"
ON public.waiting_list
FOR SELECT
USING (auth.uid() = learner_id);

CREATE POLICY "Learners can join waiting lists"
ON public.waiting_list
FOR INSERT
WITH CHECK (auth.uid() = learner_id);

CREATE POLICY "Learners can remove themselves from waiting lists"
ON public.waiting_list
FOR DELETE
USING (auth.uid() = learner_id);

CREATE POLICY "Instructors can view their waiting list"
ON public.waiting_list
FOR SELECT
USING (EXISTS (
  SELECT 1 FROM instructor_profiles ip
  WHERE ip.id = waiting_list.instructor_id
  AND ip.user_id = auth.uid()
));

CREATE POLICY "Instructors can update waiting list status"
ON public.waiting_list
FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM instructor_profiles ip
  WHERE ip.id = waiting_list.instructor_id
  AND ip.user_id = auth.uid()
));

-- Add index for efficient querying
CREATE INDEX idx_waiting_list_instructor ON public.waiting_list(instructor_id, status);
CREATE INDEX idx_waiting_list_learner ON public.waiting_list(learner_id);