import type { ComponentProps, ReactNode } from "react";
// Pito de arbitro (Game Icons): lucide no trae silbato.
import { GiWhistle } from "react-icons/gi";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";

/** Tamano de la insignia: sm (16px, avatares de lista), md (24px) y lg (28px, camara de la foto de perfil). */
const BADGE_SIZE = { sm: "size-4", md: "size-icon-badge", lg: "size-icon-badge-lg" } as const;

/**
 * Insignia de rol sobre un avatar: circulo amarillo en la esquina inferior derecha (anfitrion: pito; guardameta: guante). Va dentro de un
 * contenedor `relative`. `className` permite cambiar color o posicion (la camara de la foto de perfil).
 */
export function AvatarBadge({ children, size = "sm", className }: { children: ReactNode; size?: keyof typeof BADGE_SIZE; className?: string }) {
  return (
    <span className={cn("absolute bottom-0 right-0 flex items-center justify-center rounded-full bg-brand text-brand-on", BADGE_SIZE[size], className)}>
      {children}
    </span>
  );
}

interface HostAvatarProps {
  name: string;
  avatar?: string | null;
  size?: ComponentProps<typeof UserAvatar>["size"];
  className?: string;
}

/**
 * Foto del anfitrion (organizador) de una pichanga: su avatar con un pito de arbitro en un circulo amarillo, dentro de la
 * esquina inferior derecha. La insignia lleva el nombre accesible "Anfitrión"; el nombre visible va aparte, junto al avatar.
 */
export function HostAvatar({ name, avatar, size = "sm", className }: HostAvatarProps) {
  return (
    <span className={cn("relative shrink-0", className)}>
      <UserAvatar name={name} avatar={avatar} size={size} />
      <AvatarBadge>
        <GiWhistle className="size-icon-sm" aria-label="Anfitrión" role="img" />
      </AvatarBadge>
    </span>
  );
}
