import { toast } from "@/hooks/use-toast";

type CopyNotice = { title: string; description?: string; variant?: "success" };

/**
 * Copia `text` al portapapeles y avisa con un toast: el de exito (`ok`) o, si el navegador lo bloquea, uno de error
 * que muestra el texto para que la persona pueda copiarlo a mano. Devuelve si se copio.
 */
export async function copyWithToast(text: string, ok: CopyNotice, failTitle = "No pudimos copiar"): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast(ok);
    return true;
  } catch {
    toast({ variant: "destructive", title: failTitle, description: text });
    return false;
  }
}
