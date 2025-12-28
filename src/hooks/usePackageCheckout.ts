import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface PackageCheckoutParams {
  packageId: string;
  instructorId: string;
  totalAmount: number;
  packageName: string;
  lessonCount: number;
}

export function usePackageCheckout() {
  const [loading, setLoading] = useState(false);

  const createPackageCheckout = async (params: PackageCheckoutParams): Promise<string | null> => {
    setLoading(true);
    try {
      // Refresh session to get a fresh JWT
      const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError || !refreshData.session) {
        toast.error('Please sign in to continue');
        return null;
      }

      const { data, error } = await supabase.functions.invoke('create-package-checkout', {
        body: params,
      });

      if (error) throw error;
      
      if (data.error) {
        toast.error(data.error);
        return null;
      }

      return data.url;
    } catch (error) {
      console.error('Error creating package checkout:', error);
      toast.error('Failed to start checkout. Please try again.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const redirectToPackageCheckout = async (params: PackageCheckoutParams) => {
    const url = await createPackageCheckout(params);
    if (url) {
      window.location.href = url;
    }
  };

  return {
    loading,
    createPackageCheckout,
    redirectToPackageCheckout,
  };
}
