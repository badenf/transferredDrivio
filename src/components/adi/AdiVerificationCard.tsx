import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Shield, CheckCircle2, Clock, XCircle, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { z } from 'zod';

const adiBadgeSchema = z.string()
  .regex(/^\d{6}$/, 'ADI badge number must be exactly 6 digits');

interface AdiVerificationCardProps {
  userId: string;
  adiBadgeNumber: string | null;
  adiVerificationStatus: string;
  adiVerificationNotes: string | null;
  onUpdate: () => void;
}

export function AdiVerificationCard({
  userId,
  adiBadgeNumber,
  adiVerificationStatus,
  adiVerificationNotes,
  onUpdate,
}: AdiVerificationCardProps) {
  const [badgeNumber, setBadgeNumber] = useState(adiBadgeNumber || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canEdit = adiVerificationStatus === 'unverified' || adiVerificationStatus === 'rejected';

  const handleSubmitForVerification = async () => {
    try {
      const validation = adiBadgeSchema.safeParse(badgeNumber);
      if (!validation.success) {
        toast.error(validation.error.errors[0].message);
        return;
      }

      setIsSubmitting(true);

      const { error } = await supabase
        .from('instructor_profiles')
        .update({
          adi_badge_number: badgeNumber,
          adi_verification_status: 'pending',
          adi_verification_notes: null,
        })
        .eq('user_id', userId);

      if (error) throw error;

      toast.success('ADI badge submitted for verification');
      onUpdate();
    } catch (error) {
      console.error('Error submitting ADI badge:', error);
      toast.error('Failed to submit ADI badge for verification');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = () => {
    switch (adiVerificationStatus) {
      case 'verified':
        return (
          <Badge className="bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Verified
          </Badge>
        );
      case 'pending':
        return (
          <Badge variant="secondary" className="bg-amber-500/10 text-amber-600 hover:bg-amber-500/20">
            <Clock className="mr-1 h-3 w-3" />
            Pending Review
          </Badge>
        );
      case 'rejected':
        return (
          <Badge variant="destructive" className="bg-destructive/10 text-destructive hover:bg-destructive/20">
            <XCircle className="mr-1 h-3 w-3" />
            Rejected
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-muted-foreground">
            <AlertCircle className="mr-1 h-3 w-3" />
            Not Verified
          </Badge>
        );
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          ADI Verification
        </CardTitle>
        <CardDescription>
          Submit your DVSA Approved Driving Instructor badge number for verification
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Verification Status</span>
          {getStatusBadge()}
        </div>

        {adiVerificationStatus === 'rejected' && adiVerificationNotes && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>Rejection reason:</strong> {adiVerificationNotes}
            </AlertDescription>
          </Alert>
        )}

        {adiVerificationStatus === 'verified' && (
          <Alert className="border-emerald-200 bg-emerald-50 text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <AlertDescription>
              Your ADI badge has been verified. This badge is displayed on your public profile.
            </AlertDescription>
          </Alert>
        )}

        {adiVerificationStatus === 'pending' && (
          <Alert className="border-amber-200 bg-amber-50 text-amber-800">
            <Clock className="h-4 w-4" />
            <AlertDescription>
              Your ADI badge is currently under review. We'll notify you once verification is complete.
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="adi_badge">ADI Badge Number</Label>
          <Input
            id="adi_badge"
            value={badgeNumber}
            onChange={(e) => setBadgeNumber(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="e.g. 123456"
            maxLength={6}
            disabled={!canEdit}
            className="font-mono"
          />
          <p className="text-xs text-muted-foreground">
            Your 6-digit ADI badge number can be found on your green ADI badge
          </p>
        </div>

        {canEdit && (
          <Button
            onClick={handleSubmitForVerification}
            disabled={isSubmitting || badgeNumber.length !== 6}
            className="w-full"
          >
            {isSubmitting ? (
              <>
                <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Submitting...
              </>
            ) : (
              <>
                <Shield className="mr-2 h-4 w-4" />
                Submit for Verification
              </>
            )}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
