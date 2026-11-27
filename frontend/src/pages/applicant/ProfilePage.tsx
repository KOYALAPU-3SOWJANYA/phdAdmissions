import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InfoRow, PageHeader } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/constants";
import type { User } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { mobileRule, passwordRule } from "@/pages/auth/schemas";

const profileSchema = z.object({ full_name: z.string().trim().min(3, "Enter your full name"), mobile: mobileRule });
const passwordSchema = z
  .object({ current_password: z.string().min(1, "Enter current password"), new_password: passwordRule, confirm: z.string() })
  .refine((v) => v.new_password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const profile = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: user?.full_name ?? "", mobile: user?.mobile ?? "" },
  });
  const pw = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema) });

  const saveProfile = async (v: z.infer<typeof profileSchema>) => {
    try {
      const { data } = await api.put<User>("/auth/me", v);
      setUser(data);
      toast.success("Profile updated");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const changePassword = async (v: z.infer<typeof passwordSchema>) => {
    try {
      await api.post("/auth/change-password", { current_password: v.current_password, new_password: v.new_password });
      toast.success("Password changed");
      pw.reset({ current_password: "", new_password: "", confirm: "" });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="My profile" description="Manage your account details and password." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Account</CardTitle></CardHeader>
          <CardContent>
            <dl className="divide-y">
              <InfoRow label="Email" value={user?.email} />
              <InfoRow label="Role" value={ROLE_LABEL[user?.role ?? ""]} />
              <InfoRow label="Verified" value={user?.is_verified ? "Yes" : "No"} />
              <InfoRow label="Member since" value={formatDate(user?.created_at)} />
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Personal details</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={profile.handleSubmit(saveProfile)} className="space-y-4" noValidate>
              <Field label="Full name" error={profile.formState.errors.full_name?.message}><Input {...profile.register("full_name")} /></Field>
              <Field label="Mobile number" error={profile.formState.errors.mobile?.message}><Input {...profile.register("mobile")} /></Field>
              <Button type="submit" loading={profile.formState.isSubmitting}>Save changes</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Change password</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={pw.handleSubmit(changePassword)} className="space-y-4" noValidate>
              <Field label="Current password" error={pw.formState.errors.current_password?.message}><Input type="password" autoComplete="current-password" {...pw.register("current_password")} /></Field>
              <Field label="New password" error={pw.formState.errors.new_password?.message}><Input type="password" autoComplete="new-password" {...pw.register("new_password")} /></Field>
              <Field label="Confirm new password" error={pw.formState.errors.confirm?.message}><Input type="password" autoComplete="new-password" {...pw.register("confirm")} /></Field>
              <Button type="submit" loading={pw.formState.isSubmitting}>Update password</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
