-- Platform settings table for commission rates and thresholds
CREATE TABLE public.platform_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  key text NOT NULL UNIQUE,
  value text NOT NULL,
  description text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Insert default platform settings
INSERT INTO public.platform_settings (key, value, description) VALUES
  ('base_commission_rate', '15', 'Standard commission percentage'),
  ('free_lesson_threshold', '5', 'Number of lessons at 0% commission'),
  ('pro_commission_rate', '10', 'Commission rate for Pro subscribers'),
  ('late_cancellation_charge', '50', 'Percentage charged for late cancellation'),
  ('cancellation_window_hours', '24', 'Hours before lesson for free cancellation');

-- Enable RLS
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- Everyone can read platform settings
CREATE POLICY "Platform settings are viewable by everyone"
ON public.platform_settings FOR SELECT USING (true);

-- Transactions table for tracking all financial movements
CREATE TABLE public.transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  booking_id uuid REFERENCES public.bookings(id),
  instructor_id uuid NOT NULL REFERENCES public.instructor_profiles(id),
  learner_id uuid NOT NULL,
  lesson_price numeric NOT NULL,
  commission_rate numeric NOT NULL,
  commission_amount numeric NOT NULL,
  instructor_payout numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  stripe_payment_intent_id text,
  stripe_transfer_id text,
  paid_at timestamp with time zone,
  transferred_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- Users can view their own transactions
CREATE POLICY "Learners can view their own transactions"
ON public.transactions FOR SELECT
USING (auth.uid() = learner_id);

CREATE POLICY "Instructors can view their own transactions"
ON public.transactions FOR SELECT
USING (EXISTS (
  SELECT 1 FROM instructor_profiles ip
  WHERE ip.id = transactions.instructor_id AND ip.user_id = auth.uid()
));

-- Lesson packages table for bundles
CREATE TABLE public.lesson_packages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  lesson_count integer NOT NULL,
  discount_percentage numeric NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Insert default packages
INSERT INTO public.lesson_packages (name, lesson_count, discount_percentage) VALUES
  ('Starter Pack', 5, 5),
  ('Value Pack', 10, 10),
  ('Intensive Week', 15, 12);

-- Enable RLS
ALTER TABLE public.lesson_packages ENABLE ROW LEVEL SECURITY;

-- Everyone can view active packages
CREATE POLICY "Lesson packages are viewable by everyone"
ON public.lesson_packages FOR SELECT USING (is_active = true);

-- Package purchases table
CREATE TABLE public.package_purchases (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  learner_id uuid NOT NULL,
  instructor_id uuid NOT NULL REFERENCES public.instructor_profiles(id),
  package_id uuid NOT NULL REFERENCES public.lesson_packages(id),
  lessons_remaining integer NOT NULL,
  total_paid numeric NOT NULL,
  stripe_payment_intent_id text,
  status text NOT NULL DEFAULT 'active',
  purchased_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone
);

-- Enable RLS
ALTER TABLE public.package_purchases ENABLE ROW LEVEL SECURITY;

-- Learners can view their own purchases
CREATE POLICY "Learners can view their package purchases"
ON public.package_purchases FOR SELECT
USING (auth.uid() = learner_id);

-- Instructors can view purchases for their services
CREATE POLICY "Instructors can view their package purchases"
ON public.package_purchases FOR SELECT
USING (EXISTS (
  SELECT 1 FROM instructor_profiles ip
  WHERE ip.id = package_purchases.instructor_id AND ip.user_id = auth.uid()
));

-- Add new columns to instructor_profiles
ALTER TABLE public.instructor_profiles
ADD COLUMN IF NOT EXISTS completed_lessons_count integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS subscription_tier text DEFAULT NULL,
ADD COLUMN IF NOT EXISTS stripe_connect_account_id text DEFAULT NULL,
ADD COLUMN IF NOT EXISTS stripe_connect_onboarded boolean DEFAULT false;

-- Create trigger for updated_at on new tables
CREATE TRIGGER update_platform_settings_updated_at
BEFORE UPDATE ON public.platform_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_transactions_updated_at
BEFORE UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();