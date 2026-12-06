// Claves de React Query compartidas por varias pantallas: una sola fuente.
import type { QueryClient } from "@tanstack/react-query";

export const CURRENT_USER_PATH = "/api/user/current";
export const CURRENT_USER_KEY = [CURRENT_USER_PATH] as const;

/** Refresca todo lo que cuelga de /api/matches (feed, detalle, mis partidos). */
export const invalidateMatches = (qc: QueryClient) =>
  qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/matches") });
