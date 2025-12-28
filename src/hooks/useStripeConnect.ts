import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export function useStripeConnect() {
  const [loading, setLoading] = useState(false);

  const createConnectAccount = async (): Promise<string | null> => {
    setLoading(true);
    try {
      // Refresh and then get the updated session to ensure token is current
      await supabase.auth.refreshSession();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        toast.error('Please sign in to continue');
        return null;
      }

      const { data, error } = await supabase.functions.invoke('create-connect-account');

      if (error) throw error;
      return data.url;
    } catch (error) {
      console.error('Error creating Connect account:', error);
      toast.error('Failed to start payment setup. Please try again.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const getConnectDashboardLink = async (): Promise<string | null> => {
    setLoading(true);
    try {
      // Refresh and then get the updated session to ensure token is current
      await supabase.auth.refreshSession();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        toast.error('Please sign in to continue');
        return null;
      }

      const { data, error } = await supabase.functions.invoke('get-connect-dashboard-link');

      if (error) throw error;
      return data.url;
    } catch (error) {
      console.error('Error getting dashboard link:', error);
      toast.error('Failed to open payment dashboard. Please try again.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  return {
    loading,
    createConnectAccount,
    getConnectDashboardLink,
  };
}
