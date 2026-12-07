// Vista previa al compartir el enlace de una pichanga (WhatsApp, Facebook, Telegram): esos bots no corren JS, asi que el
// servidor reescribe <title>/description y agrega Open Graph (foto del partido, fecha, hora y cancha) en el index.html.
import { eq, sql } from "drizzle-orm";
import { db } from "./db";
import { matches, venues } from "@shared/schema";
import { SITE_URL } from "@shared/site";
import { MINUTE_MS } from "@shared/time";
import { LIMA_TZ } from "../client/src/lib/date-format";

const BASE_URL = (process.env.APP_URL?.trim() || SITE_URL).replace(/\/+$/, "");
const DEFAULT_IMAGE = "/venues/portada-default.jpg";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const abs = (u: string) => (/^https?:\/\//.test(u) ? u : BASE_URL + (u.startsWith("/") ? u : `/${u}`));
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString("es-PE", { timeZone: LIMA_TZ, ...o });
const time = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: LIMA_TZ, hour: "numeric", minute: "2-digit", hour12: true });

/** "Sáb 13 dic, 8:00 PM - 9:00 PM": fecha absoluta (la vista previa queda guardada en el chat, "Hoy" quedaria viejo). */
export function shareWhen(startsAt: Date, durationMinutes: number): string {
  const wd = fmt(startsAt, { weekday: "short" }).replace(".", "");
  const day = `${wd.charAt(0).toUpperCase()}${wd.slice(1)} ${fmt(startsAt, { day: "numeric" })} ${fmt(startsAt, { month: "short" }).replace(".", "").toLowerCase()}`;
  const end = new Date(startsAt.getTime() + durationMinutes * MINUTE_MS);
  return `${day}, ${time(startsAt)} - ${time(end)}`;
}

/** Devuelve el index.html con la vista previa del partido si la URL es /play/<slug-id8>; si no, el html tal cual. */
export async function withShareMeta(url: string, html: string): Promise<string> {
  const m = /^\/play\/(?:match\/|m\/)?(?:[^/?#]*-)?([0-9a-f]{8})(?:[0-9a-f-]{28})?(?:[/?#]|$)/.exec(url);
  if (!m) return html;
  try {
    const [row] = await db
      .select({ match: matches, venue: venues })
      .from(matches)
      .innerJoin(venues, eq(matches.venueId, venues.id))
      .where(sql`${matches.id} LIKE ${m[1] + "%"}`)
      .limit(1);
    if (!row) return html;
    const { match, venue } = row;
    const image = abs(match.photos?.[0] || venue.photos?.[0] || DEFAULT_IMAGE);
    const price = Number(match.pricePerPlayer) > 0 ? ` · S/ ${Number(match.pricePerPlayer).toFixed(2)} por jugador` : "";
    const title = esc(match.title);
    const desc = esc(`${shareWhen(new Date(match.startsAt), match.durationMinutes)} · ${venue.name}, ${venue.district}${price}`);
    const tags = [
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="Pichanguito" />`,
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${desc}" />`,
      `<meta property="og:image" content="${esc(image)}" />`,
      `<meta property="og:url" content="${esc(BASE_URL + url.split(/[?#]/)[0])}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
    ].join("\n    ");
    return html
      .replace(/<title>[^<]*<\/title>/, `<title>${title} · Pichanguito</title>`)
      .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${desc}" />\n    ${tags}`);
  } catch (error) {
    // Sin base de datos se comparte igual, con la vista previa generica.
    console.error("[share-meta] no se pudo armar la vista previa:", error);
    return html;
  }
}
