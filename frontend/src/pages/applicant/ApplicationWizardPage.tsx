import { useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorState, LoadingState, PageHeader } from "@/components/common";
import { useMyApplication } from "@/hooks/queries";
import { errorMessage } from "@/lib/api";
import { FORM_STEPS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { StartApplication } from "./StartApplication";
import { AcademicsStep } from "./wizard/AcademicsStep";
import { ContactStep } from "./wizard/ContactStep";
import { EmploymentStep } from "./wizard/EmploymentStep";
import { ExamsStep } from "./wizard/ExamsStep";
import { DocumentsStep, PaymentSubmitStep, PreviewStep, SubmittedView } from "./wizard/FinalSteps";
import { PersonalStep } from "./wizard/PersonalStep";
import { ResearchStep } from "./wizard/ResearchStep";

const STEP_COMPONENTS = [PersonalStep, ContactStep, AcademicsStep, ResearchStep, ExamsStep, EmploymentStep, DocumentsStep, PreviewStep, PaymentSubmitStep];

export default function ApplicationWizardPage() {
  const { data: detail, isLoading, error, refetch } = useMyApplication();
  const [params, setParams] = useSearchParams();

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;
  if (!detail) return <StartApplication />;

  if (!detail.is_editable) {
    return (
      <>
        <PageHeader title="My application" description={detail.application.cycle.name} />
        <SubmittedView detail={detail} />
      </>
    );
  }

  const requested = Number(params.get("step") ?? detail.application.current_step);
  const step = Math.min(Math.max(Number.isFinite(requested) ? requested : 1, 1), FORM_STEPS.length);
  const goTo = (s: number) => {
    setParams({ step: String(Math.min(Math.max(s, 1), FORM_STEPS.length)) });
  };
  const StepComponent = STEP_COMPONENTS[step - 1];
  const reached = detail.application.current_step;

  return (
    <>
      <PageHeader title="PhD application form" description={`${detail.application.cycle.name} · Your progress is saved as a draft at every step.`} />
      {detail.application.status === "correction_requested" && (
        <Alert variant="warning" className="mb-4" title="Your application has been unlocked for correction">
          {detail.application.correction_note}
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit lg:sticky lg:top-20">
          <CardContent className="p-3">
            <ol className="space-y-0.5">
              {FORM_STEPS.map((label, i) => {
                const n = i + 1;
                const done = n < reached;
                return (
                  <li key={label}>
                    <button
                      onClick={() => goTo(n)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                        n === step ? "bg-navy text-white" : "hover:bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                          n === step ? "border-gold bg-gold text-navy" : done ? "border-success bg-success text-white" : "bg-white text-muted-foreground",
                        )}
                      >
                        {done && n !== step ? <Check className="h-3.5 w-3.5" /> : n}
                      </span>
                      {label}
                    </button>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 sm:p-6">
            <div className="mb-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Step {step} of {FORM_STEPS.length}</p>
              <h2 className="text-xl font-semibold text-navy">{FORM_STEPS[step - 1]}</h2>
              <div className="mt-3 h-1.5 overflow-hidden rounded bg-muted">
                <div className="h-full bg-gold transition-all" style={{ width: `${(step / FORM_STEPS.length) * 100}%` }} />
              </div>
            </div>
            <div key={step} className="animate-step-in">
              <StepComponent detail={detail} goTo={goTo} step={step} />
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
