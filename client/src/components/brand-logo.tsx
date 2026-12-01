import { cn } from "@/lib/utils";

type LogoSize = "sm" | "md" | "lg";
// Alto del logo (la imagen es ~2.4:1 y tiene fondo transparente; el texto es negro, pensado para fondos claros).
const SIZE: Record<LogoSize, string> = { sm: "h-8", md: "h-10", lg: "h-14" };

interface BrandLogoProps {
  size?: LogoSize;
  /** Se conserva por compatibilidad con los llamadores: el logo es una imagen y no cambia con el tema. */
  tone?: "night" | "light";
  className?: string;
}

// Logo de Pelota Amarilla: imagen en client/public/logo-pelota-amarilla.webp (original 1000x418 en .png).
export function BrandLogo({ size = "md", className }: BrandLogoProps) {
  return (
    <img
      src="/logo-pelota-amarilla.webp"
      alt="Pelota Amarilla"
      width={696}
      height={291}
      decoding="async"
      draggable={false}
      className={cn("w-auto select-none object-contain", SIZE[size], className)}
    />
  );
}
