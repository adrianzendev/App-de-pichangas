import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DEFAULT_COVER } from "@/lib/pichangas";
import { cn } from "@/lib/utils";

export interface VenueGalleryProps {
  venue: { photos?: string[] | null };
  alt?: string;
  className?: string;
}

// Fotos de la cancha en un carrusel (desliza o toca los puntos). Con una sola foto, o ninguna (portada por defecto),
// no hay puntos.
export function VenueGallery({ venue, alt = "", className }: VenueGalleryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const photos = (venue.photos ?? []).filter((src) => Boolean(src) && !failed.has(src));
  const slides = photos.length > 0 ? photos : [DEFAULT_COVER];

  // Arrastre con mouse (el dedo ya desliza solo): mientras se arrastra se apaga el snap y al soltar se asienta en la foto mas cercana.
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  // Un arrastre termina en un "click": se ignora para que no cuente como clic en el costado.
  const justDragged = useRef(false);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = e.currentTarget;
    drag.current = { x: e.clientX, left: el.scrollLeft, moved: false };
    el.style.scrollSnapType = "none";
    el.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.x) > 3) d.moved = true;
    e.currentTarget.scrollLeft = d.left - (e.clientX - d.x);
  };
  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const el = e.currentTarget;
    justDragged.current = drag.current.moved;
    drag.current = null;
    el.style.scrollSnapType = "";
    el.scrollTo({ left: Math.round(el.scrollLeft / el.clientWidth) * el.clientWidth, behavior: "smooth" });
  };

  // Clic en el costado (20% izquierdo / derecho) = foto anterior / siguiente.
  // Dentro de una tarjeta clicable (feed): arrastrar y tocar los costados cambian de foto sin abrir el detalle; el centro si lo abre.
  const onEdgeClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (justDragged.current) { justDragged.current = false; e.stopPropagation(); return; }
    if (slides.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    if (x < 0.2) { e.stopPropagation(); goTo(Math.max(0, active - 1)); }
    else if (x > 0.8) { e.stopPropagation(); goTo(Math.min(slides.length - 1, active + 1)); }
  };

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  // Teclado: la region desplazable recibe foco (solo si hay varias fotos) y las flechas cambian de foto.
  const multi = slides.length > 1;
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(Math.max(0, active - 1)); }
    else if (e.key === "ArrowRight") { e.preventDefault(); goTo(Math.min(slides.length - 1, active + 1)); }
  };

  return (
    <div className={cn("group/gallery relative overflow-hidden", className)}>
      <div
        ref={ref}
        {...(multi ? { tabIndex: 0, role: "group", "aria-roledescription": "carrusel", "aria-label": "Fotos de la cancha (usa las flechas)", onKeyDown } : {})}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onEdgeClick}
        onScroll={(e) => {
          const el = e.currentTarget;
          setActive(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex h-full snap-x snap-mandatory overflow-x-auto cursor-grab active:cursor-grabbing select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pitch [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((src, i) => (
          <img
            key={src}
            src={src}
            alt={slides.length > 1 ? `${alt} (${i + 1} de ${slides.length})` : alt}
            draggable={false}
            loading={i === 0 ? "eager" : "lazy"}
            onError={() => setFailed((prev) => new Set(prev).add(src))}
            className="h-full w-full shrink-0 snap-center object-cover"
            style={src === DEFAULT_COVER ? { objectPosition: "50% 62%" } : undefined}
          />
        ))}
      </div>
      {multi && (
        <>
          {/* Escritorio: flechas visibles al pasar el mouse o enfocar (el teclado ya usa las flechas del carrusel). */}
          {[{ dir: -1, Icon: ChevronLeft, label: "Foto anterior", side: "left-2", off: active === 0 }, { dir: 1, Icon: ChevronRight, label: "Foto siguiente", side: "right-2", off: active === slides.length - 1 }].map(({ dir, Icon, label, side, off }) => (
            <button
              key={dir}
              type="button"
              tabIndex={-1}
              aria-label={label}
              disabled={off}
              onClick={(e) => { e.stopPropagation(); goTo(Math.min(slides.length - 1, Math.max(0, active + dir))); }}
              className={cn("absolute top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-night-lowest/80 text-night-text opacity-0 transition-opacity duration-fast hover:bg-night-lowest group-hover/gallery:opacity-100 disabled:pointer-events-none disabled:!opacity-0 lg:flex", side)}
            >
              <Icon className="size-icon-md" aria-hidden />
            </button>
          ))}
          <div className="absolute inset-x-0 bottom-0 flex justify-center" role="group" aria-label="Fotos de la cancha">
            {slides.map((src, i) => (
              <button
                key={src}
                type="button"
                aria-current={i === active ? "true" : undefined}
                aria-label={`Foto ${i + 1} de ${slides.length}`}
                onClick={(e) => { e.stopPropagation(); goTo(i); }}
                className="group flex h-10 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {/* Punto de 8px dentro de un boton de 24x40px (zona tactil completa). */}
                <span className={cn("size-2 rounded-full transition-colors duration-fast", i === active ? "bg-white" : "bg-white/50 group-hover:bg-white/80")} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
