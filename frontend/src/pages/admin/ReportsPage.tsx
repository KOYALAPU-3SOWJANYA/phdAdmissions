import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorState, LoadingState, PageHeader } from "@/components/common";
import { api, downloadProtectedFile, errorMessage } from "@/lib/api";

interface Row { department: string; program: string; seats: number; applications: number; eligible: number; offers: number; enrolled: number }

export default function ReportsPage() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["report-summary"], queryFn: async () => (await api.get<Row[]>("/admin/reports/summary")).data });
  const total = (k: keyof Row) => (data ?? []).reduce((s, r) => s + Number(r[k]), 0);
  return (
    <>
      <PageHeader
        title="Admission reports"
        description="Programme wise summary of applications, offers and enrollment."
        actions={<Button variant="outline" onClick={() => downloadProtectedFile("/admin/applications/export", "applications.csv").catch((e) => toast.error(errorMessage(e)))}><Download /> Full applications CSV</Button>}
      />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead><TableHead>Programme</TableHead><TableHead className="text-right">Seats</TableHead><TableHead className="text-right">Applications</TableHead>
                  <TableHead className="text-right">Eligible</TableHead><TableHead className="text-right">Offers</TableHead><TableHead className="text-right">Enrolled</TableHead><TableHead className="text-right">Seats filled</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.map((r) => (
                  <TableRow key={`${r.department}-${r.program}`}>
                    <TableCell>{r.department}</TableCell><TableCell>{r.program}</TableCell><TableCell className="text-right">{r.seats}</TableCell>
                    <TableCell className="text-right">{r.applications}</TableCell><TableCell className="text-right">{r.eligible}</TableCell><TableCell className="text-right">{r.offers}</TableCell>
                    <TableCell className="text-right">{r.enrolled}</TableCell><TableCell className="text-right">{r.seats ? Math.round((r.enrolled / r.seats) * 100) : 0}%</TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/50 font-semibold">
                  <TableCell colSpan={2}>Total</TableCell><TableCell className="text-right">{total("seats")}</TableCell><TableCell className="text-right">{total("applications")}</TableCell>
                  <TableCell className="text-right">{total("eligible")}</TableCell><TableCell className="text-right">{total("offers")}</TableCell><TableCell className="text-right">{total("enrolled")}</TableCell><TableCell />
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
