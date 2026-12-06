import { Children, cloneElement, isValidElement, type HTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, type ReactElement, type ReactNode, type TdHTMLAttributes, type TextareaHTMLAttributes, type ThHTMLAttributes } from "react";
import { surfaceClass } from "@/components/pichangas/surface";
import type { LucideIcon } from "lucide-react";
import { ListChecks } from "lucide-react";
import { useLocation } from "wouter";
import { NightBackLink, NightField, NightInput, NightTextarea, RING } from "@/components/pichangas/night-controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FieldError } from "@/components/ui/field-error";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { NightBadge, NightChip, NightEmpty, NightHeading, PAGE_NARROW, PitchButton } from "@/components/pichangas/night-ui";
import { LoadError, NightSkeleton } from "@/components/pichangas/night-states";

// Piezas del panel de administracion en el tema "Pichanga Black": mismas superficies night-* y verde pitch del jugador.

// ───────────── Cabecera, tarjetas y metricas ─────────────

export function AdminHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="space-y-1">
      <NightHeading>{title}</NightHeading>
      <p className="text-body text-night-muted">{subtitle}</p>
    </header>
  );
}

export function AdminPanel({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section data-ui="AdminPanel" className={cn(surfaceClass(), "p-card-pad", className)} {...props} />;
}

export function AdminMetric({ title, value, icon: Icon, subtitle, testId }: { title: string; value: string | number; icon: LucideIcon; subtitle: string; testId: string }) {
  return (
    <div className={cn(surfaceClass(), "flex flex-col gap-2 p-card-pad")} data-testid={testId}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-caption font-bold uppercase text-night-muted">{title}</p>
        <Icon className="size-icon-lg text-pitch" aria-hidden />
      </div>
      <p className="text-heading font-bold text-night-text" data-testid={`${testId}-value`}>{value}</p>
      <p className="text-caption text-night-muted">{subtitle}</p>
    </div>
  );
}

// ───────────── Botones ─────────────

type BtnTone = "pitch" | "soft" | "ghost" | "danger";
/** Tono del admin -> variante de PitchButton (la misma receta que el jugador). `ghost` no existe alli: es una fila sin fondo. */
const BTN_VARIANT = { pitch: "primary", soft: "secondary", danger: "danger" } as const;
/** Version compacta (32px, tablas): mismos colores que las variantes de PitchButton. */
const BTN_TONE: Record<BtnTone, string> = {
  pitch: "bg-brand text-brand-on hover:bg-brand-strong disabled:hover:bg-brand",
  /** Acciones de fila (Editar, Desactivar...): contorno sin fondo, como "Eliminar". */
  soft: "border border-night-border bg-transparent text-night-text hover:bg-gray-50 disabled:hover:bg-transparent",
  /** Sin fondo: filas expandibles de una lista. */
  ghost: "text-night-text hover:bg-pitch/5 disabled:hover:bg-transparent",
  danger: "border border-night-border bg-transparent text-error-fg hover:bg-error-bg disabled:hover:bg-transparent",
};

type AdminButtonProps = { tone?: BtnTone; compact?: boolean; isLoading?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>;

/** Boton del panel. Tamano normal = `PitchButton` (48px); `compact` (32px, con zona tactil de 40px) y `ghost` se dibujan aqui con los mismos colores. */
export function AdminButton({ tone = "soft", compact, isLoading, className, children, disabled, ...props }: AdminButtonProps) {
  if (!compact && tone !== "ghost") {
    return <PitchButton variant={BTN_VARIANT[tone]} isLoading={isLoading} disabled={disabled} className={cn("shrink-0 whitespace-nowrap", className)} {...props}>{children}</PitchButton>;
  }
  return (
    <button
      type="button"
      data-ui="AdminButton"
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-bold transition-colors duration-fast disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-icon-md",
        compact ? "h-8 px-3 text-caption before:absolute before:-inset-y-1 before:inset-x-0" : "h-12 px-5 text-label",
        RING,
        BTN_TONE[tone],
        className,
      )}
      {...props}
    >
      {isLoading && <Spinner size="sm" />}
      {children}
    </button>
  );
}

