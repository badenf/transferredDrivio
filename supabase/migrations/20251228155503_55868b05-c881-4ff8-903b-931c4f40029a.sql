-- Add recurring booking support
ALTER TABLE public.bookings 
ADD COLUMN recurring_group_id uuid,
ADD COLUMN recurrence_type text CHECK (recurrence_type IN ('weekly', 'biweekly'));

-- Add index for efficient querying of recurring bookings
CREATE INDEX idx_bookings_recurring_group ON public.bookings(recurring_group_id) WHERE recurring_group_id IS NOT NULL;