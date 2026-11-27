import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarClock, ClipboardList, FileClock, GraduationCap, IndianRupee, LifeBuoy, UserCheck, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatCard } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { Dashboard } from "@/lib/types";
import { formatDate, formatMoney, titleCase } from "@/lib/utils";

const COLORS = ["#142B50", "#1D4ED8", "#D6A84B", "#16A34A", "#F59E0B", "#DC2626", "#6D28D9", "#0891B2"];

export default function AdminDashboard() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await api.get<Dashboard>("/admin/dashboard")).data,
  });
  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;
  const t = data.totals;

  return (
    <>
      <PageHeader title="Admission dashboard" description={data.cycle ? `${data.cycle.name} · ${formatDate(data.cycle.start_date)} to ${formatDate(data.cycle.end_date)}` : "No active cycle"} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered applicants" value={t.registered_applicants} icon={<Users />} />
        <StatCard label="Submitted applications" value={t.submitted} icon={<ClipboardList />} accent="blue" hint={`${t.drafts} drafts in progress`} />
        <StatCard label="Pending verification" value={t.pending_verification} icon={<FileClock />} accent="amber" />
        <StatCard label="Verified eligible" value={t.verified} icon={<UserCheck />} accent="green" />
        <StatCard label="Interviews scheduled" value={t.interviews_scheduled} icon={<CalendarClock />} accent="gold" />
        <StatCard label="Enrolled" value={t.enrolled} icon={<GraduationCap />} accent="green" />
        <StatCard label="Fees collected" value={formatMoney(t.fees_collected)} icon={<IndianRupee />} accent="navy" />
        <StatCard label="Open helpdesk tickets" value={<Link to="/admin/helpdesk" className="hover:underline">{t.open_tickets}</Link>} icon={<LifeBuoy />} accent="amber" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Submissions in the last 30 days</CardTitle></CardHeader>
          <CardContent className="h-72">
            {data.timeline.length === 0 ? <EmptyState title="No submissions yet" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.timeline.map((d) => ({ ...d, label: formatDate(d.date) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="label" fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip />
                  <Line type="monotone" dataKey="count" name="Applications" stroke="#1D4ED8" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Applications by status</CardTitle></CardHeader>
          <CardContent className="h-72">
            {data.by_status.length === 0 ? <EmptyState title="No applications yet" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.by_status.map((s) => ({ ...s, label: titleCase(s.status) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="label" fontSize={11} interval={0} angle={-20} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="count" name="Applications" fill="#142B50" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Applications by programme</CardTitle></CardHeader>
          <CardContent className="h-72">
            {data.by_program.length === 0 ? <EmptyState title="No submitted applications" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.by_program.map((p) => ({ ...p, label: `${p.department} ${p.program.includes("Part") ? "PT" : "FT"}` }))} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis type="number" allowDecimals={false} fontSize={11} />
                  <YAxis dataKey="label" type="category" width={70} fontSize={11} />
                  <Tooltip formatter={(v) => [v, "Applications"]} labelFormatter={(_, p) => (p?.[0]?.payload as { program?: string })?.program ?? ""} />
                  <Bar dataKey="count" fill="#D6A84B" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Category and decisions</CardTitle></CardHeader>
          <CardContent className="grid h-72 grid-cols-2">
            {data.by_category.length === 0 ? <EmptyState title="No data" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.by_category} dataKey="count" nameKey="category" outerRadius={80} label>
                    {data.by_category.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
            {data.decisions.length === 0 ? <div className="flex items-center justify-center text-sm text-muted-foreground">No decisions yet</div> : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.decisions.map((d) => ({ ...d, label: titleCase(d.decision) }))} dataKey="count" nameKey="label" innerRadius={45} outerRadius={80}>
                    {data.decisions.map((_, i) => <Cell key={i} fill={COLORS[(i + 3) % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
