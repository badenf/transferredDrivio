import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export function useCheckout() {
  const [loading, setLoading] = useState(false);

  const createCheckoutSession = async (
    bookingIds: string | string[],
    instructorId: string,
    totalAmount: number,
    instructorName: string
  ): Promise<string | null> => {
    setLoading(true);
    try {
      // Refresh session to ensure valid JWT
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) {
        toast.error('Please sign in to continue');
        return null;
      }

      // Ensure we have a fresh token
      const { error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError) {
        console.error('Session refresh error:', refreshError);
      }

      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { bookingIds, instructorId, totalAmount, instructorName },
      });

      if (error) throw error;
      
      if (data.error) {
        toast.error(data.error);
        return null;
      }

      return data.url;
    } catch (error) {
      console.error('Error creating checkout session:', error);
      toast.error('Failed to start checkout. Please try again.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const redirectToCheckout = async (
    bookingIds: string | string[],
    instructorId: string,
    totalAmount: number,
    instructorName: string
  ) => {
    const url = await createCheckoutSession(bookingIds, instructorId, totalAmount, instructorName);
    if (url) {
      window.location.href = url;
    }
  };

  return {
    loading,
    createCheckoutSession,
    redirectToCheckout,
  };
}
