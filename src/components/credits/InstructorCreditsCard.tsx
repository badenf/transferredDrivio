import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Ticket, User, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

interface LearnerCredit {
  learner_id: string;
  learner_name: string;
  total_credits: number;
  packages: {
    id: string;
    package_name: string;
    lessons_remaining: number;
    purchased_at: string;
  }[];
}

interface InstructorCreditsCardProps {
  instructorId: string;
}

export function InstructorCreditsCard({ instructorId }: InstructorCreditsCardProps) {
  const [credits, setCredits] = useState<LearnerCredit[]>([]);
  const [totalCredits, setTotalCredits] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (instructorId) {
      fetchCredits();
    }
  }, [instructorId]);

  const fetchCredits = async () => {
    try {
      // Fetch active package purchases for this instructor
      const { data: purchases, error } = await supabase
        .from('package_purchases')
        .select(`
          id,
          learner_id,
          lessons_remaining,
          purchased_at,
          package_id
        `)
        .eq('instructor_id', instructorId)
        .eq('status', 'active')
        .gt('lessons_remaining', 0)
        .order('purchased_at', { ascending: true });

      if (error) throw error;

      if (!purchases || purchases.length === 0) {
        setCredits([]);
        setTotalCredits(0);
        setLoading(false);
        return;
      }

      // Get unique learner IDs and package IDs
      const learnerIds = [...new Set(purchases.map(p => p.learner_id))];
      const packageIds = [...new Set(purchases.map(p => p.package_id))];

      // Fetch learner profiles
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', learnerIds);

      // Fetch package details
      const { data: packages } = await supabase
        .from('lesson_packages')
        .select('id, name')
        .in('id', packageIds);

      const profilesMap = new Map(
        (profiles || []).map(p => [p.user_id, p.full_name])
      );
      const packagesMap = new Map(
        (packages || []).map(p => [p.id, p.name])
      );

      // Group by learner
      const groupedByLearner = purchases.reduce((acc, purchase) => {
        const existing = acc.find(g => g.learner_id === purchase.learner_id);
        const packageInfo = {
          id: purchase.id,
          package_name: packagesMap.get(purchase.package_id) || 'Package',
          lessons_remaining: purchase.lessons_remaining,
          purchased_at: purchase.purchased_at
        };

        if (existing) {
          existing.packages.push(packageInfo);
          existing.total_credits += purchase.lessons_remaining;
        } else {
          acc.push({
            learner_id: purchase.learner_id,
            learner_name: profilesMap.get(purchase.learner_id) || 'Learner',
            total_credits: purchase.lessons_remaining,
            packages: [packageInfo]
          });
        }
        return acc;
      }, [] as LearnerCredit[]);

      const total = groupedByLearner.reduce((sum, g) => sum + g.total_credits, 0);

      setCredits(groupedByLearner);
      setTotalCredits(total);
    } catch (error) {
      console.error('Error fetching instructor credits:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Ticket className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Pending Credits</p>
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card>
        <CardContent className="p-6">
          <CollapsibleTrigger asChild>
            <button className="flex w-full items-center justify-between text-left">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Ticket className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Pending Credits</p>
                  <p className="text-2xl font-bold">{totalCredits}</p>
                </div>
              </div>
              {totalCredits > 0 && (
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </Button>
              )}
            </button>
          </CollapsibleTrigger>

          <CollapsibleContent>
            {credits.length > 0 && (
              <div className="mt-4 space-y-3 border-t pt-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Credits by learner ({credits.length} learner{credits.length !== 1 ? 's' : ''})
                </p>
                {credits.map((learnerCredit) => (
                  <div key={learnerCredit.learner_id} className="flex items-center justify-between rounded-lg bg-muted/50 p-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                        <User className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">{learnerCredit.learner_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {learnerCredit.packages.length} package{learnerCredit.packages.length !== 1 ? 's' : ''}
                        </p>
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-sm font-bold">
                      {learnerCredit.total_credits}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CollapsibleContent>
        </CardContent>
      </Card>
    </Collapsible>
  );
}
