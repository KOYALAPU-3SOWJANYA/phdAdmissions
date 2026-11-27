import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ApplicationDetail, Overview } from "@/lib/types";

export function useOverview() {
  return useQuery({
    queryKey: ["overview"],
    queryFn: async () => (await api.get<Overview>("/public/overview")).data,
    staleTime: 5 * 60_000,
  });
}

export function useMyApplication() {
  return useQuery({
    queryKey: ["my-application"],
    queryFn: async () => (await api.get<ApplicationDetail | null>("/applicant/application")).data,
  });
}

export function useUnreadCount(enabled: boolean) {
  return useQuery({
    queryKey: ["unread-count"],
    queryFn: async () => (await api.get<{ count: number }>("/notifications/unread-count")).data.count,
    enabled,
    refetchInterval: 60_000,
  });
}
