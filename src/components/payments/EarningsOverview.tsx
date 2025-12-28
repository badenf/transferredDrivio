import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TrendingUp, DollarSign, Percent, Calendar, BarChart3 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subWeeks, subMonths, eachDayOfInterval, eachWeekOfInterval, isSameDay, isWithinInterval } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid, Legend } from 'recharts';

interface Transaction {
  id: string;
  lesson_price: number;
  commission_rate: number;
  commission_amount: number;
  instructor_payout: number;
  status: string;
  paid_at: string | null;
  transferred_at: string | null;
  created_at: string;
}

interface EarningsOverviewProps {
  instructorId: string;
}

export function EarningsOverview({ instructorId }: EarningsOverviewProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTransactions();
  }, [instructorId]);

  const fetchTransactions = async () => {
    try {
      // Fetch all transactions for charts
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('instructor_id', instructorId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAllTransactions(data || []);
      setTransactions((data || []).slice(0, 10));
    } catch (error) {
      console.error('Error fetching transactions:', error);
    } finally {
      setLoading(false);
    }
  };

  const completedTransactions = allTransactions.filter(t => t.status === 'completed' || t.status === 'paid');
  const totalEarnings = completedTransactions.reduce((sum, t) => sum + Number(t.instructor_payout), 0);
  const totalCommission = completedTransactions.reduce((sum, t) => sum + Number(t.commission_amount), 0);
  const averageCommission = completedTransactions.length > 0
    ? completedTransactions.reduce((sum, t) => sum + Number(t.commission_rate), 0) / completedTransactions.length
    : 0;

  // Calculate this week's earnings
  const now = new Date();
  const thisWeekStart = startOfWeek(now, { weekStartsOn: 1 });
  const thisWeekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const thisWeekTransactions = completedTransactions.filter(t => {
    const date = new Date(t.created_at);
    return isWithinInterval(date, { start: thisWeekStart, end: thisWeekEnd });
  });
  const thisWeekEarnings = thisWeekTransactions.reduce((sum, t) => sum + Number(t.instructor_payout), 0);

  // Calculate this month's earnings
  const thisMonthStart = startOfMonth(now);
  const thisMonthEnd = endOfMonth(now);
  const thisMonthTransactions = completedTransactions.filter(t => {
    const date = new Date(t.created_at);
    return isWithinInterval(date, { start: thisMonthStart, end: thisMonthEnd });
  });
  const thisMonthEarnings = thisMonthTransactions.reduce((sum, t) => sum + Number(t.instructor_payout), 0);

  // Weekly chart data (last 7 days)
  const weeklyChartData = eachDayOfInterval({
    start: subWeeks(now, 1),
    end: now
  }).map(day => {
    const dayTransactions = completedTransactions.filter(t => 
      isSameDay(new Date(t.created_at), day)
    );
    const earnings = dayTransactions.reduce((sum, t) => sum + Number(t.instructor_payout), 0);
    const lessons = dayTransactions.length;
    return {
      date: format(day, 'EEE'),
      fullDate: format(day, 'MMM d'),
      earnings,
      lessons
    };
  });

  // Monthly chart data (last 4 weeks)
  const monthlyChartData = eachWeekOfInterval({
    start: subMonths(now, 1),
    end: now
  }, { weekStartsOn: 1 }).map((weekStart, index) => {
    const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
    const weekTransactions = completedTransactions.filter(t => {
      const date = new Date(t.created_at);
      return isWithinInterval(date, { start: weekStart, end: weekEnd });
    });
    const earnings = weekTransactions.reduce((sum, t) => sum + Number(t.instructor_payout), 0);
    const lessons = weekTransactions.length;
    return {
      week: `Week ${index + 1}`,
      dateRange: `${format(weekStart, 'MMM d')} - ${format(weekEnd, 'MMM d')}`,
      earnings,
      lessons
    };
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
      case 'paid':
        return <Badge className="bg-success/10 text-success">Paid</Badge>;
      case 'pending':
        return <Badge variant="outline">Pending</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">Cancelled</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="flex justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-success/10 text-success">
                <DollarSign className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Earnings</p>
                <p className="text-2xl font-bold">£{totalEarnings.toFixed(2)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-blue-500">
                <Calendar className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">This Week</p>
                <p className="text-2xl font-bold">£{thisWeekEarnings.toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">{thisWeekTransactions.length} lessons</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
                <BarChart3 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">This Month</p>
                <p className="text-2xl font-bold">£{thisMonthEarnings.toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">{thisMonthTransactions.length} lessons</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Percent className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Avg Commission</p>
                <p className="text-2xl font-bold">{averageCommission.toFixed(1)}%</p>
                <p className="text-xs text-muted-foreground">£{totalCommission.toFixed(2)} total fees</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Earnings Charts */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Earnings Overview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="weekly">
            <TabsList className="mb-4">
              <TabsTrigger value="weekly">Last 7 Days</TabsTrigger>
              <TabsTrigger value="monthly">Last 4 Weeks</TabsTrigger>
            </TabsList>

            <TabsContent value="weekly">
              {weeklyChartData.some(d => d.earnings > 0) ? (
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyChartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis 
                        dataKey="date" 
                        className="text-xs"
                        tick={{ fill: 'hsl(var(--muted-foreground))' }}
                      />
                      <YAxis 
                        className="text-xs"
                        tick={{ fill: 'hsl(var(--muted-foreground))' }}
                        tickFormatter={(value) => `£${value}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }}
                        labelFormatter={(label, payload) => {
                          if (payload && payload[0]) {
                            return payload[0].payload.fullDate;
                          }
                          return label;
                        }}
                        formatter={(value: number, name: string) => {
                          if (name === 'earnings') return [`£${value.toFixed(2)}`, 'Earnings'];
                          return [value, 'Lessons'];
                        }}
                      />
                      <Legend />
                      <Bar 
                        dataKey="earnings" 
                        name="Earnings" 
                        fill="hsl(var(--success))" 
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar 
                        dataKey="lessons" 
                        name="Lessons" 
                        fill="hsl(var(--primary))" 
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-[300px] items-center justify-center text-muted-foreground">
                  No earnings data for the last 7 days
                </div>
              )}
            </TabsContent>

            <TabsContent value="monthly">
              {monthlyChartData.some(d => d.earnings > 0) ? (
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={monthlyChartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis 
                        dataKey="week" 
                        className="text-xs"
                        tick={{ fill: 'hsl(var(--muted-foreground))' }}
                      />
                      <YAxis 
                        className="text-xs"
                        tick={{ fill: 'hsl(var(--muted-foreground))' }}
                        tickFormatter={(value) => `£${value}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }}
                        labelFormatter={(label, payload) => {
                          if (payload && payload[0]) {
                            return payload[0].payload.dateRange;
                          }
                          return label;
                        }}
                        formatter={(value: number, name: string) => {
                          if (name === 'earnings') return [`£${value.toFixed(2)}`, 'Earnings'];
                          return [value, 'Lessons'];
                        }}
                      />
                      <Legend />
                      <Line 
                        type="monotone" 
                        dataKey="earnings" 
                        name="Earnings"
                        stroke="hsl(var(--success))" 
                        strokeWidth={2}
                        dot={{ fill: 'hsl(var(--success))', strokeWidth: 2 }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="lessons" 
                        name="Lessons"
                        stroke="hsl(var(--primary))" 
                        strokeWidth={2}
                        dot={{ fill: 'hsl(var(--primary))', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-[300px] items-center justify-center text-muted-foreground">
                  No earnings data for the last 4 weeks
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Recent Transactions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Recent Transactions
          </CardTitle>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              No transactions yet. Complete lessons to see your earnings.
            </p>
          ) : (
            <div className="space-y-4">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0"
                >
                  <div>
                    <p className="font-medium">£{Number(tx.lesson_price).toFixed(2)} lesson</p>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(tx.created_at), 'MMM d, yyyy')} • {tx.commission_rate}% fee
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-success">+£{Number(tx.instructor_payout).toFixed(2)}</p>
                    {getStatusBadge(tx.status)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
