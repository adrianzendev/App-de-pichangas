import { useId, type KeyboardEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { RING } from "@/components/ui/control-styles";
import { cn } from "@/lib/utils";

export interface Tab<T extends string> { id: T; label: string; count?: number }

/**
 * Pestanas subrayadas ("Próximos" / "Historial", "Yape" / "Manual"): la activa lleva una linea negra debajo. Se distinguen a
 * proposito de los chips de filtro (rellenos). Teclado: flechas, Inicio y Fin mueven la seleccion (solo la activa entra con Tab).
 * `panelId` enlaza cada pestana con el contenido que muestra.
 */
export function Tabs<T extends string>({ tabs, value, onChange, ariaLabel, panelId, className }: { tabs: readonly Tab<T>[]; value: T; onChange: (id: T) => void; ariaLabel: string; panelId?: string; className?: string }) {
  const base = useId();
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(tabs[next].id);
    document.getElementById(`${base}-${tabs[next].id}`)?.focus();
  };
  return (
    <div role="tablist" aria-label={ariaLabel} onKeyDown={move} className={cn("flex gap-6 overflow-x-auto border-b border-night-border scrollbar-none", className)} data-ui="Tabs">
      {tabs.map((t) => {
        const on = value === t.id;
        return (
          <button
            key={t.id}
            id={`${base}-${t.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={panelId}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cn(
              "-mb-px inline-flex h-10 shrink-0 items-center gap-2 border-b-2 text-label font-semibold transition-colors duration-fast",
              RING,
              on ? "border-pitch text-night-text" : "border-transparent text-night-muted hover:text-night-text",
            )}
          >
            {t.label}
            {t.count !== undefined && <Badge size="sm" variant={on ? "dark" : "neutral"}>{t.count}</Badge>}
          </button>
        );
      })}
    </div>
  );
}
