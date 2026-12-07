import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { dayLabel, priceLabel, timeRange12, type MatchSummary } from "@/lib/pichangas";

type MatchTimes = Pick<MatchSummary, "startsAt" | "durationMinutes">;

/**
 * Cuando se juega: "Hoy 1:00 PM - 2:00 PM" o "Viernes 4 1:00 PM - 2:00 PM". Una sola fuente para tarjeta, chat y entrada: texto corrido (dia y hora
 * separados por un espacio) que hereda el estilo del padre.
 */
export function MatchWhen({ match, className }: { match: MatchTimes; className?: string }) {
  return <span className={className}>{dayLabel(match.startsAt, new Date(), true)} {timeRange12(match.startsAt, match.durationMinutes)}</span>;
}

/**
 * Monto destacado (precio, total a pagar): el UNICO texto en negrita fuera del titulo de pagina.
 * `md` (20px) en tarjetas y filas; `lg` (24/28px) en el total del pago y del detalle.
 */
export function PriceTag({ size = "md", as: Tag = "p", className, children }: { size?: "md" | "lg"; as?: "p" | "span"; className?: string; children: ReactNode }) {
  return <Tag className={cn("shrink-0 font-bold text-night-text", size === "lg" ? "text-heading" : "text-subheading", className)} data-ui="PriceTag">{children}</Tag>;
}

/** Cuota por jugador ("S/ 9"). */
export function MatchPrice({ match, className }: { match: Pick<MatchSummary, "pricePerPlayer">; className?: string }) {
  return <PriceTag className={className}>{priceLabel(match.pricePerPlayer)}</PriceTag>;
}

/** Entradas ocupadas / total ("3/14"). Sin la palabra visible; el lector de pantalla la lee como "Entradas 3 de 14". */
export function SeatCount({ match, className }: { match: Pick<MatchSummary, "confirmedCount" | "maxPlayers">; className?: string }) {
  return (
    <p className={cn("text-label text-night-muted", className)}>
      <span className="sr-only">Entradas </span>
      {match.confirmedCount}/{match.maxPlayers}
    </p>
  );
}
