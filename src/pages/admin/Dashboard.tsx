import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Shield, CheckCircle2, XCircle, Clock, User, ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface InstructorProfile {
  id: string;
  user_id: string;
  adi_badge_number: string | null;
  adi_verification_status: string;
  adi_verification_notes: string | null;
  adi_verified_at: string | null;
  created_at: string;
  profile: {
    full_name: string;
    email: string;
  } | null;
}

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const navigate = useNavigate();

  const [instructors, setInstructors] = useState<InstructorProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending');
  
  // Dialog state
  const [selectedInstructor, setSelectedInstructor] = useState<InstructorProfile | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject' | null>(null);
  const [rejectionNotes, setRejectionNotes] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!authLoading && !adminLoading) {
      if (!user || !isAdmin) {
        navigate('/');
        return;
      }
      fetchInstructors();
    }
  }, [user, isAdmin, authLoading, adminLoading, navigate]);

  const fetchInstructors = async () => {
    try {
      const { data: instructorData, error } = await supabase
        .from('instructor_profiles')
        .select('id, user_id, adi_badge_number, adi_verification_status, adi_verification_notes, adi_verified_at, created_at')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Fetch profiles for all instructors
      const userIds = (instructorData || []).map(i => i.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name, email')
        .in('user_id', userIds);

      const profileMap = new Map(
        (profiles || []).map(p => [p.user_id, p])
      );

      const formattedInstructors = (instructorData || []).map(instructor => ({
        ...instructor,
        profile: profileMap.get(instructor.user_id) || null,
      }));

      setInstructors(formattedInstructors);
    } catch (error) {
      console.error('Error fetching instructors:', error);
      toast.error('Failed to load instructors');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedInstructor) return;

    setIsProcessing(true);
    try {
      const { error } = await supabase
        .from('instructor_profiles')
        .update({
          adi_verification_status: 'verified',
          adi_verified_at: new Date().toISOString(),
          adi_verification_notes: null,
        })
        .eq('id', selectedInstructor.id);

      if (error) throw error;

      toast.success('ADI badge verified successfully');
      setSelectedInstructor(null);
      setActionType(null);
      fetchInstructors();
    } catch (error) {
      console.error('Error approving ADI:', error);
      toast.error('Failed to approve ADI badge');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!selectedInstructor || !rejectionNotes.trim()) {
      toast.error('Please provide a reason for rejection');
      return;
    }

    setIsProcessing(true);
    try {
      const { error } = await supabase
        .from('instructor_profiles')
        .update({
          adi_verification_status: 'rejected',
          adi_verification_notes: rejectionNotes.trim(),
        })
        .eq('id', selectedInstructor.id);

      if (error) throw error;

      toast.success('ADI badge rejected');
      setSelectedInstructor(null);
      setActionType(null);
      setRejectionNotes('');
      fetchInstructors();
    } catch (error) {
      console.error('Error rejecting ADI:', error);
      toast.error('Failed to reject ADI badge');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRevoke = async (instructor: InstructorProfile) => {
    try {
      const { error } = await supabase
        .from('instructor_profiles')
        .update({
          adi_verification_status: 'unverified',
          adi_verified_at: null,
          adi_verification_notes: 'Verification revoked by admin',
        })
        .eq('id', instructor.id);

      if (error) throw error;

      toast.success('Verification revoked');
      fetchInstructors();
    } catch (error) {
      console.error('Error revoking verification:', error);
      toast.error('Failed to revoke verification');
    }
  };

  const getFilteredInstructors = () => {
    switch (activeTab) {
      case 'pending':
        return instructors.filter(i => i.adi_verification_status === 'pending');
      case 'verified':
        return instructors.filter(i => i.adi_verification_status === 'verified');
      case 'rejected':
        return instructors.filter(i => i.adi_verification_status === 'rejected');
      default:
        return instructors;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'verified':
        return (
          <Badge className="bg-emerald-500/10 text-emerald-600">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Verified
          </Badge>
        );
      case 'pending':
        return (
          <Badge variant="secondary" className="bg-amber-500/10 text-amber-600">
            <Clock className="mr-1 h-3 w-3" />
            Pending
          </Badge>
        );
      case 'rejected':
        return (
          <Badge variant="destructive" className="bg-destructive/10 text-destructive">
            <XCircle className="mr-1 h-3 w-3" />
            Rejected
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-muted-foreground">
            Unverified
          </Badge>
        );
    }
  };

  const pendingCount = instructors.filter(i => i.adi_verification_status === 'pending').length;

  if (authLoading || adminLoading || loading) {
    return (
      <Layout showFooter={false}>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </Layout>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <Layout showFooter={false}>
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Admin Dashboard</h1>
              <p className="text-muted-foreground">Manage ADI verification requests</p>
            </div>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>ADI Verification Requests</CardTitle>
            <CardDescription>
              Review and manage instructor ADI badge verification requests
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="mb-4">
                <TabsTrigger value="pending" className="relative">
                  Pending
                  {pendingCount > 0 && (
                    <span className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs text-primary-foreground">
                      {pendingCount}
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="verified">Verified</TabsTrigger>
                <TabsTrigger value="rejected">Rejected</TabsTrigger>
                <TabsTrigger value="all">All</TabsTrigger>
              </TabsList>

              <TabsContent value={activeTab}>
                {getFilteredInstructors().length === 0 ? (
                  <div className="py-12 text-center text-muted-foreground">
                    <User className="mx-auto mb-4 h-12 w-12 opacity-50" />
                    <p>No instructors found in this category</p>
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Instructor</TableHead>
                          <TableHead>ADI Badge</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Submitted</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {getFilteredInstructors().map((instructor) => (
                          <TableRow key={instructor.id}>
                            <TableCell>
                              <div>
                                <p className="font-medium">
                                  {instructor.profile?.full_name || 'Unknown'}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  {instructor.profile?.email}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell>
                              <code className="rounded bg-muted px-2 py-1 text-sm">
                                {instructor.adi_badge_number || 'N/A'}
                              </code>
                            </TableCell>
                            <TableCell>{getStatusBadge(instructor.adi_verification_status)}</TableCell>
                            <TableCell>
                              {format(new Date(instructor.created_at), 'dd MMM yyyy')}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => window.open(`/instructor/${instructor.id}`, '_blank')}
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </Button>
                                {instructor.adi_verification_status === 'pending' && (
                                  <>
                                    <Button
                                      size="sm"
                                      onClick={() => {
                                        setSelectedInstructor(instructor);
                                        setActionType('approve');
                                      }}
                                    >
                                      <CheckCircle2 className="mr-1 h-4 w-4" />
                                      Approve
                                    </Button>
                                    <Button
                                      variant="destructive"
                                      size="sm"
                                      onClick={() => {
                                        setSelectedInstructor(instructor);
                                        setActionType('reject');
                                      }}
                                    >
                                      <XCircle className="mr-1 h-4 w-4" />
                                      Reject
                                    </Button>
                                  </>
                                )}
                                {instructor.adi_verification_status === 'verified' && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleRevoke(instructor)}
                                  >
                                    Revoke
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Approve Dialog */}
        <Dialog open={actionType === 'approve'} onOpenChange={() => setActionType(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Approve ADI Verification</DialogTitle>
              <DialogDescription>
                Are you sure you want to approve the ADI badge for{' '}
                <strong>{selectedInstructor?.profile?.full_name}</strong>?
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <p className="text-sm text-muted-foreground">
                ADI Badge Number:{' '}
                <code className="rounded bg-muted px-2 py-1">
                  {selectedInstructor?.adi_badge_number}
                </code>
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setActionType(null)}>
                Cancel
              </Button>
              <Button onClick={handleApprove} disabled={isProcessing}>
                {isProcessing ? 'Processing...' : 'Approve'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Reject Dialog */}
        <Dialog open={actionType === 'reject'} onOpenChange={() => setActionType(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reject ADI Verification</DialogTitle>
              <DialogDescription>
                Provide a reason for rejecting the ADI badge for{' '}
                <strong>{selectedInstructor?.profile?.full_name}</strong>.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="rejection-notes">Rejection Reason</Label>
                <Textarea
                  id="rejection-notes"
                  value={rejectionNotes}
                  onChange={(e) => setRejectionNotes(e.target.value)}
                  placeholder="e.g. Badge number does not match DVSA records"
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setActionType(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleReject}
                disabled={isProcessing || !rejectionNotes.trim()}
              >
                {isProcessing ? 'Processing...' : 'Reject'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
}
