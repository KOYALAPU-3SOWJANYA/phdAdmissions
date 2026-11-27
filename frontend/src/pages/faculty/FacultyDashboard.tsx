import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ClipboardCheck, ClipboardList, Heart, Users } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingState, PageHeader, StatCard } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Interview } from "@/lib/types";
import { formatDate, titleCase } from "@/lib/utils";

interface FacultyDash { pending: number; submitted: number; preferred_by: number; available_vacancies: number; current_scholars: number; upcoming_interviews: Interview[] }

export default function FacultyDashboard() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["faculty-dashboard"], queryFn: async () => (await api.get<FacultyDash>("/faculty/dashboard")).data, retry: false });
  if (isLoading) return <LoadingState />;
  if (error) {
    return (
      <>
        <PageHeader title={`Welcome, ${user?.full_name}`} />
        {errorMessage(error).includes("No supervisor profile") ? (
          <Alert variant="warning" title="Supervisor profile not linked">Ask the super admin to link your login to your supervisor profile under Supervisors.</Alert>
        ) : <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      </>
    );
  }
  if (!data) return null;
  return (
    <>
      <PageHeader title={`Welcome, ${user?.full_name}`} description="Review research proposals and evaluate applicants assigned to you." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending evaluations" value={<Link to="/faculty/assignments?status=assigned" className="hover:underline">{data.pending}</Link>} icon={<ClipboardList />} accent="amber" />
        <StatCard label="Submitted evaluations" value={data.submitted} icon={<ClipboardCheck />} accent="green" />
        <StatCard label="Applicants who chose you" value={data.preferred_by} icon={<Heart />} accent="gold" />
        <StatCard label="Scholars / vacancies left" value={`${data.current_scholars} / ${data.available_vacancies}`} icon={<Users />} />
      </div>
      <Card className="mt-5">
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="h-4 w-4" /> Upcoming interviews of your applicants</CardTitle></CardHeader>
        <CardContent>
          {data.upcoming_interviews.length === 0 ? <p className="text-sm text-muted-foreground">No upcoming interviews.</p> : (
            <ul className="divide-y text-sm">
              {data.upcoming_interviews.map((i) => (
                <li key={i.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <Link to={`/faculty/applications/${i.application_id}`} className="text-secondary hover:underline">{formatDate(i.scheduled_at, true)}</Link>
                  <span className="text-muted-foreground">{titleCase(i.mode)} · {i.venue_or_link}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
