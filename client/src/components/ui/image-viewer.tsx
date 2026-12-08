import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { RING } from "@/components/ui/control-styles";
import { cn } from "@/lib/utils";

/**
 * Visor de imagen a pantalla completa (estilo WhatsApp Web): fondo oscuro, titulo y ✕ arriba, imagen centrada al maximo.
 * Escape y tocar el fondo vacio cierran. Recuperado del visor del sistema anterior (image-preview-modal.tsx).
 */
export function ImageViewer({ src, title, onClose }: { src: string | null; title?: string; onClose: () => void }) {
  return (
    <Dialog open={!!src} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent hideClose fullscreen className="bg-scrim/95">
        <DialogTitle className="sr-only">{title || "Vista completa"}</DialogTitle>
        <div className="flex shrink-0 items-center gap-3 bg-scrim/60 px-4 py-3 text-white">
          <span className="min-w-0 flex-1 truncate text-body font-medium">{title}</span>
          <IconButton variant="ghost" aria-label="Cerrar" onClick={onClose} className="text-white hover:bg-white/15">
            <X className="size-icon-lg" aria-hidden />
          </IconButton>
        </div>
        <div className="flex min-h-0 w-full flex-1 items-center justify-center p-2 sm:p-4" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          {src && <img src={src} alt={title || "Vista completa"} className="max-h-full max-w-full object-contain" />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Disparador del visor: miniatura o texto que abre la imagen en {@link ImageViewer} en vez de otra pestana. */
export function ImageViewerTrigger({ src, title, label, className, children }: { src: string; title?: string; label: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={label} onClick={() => setOpen(true)} className={cn(RING, className)} data-ui="ImageViewerTrigger">
        {children}
      </button>
      <ImageViewer src={open ? src : null} title={title} onClose={() => setOpen(false)} />
    </>
  );
}
