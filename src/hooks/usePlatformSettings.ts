import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface PlatformSettings {
  baseCommissionRate: number;
  freeThreshold: number;
  proCommissionRate: number;
  lateCancellationCharge: number;
  cancellationWindowHours: number;
}

export function usePlatformSettings() {
  const [settings, setSettings] = useState<PlatformSettings>({
    baseCommissionRate: 15,
    freeThreshold: 5,
    proCommissionRate: 10,
    lateCancellationCharge: 50,
    cancellationWindowHours: 24,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from('platform_settings')
        .select('key, value');

      if (error) throw error;

      if (data) {
        const settingsMap = data.reduce((acc, s) => ({ ...acc, [s.key]: s.value }), {} as Record<string, string>);
        setSettings({
          baseCommissionRate: parseFloat(settingsMap['base_commission_rate'] || '15'),
          freeThreshold: parseInt(settingsMap['free_lesson_threshold'] || '5'),
          proCommissionRate: parseFloat(settingsMap['pro_commission_rate'] || '10'),
          lateCancellationCharge: parseFloat(settingsMap['late_cancellation_charge'] || '50'),
          cancellationWindowHours: parseInt(settingsMap['cancellation_window_hours'] || '24'),
        });
      }
    } catch (error) {
      console.error('Error fetching platform settings:', error);
    } finally {
      setLoading(false);
    }
  };

  return { settings, loading };
}
