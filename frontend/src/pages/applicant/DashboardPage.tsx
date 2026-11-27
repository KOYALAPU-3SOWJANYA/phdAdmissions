import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, BadgeCheck, CalendarClock, CreditCard, Download, FileCheck2, Hash, PartyPopper } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingState, PageHeader, ProgressTracker, StatCard, StatusBadge } from "@/components/common";
import { useMyApplication } from "@/hooks/queries";
import { usePayment } from "@/hooks/usePayment";
import { downloadProtectedFile, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { FORM_STEPS } from "@/lib/constants";
import { formatDate, formatMoney, titleCase } from "@/lib/utils";
import { StartApplication } from "./StartApplication";

export default function ApplicantDashboard() {
  const { user } = useAuth();
  const { data: detail, isLoading, error, refetch } = useMyApplication();
  const { pay, busy, dialog } = usePayment();

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  const first = user?.full_name.split(" ")[0];
  if (!detail) {
    return (
      <>
        <PageHeader title={`Welcome, ${first}`} description="Start your PhD application when you are ready." />
        <StartApplication />
      </>
    );
  }

  const app = detail.application;
  const decision = detail.decision;
  const offer = decision && ["selected", "provisionally_selected"].includes(decision.decision);
  const nextInterview = detail.interviews.find((i) => i.status === "scheduled");

  return (
    <>
      {dialog}
      <PageHeader
        title={`Welcome, ${first}`}
        description={`${app.cycle.name}${app.program ? ` · ${app.program.name}` : ""}`}
        actions={
          detail.is_editable ? (
            <Button asChild>
              <Link to={`/applicant/application?step=${app.current_step}`}>
                Continue application <ArrowRight />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" onClick={() => downloadProtectedFile("/applicant/application/pdf", `${app.application_number}.pdf`).catch((e) => toast.error(errorMessage(e)))}>
              <Download /> Application PDF
            </Button>
          )
        }
      />

      {app.status === "correction_requested" && (
        <Alert variant="warning" className="mb-4" title="Correction requested">
          {app.correction_note} <Link to="/applicant/application" className="font-medium underline">Open the form</Link>, fix it and submit again.
        </Alert>
      )}
      {app.documents.some((d) => d.is_current && d.status === "reupload_requested") && (
        <Alert variant="warning" className="mb-4" title="Document re-upload requested">
          One or more documents need to be uploaded again. <Link to="/applicant/documents" className="font-medium underline">Go to documents</Link>
        </Alert>
      )}

      {offer && (
        <Card className="mb-5 border-gold bg-gradient-to-r from-gold-50 to-white">
          <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center">
            <PartyPopper className="h-10 w-10 text-gold-700" />
            <div className="flex-1">
              <p className="text-lg font-semibold text-navy">Congratulations! You are {titleCase(decision!.decision).toLowerCase()}.</p>
              <p className="text-sm text-muted-foreground">
                {app.status === "enrolled"
                  ? `You are enrolled. Enrollment number ${app.enrollment_number}.`
                  : app.admission_fee_status === "paid"
                    ? "Admission fee received. The admission office will complete your enrollment shortly."
                    : `Download your admission letter and pay the admission fee of ${formatMoney(app.program?.admission_fee)} to confirm your seat.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => downloadProtectedFile("/applicant/admission-letter", `admission-letter-${app.application_number}.pdf`).catch((e) => toast.error(errorMessage(e)))}>
                <Download /> Admission letter
              </Button>
              {app.admission_fee_status !== "paid" && (
                <Button variant="gold" onClick={() => pay("admission_fee")} loading={busy}>Pay admission fee</Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Application number" value={app.application_number ?? "Draft"} icon={<Hash />} hint={app.submitted_at ? `Submitted ${formatDate(app.submitted_at)}` : `Step ${app.current_step} of ${FORM_STEPS.length}`} />
        <StatCard label="Application status" value={<StatusBadge status={app.status} className="text-sm" />} icon={<BadgeCheck />} accent="blue" />
        <StatCard label="Payment status" value={<StatusBadge status={app.payment_status} className="text-sm" />} icon={<CreditCard />} accent="green" hint={detail.application_fee ? formatMoney(detail.application_fee) : undefined} />
        <StatCard label="Document verification" value={<StatusBadge status={app.doc_verification_status} className="text-sm" />} icon={<FileCheck2 />} accent="amber" />
        <StatCard label="Interview" value={<StatusBadge status={app.interview_status} className="text-sm" />} icon={<CalendarClock />} accent="gold" hint={nextInterview ? formatDate(nextInterview.scheduled_at, true) : undefined} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>Application progress</CardTitle></CardHeader>
          <CardContent><ProgressTracker stages={detail.tracker} /></CardContent>
        </Card>
        <div className="space-y-5 lg:col-span-2">
          {detail.is_editable && detail.missing_items.length > 0 && (
            <Card>
              <CardHeader><CardTitle>To do before submission</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {detail.missing_items.map((m) => (
                    <li key={m} className="flex items-start gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-warning" /> {m}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          {nextInterview && (
            <Card>
              <CardHeader><CardTitle>Upcoming interview</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p><b>{formatDate(nextInterview.scheduled_at, true)}</b> · {titleCase(nextInterview.mode)}</p>
                <p className="break-all text-muted-foreground">{nextInterview.venue_or_link}</p>
                <Link to="/applicant/interview" className="text-secondary hover:underline">View details</Link>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>Important dates</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {app.cycle.important_dates.map((d) => (
                  <li key={d.label} className="flex justify-between py-2"><span>{d.label}</span><span className="text-muted-foreground">{formatDate(d.date)}</span></li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
