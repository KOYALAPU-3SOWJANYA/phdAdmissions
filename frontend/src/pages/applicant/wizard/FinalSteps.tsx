import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { CheckCircle2, ChevronLeft, ChevronRight, CreditCard, Download, Send } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApplicationPreview } from "@/components/ApplicationPreview";
import { DocumentUploader } from "@/components/DocumentUploader";
import { StatusBadge } from "@/components/common";
import { usePayment } from "@/hooks/usePayment";
import { api, downloadProtectedFile, errorMessage, missingItems } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { ApplicationDetail } from "@/lib/types";
import { formatMoney } from "@/lib/utils";
import type { StepProps } from "./shared";

function MissingList({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <Alert variant="warning" title="Complete these items before submitting">
      <ul className="list-disc space-y-0.5 pl-4">
        {items.map((m) => <li key={m}>{m}</li>)}
      </ul>
    </Alert>
  );
}

export function DocumentsStep({ detail, goTo, step }: StepProps) {
  const next = async () => {
    await api.patch("/applicant/application/step", { current_step: step + 1 }).catch(() => undefined);
    goTo(step + 1);
  };
  return (
    <div>
      <DocumentUploader detail={detail} />
      <div className="mt-6 flex justify-between border-t pt-5">
        <Button variant="ghost" onClick={() => goTo(step - 1)}><ChevronLeft /> Previous</Button>
        <Button onClick={next}>Continue to preview <ChevronRight /></Button>
      </div>
    </div>
  );
}

export function PreviewStep({ detail, goTo, step }: StepProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [accepted, setAccepted] = useState(detail.application.declaration_accepted);
  const [saving, setSaving] = useState(false);
  const nonPaymentMissing = detail.missing_items.filter((m) => !m.startsWith("Payment"));

  const proceed = async () => {
    if (!accepted) return toast.error("Accept the declaration to continue");
    setSaving(true);
    try {
      const { data } = await api.post<ApplicationDetail>("/applicant/application/declaration", { accepted: true });
      qc.setQueryData(["my-application"], data);
      goTo(step + 1);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <MissingList items={nonPaymentMissing} />
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => downloadProtectedFile("/applicant/application/pdf", "application-preview.pdf").catch((e) => toast.error(errorMessage(e)))}>
          <Download /> Download preview PDF
        </Button>
      </div>
      <ApplicationPreview detail={detail} name={user?.full_name ?? ""} email={user?.email ?? ""} mobile={user?.mobile ?? null} onEdit={goTo} />
      <Card className="border-gold/50 bg-gold-50/40">
        <CardHeader><CardTitle>Declaration and consent</CardTitle></CardHeader>
        <CardContent>
          <label className="flex items-start gap-3 text-sm leading-relaxed">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-navy" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span>
              I declare that all information given in this application is true, complete and correct to the best of my knowledge. I understand that
              any false information or document will lead to cancellation of my candidature or admission at any stage. I consent to the university
              processing my personal data for the purpose of admission.
            </span>
          </label>
        </CardContent>
      </Card>
      <div className="flex justify-between border-t pt-5">
        <Button variant="ghost" onClick={() => goTo(step - 1)}><ChevronLeft /> Previous</Button>
        <Button onClick={proceed} loading={saving} disabled={!accepted}>Continue to payment <ChevronRight /></Button>
      </div>
    </div>
  );
}

