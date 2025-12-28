import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Package, Percent, Loader2, ShoppingCart } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { usePackageCheckout } from '@/hooks/usePackageCheckout';
import { toast } from 'sonner';

interface LessonPackage {
  id: string;
  name: string;
  lesson_count: number;
  discount_percentage: number;
}

interface LessonPackagesProps {
  hourlyRate: number;
  instructorId: string;
}

export function LessonPackages({ hourlyRate, instructorId }: LessonPackagesProps) {
  const { user, userRole } = useAuth();
  const { loading: checkoutLoading, redirectToPackageCheckout } = usePackageCheckout();
  const [packages, setPackages] = useState<LessonPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);

  useEffect(() => {
    fetchPackages();
  }, []);

  const fetchPackages = async () => {
    try {
      const { data, error } = await supabase
        .from('lesson_packages')
        .select('*')
        .eq('is_active', true)
        .order('lesson_count', { ascending: true });

      if (error) throw error;
      setPackages(data || []);
    } catch (error) {
      console.error('Error fetching packages:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculatePrice = (pkg: LessonPackage) => {
    const fullPrice = hourlyRate * pkg.lesson_count;
    const discount = fullPrice * (pkg.discount_percentage / 100);
    return {
      fullPrice,
      discountedPrice: fullPrice - discount,
      savings: discount,
    };
  };

  const handlePurchase = async (pkg: LessonPackage) => {
    if (!user) {
      toast.error('Please sign in to purchase packages');
      return;
    }

    if (userRole !== 'learner') {
      toast.error('Only learners can purchase packages');
      return;
    }

    const { discountedPrice } = calculatePrice(pkg);
    setPurchasingId(pkg.id);

    await redirectToPackageCheckout({
      packageId: pkg.id,
      instructorId,
      totalAmount: discountedPrice,
      packageName: pkg.name,
      lessonCount: pkg.lesson_count,
    });

    setPurchasingId(null);
  };

  if (loading) {
    return null;
  }

  if (packages.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Package className="h-5 w-5" />
          Lesson Packages
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {packages.map((pkg) => {
            const { fullPrice, discountedPrice, savings } = calculatePrice(pkg);
            const isPurchasing = purchasingId === pkg.id;
            
            return (
              <div
                key={pkg.id}
                className="flex items-center justify-between rounded-lg border p-4 hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-medium">{pkg.name}</h4>
                    <Badge variant="secondary" className="bg-green-500/10 text-green-600">
                      <Percent className="mr-1 h-3 w-3" />
                      {pkg.discount_percentage}% off
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {pkg.lesson_count} lessons
                  </p>
                </div>
                
                <div className="text-right mr-4">
                  <p className="text-sm text-muted-foreground line-through">
                    £{fullPrice.toFixed(2)}
                  </p>
                  <p className="text-lg font-bold">£{discountedPrice.toFixed(2)}</p>
                  <p className="text-xs text-green-600">Save £{savings.toFixed(2)}</p>
                </div>

                <Button
                  size="sm"
                  disabled={isPurchasing || checkoutLoading || !user}
                  onClick={() => handlePurchase(pkg)}
                >
                  {isPurchasing ? (
                    <>
                      <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                      Processing
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="mr-1 h-4 w-4" />
                      Buy
                    </>
                  )}
                </Button>
              </div>
            );
          })}
        </div>
        
        <p className="mt-4 text-xs text-muted-foreground text-center">
          Packages can be used for lessons with this instructor. No expiry date.
        </p>
      </CardContent>
    </Card>
  );
}
