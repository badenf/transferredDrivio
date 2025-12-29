-- Create enum for calendar providers
CREATE TYPE public.calendar_provider AS ENUM ('google', 'outlook');

-- Create calendar_connections table for storing OAuth tokens
CREATE TABLE public.calendar_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  instructor_id UUID NOT NULL REFERENCES public.instructor_profiles(id) ON DELETE CASCADE,
  provider calendar_provider NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  token_expires_at TIMESTAMP WITH TIME ZONE,
  calendar_id TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (instructor_id, provider)
);

-- Add calendar event IDs to bookings table
ALTER TABLE public.bookings 
ADD COLUMN google_event_id TEXT,
ADD COLUMN outlook_event_id TEXT;

-- Enable RLS on calendar_connections
ALTER TABLE public.calendar_connections ENABLE ROW LEVEL SECURITY;

-- RLS policies for calendar_connections
CREATE POLICY "Instructors can view their own calendar connections"
ON public.calendar_connections
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.instructor_profiles ip
    WHERE ip.id = calendar_connections.instructor_id
    AND ip.user_id = auth.uid()
  )
);

CREATE POLICY "Instructors can insert their own calendar connections"
ON public.calendar_connections
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.instructor_profiles ip
    WHERE ip.id = calendar_connections.instructor_id
    AND ip.user_id = auth.uid()
  )
);

CREATE POLICY "Instructors can update their own calendar connections"
ON public.calendar_connections
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.instructor_profiles ip
    WHERE ip.id = calendar_connections.instructor_id
    AND ip.user_id = auth.uid()
  )
);

CREATE POLICY "Instructors can delete their own calendar connections"
ON public.calendar_connections
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.instructor_profiles ip
    WHERE ip.id = calendar_connections.instructor_id
    AND ip.user_id = auth.uid()
  )
);

-- Create trigger for updated_at
CREATE TRIGGER update_calendar_connections_updated_at
BEFORE UPDATE ON public.calendar_connections
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();