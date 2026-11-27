import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { Ticket } from "@/lib/types";
import { formatDate, titleCase } from "@/lib/utils";

function TicketCard({ t }: { t: Ticket }) {
  const qc = useQueryClient();
  const [reply, setReply] = useState(t.response ?? "");
  const [status, setStatus] = useState(t.status === "open" ? "resolved" : t.status);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await api.post(`/admin/helpdesk/${t.id}/reply`, { response: reply, status });
      toast.success("Reply sent to the applicant");
      qc.invalidateQueries({ queryKey: ["admin-helpdesk"] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-navy">{t.subject}</p>
            <p className="text-xs text-muted-foreground">{t.user_name} · {t.user_email} · {titleCase(t.category)} · {formatDate(t.created_at, true)}</p>
          </div>
          <StatusBadge status={t.status} />
        </div>
        <p className="whitespace-pre-line text-sm">{t.message}</p>
        <Textarea rows={3} placeholder="Write a reply" value={reply} onChange={(e) => setReply(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
            {["in_progress", "resolved", "closed"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
          </Select>
          <Button onClick={send} loading={busy} disabled={reply.trim().length < 3}>Send reply</Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function HelpdeskAdminPage() {
  const [status, setStatus] = useState("open");
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin-helpdesk", status],
    queryFn: async () => (await api.get<Ticket[]>("/admin/helpdesk", { params: { status: status || undefined } })).data,
  });
  return (
    <>
      <PageHeader title="Helpdesk" description="Queries raised by applicants." actions={
        <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All tickets</option>
          {["open", "in_progress", "resolved", "closed"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </Select>
      } />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : !data?.length ? <EmptyState title="No tickets here" /> : (
        <div className="space-y-3">{data.map((t) => <TicketCard key={t.id} t={t} />)}</div>
      )}
    </>
  );
}
