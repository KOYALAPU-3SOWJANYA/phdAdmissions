import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { MeritRow, Program } from "@/lib/types";

export default function MeritListPage() {
  const qc = useQueryClient();
  const [programId, setProgramId] = useState("");
  const [confirm, setConfirm] = useState(false);
  const { data: programs = [] } = useQuery({ queryKey: ["admin-programs"], queryFn: async () => (await api.get<Program[]>("/admin/programs")).data });
  const program = programs.find((p) => p.id === programId);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["merit", programId],
    queryFn: async () => (await api.get<MeritRow[]>("/admin/merit-list", { params: { program_id: programId } })).data,
    enabled: !!programId,
  });
  const publish = useMutation({
    mutationFn: async () => (await api.post("/admin/merit-list/publish", { program_id: programId })).data,
    onSuccess: (r: { message: string }) => {
      toast.success(r.message);
      setConfirm(false);
      qc.invalidateQueries({ queryKey: ["merit", programId] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const offers = data?.filter((r) => r.decision === "selected" || r.decision === "provisionally_selected").length ?? 0;
  const unpublished = data?.filter((r) => r.decision && r.decision !== "pending_review" && !r.is_published).length ?? 0;

  return (
    <>
      <PageHeader title="Merit list & results" description="Ranked by the weighted score of entrance exam, proposal evaluation and interview." />
      <Card className="mb-4">
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <div className="flex-1">
            <Select value={programId} onChange={(e) => setProgramId(e.target.value)}>
              <option value="">Select a programme</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </div>
          {program && <span className="text-sm text-muted-foreground">Seats: <b className="text-foreground">{program.total_seats}</b> · Offers recorded: <b className="text-foreground">{offers}</b></span>}
          <Button variant="gold" disabled={!programId || unpublished === 0} onClick={() => setConfirm(true)}><Megaphone /> Publish results ({unpublished})</Button>
        </CardContent>
      </Card>
      {!programId ? <EmptyState title="Choose a programme" description="The merit list shows every eligible applicant of the programme." /> : isLoading ? <LoadingState /> : error ? (
        <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState title="No eligible applicants yet" description="Applicants appear here once they are marked eligible." />
      ) : (
        <>
          {program && offers > program.total_seats && <Alert variant="warning" className="mb-4">Offers ({offers}) exceed available seats ({program.total_seats}). Publishing will be blocked.</Alert>}
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead><TableHead>Application</TableHead><TableHead>Applicant</TableHead><TableHead>Category</TableHead>
                    <TableHead className="text-right">Exam</TableHead><TableHead className="text-right">Proposal</TableHead><TableHead className="text-right">Interview</TableHead>
                    <TableHead className="text-right">Total</TableHead><TableHead>Decision</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((r) => (
                    <TableRow key={r.application_id}>
                      <TableCell className="font-semibold text-navy">{r.rank}</TableCell>
                      <TableCell><Link className="text-secondary hover:underline" to={`/admin/applications/${r.application_id}`}>{r.application_number}</Link></TableCell>
                      <TableCell>{r.applicant_name}</TableCell>
                      <TableCell>{r.category}</TableCell>
                      <TableCell className="text-right">{r.exam ?? "-"}</TableCell>
                      <TableCell className="text-right">{r.proposal ?? "-"}</TableCell>
                      <TableCell className="text-right">{r.interview ?? "-"}</TableCell>
                      <TableCell className="text-right font-semibold">{r.total}</TableCell>
                      <TableCell>{r.decision ? <span className="flex items-center gap-1"><StatusBadge status={r.decision} />{r.is_published && <span className="text-[10px] text-success">published</span>}</span> : <span className="text-xs text-muted-foreground">not decided</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish {unpublished} results?</DialogTitle>
            <DialogDescription>Applicants will be notified by email and on the portal. Selected candidates can download their admission letter immediately.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button onClick={() => publish.mutate()} loading={publish.isPending}>Publish</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
