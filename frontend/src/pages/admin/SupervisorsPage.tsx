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
import { useAuth } from "@/lib/auth";
import { asNumber } from "@/lib/form";
import type { Department, Supervisor, User } from "@/lib/types";
import { useSave } from "./useCrud";

const schema = z.object({
  department_id: z.string().min(1, "Select department"),
  name: z.string().trim().min(3, "Enter name"),
  designation: z.string().trim().min(2, "Enter designation"),
  email: z.string().email("Enter a valid email"),
  phone: z.string().optional(),
  specialization: z.string().optional(),
  research_interests: z.string().optional(),
  total_vacancies: z.number({ invalid_type_error: "Number" }).int().min(0).max(50),
  current_scholars: z.number({ invalid_type_error: "Number" }).int().min(0).max(50),
  is_active: z.boolean(),
  user_id: z.string().optional(),
});
type Form = z.infer<typeof schema>;

export default function SupervisorsPage() {
  const { user } = useAuth();
  const [editing, setEditing] = useState<Supervisor | null | "new">(null);
  const [dept, setDept] = useState("");
  const { data: departments = [] } = useQuery({ queryKey: ["admin-departments"], queryFn: async () => (await api.get<Department[]>("/admin/departments")).data });
  const { data: facultyUsers = [] } = useQuery({
    queryKey: ["admin-users", "faculty"],
    queryFn: async () => (await api.get<User[]>("/admin/users", { params: { role: "faculty" } })).data,
    enabled: user?.role === "super_admin",
  });
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["admin-supervisors"], queryFn: async () => (await api.get<Supervisor[]>("/admin/supervisors")).data });
  const save = useSave<Supervisor>(["admin-supervisors"], "/admin/supervisors", () => setEditing(null));
  const current = editing && editing !== "new" ? editing : null;
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });

  const open = (s: Supervisor | "new") => {
    const x = s === "new" ? null : s;
    reset({
      department_id: x?.department_id ?? "",
      name: x?.name ?? "",
      designation: x?.designation ?? "",
      email: x?.email ?? "",
      phone: x?.phone ?? "",
      specialization: x?.specialization ?? "",
      research_interests: x?.research_interests ?? "",
      total_vacancies: x?.total_vacancies ?? 4,
      current_scholars: x?.current_scholars ?? 0,
      is_active: x?.is_active ?? true,
      user_id: x?.user_id ?? "",
    });
    setEditing(s);
  };

  const submit = (v: Form) =>
    save.mutate({
      id: current?.id,
      body: { ...v, phone: v.phone || null, specialization: v.specialization || null, research_interests: v.research_interests || null, user_id: v.user_id || null },
    });

  const rows = (data ?? []).filter((s) => !dept || s.department_id === dept);

  return (
    <>
      <PageHeader title="Research supervisors" description="Faculty who can guide PhD scholars, with vacancies and current scholars." actions={<Button onClick={() => open("new")}><Plus /> Add supervisor</Button>} />
      <div className="mb-4 max-w-xs">
        <Select value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </div>
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Department</TableHead><TableHead>Specialization</TableHead><TableHead className="text-right">Scholars</TableHead><TableHead className="text-right">Available</TableHead><TableHead>Portal login</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((s) => (
                <TableRow key={s.id}>
                  <TableCell><p className="font-medium">{s.name}</p><p className="text-xs text-muted-foreground">{s.designation} · {s.email}</p></TableCell>
                  <TableCell>{s.department.code}</TableCell>
                  <TableCell className="max-w-[220px] text-sm">{s.specialization}</TableCell>
                  <TableCell className="text-right">{s.current_scholars} / {s.total_vacancies}</TableCell>
                  <TableCell className="text-right font-semibold">{s.available_vacancies}</TableCell>
                  <TableCell>{s.user_id ? <StatusBadge status="approved" /> : <span className="text-xs text-muted-foreground">not linked</span>}</TableCell>
                  <TableCell><StatusBadge status={s.is_active ? "open" : "closed"} /></TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => open(s)}><Pencil /> Edit</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{current ? "Edit supervisor" : "New supervisor"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(submit)} className="grid gap-3 md:grid-cols-2" noValidate>
            <Field label="Name" required error={errors.name?.message}><Input {...register("name")} /></Field>
            <Field label="Designation" required error={errors.designation?.message}><Input {...register("designation")} /></Field>
            <Field label="Department" required error={errors.department_id?.message}>
              <Select {...register("department_id")}><option value="">Select</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
            </Field>
            <Field label="Email" required error={errors.email?.message}><Input type="email" {...register("email")} /></Field>
            <Field label="Phone"><Input {...register("phone")} /></Field>
            <Field label="Specialization"><Input {...register("specialization")} /></Field>
            <Field label="Research interests" className="md:col-span-2"><Textarea rows={2} {...register("research_interests")} /></Field>
            <Field label="Total vacancies" error={errors.total_vacancies?.message}><Input type="number" {...register("total_vacancies", { setValueAs: asNumber })} /></Field>
            <Field label="Current scholars" error={errors.current_scholars?.message}><Input type="number" {...register("current_scholars", { setValueAs: asNumber })} /></Field>
            {user?.role === "super_admin" && (
              <Field label="Linked faculty login" hint="Create faculty accounts under Users & Roles" className="md:col-span-2">
                <Select {...register("user_id")}><option value="">Not linked</option>{facultyUsers.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>)}</Select>
              </Field>
            )}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-navy" {...register("is_active")} /> Active</label>
            <Button type="submit" className="md:col-span-2" loading={save.isPending}>Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
