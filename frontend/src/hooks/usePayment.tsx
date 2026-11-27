import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CreditCard, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import type { OrderResponse, Payment } from "@/lib/types";
import { formatMoney } from "@/lib/utils";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: unknown) => void) => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

/**
 * Starts a payment. The server creates the order and is the only party that can mark it paid
 * (by verifying the gateway signature). In mock mode a sandbox dialog stands in for the gateway.
 */
export function usePayment(onPaid?: (p: Payment) => void) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<OrderResponse | null>(null);

  const finish = useCallback(
    async (p: Payment) => {
      await qc.invalidateQueries();
      if (p.status === "paid") {
        toast.success(`Payment successful. Receipt ${p.receipt_number}`);
        onPaid?.(p);
      } else {
        toast.error("Payment was not completed");
      }
    },
    [qc, onPaid],
  );

  const pay = useCallback(
    async (purpose: "application_fee" | "admission_fee") => {
      setBusy(true);
      try {
        const { data } = await api.post<OrderResponse>("/payments/orders", { purpose });
        if (data.provider === "mock") {
          setOrder(data);
          return;
        }
        const ok = await loadRazorpay();
        if (!ok || !window.Razorpay) throw new Error("Could not load the payment gateway. Check your connection.");
        const rzp = new window.Razorpay({
          key: data.key_id,
          amount: Math.round(Number(data.amount) * 100),
          currency: data.currency,
          name: "PhD Admissions",
          description: data.description,
          order_id: data.order_id,
          prefill: { name: data.applicant_name, email: data.email, contact: data.mobile ?? "" },
          theme: { color: "#142B50" },
          handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
            try {
              const r = await api.post<Payment>("/payments/verify", {
                order_id: resp.razorpay_order_id,
                payment_id: resp.razorpay_payment_id,
                signature: resp.razorpay_signature,
              });
              await finish(r.data);
            } catch (e) {
              toast.error(errorMessage(e));
            }
          },
        });
        rzp.on("payment.failed", () => toast.error("Payment failed. You can try again."));
        rzp.open();
      } catch (e) {
        toast.error(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [finish],
  );

  const completeMock = async (success: boolean) => {
    if (!order) return;
    setBusy(true);
    try {
      const { data } = await api.post<Payment>(`/payments/${order.payment_id}/mock-complete`, { success });
      setOrder(null);
      await finish(data);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <Dialog open={!!order} onOpenChange={(o) => !o && !busy && setOrder(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" /> Sandbox payment gateway</DialogTitle>
          <DialogDescription>Development mode. No real money is charged. Switch PAYMENT_PROVIDER to razorpay for live payments.</DialogDescription>
        </DialogHeader>
        {order && (
          <div className="space-y-2 rounded-md border bg-muted/40 p-4 text-sm">
            <div className="flex justify-between"><span>Paying for</span><b>{order.description}</b></div>
            <div className="flex justify-between"><span>Order ID</span><span className="font-mono text-xs">{order.order_id}</span></div>
            <div className="flex justify-between text-base"><span>Amount</span><b className="text-navy">{formatMoney(order.amount)}</b></div>
          </div>
        )}
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-success" /> The server verifies the payment signature before marking it paid.</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => completeMock(false)} disabled={busy}>Simulate failure</Button>
          <Button variant="success" onClick={() => completeMock(true)} loading={busy}>Pay {order ? formatMoney(order.amount) : ""}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { pay, busy, dialog };
}
