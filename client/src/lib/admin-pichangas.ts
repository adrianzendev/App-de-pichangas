import { SLOW_POLL_MS } from "@/lib/timings";
import { type AdminSettableStatus, type UserStatus } from "@shared/status";
import { prepareImage } from "@/lib/image-upload";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { authFetch } from "@/lib/auth-fetch";
import type { MatchSummary, Venue } from "@/lib/pichangas";

// Datos del panel admin de Pichangas (rutas /api/admin/pichangas/*, solo administrador).

export interface AdminOverview {
  players: number;
  activeVenues: number;
  pendingVenues: number;
  upcomingMatches: number;
  totalMatches: number;
  cancelledMatches: number;
  occupancy: number;
  waitlistTotal: number;
  estimatedRevenue: number;
  byCity: { city: string; matches: number; players: number }[];
}

export interface AdminMatch extends MatchSummary {
  viewCount: number;
  waitlistCount: number;
}

export interface AdminVenue extends Venue {
  isActive: boolean;
  matchCount: number;
  creatorName: string | null;
}

export interface AdminPlayer {
  id: string;
  name: string;
  email: string;
  whatsapp: string | null;
  /** Foto de perfil (URL) o null. */
  avatar: string | null;
  status: UserStatus | null;
  lastSeen: string | null;
  createdAt: string | null;
  joined: number;
  organized: number;
  /** Tiene activado su perfil de anfitrion (puede crear partidos). */
  isHost: boolean;
  /** Posicion de juego del perfil: "portero" = guardameta. */
  position: string | null;
  /** Fecha de nacimiento "YYYY-MM-DD". */
  birthDate: string | null;
  alias: string | null;
  gender: string | null;
  region: string | null;
  province: string | null;
  district: string | null;
  bio: string | null;
}

export interface AdminAdmin {
  id: string;
  name: string;
  email: string;
  role: string | null;
  status: UserStatus | null;
  lastSeen: string | null;
}

export interface AdminReceipt {
  id: string;
  status: "pending" | "approved" | "rejected";
  receiptUrl: string;
  receiptAt: string | null;
  amount: number;
  guests: number;
  playerName: string;
  playerEmail: string;
  matchId: string;
  matchTitle: string;
  startsAt: string;
}

export const useAdminReceipts = (enabled = true) => useQuery<AdminReceipt[]>({ queryKey: ["/api/admin/pichangas/receipts"], refetchInterval: SLOW_POLL_MS, enabled });
export const reviewReceiptRequest = ({ id, action }: { id: string; action: "approve" | "reject" }) =>
  apiRequest("POST", `/api/admin/pichangas/receipts/${id}/${action}`);

/** Inscrito de un partido visto desde el panel (`id` = la inscripcion, para aprobar o rechazar su comprobante). */
export interface AdminMatchPlayer {
  id: string;
  userId: string;
  name: string;
  avatar: string | null;
  email: string | null;
  status: "confirmed" | "waitlist";
  paid: boolean;
  guests: number;
  guestNames: string[] | null;
  receiptStatus: "pending" | "rejected" | null;
  receiptUrl: string | null;
  pendingSeats: number;
  joinedAt: string;
}

export const useAdminMatchPlayers = (matchId: string) =>
  useQuery<AdminMatchPlayer[]>({ queryKey: ["/api/admin/pichangas/matches", matchId, "players"] });
export const removeMatchPlayerRequest = ({ matchId, userId }: { matchId: string; userId: string }) =>
  apiRequest("DELETE", `/api/admin/pichangas/matches/${matchId}/players/${userId}`);

export const useAdminOverview = () => useQuery<AdminOverview>({ queryKey: ["/api/admin/pichangas/overview"] });
export const useAdminMatches = () => useQuery<AdminMatch[]>({ queryKey: ["/api/admin/pichangas/matches"] });
export const useAdminVenues = () => useQuery<AdminVenue[]>({ queryKey: ["/api/admin/pichangas/venues"] });
export const useAdminAdmins = () => useQuery<AdminAdmin[]>({ queryKey: ["/api/admin/pichangas/admins"] });
export const useAdminPlayers = () => useQuery<AdminPlayer[]>({ queryKey: ["/api/admin/pichangas/players"] });

/** Accion del admin (cancelar, aprobar, suspender): al terminar se refresca el panel y los datos publicos. */
export function useAdminAction<V = void>(run: (vars: V) => Promise<Response>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: V) => (await run(vars)).json(),
    onSuccess: () => {
      qc.invalidateQueries({
        predicate: (q) => {
          const k = String(q.queryKey[0]);
          return k.startsWith("/api/admin/pichangas") || k.startsWith("/api/matches") || k.startsWith("/api/venues") || k.startsWith("/api/pichanga-rules");
        },
      });
    },
  });
}

/** Datos del formulario de partido (crear/editar). `startsAt` es ISO. */
export interface AdminMatchInput {
  venueId: string;
  title: string;
  description: string | null;
  /** Enlace de Google Maps del partido; null = el de la cancha. */
  mapsUrl?: string | null;
  startsAt: string;
  durationMinutes: number;
  format: string;
  level: string;
  gender: string;
  maxPlayers: number;
  pricePerPlayer: number;
  /** Portadas del partido (URLs ya subidas); la primera es la principal. */
  photos?: string[];
}

