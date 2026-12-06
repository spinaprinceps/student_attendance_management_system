import { useQuery } from "@tanstack/react-query";
import { getData } from "./api";

export const teacherSessionKey = ["teacher-session"];

export function useTeacherSession() {
  return useQuery({
    queryKey: teacherSessionKey,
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

export function clearTeacherSession(client) {
  client.setQueryData(teacherSessionKey, null);
  client.removeQueries({
    predicate: (query) => query.queryKey[0] !== teacherSessionKey[0],
  });
}