export function PaymentSubmitStep({ detail, goTo, step }: StepProps) {
  const qc = useQueryClient();
  const app = detail.application;
  const { pay, busy, dialog } = usePayment();
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const paid = app.payment_status === "paid";
  const receipt = app.payments.find((p) => p.purpose === "application_fee" && p.status === "paid");

  const submit = async () => {
    setSubmitting(true);
    setMissing([]);
    try {
      const { data } = await api.post<ApplicationDetail>("/applicant/application/submit");
      qc.setQueryData(["my-application"], data);
      await qc.invalidateQueries({ queryKey: ["unread-count"] });
      setConfirm(false);
      toast.success(`Application ${data.application.application_number} submitted`);
    } catch (e) {
      setMissing(missingItems(e));
      toast.error(errorMessage(e));
      setConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {dialog}
      {app.correction_note && <Alert variant="warning" title="Correction requested by the admission office">{app.correction_note}</Alert>}
      <MissingList items={missing.length ? missing : detail.missing_items.filter((m) => !m.startsWith("Payment"))} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="h-4 w-4" /> Application fee</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span>Programme</span><b className="text-right">{app.program?.name ?? "-"}</b></div>
            <div className="flex justify-between"><span>Category</span><b>{app.applicant.category ?? "-"}</b></div>
            <div className="flex justify-between text-base"><span>Amount</span><b className="text-navy">{formatMoney(detail.application_fee)}</b></div>
            <div className="flex items-center justify-between"><span>Status</span><StatusBadge status={app.payment_status} /></div>
            {paid ? (
              receipt && (
                <Button variant="outline" className="w-full" onClick={() => downloadProtectedFile(`/payments/${receipt.id}/receipt`, `receipt-${receipt.receipt_number}.pdf`)}>
                  <Download /> Download receipt {receipt.receipt_number}
                </Button>
              )
            ) : (
              <Button variant="gold" className="w-full" onClick={() => pay("application_fee")} loading={busy} disabled={!app.program}>
                Pay {formatMoney(detail.application_fee)} now
              </Button>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Send className="h-4 w-4" /> Final submission</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              After final submission your application is locked and a unique application number is generated. You can still re-upload documents
              if the admission office asks for it.
            </p>
            <ul className="space-y-1">
              <li className="flex items-center gap-2"><CheckCircle2 className={paid ? "h-4 w-4 text-success" : "h-4 w-4 text-muted-foreground"} /> Fee paid</li>
              <li className="flex items-center gap-2"><CheckCircle2 className={app.declaration_accepted ? "h-4 w-4 text-success" : "h-4 w-4 text-muted-foreground"} /> Declaration accepted</li>
              <li className="flex items-center gap-2"><CheckCircle2 className={detail.missing_items.length === 0 ? "h-4 w-4 text-success" : "h-4 w-4 text-muted-foreground"} /> All sections complete</li>
            </ul>
            <Button className="w-full" onClick={() => setConfirm(true)} disabled={!paid || !app.declaration_accepted || detail.missing_items.length > 0}>
              Submit application
            </Button>
          </CardContent>
        </Card>
      </div>
      <div className="flex justify-start border-t pt-5">
        <Button variant="ghost" onClick={() => goTo(step - 1)}><ChevronLeft /> Previous</Button>
      </div>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit your application?</DialogTitle>
            <DialogDescription>Once submitted you cannot edit the application unless the admission office unlocks it for correction.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>Review again</Button>
            <Button onClick={submit} loading={submitting}>Yes, submit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function SubmittedView({ detail }: { detail: ApplicationDetail }) {
  const { user } = useAuth();
  const app = detail.application;
  return (
    <div className="space-y-5">
      <Card className="border-green-200 bg-green-50/60">
        <CardContent className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center">
          <CheckCircle2 className="h-10 w-10 text-success" />
          <div className="flex-1">
            <p className="text-lg font-semibold text-navy">Application submitted</p>
            <p className="text-sm text-muted-foreground">
              Application number <b className="text-navy">{app.application_number}</b>. The form is locked. Track progress on your dashboard.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => downloadProtectedFile("/applicant/application/pdf", `${app.application_number}.pdf`).catch((e) => toast.error(errorMessage(e)))}>
              <Download /> Application PDF
            </Button>
            <Button asChild><Link to="/applicant/status">Track status</Link></Button>
          </div>
        </CardContent>
      </Card>
      <ApplicationPreview detail={detail} name={user?.full_name ?? ""} email={user?.email ?? ""} mobile={user?.mobile ?? null} />
    </div>
  );
}
