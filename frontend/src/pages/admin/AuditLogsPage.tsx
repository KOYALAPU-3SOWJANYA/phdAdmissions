import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorState, LoadingState, PageHeader } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { AuditEntry } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export default function AuditLogsPage() {
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["audit", action],
    queryFn: async () => (await api.get<AuditEntry[]>("/admin/audit-logs", { params: { action: action || undefined, limit: 300 } })).data,
  });
  return (
    <>
      <PageHeader title="Audit logs" description="Every important administrator action is recorded with the actor, time and IP address." />
      <form className="relative mb-4 max-w-md" onSubmit={(e) => { e.preventDefault(); setAction(search); }}>
        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input className="pl-9" placeholder="Filter by action, e.g. document or decision" value={search} onChange={(e) => setSearch(e.target.value)} />
      </form>
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Time</TableHead><TableHead>Actor</TableHead><TableHead>Action</TableHead><TableHead>Entity</TableHead><TableHead>Details</TableHead><TableHead>IP</TableHead></TableRow></TableHeader>
            <TableBody>
              {data?.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="whitespace-nowrap text-xs">{formatDate(a.created_at, true)}</TableCell>
                  <TableCell className="text-xs">{a.actor ?? "system"}</TableCell>
                  <TableCell className="font-mono text-xs">{a.action}</TableCell>
                  <TableCell className="text-xs">{a.entity_type}</TableCell>
                  <TableCell className="max-w-[320px] truncate font-mono text-[11px] text-muted-foreground" title={a.details ? JSON.stringify(a.details) : ""}>{a.details ? JSON.stringify(a.details) : ""}</TableCell>
                  <TableCell className="text-xs">{a.ip_address}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
    </>
  );
}