// ───────────── Badges ─────────────

type BadgeTone = "success" | "info" | "neutral" | "danger";
const BADGE_TONE: Record<BadgeTone, string> = {
  success: "bg-pitch/15 text-pitch",
  info: "bg-aqua/15 text-aqua",
  neutral: "bg-night-highest text-night-muted",
  danger: "bg-crimson/15 text-crimson",
};

/** Estado de una fila: la misma pastilla `NightBadge` del jugador con los tonos del panel. */
export function AdminBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <NightBadge size="sm" className={cn("inline-flex items-center px-3", BADGE_TONE[tone])}>{children}</NightBadge>;
}

// ───────────── Filtros ─────────────

export function AdminPills<T extends string>({ options, value, onChange, ariaLabel }: { options: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void; ariaLabel?: string }) {
  return (
    // p-1 -m-1: el anillo de foco de los chips (con separacion) no se recorta por el overflow.
    <div role="group" aria-label={ariaLabel} className="-m-1 flex items-center gap-2 overflow-x-auto p-1 scrollbar-none">
      {options.map((o) => (
        <NightChip key={o.id} pin={false} active={value === o.id} onClick={() => onChange(o.id)}>{o.label}</NightChip>
      ))}
    </div>
  );
}

// ───────────── Tabla ─────────────

/** Tarjeta de la tabla: llena el alto libre de la pantalla (su borde inferior siempre llega al final, con 0, 3 o 300 filas). */
export function AdminTableCard({ children }: { children: ReactNode }) {
  // Sin fondo propio: la tabla va sobre el blanco de la pagina; el gris queda para la cabecera y el hover.
  return <div className="flex-1 overflow-x-auto">{children}</div>;
}

export function AdminTable({ minWidth, className, style, ...props }: HTMLAttributes<HTMLTableElement> & { minWidth?: number }) {
  return <table className={cn("w-full", className)} style={minWidth ? { minWidth: `${minWidth}px`, ...style } : style} {...props} />;
}

export function AdminThead({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("sticky top-0 z-sticky bg-night-low", className)} {...props} />;
}

/**
 * Fila de tabla. Con `onOpen` toda la fila abre el detalle/edicion: se alcanza con Tab y se abre con Enter o Espacio
 * (los botones de la fila usan AdminActionsTd, que no propaga el clic ni el teclado).
 */
export function AdminTr({ className, onOpen, onKeyDown, ...props }: HTMLAttributes<HTMLTableRowElement> & { onOpen?: () => void }) {
  const key = (e: KeyboardEvent<HTMLTableRowElement>) => {
    onKeyDown?.(e);
    // Solo cuando la tecla se pulso sobre la fila misma (no sobre un boton o campo de dentro).
    if (onOpen && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onOpen();
    }
  };
  return (
    <tr
      className={cn("transition-colors duration-fast hover:bg-night-low", onOpen && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pitch", className)}
      tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen}
      onKeyDown={key}
      {...props}
    />
  );
}

type Align = "left" | "center" | "right";
const ALIGN: Record<Align, string> = { left: "text-left", center: "text-center", right: "text-right" };

export function AdminTh({ align = "left", className, ...props }: ThHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return <th className={cn("whitespace-nowrap px-4 py-3 text-caption font-bold uppercase text-night-muted", ALIGN[align], className)} {...props} />;
}

export function AdminActionsTh() {
  return (
    <AdminTh align="right">
      Acciones
    </AdminTh>
  );
}

const TD_TONE = { primary: "font-bold text-night-text", secondary: "text-night-muted", plain: "text-night-text" } as const;

export function AdminTd({ align = "left", tone = "plain", className, ...props }: TdHTMLAttributes<HTMLTableCellElement> & { align?: Align; tone?: keyof typeof TD_TONE }) {
  return <td className={cn("px-4 py-3 text-label", TD_TONE[tone], ALIGN[align], className)} {...props} />;
}

/** Segunda linea de una celda (direccion, correo, suplentes). */
export function AdminSub({ children }: { children: ReactNode }) {
  return <span className="block text-caption font-normal text-night-muted">{children}</span>;
}

export function AdminActionsTd({ children }: { children: ReactNode }) {
  return (
    <td className="whitespace-nowrap px-4 py-3" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-end gap-2">{children}</div>
    </td>
  );
}

export function AdminSkeletonRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <tr key={i}><td colSpan={columns} className="px-4 py-3"><NightSkeleton className="h-4 w-full" /></td></tr>
      ))}
    </>
  );
}

