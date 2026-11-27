import { toast } from "sonner";
import { Download } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, downloadProtectedFile, errorMessage } from "@/lib/api";
import type { Payment } from "@/lib/types";
import { formatDate, formatMoney, titleCase } from "@/lib/utils";

export default function PaymentsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["my-payments"],
    queryFn: async () => (await api.get<Payment[]>("/payments")).data,
    retry: false,
  });

  return (
    <>
      <PageHeader title="Payment history" description="All fee transactions for your application. Receipts are available for successful payments." />
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState title="No payments yet" description="Pay the application fee in the last step of the application form." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Order / Transaction</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Receipt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{formatDate(p.paid_at ?? p.created_at, true)}</TableCell>
                    <TableCell>{titleCase(p.purpose)}</TableCell>
                    <TableCell className="font-medium">{formatMoney(p.amount)}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {p.order_id}
                      {p.provider_payment_id && <div className="text-muted-foreground">{p.provider_payment_id}</div>}
                    </TableCell>
                    <TableCell><StatusBadge status={p.status} /></TableCell>
                    <TableCell className="text-right">
                      {p.status === "paid" && (
                        <Button size="sm" variant="outline" onClick={() => downloadProtectedFile(`/payments/${p.id}/receipt`, `receipt-${p.receipt_number}.pdf`).catch((e) => toast.error(errorMessage(e)))}>
                          <Download /> {p.receipt_number}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
