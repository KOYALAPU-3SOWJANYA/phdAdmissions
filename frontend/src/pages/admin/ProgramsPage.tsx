import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import { asNumber } from "@/lib/form";
import type { Cycle, Department, Program } from "@/lib/types";
import { formatMoney, titleCase } from "@/lib/utils";
import { useSave } from "./useCrud";

const money = z.number({ invalid_type_error: "Enter amount" }).min(0, "Must be 0 or more");
const schema = z.object({
  cycle_id: z.string().min(1, "Select cycle"),
  department_id: z.string().min(1, "Select department"),
  name: z.string().trim().min(3, "Enter name"),
  code: z.string().trim().regex(/^[A-Z0-9-]{2,30}$/, "Capital letters, digits and hyphens"),
  mode: z.enum(["full_time", "part_time"]),
  total_seats: z.number({ invalid_type_error: "Enter seats" }).int().min(1),
  application_fee: money,
  reserved_application_fee: money,
  admission_fee: money,
  eligibility: z.string().optional(),
  proposal_required: z.boolean(),
  is_active: z.boolean(),
});
type Form = z.infer<typeof schema>;

export default function ProgramsPage() {
  const [editing, setEditing] = useState<Program | null | "new">(null);
  const { data: cycles = [] } = useQuery({ queryKey: ["admin-cycles"], queryFn: async () => (await api.get<Cycle[]>("/admin/cycles")).data });
  const { data: departments = [] } = useQuery({ queryKey: ["admin-departments"], queryFn: async () => (await api.get<Department[]>("/admin/departments")).data });
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["admin-programs"], queryFn: async () => (await api.get<Program[]>("/admin/programs")).data });
  const save = useSave<Program>(["admin-programs"], "/admin/programs", () => setEditing(null));
  const current = editing && editing !== "new" ? editing : null;
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });

  const open = (p: Program | "new") => {
    const x = p === "new" ? null : p;
    reset({
      cycle_id: x?.cycle_id ?? cycles.find((c) => c.is_active)?.id ?? "",
      department_id: x?.department_id ?? "",
      name: x?.name ?? "",
      code: x?.code ?? "",
      mode: x?.mode ?? "full_time",
      total_seats: x?.total_seats ?? 10,
      application_fee: Number(x?.application_fee ?? 1500),
      reserved_application_fee: Number(x?.reserved_application_fee ?? 750),
      admission_fee: Number(x?.admission_fee ?? 25000),
      eligibility: x?.eligibility ?? "",
      proposal_required: x?.proposal_required ?? true,
      is_active: x?.is_active ?? true,
    });
    setEditing(p);
  };
  const cycleName = (id: string) => cycles.find((c) => c.id === id)?.academic_year ?? "";

  return (
    <>
      <PageHeader title="PhD programmes" description="Programmes per admission cycle, with seats and fees." actions={<Button onClick={() => open("new")}><Plus /> Add programme</Button>} />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Programme</TableHead><TableHead>Cycle</TableHead><TableHead>Mode</TableHead><TableHead className="text-right">Seats</TableHead><TableHead className="text-right">Application fee</TableHead><TableHead className="text-right">Admission fee</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data?.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.code}</TableCell>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>{cycleName(p.cycle_id)}</TableCell>
                  <TableCell>{titleCase(p.mode)}</TableCell>
                  <TableCell className="text-right">{p.total_seats}</TableCell>
                  <TableCell className="text-right">{formatMoney(p.application_fee)} / {formatMoney(p.reserved_application_fee)}</TableCell>
                  <TableCell className="text-right">{formatMoney(p.admission_fee)}</TableCell>
                  <TableCell><StatusBadge status={p.is_active ? "approved" : "closed"} /></TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => open(p)}><Pencil /> Edit</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{current ? "Edit programme" : "New programme"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit((v) => save.mutate({ id: current?.id, body: { ...v, eligibility: v.eligibility || null } }))} className="grid gap-3 md:grid-cols-2" noValidate>
            <Field label="Admission cycle" required error={errors.cycle_id?.message}>
              <Select {...register("cycle_id")}><option value="">Select</option>{cycles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            </Field>
            <Field label="Department" required error={errors.department_id?.message}>
              <Select {...register("department_id")}><option value="">Select</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
            </Field>
            <Field label="Name" required error={errors.name?.message} className="md:col-span-2"><Input {...register("name")} /></Field>
            <Field label="Code" required error={errors.code?.message}><Input {...register("code")} placeholder="PHD-CSE-FT" /></Field>
            <Field label="Mode" required><Select {...register("mode")}><option value="full_time">Full time</option><option value="part_time">Part time</option></Select></Field>
            <Field label="Total seats" required error={errors.total_seats?.message}><Input type="number" {...register("total_seats", { setValueAs: asNumber })} /></Field>
            <Field label="Application fee (General)" required error={errors.application_fee?.message}><Input type="number" step="0.01" {...register("application_fee", { setValueAs: asNumber })} /></Field>
            <Field label="Application fee (Reserved)" required error={errors.reserved_application_fee?.message}><Input type="number" step="0.01" {...register("reserved_application_fee", { setValueAs: asNumber })} /></Field>
            <Field label="Admission fee" required error={errors.admission_fee?.message}><Input type="number" step="0.01" {...register("admission_fee", { setValueAs: asNumber })} /></Field>
            <Field label="Eligibility" className="md:col-span-2"><Textarea rows={2} {...register("eligibility")} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-navy" {...register("proposal_required")} /> Research proposal required</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-navy" {...register("is_active")} /> Active</label>
            <Button type="submit" className="md:col-span-2" loading={save.isPending}>Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
