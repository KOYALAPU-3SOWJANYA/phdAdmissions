import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, downloadProtectedFile, errorMessage } from "@/lib/api";
import { APPLICATION_STATUSES } from "@/lib/constants";
import type { Department, PageResult, Program } from "@/lib/types";
import { formatDate, titleCase } from "@/lib/utils";

export default function ApplicationsPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("search") ?? "");
  const status = params.get("status") ?? "";
  const department_id = params.get("department_id") ?? "";
  const program_id = params.get("program_id") ?? "";
  const page = Number(params.get("page") ?? 1);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!("page" in patch)) next.delete("page");
    setParams(next);
  };

  const { data: departments = [] } = useQuery({ queryKey: ["admin-departments"], queryFn: async () => (await api.get<Department[]>("/admin/departments")).data });
  const { data: programs = [] } = useQuery({ queryKey: ["admin-programs"], queryFn: async () => (await api.get<Program[]>("/admin/programs")).data });

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["admin-applications", status, department_id, program_id, params.get("search"), page],
    queryFn: async () =>
      (await api.get<PageResult>("/admin/applications", {
        params: { status: status || undefined, department_id: department_id || undefined, program_id: program_id || undefined, search: params.get("search") || undefined, page, size: 20 },
      })).data,
    placeholderData: keepPreviousData,
  });

  const exportCsv = () => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (department_id) q.set("department_id", department_id);
    if (program_id) q.set("program_id", program_id);
    downloadProtectedFile(`/admin/applications/export?${q}`, "applications.csv").catch((e) => toast.error(errorMessage(e)));
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <>
      <PageHeader title="Applications" description="Review, verify and process submitted applications." actions={<Button variant="outline" onClick={exportCsv}><Download /> Export CSV</Button>} />
      <Card className="mb-4">
        <CardContent className="grid gap-3 p-4 md:grid-cols-5">
          <form className="relative md:col-span-2" onSubmit={(e) => { e.preventDefault(); update({ search }); }}>
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search name, email or application no." value={search} onChange={(e) => setSearch(e.target.value)} />
          </form>
          <Select value={status} onChange={(e) => update({ status: e.target.value })}>
            <option value="">All statuses</option>
            {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
          </Select>
          <Select value={department_id} onChange={(e) => update({ department_id: e.target.value, program_id: "" })}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          <Select value={program_id} onChange={(e) => update({ program_id: e.target.value })}>
            <option value="">All programmes</option>
            {programs.filter((p) => !department_id || p.department_id === department_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </CardContent>
      </Card>
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : !data?.items.length ? (
        <EmptyState title="No applications found" description="Try changing the filters." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Application</TableHead>
                  <TableHead>Applicant</TableHead>
                  <TableHead>Programme</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Documents</TableHead>
                  <TableHead>Exam</TableHead>
                  <TableHead>Interview</TableHead>
                  <TableHead>Decision</TableHead>
                  <TableHead>Submitted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={isFetching ? "opacity-60" : ""}>
                {data.items.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell><Link to={`/admin/applications/${a.id}`} className="font-medium text-secondary hover:underline">{a.application_number}</Link></TableCell>
                    <TableCell>
                      <p className="font-medium">{a.applicant_name}</p>
                      <p className="text-xs text-muted-foreground">{a.email} · {a.category}</p>
                    </TableCell>
                    <TableCell className="max-w-[200px] text-xs">{a.program}</TableCell>
                    <TableCell><StatusBadge status={a.status} /></TableCell>
                    <TableCell><StatusBadge status={a.doc_verification_status} /></TableCell>
                    <TableCell><StatusBadge status={a.exam_status} /></TableCell>
                    <TableCell><StatusBadge status={a.interview_status} /></TableCell>
                    <TableCell>{a.decision ? <StatusBadge status={a.decision} /> : "-"}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{formatDate(a.submitted_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between border-t p-3 text-sm">
              <span className="text-muted-foreground">{data.total} applications</span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}><ChevronLeft /></Button>
                <span>Page {page} of {pages}</span>
                <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}><ChevronRight /></Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
