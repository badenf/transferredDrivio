import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Info, AlertTriangle } from 'lucide-react';
import { usePlatformSettings } from '@/hooks/usePlatformSettings';

export function CancellationPolicy() {
  const { settings, loading } = usePlatformSettings();

  if (loading) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Info className="h-5 w-5" />
          Cancellation Policy
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-3">
          <Badge variant="secondary" className="bg-success/10 text-success shrink-0">
            Free
          </Badge>
          <p className="text-sm text-muted-foreground">
            Cancel up to {settings.cancellationWindowHours} hours before your lesson for a full refund.
          </p>
        </div>
        
        <div className="flex items-start gap-3">
          <Badge variant="secondary" className="bg-warning/10 text-warning shrink-0">
            Late
          </Badge>
          <p className="text-sm text-muted-foreground">
            Cancel within {settings.cancellationWindowHours} hours = {settings.lateCancellationCharge}% charge, rest refunded.
          </p>
        </div>
        
        <div className="flex items-start gap-3">
          <Badge variant="destructive" className="shrink-0">
            No-show
          </Badge>
          <p className="text-sm text-muted-foreground">
            No refund for missed lessons without cancellation.
          </p>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg bg-muted p-3">
          <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground">
            The platform automatically enforces these policies to protect both instructors and learners.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
