import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { Department } from "@/lib/types";
import { useSave } from "./useCrud";

const schema = z.object({
  name: z.string().trim().min(2, "Enter name"),
  code: z.string().trim().regex(/^[A-Z]{2,10}$/, "2 to 10 capital letters"),
  description: z.string().optional(),
  research_areas: z.string(),
  is_active: z.boolean(),
});
type Form = z.infer<typeof schema>;

export default function DepartmentsPage() {
  const [editing, setEditing] = useState<Department | null | "new">(null);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["admin-departments"], queryFn: async () => (await api.get<Department[]>("/admin/departments")).data });
  const save = useSave<Department>(["admin-departments"], "/admin/departments", () => setEditing(null));
  const current = editing && editing !== "new" ? editing : null;
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });

  const open = (d: Department | "new") => {
    const x = d === "new" ? null : d;
    reset({ name: x?.name ?? "", code: x?.code ?? "", description: x?.description ?? "", research_areas: x?.research_areas.join(", ") ?? "", is_active: x?.is_active ?? true });
    setEditing(d);
  };

  const submit = (v: Form) =>
    save.mutate({
      id: current?.id,
      body: { ...v, description: v.description || null, research_areas: v.research_areas.split(",").map((s) => s.trim()).filter(Boolean) },
    });

  return (
    <>
      <PageHeader title="Departments" description="Departments offering PhD programmes and their research areas." actions={<Button onClick={() => open("new")}><Plus /> Add department</Button>} />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Name</TableHead><TableHead>Research areas</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data?.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-mono">{d.code}</TableCell>
                  <TableCell className="font-medium">{d.name}</TableCell>
                  <TableCell><div className="flex flex-wrap gap-1">{d.research_areas.map((r) => <Badge key={r} variant="muted">{r}</Badge>)}</div></TableCell>
                  <TableCell><StatusBadge status={d.is_active ? "approved" : "closed"} /></TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => open(d)}><Pencil /> Edit</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{current ? "Edit department" : "New department"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(submit)} className="space-y-3" noValidate>
            <Field label="Name" required error={errors.name?.message}><Input {...register("name")} /></Field>
            <Field label="Code" required error={errors.code?.message}><Input {...register("code")} placeholder="CSE" /></Field>
            <Field label="Description"><Textarea rows={2} {...register("description")} /></Field>
            <Field label="Research areas" hint="Separate with commas"><Textarea rows={2} {...register("research_areas")} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-navy" {...register("is_active")} /> Active</label>
            <Button type="submit" className="w-full" loading={save.isPending}>Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
