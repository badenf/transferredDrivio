import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface ConnectStatus {
  isOnboarded: boolean;
  hasAccount: boolean;
  detailsSubmitted?: boolean;
  chargesEnabled?: boolean;
}

export function useStripeConnect() {
  const [loading, setLoading] = useState(false);

  const checkConnectStatus = async (): Promise<ConnectStatus | null> => {
    try {
      await supabase.auth.refreshSession();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        return null;
      }

      const { data, error } = await supabase.functions.invoke('check-connect-status', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) throw error;
      return data as ConnectStatus;
    } catch (error) {
      console.error('Error checking Connect status:', error);
      return null;
    }
  };

  const createConnectAccount = async (): Promise<string | null> => {
    setLoading(true);
    try {
      await supabase.auth.refreshSession();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        toast.error('Please sign in to continue');
        return null;
      }

      const { data, error } = await supabase.functions.invoke('create-connect-account', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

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
      await supabase.auth.refreshSession();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        toast.error('Please sign in to continue');
        return null;
      }

      const { data, error } = await supabase.functions.invoke('get-connect-dashboard-link', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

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
    checkConnectStatus,
    createConnectAccount,
    getConnectDashboardLink,
  };
}
