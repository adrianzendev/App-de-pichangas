import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, ChevronDown, LogOut, Menu, MessageCircle, Search, Ticket, User, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PLAY_ROUTES } from "@/lib/routes";
import { logout } from "@/lib/logout";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MQ } from "@/lib/breakpoints";
import { NightNavButton } from "@/components/pichangas/night-controls";
import { pluralizeEs } from "@/lib/pluralize";
import { BrandLogo } from "@/components/brand-logo";
import { ProfileMenuButton } from "@/components/layout/profile-menu-button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { AccountAction } from "@/components/account/use-account-actions";
import { IconButton } from "@/components/ui/icon-button";

/** Cerrar sesion: el unico cierre de sesion de la app es lib/logout (limpia cache y sesion del dispositivo). */
export const LOGOUT_ACTION: AccountAction = {
  id: "logout", label: "Cerrar sesión", icon: LogOut, onSelect: () => void logout(), testId: "menu-logout", danger: true,
};

export interface ShellItem {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
  /** Pendientes por atender: contador junto al nombre (no se muestra en 0). */
  count?: number;
  /** Submenu (p. ej. Usuarios > Jugadores, Anfitriones, Administradores). El elemento padre solo abre y cierra el grupo. */
  children?: ShellItem[];
}

/** Contador del menu (p. ej. comprobantes por revisar). */
function NavCount({ value }: { value: number }) {
  return (
    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1 text-caption font-bold text-brand-on" data-testid="nav-count">
      {value > 99 ? "99+" : value}
      <span className="sr-only"> {pluralizeEs(value, "pendiente")}</span>
    </span>
  );
}