/** Tabla con sus estados: error, vacio (con su accion) y cargando. */
export function AdminTableState({ isLoading, isError, empty, columns, onRetry, retrying, emptyTitle = "No hay registros todavía", emptyDescription, emptyAction, children }: {
  isLoading: boolean; isError: boolean; empty: boolean; columns: number; onRetry: () => void; retrying?: boolean;
  /** Vacio: titulo, ayuda y el boton que lo resuelve ("Nueva cuenta"). */
  emptyTitle?: string; emptyDescription?: string; emptyAction?: ReactNode; children: ReactNode;
}) {
  if (isError) return <LoadError onRetry={onRetry} retrying={retrying} icon={<ListChecks className="size-icon-empty" />} />;
  if (!isLoading && empty) return <NightEmpty icon={<ListChecks className="size-icon-empty" />} title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  return (
    <AdminTableCard>
      {isLoading ? <AdminTable minWidth={720} aria-busy="true"><tbody><AdminSkeletonRows columns={columns} /></tbody></AdminTable> : children}
    </AdminTableCard>
  );
}

// ───────────── Campos de formulario ─────────────

type ControlProps = { id?: string; "aria-describedby"?: string; "aria-invalid"?: true; "aria-required"?: true };

/**
 * Campo con etiqueta, ayuda y error: misma receta que `NightField` (una sola en toda la app). Dos formas:
 * - hijo en funcion `{(c) => <AdminInput {...c} />}`: `NightField` pone el id y los atributos de accesibilidad.
 * - hijo directo + `htmlFor` (el control lleva ese `id`): se le agregan `aria-invalid`, `aria-describedby` y `aria-required` solos.
 */
export function AdminField({ label, htmlFor, optional, required, error, hint, children }: {
  label: string; htmlFor?: string; optional?: boolean; required?: boolean; error?: string | false | null; hint?: ReactNode;
  children: ReactNode | ((control: ControlProps) => ReactNode);
}) {
  if (typeof children === "function") {
    return <NightField label={label} optional={optional} required={required} hint={hint} error={error}>{(c) => children(c)}</NightField>;
  }
  const noteId = `${htmlFor}-note`;
  const message = error || hint;
  const control = Children.count(children) === 1 && isValidElement(children)
    ? cloneElement(children as ReactElement<ControlProps>, {
        "aria-describedby": message ? noteId : undefined,
        ...(error ? { "aria-invalid": true as const } : {}),
        ...(required ? { "aria-required": true as const } : {}),
      })
    : children;
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="text-label font-bold text-night-muted">
        {label}
        {required && <span aria-hidden className="text-error-fg"> *</span>}
        {optional && <span className="font-normal text-gray-700"> (opcional)</span>}
      </label>
      {control}
      {error ? <FieldError id={noteId}>{error}</FieldError> : hint && <p id={noteId} className="text-caption text-night-muted">{hint}</p>}
    </div>
  );
}

export function AdminInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <NightInput className={className} {...props} />;
}

export function AdminTextarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <NightTextarea className={className} {...props} />;
}

