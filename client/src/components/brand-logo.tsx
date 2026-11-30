import { cn } from "@/lib/utils";

type LogoSize = "sm" | "md" | "lg";
// Alto del logo (la imagen es ~2.3:1, con fondo transparente y su propio contorno: se ve igual sobre fondo claro u oscuro).
const SIZE: Record<LogoSize, string> = { sm: "h-8", md: "h-10", lg: "h-14" };

interface BrandLogoProps {
  size?: LogoSize;
  /** Se conserva por compatibilidad con los llamadores: el logo es una imagen y no cambia con el tema. */
  tone?: "night" | "light";
  className?: string;
}

// Logo de Pelota Amarilla: imagen en client/public/logo-pelota-amarilla.webp (original 1558x666 en .png).
export function BrandLogo({ size = "md", className }: BrandLogoProps) {
  return (
    <img
      src="/logo-pelota-amarilla.webp"
      alt="Pelota Amarilla"
      width={702}
      height={300}
      decoding="async"
      draggable={false}
      className={cn("w-auto select-none object-contain", SIZE[size], className)}
    />
  );
}
