import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, LoadingState, PageHeader } from "@/components/common";
import { api, errorMessage } from "@/lib/api";

const FIELDS = [
  ["university_name", "University name"],
  ["contact_email", "Admissions email"],
  ["contact_phone", "Admissions phone"],
  ["office_hours", "Office hours"],
] as const;

type Values = Record<string, string>;

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["admin-settings"], queryFn: async () => (await api.get<Values>("/admin/settings")).data });
  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm<Values>();
  useEffect(() => { if (data) reset(data); }, [data, reset]);

  const save = async (v: Values) => {
    try {
      await api.put("/admin/settings", { values: v });
      toast.success("Settings saved");
      qc.invalidateQueries({ queryKey: ["overview"] });
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;
  return (
    <>
      <PageHeader title="University settings" description="Contact details shown on the public website, emails and PDFs." />
      <Card className="max-w-2xl">
        <CardHeader><CardTitle>Admissions office</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(save)} className="space-y-4">
            {FIELDS.map(([k, label]) => <Field key={k} label={label}><Input {...register(k, { required: true, maxLength: 500 })} /></Field>)}
            <Field label="Address"><Textarea rows={3} {...register("address", { required: true, maxLength: 500 })} /></Field>
            <Button type="submit" loading={isSubmitting}>Save settings</Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
