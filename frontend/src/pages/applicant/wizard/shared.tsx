import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Save } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import type { ApplicationDetail } from "@/lib/types";

export interface StepProps {
  detail: ApplicationDetail;
  goTo: (step: number) => void;
  step: number;
}

/** Saves a step through the API, updates the cache and optionally advances to the next step. */
export function useStepSave(step: number, goTo: (s: number) => void) {
  const qc = useQueryClient();
  const intent = useRef<"draft" | "next">("next");
  const [error, setError] = useState<string | null>(null);

  const save = async (url: string, payload: unknown) => {
    setError(null);
    try {
      const { data } = await api.put<ApplicationDetail>(url, payload);
      qc.setQueryData(["my-application"], data);
      if (intent.current === "next") {
        goTo(step + 1);
      } else {
        toast.success("Draft saved");
      }
    } catch (e) {
      setError(errorMessage(e));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const setIntent = (v: "draft" | "next") => () => {
    intent.current = v;
  };

  return { save, error, setIntent };
}

export function StepError({ error }: { error: string | null }) {
  return error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null;
}

export function StepActions({
  step,
  goTo,
  submitting,
  setIntent,
  nextLabel = "Save & Next",
}: {
  step: number;
  goTo: (s: number) => void;
  submitting: boolean;
  setIntent: (v: "draft" | "next") => () => void;
  nextLabel?: string;
}) {
  return (
    <div className="mt-6 flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-between">
      <Button type="button" variant="ghost" onClick={() => goTo(step - 1)} disabled={step <= 1}>
        <ChevronLeft /> Previous
      </Button>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" variant="outline" onClick={setIntent("draft")} disabled={submitting}>
          <Save /> Save as Draft
        </Button>
        <Button type="submit" onClick={setIntent("next")} loading={submitting}>
          {nextLabel} <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
