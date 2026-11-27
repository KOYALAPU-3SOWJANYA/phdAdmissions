import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Circle, Clock, Inbox, Loader2, TriangleAlert, XCircle } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, titleCase } from "@/lib/utils";
import type { TrackerStage } from "@/lib/types";

const STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  draft: "muted",
  submitted: "info",
  under_review: "warning",
  in_progress: "warning",
  correction_requested: "warning",
  reupload_requested: "warning",
  verified: "success",
  approved: "success",
  eligible: "success",
  qualified: "success",
  exempted: "success",
  completed: "success",
  paid: "success",
  selected: "success",
  provisionally_selected: "success",
  enrolled: "success",
  submitted_eval: "success",
  resolved: "success",
  decision_published: "gold",
  interview_scheduled: "info",
  scheduled: "info",
  open: "info",
  assigned: "warning",
  waitlisted: "gold",
  pending: "muted",
  pending_review: "muted",
  not_scheduled: "muted",
  unpaid: "muted",
  created: "muted",
  closed: "muted",
  cancelled: "muted",
  rejected: "danger",
  not_eligible: "danger",
  not_qualified: "danger",
  failed: "danger",
  absent: "danger",
};

export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  if (!status) return <Badge variant="muted">-</Badge>;
  return (
    <Badge variant={STATUS_VARIANT[status] ?? "default"} className={className}>
      {titleCase(status)}
    </Badge>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="page-title">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-6 py-10 text-center text-sm text-red-800">
      <AlertCircle className="h-6 w-6" />
      <p>{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed bg-white px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-muted-foreground" />
      <p className="font-medium text-navy">{title}</p>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

const STAGE_ICON = {
  completed: CheckCircle2,
  in_progress: Clock,
  pending: Circle,
  failed: XCircle,
  action: TriangleAlert,
};

const STAGE_COLOR = {
  completed: "text-success",
  in_progress: "text-warning",
  pending: "text-muted-foreground",
  failed: "text-destructive",
  action: "text-warning",
};

export function ProgressTracker({ stages }: { stages: TrackerStage[] }) {
  return (
    <ol className="relative space-y-0">
      {stages.map((s, i) => {
        const Icon = STAGE_ICON[s.state] ?? Circle;
        return (
          <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
            {i < stages.length - 1 && (
              <span
                className={cn("absolute left-[11px] top-6 h-[calc(100%-18px)] w-0.5", s.state === "completed" ? "bg-success/60" : "bg-border")}
                aria-hidden
              />
            )}
            <Icon className={cn("relative z-10 h-6 w-6 shrink-0 bg-white", STAGE_COLOR[s.state])} />
            <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">{s.label}</span>
              <span className={cn("text-xs font-medium", STAGE_COLOR[s.state])}>{s.detail}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function InfoRow({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="grid grid-cols-5 gap-2 py-1.5 text-sm">
      <dt className="col-span-2 text-muted-foreground">{label}</dt>
      <dd className="col-span-3 break-words font-medium">{value === null || value === undefined || value === "" ? "-" : value}</dd>
    </div>
  );
}

export function StatCard({ label, value, icon, hint, accent = "navy" }: { label: string; value: ReactNode; icon?: ReactNode; hint?: string; accent?: "navy" | "gold" | "green" | "blue" | "amber" }) {
  const ring = {
    navy: "bg-navy-50 text-navy",
    gold: "bg-gold-50 text-gold-700",
    green: "bg-green-50 text-green-700",
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
  }[accent];
  return (
    <div className="rounded-lg border bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <div className="mt-1.5 break-all text-lg font-semibold text-navy">{value}</div>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {icon && <div className={cn("rounded-md p-2 [&_svg]:h-5 [&_svg]:w-5", ring)}>{icon}</div>}
      </div>
    </div>
  );
}
