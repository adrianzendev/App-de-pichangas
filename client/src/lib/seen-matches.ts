import { authFetch } from "@/lib/auth-fetch";
import { DAY_MS } from "@shared/time";
import { useEffect, useState } from "react";

// Partidos que la persona ya abrio (solo en este navegador): sirven para marcar con "Nuevo" los que aun no vio.
const KEY = "seen-matches";
const EVENT = "seen-matches-change";
const MAX_SEEN = 300;
/** Un partido recien creado se anuncia como nuevo durante estos dias (los viejos no, aunque nunca se hayan abierto). */
export const NEW_FOR_DAYS = 3;

function read(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markMatchSeen(id: string) {
  try {
    const seen = read();
    if (seen.includes(id)) return;
    localStorage.setItem(KEY, JSON.stringify([...seen, id].slice(-MAX_SEEN)));
    window.dispatchEvent(new Event(EVENT));
  } catch { /* sin almacenamiento: el aviso "Nuevo" simplemente no se apaga */ }
}

/** Ids de los partidos ya vistos; se actualiza al abrir uno (tambien desde otra pestana). */
export function useSeenMatches(): Set<string> {
  const [seen, setSeen] = useState(() => new Set(read()));
  useEffect(() => {
    const update = () => setSeen(new Set(read()));
    window.addEventListener(EVENT, update);
    window.addEventListener("storage", update);
    return () => { window.removeEventListener(EVENT, update); window.removeEventListener("storage", update); };
  }, []);
  return seen;
}

export const isRecent = (createdAt: string | null | undefined, days = NEW_FOR_DAYS) =>
  !!createdAt && Date.now() - Date.parse(createdAt) < days * DAY_MS;

/** Suma una vista al contador del partido, una sola vez por pestana (recargar no cuenta de nuevo). */
export function countMatchView(id: string) {
  const key = `match-viewed:${id}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch { /* sin almacenamiento: cuenta igual */ }
  void authFetch(`/api/matches/${id}/view`, { method: "POST", keepalive: true }).catch(() => {});
}
