import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CreditCard, ExternalLink, CheckCircle, AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { useStripeConnect } from '@/hooks/useStripeConnect';

interface StripeConnectCardProps {
  isOnboarded: boolean;
  completedLessons: number;
  freeThreshold: number;
  onRefresh?: () => void;
}

export function StripeConnectCard({
  isOnboarded: initialIsOnboarded,
  completedLessons,
  freeThreshold,
  onRefresh,
}: StripeConnectCardProps) {
  const { loading, checkConnectStatus, createConnectAccount, getConnectDashboardLink } = useStripeConnect();
  const [isOnboarded, setIsOnboarded] = useState(initialIsOnboarded);
  const [checking, setChecking] = useState(false);

  // Check status on mount and when returning from Stripe
  useEffect(() => {
    const checkStatus = async () => {
      setChecking(true);
      const status = await checkConnectStatus();
      if (status) {
        setIsOnboarded(status.isOnboarded);
        if (status.isOnboarded && !initialIsOnboarded && onRefresh) {
          // Status changed, refresh the parent component
          onRefresh();
        }
      }
      setChecking(false);
    };

    checkStatus();
  }, [initialIsOnboarded]);

  const lessonsRemaining = Math.max(0, freeThreshold - completedLessons);
  const inFreePeriod = lessonsRemaining > 0;

  const handleSetupPayments = async () => {
    const url = await createConnectAccount();
    if (url) {
      window.open(url, '_blank');
    }
  };

  const handleOpenDashboard = async () => {
    const url = await getConnectDashboardLink();
    if (url) {
      window.open(url, '_blank');
    }
  };

  const handleRefreshStatus = async () => {
    setChecking(true);
    const status = await checkConnectStatus();
    if (status) {
      setIsOnboarded(status.isOnboarded);
      if (status.isOnboarded && onRefresh) {
        onRefresh();
      }
    }
    setChecking(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Payment Setup
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleRefreshStatus}
            disabled={checking}
            title="Refresh status"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {checking && !isOnboarded ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Checking payment status...</span>
          </div>
        ) : isOnboarded ? (
          <>
            <div className="flex items-center gap-2 text-success">
              <CheckCircle className="h-5 w-5" />
              <span className="font-medium">Payments connected</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Your payment account is set up and ready to receive earnings.
            </p>
            <Button 
              variant="outline" 
              className="w-full"
              onClick={handleOpenDashboard}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ExternalLink className="mr-2 h-4 w-4" />
              )}
              View Payment Dashboard
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-warning">
              <AlertCircle className="h-5 w-5" />
              <span className="font-medium">Setup required</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Connect your bank account to receive payments from lessons.
            </p>
            <Button 
              className="w-full"
              onClick={handleSetupPayments}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="mr-2 h-4 w-4" />
              )}
              Set Up Payments
            </Button>
          </>
        )}

        <div className="border-t pt-4">
          <h4 className="text-sm font-medium mb-2">Commission Status</h4>
          {inFreePeriod ? (
            <div className="space-y-2">
              <Badge variant="secondary" className="bg-success/10 text-success">
                0% Commission
              </Badge>
              <p className="text-sm text-muted-foreground">
                {lessonsRemaining} more lesson{lessonsRemaining !== 1 ? 's' : ''} at 0% commission!
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <Badge variant="outline">15% Commission</Badge>
              <p className="text-sm text-muted-foreground">
                Standard platform fee applies to each completed lesson.
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
