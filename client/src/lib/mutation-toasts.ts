import { toast } from "@/hooks/use-toast";

/** Texto de un error de mutacion para mostrar en un aviso (undefined si no es un Error). */
export const errorText = (e: unknown) => (e instanceof Error ? e.message : undefined);

/**
 * Avisos de guardar un formulario del panel (crear o editar): `done(titulo)` avisa con exito y cierra el formulario;
 * `fail(titulo)` muestra el error. `description` suele ser el nombre de lo guardado.
 */
export function formNotices(description: string, close: () => void) {
  return {
    done: (title: string) => () => { toast({ title, description, variant: "success" }); close(); },
    fail: (title: string) => (e: unknown) => toast({ variant: "destructive", title, description: errorText(e) }),
  };
}

/** Opciones `onSuccess`/`onError` de una accion puntual (eliminar, cancelar, suspender...) con su aviso. */
export function resultToasts(okTitle: string, description: string, failTitle: string, okVariant?: "success") {
  return {
    onSuccess: () => toast({ title: okTitle, description, variant: okVariant }),
    onError: (e: unknown) => toast({ variant: "destructive", title: failTitle, description: errorText(e) }),
  };
}
