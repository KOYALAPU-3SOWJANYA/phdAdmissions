import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoRow } from "@/components/common";
import { api } from "@/lib/api";
import type { Supervisor } from "@/lib/types";
import ProfilePage from "@/pages/applicant/ProfilePage";

export default function FacultyProfilePage() {
  const { data } = useQuery({ queryKey: ["faculty-profile"], queryFn: async () => (await api.get<Supervisor>("/faculty/profile")).data, retry: false });
  return (
    <>
      <ProfilePage />
      {data && (
        <Card className="mt-5">
          <CardHeader><CardTitle>Supervisor profile</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid divide-y md:grid-cols-2 md:divide-y-0">
              <InfoRow label="Department" value={data.department.name} />
              <InfoRow label="Designation" value={data.designation} />
              <InfoRow label="Specialization" value={data.specialization} />
              <InfoRow label="Research interests" value={data.research_interests} />
              <InfoRow label="Current scholars" value={data.current_scholars} />
              <InfoRow label="Vacancies available" value={data.available_vacancies} />
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">Contact the admission office to update supervisor details.</p>
          </CardContent>
        </Card>
      )}
    </>
  );
}
