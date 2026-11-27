import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { BellRing, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import type { Notification } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get<Notification[]>("/notifications")).data,
  });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["notifications"] }), qc.invalidateQueries({ queryKey: ["unread-count"] })]);
  const readAll = useMutation({ mutationFn: () => api.post("/notifications/read-all"), onSuccess: refresh });
  const open = async (n: Notification) => {
    if (!n.is_read) {
      await api.post(`/notifications/${n.id}/read`).catch(() => undefined);
      await refresh();
    }
    if (n.link) navigate(n.link);
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates about your account and applications. Important updates are also emailed to you."
        actions={<Button variant="outline" onClick={() => readAll.mutate()} loading={readAll.isPending}><CheckCheck /> Mark all as read</Button>}
      />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : !data?.length ? (
        <EmptyState title="You're all caught up" description="New notifications will appear here." />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {data.map((n) => (
              <button key={n.id} onClick={() => open(n)} className={cn("flex w-full gap-3 p-4 text-left transition-colors hover:bg-muted/40", !n.is_read && "bg-blue-50/50")}>
                <BellRing className={cn("mt-0.5 h-5 w-5 shrink-0", n.is_read ? "text-muted-foreground" : "text-secondary")} />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={cn("text-sm", !n.is_read && "font-semibold")}>{n.title}</p>
                    <span className="text-xs text-muted-foreground">{formatDate(n.created_at, true)}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{n.message}</p>
                </div>
              </button>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}
