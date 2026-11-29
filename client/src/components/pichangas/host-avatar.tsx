import type { ComponentProps } from "react";
// Pito de arbitro (Game Icons): lucide no trae silbato.
import { GiWhistle } from "react-icons/gi";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";

interface HostAvatarProps {
  name: string;
  avatar?: string | null;
  size?: ComponentProps<typeof UserAvatar>["size"];
  className?: string;
}

/**
 * Foto del anfitrion (organizador) de una pichanga: su avatar con un pito de arbitro en un circulo amarillo, dentro de la
 * esquina inferior derecha. La insignia lleva el nombre accesible "Organizador"; el nombre visible va aparte, junto al avatar.
 */
export function HostAvatar({ name, avatar, size = "sm", className }: HostAvatarProps) {
  return (
    <span className={cn("relative shrink-0", className)}>
      <UserAvatar name={name} avatar={avatar} size={size} />
      <span className="absolute bottom-0 right-0 flex size-4 items-center justify-center rounded-full bg-brand text-brand-on">
        <GiWhistle className="size-3" aria-label="Organizador" role="img" />
      </span>
    </span>
  );
}
