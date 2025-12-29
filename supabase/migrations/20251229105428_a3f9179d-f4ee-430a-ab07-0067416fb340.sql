-- Add package_purchase_id to bookings table to track credit-based bookings
ALTER TABLE public.bookings 
ADD COLUMN package_purchase_id uuid REFERENCES public.package_purchases(id);

-- Create index for faster lookups
CREATE INDEX idx_bookings_package_purchase_id ON public.bookings(package_purchase_id);

-- Add lessons_used to package_purchases for auditing
ALTER TABLE public.package_purchases
ADD COLUMN lessons_used integer NOT NULL DEFAULT 0;

-- Add RLS policy for inserting package-based bookings
-- Users can create bookings using their own packages
CREATE POLICY "Learners can create credit bookings"
ON public.package_purchases
FOR UPDATE
USING (auth.uid() = learner_id)
WITH CHECK (auth.uid() = learner_id);