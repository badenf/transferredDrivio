import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Ticket, User, ChevronRight } from 'lucide-react';
import { usePackageCredits } from '@/hooks/usePackageCredits';
import { format } from 'date-fns';

export function LearnerCredits() {
  const { credits, totalCredits, loading } = usePackageCredits();

  if (loading) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="flex items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (totalCredits === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Ticket className="mx-auto mb-4 h-12 w-12 text-muted-foreground/30" />
          <p className="mb-2 text-muted-foreground">No lesson credits available</p>
          <p className="mb-4 text-sm text-muted-foreground">
            Purchase a lesson package to save on lessons
          </p>
          <Button variant="outline" asChild>
            <Link to="/instructors">Find an Instructor</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary Card */}
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Ticket className="h-7 w-7" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Available Credits</p>
              <p className="text-3xl font-bold">{totalCredits} lessons</p>
              <p className="text-xs text-muted-foreground">
                Across {credits.length} instructor{credits.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Credits by Instructor */}
      <div className="space-y-3">
        {credits.map((instructorCredit) => (
          <Card key={instructorCredit.instructor_id}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-muted">
                    {instructorCredit.avatar_url ? (
                      <img
                        src={instructorCredit.avatar_url}
                        alt={instructorCredit.instructor_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div>
                    <p className="font-medium">{instructorCredit.instructor_name}</p>
                    <p className="text-sm text-muted-foreground">
                      {instructorCredit.total_credits} credit{instructorCredit.total_credits !== 1 ? 's' : ''} remaining
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-lg font-bold">
                    {instructorCredit.total_credits}
                  </Badge>
                  <Button variant="ghost" size="icon" asChild>
                    <Link to={`/instructor/${instructorCredit.instructor_id}`}>
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </div>

              {/* Package details */}
              {instructorCredit.packages.length > 0 && (
                <div className="mt-3 space-y-2 border-t pt-3">
                  {instructorCredit.packages.map((pkg) => (
                    <div key={pkg.id} className="flex items-center justify-between text-sm">
                      <div>
                        <span className="text-muted-foreground">{pkg.package.name}</span>
                        <span className="mx-2 text-muted-foreground">•</span>
                        <span className="text-muted-foreground">
                          {pkg.lessons_remaining}/{pkg.package.lesson_count} left
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        Purchased {format(new Date(pkg.purchased_at), 'MMM d, yyyy')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