/** Sube UNA portada (JPG, PNG o WebP) y devuelve su URL. Solo admin y hosts. */
export async function uploadMatchCover(file: File): Promise<string> {
  const form = new FormData();
  form.append("cover", await prepareImage(file));
  const res = await authFetch("/api/admin/pichangas/matches/cover", { method: "POST", body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message ?? "No se pudo subir la portada");
  return body.url as string;
}

/** Cambia la foto de perfil de un jugador (solo admin). Devuelve la URL nueva. */
export async function uploadPlayerPhoto(id: string, file: File): Promise<string> {
  const form = new FormData();
  form.append("photo", await prepareImage(file));
  const res = await authFetch(`/api/admin/pichangas/players/${id}/photo`, { method: "POST", body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message ?? "No se pudo subir la foto");
  return body.avatar as string;
}

export const createMatchRequest = (data: AdminMatchInput) => apiRequest("POST", "/api/admin/pichangas/matches", data);
export const updateMatchRequest = ({ id, data }: { id: string; data: AdminMatchInput }) =>
  apiRequest("PATCH", `/api/admin/pichangas/matches/${id}`, data);
export const deleteMatchRequest = (id: string) => apiRequest("DELETE", `/api/admin/pichangas/matches/${id}`);
export const cancelMatchRequest = (id: string) => apiRequest("POST", `/api/admin/pichangas/matches/${id}/cancel`);
export const setVenueActiveRequest = ({ id, isActive }: { id: string; isActive: boolean }) =>
  apiRequest("PATCH", `/api/admin/pichangas/venues/${id}`, { isActive });
export interface AdminVenueInput {
  name: string;
  district: string;
  city: string;
  address: string | null;
  surface: string;
  pricePerHour: number | null;
  phone: string | null;
  /** Activa (la ven los jugadores) o en revision. */
  isActive?: boolean;
}
export const createVenueRequest = (data: AdminVenueInput) => apiRequest("POST", "/api/admin/pichangas/venues", data);
export const updateVenueRequest = ({ id, data }: { id: string; data: AdminVenueInput }) => apiRequest("PATCH", `/api/admin/pichangas/venues/${id}`, data);
export const deleteVenueRequest = (id: string) => apiRequest("DELETE", `/api/admin/pichangas/venues/${id}`);

export interface AdminPlayerInput {
  name: string; email: string; whatsapp: string | null;
  /** Perfil de jugador (los mismos campos que el jugador edita en su perfil). */
  birthDate?: string | null; position?: string | null; isHost?: boolean;
  alias?: string | null; gender?: string | null; region?: string | null; province?: string | null; district?: string | null; bio?: string | null;
}
export const createPlayerRequest = (data: AdminPlayerInput) => apiRequest("POST", "/api/admin/pichangas/players", data);
export const updatePlayerRequest = ({ id, data }: { id: string; data: AdminPlayerInput }) => apiRequest("PATCH", `/api/admin/pichangas/players/${id}`, data);
export const deletePlayerRequest = (id: string) => apiRequest("DELETE", `/api/admin/pichangas/players/${id}`);
export const setPlayerHostRequest = ({ id, isHost }: { id: string; isHost: boolean }) =>
  apiRequest("PATCH", `/api/admin/pichangas/players/${id}/host`, { isHost });
export const setPlayerStatusRequest = ({ id, status }: { id: string; status: AdminSettableStatus }) =>
  apiRequest("PATCH", `/api/admin/pichangas/players/${id}/status`, { status });

// ── Reglas del encuentro ──
export interface AdminRule {
  id: string;
  title: string;
  description: string;
  icon: string;
  position: number;
  isActive: boolean;
}
export type AdminRuleInput = Pick<AdminRule, "title" | "description" | "icon" | "isActive">;

export const useAdminRules = () => useQuery<AdminRule[]>({ queryKey: ["/api/admin/pichangas/rules"] });
export const createRuleRequest = (data: AdminRuleInput) => apiRequest("POST", "/api/admin/pichangas/rules", data);
export const updateRuleRequest = ({ id, data }: { id: string; data: AdminRuleInput }) => apiRequest("PATCH", `/api/admin/pichangas/rules/${id}`, data);
export const moveRuleRequest = ({ id, direction }: { id: string; direction: "up" | "down" }) => apiRequest("POST", `/api/admin/pichangas/rules/${id}/move`, { direction });
export const deleteRuleRequest = (id: string) => apiRequest("DELETE", `/api/admin/pichangas/rules/${id}`);

// Geografia: distritos del Peru activos (departamentos y provincias se calculan a partir de ellos).
export const useAdminGeo = () => useQuery<{ active: string[] }>({ queryKey: ["/api/admin/pichangas/geo"] });
export const setGeoRequest = async (active: string[]): Promise<{ active: string[] }> =>
  (await apiRequest("PUT", "/api/admin/pichangas/geo", { active })).json();

// Filtros del feed: encender o apagar cada opcion (cuando, format, level, gender).
export const setFilterOptionRequest = async (input: { kind: string; value: string; enabled: boolean }) =>
  (await apiRequest("PUT", "/api/admin/pichangas/filter-options", input)).json();
