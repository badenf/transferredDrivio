import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface PaymentIntentResponse {
  clientSecret: string;
  paymentIntentId: string;
  commissionRate: number;
  commissionAmount: number;
  instructorPayout: number;
}

export function usePayments() {
  const [loading, setLoading] = useState(false);

  const createPaymentIntent = async (
    bookingId: string,
    instructorId: string,
    amount: number
  ): Promise<PaymentIntentResponse | null> => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error('Please sign in to continue');
        return null;
      }

      const { data, error } = await supabase.functions.invoke('create-payment-intent', {
        body: { bookingId, instructorId, amount },
      });

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error creating payment intent:', error);
      toast.error('Failed to create payment. Please try again.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handleCancellation = async (bookingId: string) => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error('Please sign in to continue');
        return null;
      }

      const { data, error } = await supabase.functions.invoke('handle-cancellation', {
        body: { bookingId },
      });

      if (error) throw error;
      
      if (data.cancellationType === 'free') {
        toast.success('Booking cancelled. Full refund processed.');
      } else if (data.cancellationType === 'late') {
        toast.info(`Late cancellation. £${data.refundAmount.toFixed(2)} refunded.`);
      } else {
        toast.warning('No-show. No refund available.');
      }
      
      return data;
    } catch (error) {
      console.error('Error handling cancellation:', error);
      toast.error('Failed to cancel booking. Please try again.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  return {
    loading,
    createPaymentIntent,
    handleCancellation,
  };
}
