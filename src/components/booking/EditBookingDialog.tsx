import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { syncCalendarEvent } from '@/hooks/useCalendarSync';

interface EditBookingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  currentStatus: string;
  onUpdate: () => void;
}

export function EditBookingDialog({
  open,
  onOpenChange,
  bookingId,
  currentStatus,
  onUpdate,
}: EditBookingDialogProps) {
  const [newStatus, setNewStatus] = useState<string>('approved');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!newStatus) return;

    setIsSubmitting(true);
    try {
      if (currentStatus === 'completed') {
        // Use the edge function to properly undo completion
        const { data, error } = await supabase.functions.invoke('undo-lesson-completion', {
          body: { bookingId, newStatus },
        });

        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      } else {
        // For non-completed statuses, just update directly
        const { error } = await supabase
          .from('bookings')
          .update({ status: newStatus as 'approved' | 'pending' | 'cancelled' | 'declined' | 'completed' })
          .eq('id', bookingId);

        if (error) throw error;
      }

      // Sync to calendar based on new status
      if (newStatus === 'approved') {
        syncCalendarEvent({ bookingId, action: 'create' });
      } else if (newStatus === 'cancelled' || newStatus === 'declined') {
        syncCalendarEvent({ bookingId, action: 'delete' });
      }

      toast.success(`Booking status updated to ${newStatus}`);
      onUpdate();
      onOpenChange(false);
    } catch (error) {
      console.error('Error updating booking:', error);
      toast.error('Failed to update booking status');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Booking Status</DialogTitle>
          <DialogDescription>
            Change the status of this booking. This is useful if a lesson was marked as completed by mistake.
          </DialogDescription>
        </DialogHeader>

        {currentStatus === 'completed' && (
          <div className="flex items-start gap-3 rounded-lg border border-warning/50 bg-warning/10 p-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-warning" />
            <div className="text-sm">
              <p className="font-medium text-warning">Reversing a completion</p>
              <p className="text-muted-foreground">
                This will update the transaction record and adjust the completed lessons count.
              </p>
            </div>
          </div>
        )}

        <div className="space-y-4 py-4">
          <Label>New Status</Label>
          <RadioGroup value={newStatus} onValueChange={setNewStatus} className="space-y-3">
            <div className="flex items-center space-x-3 rounded-lg border p-3 hover:bg-muted/50">
              <RadioGroupItem value="approved" id="approved" />
              <Label htmlFor="approved" className="flex-1 cursor-pointer">
                <span className="font-medium">Approved</span>
                <p className="text-sm text-muted-foreground">
                  Mark as an upcoming confirmed lesson
                </p>
              </Label>
            </div>
            <div className="flex items-center space-x-3 rounded-lg border p-3 hover:bg-muted/50">
              <RadioGroupItem value="pending" id="pending" />
              <Label htmlFor="pending" className="flex-1 cursor-pointer">
                <span className="font-medium">Pending</span>
                <p className="text-sm text-muted-foreground">
                  Return to pending approval state
                </p>
              </Label>
            </div>
            <div className="flex items-center space-x-3 rounded-lg border p-3 hover:bg-muted/50">
              <RadioGroupItem value="cancelled" id="cancelled" />
              <Label htmlFor="cancelled" className="flex-1 cursor-pointer">
                <span className="font-medium">Cancelled</span>
                <p className="text-sm text-muted-foreground">
                  Mark as cancelled
                </p>
              </Label>
            </div>
          </RadioGroup>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || newStatus === currentStatus}>
            {isSubmitting ? 'Updating...' : 'Update Status'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
