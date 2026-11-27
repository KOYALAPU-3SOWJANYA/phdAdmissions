import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { Assignment } from "@/lib/types";
import { titleCase } from "@/lib/utils";

export default function AssignmentsPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["faculty-assignments", status],
    queryFn: async () => (await api.get<Assignment[]>("/faculty/assignments", { params: { status: status || undefined } })).data,
  });
  return (
    <>
      <PageHeader title="Assigned applicants" description="Applicants assigned to you for proposal or interview evaluation." actions={
        <Select className="w-44" value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}>
          <option value="">All</option>
          <option value="assigned">Pending</option>
          <option value="submitted">Submitted</option>
        </Select>
      } />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : !data?.length ? (
        <EmptyState title="Nothing assigned" description="The admission office will assign applicants to you for evaluation." />
      ) : (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Application</TableHead><TableHead>Applicant</TableHead><TableHead>Research</TableHead><TableHead>Type</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Score</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.map((a) => (
                <TableRow key={a.evaluation.id}>
                  <TableCell className="font-medium">{a.application_number}</TableCell>
                  <TableCell>{a.applicant_name}{a.preference_rank && <p className="text-xs text-gold-700">Chose you as preference {a.preference_rank}</p>}</TableCell>
                  <TableCell className="max-w-[280px]"><p className="text-sm">{a.proposal_title ?? "-"}</p><p className="text-xs text-muted-foreground">{a.research_area}</p></TableCell>
                  <TableCell>{titleCase(a.evaluation.evaluation_type)}</TableCell>
                  <TableCell><StatusBadge status={a.evaluation.status === "submitted" ? "submitted_eval" : "assigned"} /></TableCell>
                  <TableCell className="text-right">{a.evaluation.score ?? "-"}</TableCell>
                  <TableCell className="text-right"><Button size="sm" asChild><Link to={`/faculty/applications/${a.evaluation.application_id}`}>{a.evaluation.status === "submitted" ? "View" : "Evaluate"}</Link></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
    </>
  );
}
