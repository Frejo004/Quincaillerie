import { trpc } from "@/lib/trpc";
import { useCallback } from "react";

export function useAuth() {
  const meQuery = trpc.auth.me.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const logoutMutation = trpc.auth.logout.useMutation();

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
    // Un rechargement complet vide le cache : le compte suivant ne voit rien du précédent.
    window.location.assign("/");
  }, [logoutMutation]);

  return {
    user: meQuery.data ?? null,
    loading: meQuery.isLoading || logoutMutation.isPending,
    logout,
  };
}
