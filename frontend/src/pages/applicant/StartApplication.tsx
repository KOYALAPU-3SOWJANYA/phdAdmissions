import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { FilePlus2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useOverview } from "@/hooks/queries";
import { api, errorMessage } from "@/lib/api";
import type { ApplicationDetail } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export function StartApplication() {
  const { data: overview } = useOverview();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const start = useMutation({
    mutationFn: async () => (await api.post<ApplicationDetail>("/applicant/application")).data,
    onSuccess: (data) => {
      qc.setQueryData(["my-application"], data);
      navigate("/applicant/application?step=1");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const cycle = overview?.cycle;

  return (
    <Card className="overflow-hidden">
      <CardContent className="flex flex-col items-start gap-5 bg-gradient-to-r from-navy to-navy-600 p-8 text-white md:flex-row md:items-center">
        <div className="rounded-full bg-white/10 p-4"><FilePlus2 className="h-8 w-8 text-gold" /></div>
        <div className="flex-1">
          <p className="text-xl font-semibold">{cycle ? cycle.name : "No active admission cycle"}</p>
          <p className="mt-1 text-sm text-navy-100">
            {cycle
              ? overview?.is_open
                ? `Applications are open until ${formatDate(cycle.end_date)}. The form has 9 short steps and saves as you go.`
                : "Applications are not open right now."
              : "Please check back when admissions are announced."}
          </p>
        </div>
        {overview?.is_open && (
          <Button variant="gold" size="lg" onClick={() => start.mutate()} loading={start.isPending}>
            Start application
          </Button>
        )}
      </CardContent>
      {!overview?.is_open && cycle && (
        <div className="p-4"><Alert variant="info">Watch the notifications on the homepage for the next admission cycle.</Alert></div>
      )}
    </Card>
  );
}