/** Elemento del menu lateral con submenu desplegable: se abre solo si una de sus opciones es la pantalla activa. */
function NavGroup({ item, active, go, variant }: { item: ShellItem; active: string; go: (path: string) => void; variant: "side" | "drawer" }) {
  const subs = item.children ?? [];
  const childActive = subs.some((c) => c.id === active);
  const [open, setOpen] = useState(childActive);
  useEffect(() => { if (childActive) setOpen(true); }, [childActive]);
  return (
    <div>
      <NightNavButton
        variant={variant} icon={item.icon} label={item.label} aria-expanded={open} aria-controls={`submenu-${item.id}`}
        className={cn("w-full gap-2 pr-2", childActive && "font-bold")}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronDown className={cn("ml-auto size-icon-md shrink-0 transition-transform duration-fast", open && "rotate-180")} aria-hidden />
      </NightNavButton>
      {open && (
        <div id={`submenu-${item.id}`} className="mt-1 flex flex-col gap-1">
          {subs.map((c) => (
            <NightNavButton key={c.id} variant={variant} active={c.id === active} label={c.label} className="h-10 w-full pl-12" onClick={() => go(c.path)} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Inicio del anfitrion: sus partidos (con inscritos y lo cobrado). */
export const HOST_NAV: ShellItem = { id: "host", label: "Mis partidos", icon: CalendarPlus, path: PLAY_ROUTES.host };

export const PLAYER_NAV: ShellItem[] = [
  { id: "feed", label: "Explorar", icon: Search, path: PLAY_ROUTES.feed },
  { id: "mine", label: "Mis entradas", icon: Ticket, path: PLAY_ROUTES.mine },
  { id: "chats", label: "Chats", icon: MessageCircle, path: PLAY_ROUTES.chats },
];

/** Menu del anfitrion: sus partidos, explorar y chats. "Mis entradas" es del jugador (un anfitrion no compra entradas de sus propios partidos). */
export const HOST_ITEMS: ShellItem[] = [HOST_NAV, PLAYER_NAV[0], PLAYER_NAV[2]];

interface PlayerShellProps {
  active: string;
  /** Opciones del menu (por defecto, las del jugador). El perfil admin pasa las suyas. */
  items?: ShellItem[];
  /** Rotulo bajo el logo (p. ej. "Administración"). El nombre de la app ya va dentro del logo. */
  brand?: string;
  /** Acciones del menu de cuenta (abajo del menu lateral). Por defecto: Mi perfil y Cerrar sesion. */
  accountActions?: AccountAction[];
  /** Control junto al avatar en la cabecera movil (p. ej. el selector de ciudad del feed). */
  headerAction?: ReactNode;
  /** Oculta la cabecera y la barra inferior movil (pantalla de detalle): la accion principal ocupa su lugar. */
  hideMobileBar?: boolean;
  mobileSidebar?: boolean;
  children: ReactNode;
}

// Armazon del jugador, tema "Pichanga Black" (superficies claras, nombres night-* heredados): Geist e Inter, acento brand (amarillo) solo para la accion principal.
// Misma cuadricula que el shell de home.tsx (CLAUDE.md "Shell de escritorio"): 12 columnas, gap-6, tope `max-w-shell`.
export function PlayerShell({ active, items: itemsProp = PLAYER_NAV, brand, accountActions, headerAction, hideMobileBar, mobileSidebar, children }: PlayerShellProps) {
  const [, setLocation] = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Un solo montaje por tamaño: escritorio = menu lateral; movil/tablet = cabecera + barra inferior (sin duplicar landmarks ni testids).
  const isDesktop = useMediaQuery(MQ.lg);
  // Con la barra inferior visible, los avisos (toast) se apoyan sobre ella; sin barra bajan al borde de la pantalla.
  const barVisible = !isDesktop && !hideMobileBar && !mobileSidebar;
  useEffect(() => {
    if (!barVisible) return undefined;
    const root = document.documentElement;
    root.style.setProperty("--bottom-nav-height", "var(--spacing-bottom-nav)");
    return () => { root.style.removeProperty("--bottom-nav-height"); };
  }, [barVisible]);
  // El anfitrion tiene su propio menu (Mis partidos / Explorar / Chats); el del admin no cambia.
  const { data: playerProfile } = useQuery<{ isHost: boolean }>({ queryKey: ["/api/player/profile"], enabled: itemsProp === PLAYER_NAV });
  const isHost = itemsProp === PLAYER_NAV && !!playerProfile?.isHost;
  const items = isHost ? HOST_ITEMS : itemsProp;
  const actions: AccountAction[] = accountActions ?? [
    { id: "profile", label: "Mi perfil", icon: User, onSelect: () => setLocation(PLAY_ROUTES.profile), testId: "menu-profile" },
    LOGOUT_ACTION,
  ];
  const renderSidebarNav = (go: (path: string) => void, variant: "side" | "drawer" = "side") => (
    <nav aria-label="Menú principal" className="flex min-h-0 flex-col gap-1 overflow-y-auto">
      {items.map((item) => item.children ? (
        <NavGroup key={item.id} item={item} active={active} go={go} variant={variant} />
      ) : (
        <NightNavButton key={item.id} variant={variant} active={item.id === active} icon={item.icon} label={item.label} onClick={() => go(item.path)}>
          {!!item.count && <NavCount value={item.count} />}
        </NightNavButton>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-night font-satoshi text-night-text">
      <a href="#contenido-principal" className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:left-4 focus-visible:top-4 focus-visible:z-toast focus-visible:rounded-full focus-visible:bg-brand focus-visible:px-4 focus-visible:py-3 focus-visible:text-label focus-visible:font-bold focus-visible:text-brand-on focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch focus-visible:ring-offset-2 focus-visible:ring-offset-night">
        Saltar al contenido
      </a>
      <div className="shell-grid flex min-h-dvh flex-col lg:mx-auto lg:grid lg:w-full lg:max-w-shell lg:grid-cols-12 lg:gap-6 lg:px-6">
        {isDesktop && (
          <aside className="flex flex-col gap-1 p-4 lg:sticky lg:top-0 lg:z-sticky lg:col-span-2 lg:h-dvh" aria-label="Barra lateral">
            <div className="px-4 pb-4 pt-2">
              <Link href={isHost ? PLAY_ROUTES.host : PLAY_ROUTES.feed} aria-label="Ir al inicio" className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch">
                <BrandLogo size="md" />
              </Link>
              {brand && <p className="mt-1 text-label font-semibold text-night-muted">{brand}</p>}
            </div>
            {renderSidebarNav(setLocation)}
            {/* Cuenta: avatar + nombre abajo del menu; el popover abre hacia arriba. */}
            <div className="mt-auto space-y-1 pb-2">
              {/* Estilo X: al tocar la cuenta se abre un popover con "Mi perfil" y "Cerrar sesión". */}
              <ProfileMenuButton align="left" placement="above" actions={actions} pill selectorClassName="w-full pr-3 hover:bg-night-low" nameClassName="text-nav font-medium text-night-text" />
            </div>
          </aside>
        )}

        <main id="contenido-principal" tabIndex={-1} className={cn("flex min-w-0 flex-1 flex-col focus-visible:outline-none lg:col-span-10 lg:px-4", barVisible && "pb-bottom-nav")}>
          {!isDesktop && !hideMobileBar && (
            <header className="sticky top-0 z-sticky flex h-16 shrink-0 items-center justify-between bg-night/90 px-page-h shadow-night-bar">
              <div className="flex items-center gap-2">
                {mobileSidebar && (
                  <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
                    <SheetTrigger asChild>
                      <IconButton variant="ghost" aria-label="Abrir menú de administración">
                        <Menu className="size-icon-nav" aria-hidden />
                      </IconButton>
                    </SheetTrigger>
                    <SheetContent side="left" aria-describedby={undefined} className="flex h-dvh flex-col border-night-border bg-night p-4 font-satoshi text-night-text">
                      {/* App nativa (edge-to-edge): el menu no debe quedar bajo la barra de estado; 0 en navegador. */}
                      <div aria-hidden className="h-safe-top shrink-0" />
                      {/* Mismo encabezado que el menu de escritorio: logo y rotulo. */}
                      <div className="px-3 pb-2 pt-2">
                        <BrandLogo size="md" />
                        <SheetTitle className="mt-1 pr-10 text-night-muted">{brand}</SheetTitle>
                      </div>
                      {renderSidebarNav((path) => {
                        setSidebarOpen(false);
                        setLocation(path);
                      }, "drawer")}
                      {/* Cuenta abajo, como en escritorio: el popover abre hacia arriba con "Mi perfil" y "Cerrar sesión". */}
                      <div className="mt-auto pb-2">
                        <ProfileMenuButton align="left" placement="above" actions={actions} pill selectorClassName="w-full pr-3 hover:bg-night-low" nameClassName="text-body font-medium text-night-text" />
                      </div>
                    </SheetContent>
                  </Sheet>
                )}
                <Link href={mobileSidebar ? items[0]?.path ?? PLAY_ROUTES.feed : PLAY_ROUTES.feed} aria-label="Ir al inicio" className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch">
                  <BrandLogo size="sm" />
                </Link>
              </div>
              <div className="flex items-center gap-2">
                {headerAction}
                <ProfileMenuButton align="right" actions={actions} showName={false} />
              </div>
            </header>
          )}
          {children}
        </main>
      </div>

      {barVisible && (
        <nav
          aria-label="Menú principal"
          className="fixed inset-x-0 bottom-0 z-sticky flex h-bottom-nav bg-night/90 pb-safe-nav shadow-night-nav"
        >
          {items.map((item) => {
            const on = item.id === active || !!item.children?.some((c) => c.id === active);
            return (
              <NightNavButton key={item.id} variant="bottom" active={on} icon={item.icon} label={item.label} onClick={() => setLocation(item.path)} />
            );
          })}
        </nav>
      )}
    </div>
  );
}
