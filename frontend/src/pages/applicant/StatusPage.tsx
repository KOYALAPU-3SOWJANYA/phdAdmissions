import { Link } from "react-router-dom";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, InfoRow, LoadingState, PageHeader, ProgressTracker, StatusBadge } from "@/components/common";
import { useMyApplication } from "@/hooks/queries";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { StartApplication } from "./StartApplication";

export default function StatusPage() {
  const { data: detail, isLoading, error, refetch } = useMyApplication();
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;
  if (!detail) return <StartApplication />;
  const app = detail.application;
  const d = detail.decision;

  return (
    <>
      <PageHeader title="Application status" description="This page updates automatically as the admission office processes your application." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Progress tracker</CardTitle></CardHeader>
          <CardContent><ProgressTracker stages={detail.tracker} /></CardContent>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
            <CardContent>
              <dl className="divide-y">
                <InfoRow label="Application number" value={app.application_number ?? "Not submitted"} />
                <InfoRow label="Programme" value={app.program?.name} />
                <InfoRow label="Submitted on" value={formatDate(app.submitted_at, true)} />
                <InfoRow label="Overall status" value={<StatusBadge status={app.status} />} />
                <InfoRow label="Eligibility" value={<StatusBadge status={app.eligibility_status} />} />
                <InfoRow label="Entrance exam" value={<StatusBadge status={app.exam_status} />} />
                <InfoRow label="Allocated supervisor" value={detail.allocated_supervisor} />
                <InfoRow label="Enrollment number" value={app.enrollment_number} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Admission decision</CardTitle></CardHeader>
            <CardContent>
              {d ? (
                <dl className="divide-y">
                  <InfoRow label="Decision" value={<StatusBadge status={d.decision} />} />
                  <InfoRow label="Merit rank" value={d.merit_rank} />
                  <InfoRow label="Remarks" value={d.remarks} />
                  {d.offer_letter_number && <InfoRow label="Offer letter" value={<Link to="/applicant" className="text-secondary hover:underline">Download from dashboard</Link>} />}
                </dl>
              ) : (
                <Alert variant="info">The decision has not been published yet. You will be notified by email and on the portal.</Alert>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
