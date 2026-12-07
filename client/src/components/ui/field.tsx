import { Children, cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react"
import { FieldError } from "@/components/ui/field-error"

export type FieldControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true; "aria-required"?: true }

interface FieldProps {
  label: ReactNode
  /** Opcional: agrega "(opcional)" tras la etiqueta. */
  optional?: boolean
  /** Obligatorio: asterisco rojo y `aria-required`. */
  required?: boolean
  hint?: ReactNode
  /** Mensaje de error: se muestra con FieldError y marca el control con `aria-invalid`. */
  error?: string | null | false
  /** Id del control cuando el hijo es un elemento (no una funcion). */
  htmlFor?: string
  className?: string
  /**
   * - Funcion `{(c) => <Input {...c} />}`: Field pone el id y los atributos de accesibilidad.
   * - Elemento directo + `htmlFor` (el control lleva ese id): se le agregan los mismos atributos solos.
   */
  children: ReactNode | ((control: FieldControlProps) => ReactNode)
}

/** Campo con etiqueta ARRIBA, ayuda y error: UNA sola receta para todos los formularios de la app. */
export function Field({ label, optional, required, hint, error, htmlFor, className, children }: FieldProps) {
  const auto = useId()
  const id = htmlFor ?? auto
  const noteId = `${id}-note`
  const message = error || hint
  const control: FieldControlProps = {
    id,
    "aria-describedby": message ? noteId : undefined,
    "aria-invalid": error ? true : undefined,
    "aria-required": required ? true : undefined,
  }
  const body = typeof children === "function"
    ? children(control)
    : Children.count(children) === 1 && isValidElement(children)
      ? cloneElement(children as ReactElement<Partial<FieldControlProps>>, Object.fromEntries(Object.entries({ ...control, id: (children.props as { id?: string }).id ?? id }).filter(([, v]) => v !== undefined)))
      : children
  return (
    <div className={className ?? "space-y-2"} data-ui="Field">
      <label htmlFor={id} className="block text-label font-medium text-night-text">
        {label}
        {required && <span aria-hidden className="text-error-fg"> *</span>}
        {optional && <span className="font-normal text-gray-700"> (opcional)</span>}
      </label>
      {body}
      {error ? <FieldError id={noteId}>{error}</FieldError> : hint && <p id={noteId} className="text-caption text-night-muted">{hint}</p>}
    </div>
  )
}
