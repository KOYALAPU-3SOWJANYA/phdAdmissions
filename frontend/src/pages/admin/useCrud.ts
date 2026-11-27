import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";

/** Create or update a record, then refresh the list. */
export function useSave<T>(listKey: string[], baseUrl: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: unknown }) =>
      (id ? await api.put<T>(`${baseUrl}/${id}`, body) : await api.post<T>(baseUrl, body)).data,
    onSuccess: async () => {
      toast.success("Saved");
      await qc.invalidateQueries({ queryKey: listKey });
      await qc.invalidateQueries({ queryKey: ["overview"] });
      onDone?.();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
