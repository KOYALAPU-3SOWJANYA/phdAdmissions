import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { Announcement } from "@/lib/types";
import { formatDate, titleCase } from "@/lib/utils";
import { useSave } from "./useCrud";

const schema = z.object({
  title: z.string().trim().min(3, "Enter a title"),
  body: z.string().trim().min(3, "Enter the notice text"),
  category: z.enum(["general", "notification", "result", "deadline"]),
  publish_date: z.string().min(1, "Select date"),
  is_published: z.boolean(),
});
type Form = z.infer<typeof schema>;

export default function AnnouncementsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Announcement | null | "new">(null);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["admin-announcements"], queryFn: async () => (await api.get<Announcement[]>("/admin/announcements")).data });
  const save = useSave<Announcement>(["admin-announcements"], "/admin/announcements", () => setEditing(null));
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/announcements/${id}`),
    onSuccess: () => { toast.success("Deleted"); qc.invalidateQueries({ queryKey: ["admin-announcements"] }); qc.invalidateQueries({ queryKey: ["overview"] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const current = editing && editing !== "new" ? editing : null;
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });
  const open = (a: Announcement | "new") => {
    const x = a === "new" ? null : a;
    reset({ title: x?.title ?? "", body: x?.body ?? "", category: (x?.category as Form["category"]) ?? "notification", publish_date: x?.publish_date ?? new Date().toISOString().slice(0, 10), is_published: x?.is_published ?? true });
    setEditing(a);
  };

  return (
    <>
      <PageHeader title="Announcements" description="Public admission notifications shown on the homepage." actions={<Button onClick={() => open("new")}><Plus /> New announcement</Button>} />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : !data?.length ? <EmptyState title="No announcements" /> : (
        <div className="space-y-3">
          {data.map((a) => (
            <Card key={a.id}>
              <CardContent className="flex flex-col gap-3 p-5 md:flex-row md:items-start">
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground">{formatDate(a.publish_date)} · {titleCase(a.category)}</p>
                  <p className="font-semibold text-navy">{a.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{a.body}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.is_published ? "open" : "draft"} />
                  <Button size="sm" variant="ghost" onClick={() => open(a)}><Pencil /></Button>
                  <Button size="sm" variant="ghost" onClick={() => window.confirm("Delete this announcement?") && remove.mutate(a.id)}><Trash2 className="text-destructive" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{current ? "Edit announcement" : "New announcement"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit((v) => save.mutate({ id: current?.id, body: v }))} className="space-y-3" noValidate>
            <Field label="Title" required error={errors.title?.message}><Input {...register("title")} /></Field>
            <Field label="Text" required error={errors.body?.message}><Textarea rows={4} {...register("body")} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category"><Select {...register("category")}>{["general", "notification", "result", "deadline"].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select></Field>
              <Field label="Publish date" required error={errors.publish_date?.message}><Input type="date" {...register("publish_date")} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-navy" {...register("is_published")} /> Published</label>
            <Button type="submit" className="w-full" loading={save.isPending}>Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
