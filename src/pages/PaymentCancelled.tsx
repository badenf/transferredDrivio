import { Link, useSearchParams } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { XCircle } from "lucide-react";

const PaymentCancelled = () => {
  const [searchParams] = useSearchParams();
  const instructorId = searchParams.get("instructor");

  return (
    <Layout>
      <div className="container mx-auto px-4 py-12 max-w-lg">
        <Card>
          <CardContent className="p-8 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-destructive/10 mb-4">
              <XCircle className="h-8 w-8 text-destructive" />
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">Payment Cancelled</h1>
            <p className="text-muted-foreground mb-6">
              Your payment was not completed. No charges have been made.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              {instructorId ? (
                <Button asChild className="flex-1">
                  <Link to={`/instructor/${instructorId}`}>Try Again</Link>
                </Button>
              ) : null}
              <Button asChild variant="outline" className="flex-1">
                <Link to="/instructors">Browse Instructors</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
};

export default PaymentCancelled;
