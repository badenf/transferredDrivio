import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { syncCalendarEvent } from '@/hooks/useCalendarSync';

interface CancelBookingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  recurringGroupId: string | null;
  onCancel: () => void;
}

export function CancelBookingDialog({
  open,
  onOpenChange,
  bookingId,
  recurringGroupId,
  onCancel,
}: CancelBookingDialogProps) {
  const [isCancelling, setIsCancelling] = useState(false);
  const [showSeriesChoice, setShowSeriesChoice] = useState(false);

  const handleCancelSingle = async () => {
    setIsCancelling(true);
    try {
      const { error } = await supabase
        .from('bookings')
        .update({ status: 'cancelled' })
        .eq('id', bookingId);

      if (error) throw error;

      // Sync calendar deletion
      syncCalendarEvent({ bookingId, action: 'delete' });

      toast.success('Booking cancelled');
      onOpenChange(false);
      setShowSeriesChoice(false);
      onCancel();
    } catch (error) {
      console.error('Error cancelling booking:', error);
      toast.error('Failed to cancel booking');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCancelSeries = async () => {
    if (!recurringGroupId) return;

    setIsCancelling(true);
    try {
      const { error } = await supabase
        .from('bookings')
        .update({ status: 'cancelled' })
        .eq('recurring_group_id', recurringGroupId)
        .in('status', ['pending', 'approved']);

      if (error) throw error;

      toast.success('All bookings in the series cancelled');
      onOpenChange(false);
      setShowSeriesChoice(false);
      onCancel();
    } catch (error) {
      console.error('Error cancelling series:', error);
      toast.error('Failed to cancel series');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleConfirmClick = () => {
    if (recurringGroupId) {
      setShowSeriesChoice(true);
    } else {
      handleCancelSingle();
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setShowSeriesChoice(false);
    }
    onOpenChange(newOpen);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        {!showSeriesChoice ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel Booking</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to cancel this booking? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isCancelling}>Keep Booking</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmClick}
                disabled={isCancelling}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isCancelling ? 'Cancelling...' : 'Cancel Booking'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel Recurring Series</AlertDialogTitle>
              <AlertDialogDescription>
                This booking is part of a recurring series. Would you like to cancel just this lesson or all upcoming lessons in the series?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
              <AlertDialogCancel disabled={isCancelling} onClick={() => setShowSeriesChoice(false)}>
                Go Back
              </AlertDialogCancel>
              <Button
                variant="outline"
                onClick={handleCancelSingle}
                disabled={isCancelling}
              >
                {isCancelling ? 'Cancelling...' : 'Cancel This Lesson Only'}
              </Button>
              <Button
                variant="destructive"
                onClick={handleCancelSeries}
                disabled={isCancelling}
              >
                {isCancelling ? 'Cancelling...' : 'Cancel Entire Series'}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
