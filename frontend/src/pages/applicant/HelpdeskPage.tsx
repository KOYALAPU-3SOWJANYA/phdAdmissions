import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { Ticket } from "@/lib/types";
import { formatDate, titleCase } from "@/lib/utils";

const schema = z.object({
  subject: z.string().trim().min(3, "Enter a subject"),
  category: z.string().min(1),
  message: z.string().trim().min(10, "Describe your query (at least 10 characters)"),
});
type Form = z.infer<typeof schema>;

export default function HelpdeskPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["tickets"], queryFn: async () => (await api.get<Ticket[]>("/helpdesk/tickets")).data });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { category: "general" } });

  const submit = async (v: Form) => {
    try {
      await api.post("/helpdesk/tickets", v);
      toast.success("Query submitted. You will be notified when we reply.");
      reset({ subject: "", message: "", category: "general" });
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ["tickets"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="Helpdesk" description="Raise a query with the admission office." actions={<Button onClick={() => setOpen(true)}><Plus /> New query</Button>} />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : !data?.length ? (
        <EmptyState title="No queries yet" description="Ask about eligibility, payments, documents or anything else." />
      ) : (
        <div className="space-y-3">
          {data.map((t) => (
            <Card key={t.id}>
              <CardContent className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-navy">{t.subject}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">{titleCase(t.category)} · {formatDate(t.created_at, true)} <StatusBadge status={t.status} /></div>
                </div>
                <p className="whitespace-pre-line text-sm">{t.message}</p>
                {t.response && (
                  <div className="rounded-md border-l-4 border-gold bg-gold-50/60 p-3 text-sm">
                    <p className="mb-1 text-xs font-semibold text-gold-700">Reply from admission office · {formatDate(t.responded_at, true)}</p>
                    <p className="whitespace-pre-line">{t.response}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New helpdesk query</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
            <Field label="Subject" required error={errors.subject?.message}><Input {...register("subject")} /></Field>
            <Field label="Category" required>
              <Select {...register("category")}>
                {["general", "application", "payment", "documents", "technical", "other"].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
              </Select>
            </Field>
            <Field label="Message" required error={errors.message?.message}><Textarea rows={5} {...register("message")} /></Field>
            <Button type="submit" className="w-full" loading={isSubmitting}>Submit query</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
