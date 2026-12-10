import { useQuery } from "@tanstack/react-query";
import { getData } from "./api";

export const accountSessionKey = ["account-session"];

export function useAccountSession() {
  return useQuery({
    queryKey: accountSessionKey,
    queryFn: async () => {
      try {
        return await getData("/auth/session");
      } catch (error) {
        if (error.response?.status === 401) return null;
        throw error;
      }
    },
    retry: false,
  });
}

export async function clearAccountSession(client) {
  await client.cancelQueries();
  client.getMutationCache().clear();
  client.setQueryData(accountSessionKey, null);
  client.removeQueries({
    predicate: (query) => query.queryKey[0] !== accountSessionKey[0],
  });
}
