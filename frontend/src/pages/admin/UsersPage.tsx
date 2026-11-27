import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/constants";
import type { User } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { passwordRule } from "@/pages/auth/schemas";

const schema = z.object({
  full_name: z.string().trim().min(3, "Enter name"),
  email: z.string().email("Enter a valid email"),
  mobile: z.union([z.literal(""), z.string().regex(/^\+?[0-9]{10,15}$/, "Invalid mobile")]),
  role: z.enum(["super_admin", "coordinator", "faculty"]),
  password: passwordRule,
});
type Form = z.infer<typeof schema>;

export default function UsersPage() {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin-users", role, query],
    queryFn: async () => (await api.get<User[]>("/admin/users", { params: { role: role || undefined, search: query || undefined } })).data,
  });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { role: "coordinator", mobile: "" } });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: unknown }) => api.patch(`/admin/users/${id}`, body),
    onSuccess: () => { toast.success("User updated"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const create = async (v: Form) => {
    try {
      await api.post("/admin/users", { ...v, mobile: v.mobile || null });
      toast.success("Account created");
      reset({ full_name: "", email: "", mobile: "", role: "coordinator", password: "" });
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="Users & roles" description="Create administrator, coordinator and faculty accounts, and manage access." actions={<Button onClick={() => setOpen(true)}><Plus /> Create account</Button>} />
      <Card className="mb-4">
        <CardContent className="grid gap-3 p-4 md:grid-cols-3">
          <form className="relative md:col-span-2" onSubmit={(e) => { e.preventDefault(); setQuery(search); }}>
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
          </form>
          <Select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">All roles</option>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </CardContent>
      </Card>
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>User</TableHead><TableHead>Role</TableHead><TableHead>Verified</TableHead><TableHead>Last login</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data?.map((u) => (
                <TableRow key={u.id}>
                  <TableCell><p className="font-medium">{u.full_name}</p><p className="text-xs text-muted-foreground">{u.email}</p></TableCell>
                  <TableCell>
                    <Select className="h-8 w-44 text-xs" value={u.role} disabled={u.id === me?.id} onChange={(e) => update.mutate({ id: u.id, body: { role: e.target.value } })}>
                      {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </Select>
                  </TableCell>
                  <TableCell>{u.is_verified ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-xs">{formatDate(u.last_login_at, true)}</TableCell>
                  <TableCell><StatusBadge status={u.is_active ? "approved" : "closed"} /></TableCell>
                  <TableCell className="text-right">
                    {u.id !== me?.id && (
                      <Button size="sm" variant={u.is_active ? "outline" : "success"} onClick={() => update.mutate({ id: u.id, body: { is_active: !u.is_active } })}>
                        {u.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create staff account</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(create)} className="space-y-3" noValidate>
            <Field label="Full name" required error={errors.full_name?.message}><Input {...register("full_name")} /></Field>
            <Field label="Email" required error={errors.email?.message}><Input type="email" {...register("email")} /></Field>
            <Field label="Mobile" error={errors.mobile?.message}><Input {...register("mobile")} /></Field>
            <Field label="Role" required>
              <Select {...register("role")}>
                <option value="coordinator">Admission Coordinator</option>
                <option value="faculty">Research Supervisor / Faculty</option>
                <option value="super_admin">Super Admin</option>
              </Select>
            </Field>
            <Field label="Initial password" required error={errors.password?.message} hint="Share it securely; the user can change it from My Profile"><Input type="text" autoComplete="off" {...register("password")} /></Field>
            <Button type="submit" className="w-full" loading={isSubmitting}>Create account</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
