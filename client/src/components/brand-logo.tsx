import { cn } from "@/lib/utils";

type LogoSize = "sm" | "md" | "lg";
// Alto del logo (la imagen es ~3:1 y tiene fondo transparente; el logo es negro, pensado para fondos claros).
const SIZE: Record<LogoSize, string> = { sm: "h-8", md: "h-10", lg: "h-14" };

interface BrandLogoProps {
  size?: LogoSize;
  /** Se conserva por compatibilidad con los llamadores: el logo es una imagen y no cambia con el tema. */
  tone?: "night" | "light";
  className?: string;
}

// Logo de Pichanguito: imagen en client/public/logo-pichanguito.webp.
export function BrandLogo({ size = "md", className }: BrandLogoProps) {
  return (
    <img
      src="/logo-pichanguito.webp"
      alt="Pichanguito"
      width={696}
      height={223}
      decoding="async"
      draggable={false}
      className={cn("w-auto select-none object-contain", SIZE[size], className)}
    />
  );
}
