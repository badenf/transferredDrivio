-- Add admin role to user_role enum (must be done separately)
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'admin';