/** Desplegable del panel y del host: el Select de shadcn (no el <select> nativo). Conserva la API de un <select>: `onChange(e)` con `e.target.value`. */
export function AdminSelect({ options, placeholder, value, onChange, id, disabled, className, ...aria }: {
  options: { value: string; label: string }[];
  placeholder?: string;
  value?: string;
  onChange?: (event: { target: { value: string } }) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  "aria-required"?: boolean | "true" | "false";
}) {
  return (
    <Select value={value || undefined} onValueChange={(v) => onChange?.({ target: { value: v } })} disabled={disabled}>
      <SelectTrigger id={id} {...aria} className={cn("h-field w-full rounded-control border-night-border bg-night-lowest px-4 text-base text-night-text aria-[invalid=true]:border-error", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

// ───────────── Dialogos ─────────────

/**
 * Formulario de alta/edicion como PAGINA (no modal): vuelta atras, titulo, campos y botones. Las vistas la muestran en lugar de la lista
 * y su estado vive en la URL (/panel/<seccion>/new o /panel/<seccion>/<id8>), asi el boton Atras y los enlaces funcionan.
 * Es un <form> real: Enter envia. `saving` pone el spinner en el boton de guardar y lo bloquea.
 */
export function AdminFormDialog({ open, title, testId, children, onCancel, onSubmit, submitLabel, submitDisabled, saving }: {
  open: boolean; onOpenChange?: (o: boolean) => void; title: string; testId?: string; children: ReactNode;
  onCancel: () => void; onSubmit: () => void; submitLabel: string; submitDisabled?: boolean; saving?: boolean;
}) {
  if (!open) return null;
  return (
    <form
      data-testid={testId}
      aria-labelledby="admin-form-title"
      noValidate
      onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
      className={cn(PAGE_NARROW, "mx-0 space-y-field-gap")}
    >
      <div className="space-y-2">
        <NightBackLink label="Volver a la lista" onClick={onCancel} />
        <NightHeading level={2}><span id="admin-form-title">{title}</span></NightHeading>
      </div>
      {children}
      <div className="flex gap-2 pt-2">
        <AdminButton className="flex-1" onClick={onCancel}>Cancelar</AdminButton>
        <AdminButton type="submit" tone="pitch" className="flex-1" disabled={submitDisabled} isLoading={saving}>{submitLabel}</AdminButton>
      </div>
    </form>
  );
}

/**
 * Estado del formulario en la URL: /panel/<seccion> = lista (undefined), /panel/<seccion>/new = nuevo (null),
 * /panel/<seccion>/<id8> = editando ese elemento. Misma forma que un useState: [form, setForm].
 */
export function useFormRoute<T extends { id: string }>(items: readonly T[]): [T | null | undefined, (v: T | null | undefined) => void] {
  const [location, setLocation] = useLocation();
  const parts = location.split("?")[0].split("/");
  const base = `/${parts[1]}/${parts[2]}`;
  const third = parts[3];
  const form = !third ? undefined : third === "new" ? null : items.find((i) => i.id === third || i.id.slice(0, 8) === third);
  const setForm = (v: T | null | undefined) => setLocation(v === undefined ? base : v === null ? `${base}/new` : `${base}/${v.id.slice(0, 8)}`);
  return [form, setForm];
}

/** Confirmacion del panel: el `ConfirmDialog` estandar de la app (sin colores propios). "Cancelar" por defecto; "Volver" solo donde "Cancelar" confunde (cancelar un partido). */
export function AdminConfirm({ open, onOpenChange, title, description, confirmLabel, cancelLabel = "Cancelar", destructive, onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; confirmLabel: string; cancelLabel?: string; destructive?: boolean; onConfirm: () => void;
}) {
  return (
    <ConfirmDialog open={open} onOpenChange={onOpenChange} title={title} description={description} confirmLabel={confirmLabel} cancelLabel={cancelLabel} destructive={destructive} onConfirm={onConfirm} />
  );
}

export function AdminTbody(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} />;
}
