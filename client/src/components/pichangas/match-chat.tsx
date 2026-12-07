import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import { Users } from "lucide-react";
import { GeneralChatAvatar } from "@/components/pichangas/no-matches-icon";
import { ChatPanel } from "@/components/pichangas/chat-panel";

import { HostAvatar } from "@/components/pichangas/host-avatar";
import { LoadError, NightSkeleton } from "@/components/pichangas/night-states";
import { RING } from "@/components/pichangas/night-controls";
import { cn } from "@/lib/utils";
import { PLAY_ROUTES } from "@/lib/routes";
import { pluralizeEs } from "@/lib/pluralize";
import { spotsLeft, useMatch } from "@/lib/pichangas";
import { MatchWhen } from "@/components/pichangas/match-bits";

type ChatUser = { id: string; name: string; avatar?: string | null };

interface MatchChatProps {
  matchId: string;
  me: ChatUser;
  /** Ocupa todo el alto de su contenedor (pagina de Chats); si no, la lista de mensajes tiene alto propio. */
  fill?: boolean;
  /** Sin borde ni radio (movil). */
  flush?: boolean;
}

// Chat del equipo de UNA pichanga: lo leen y escriben solo quienes tienen cupo (confirmado y pagado) y el organizador.
export function MatchChat({ matchId, me, fill, flush }: MatchChatProps) {
  const { data: match, isError, refetch, isRefetching } = useMatch(matchId);
  // Sin datos: error con "Reintentar" (nunca un esqueleto infinito) o esqueleto mientras carga.
  if (!match && isError) return <LoadError title="No pudimos cargar el chat" onRetry={() => void refetch()} retrying={isRefetching} />;
  if (!match) return <NightSkeleton className={cn("w-full", fill ? "h-full min-h-64" : "h-64")} />;

  // Tiene cupo: confirmado y pagado (o es el organizador). Igual que el servidor: suplentes y reservas sin pagar no entran.
  const isMember = match.organizerId === me.id || match.players.some((p) => p.userId === me.id && p.status === "confirmed" && p.paid);
  const left = spotsLeft(match);
  const confirmedPlayers = match.players.filter((p) => p.status === "confirmed");
  const waitlistCount = match.players.filter((p) => p.status === "waitlist").length;

  return (
    <ChatPanel
      path={`/api/matches/${matchId}/messages`}
      me={me}
      enabled={isMember}
      organizerId={match.organizerId}
      fill={fill}
      flush={flush}
      ariaLabel="Chat del equipo"
      placeholder="Escribe al equipo…"
      emptyHint="Saluda al equipo y coordinen la llegada."
      header={
        <>
          {/* Nombre y hora del partido: al tocarlos se abre el partido. */}
          <Link href={PLAY_ROUTES.match(match)} aria-label={`Ver el partido ${match.title}`} className={cn("flex min-w-0 items-center gap-3 rounded-row", RING)}>
            <HostAvatar name={match.organizerName} avatar={match.organizerAvatar} size="md" />
            <div className="min-w-0">
              <h2 className="truncate text-label font-semibold text-night-text">{match.title}</h2>
              <p className="truncate text-caption text-night-muted"><MatchWhen match={match} /></p>
              <p className="flex items-center gap-1 text-caption text-pitch">
                <Users className="size-icon-sm" aria-hidden />
                {confirmedPlayers.length} {pluralizeEs(confirmedPlayers.length, "pelotero inscrito", "peloteros inscritos")}
                {waitlistCount > 0 && ` · ${waitlistCount} en espera`}
              </p>
            </div>
          </Link>
          {!fill && (
            <Badge variant="muted" size="sm" className="shrink-0">
              {left === 0 ? "Completo" : pluralizeEs(left, "Falta 1 entrada", `Faltan ${left} entradas`)}
            </Badge>
          )}
        </>
      }
    />
  );
}

/** Chat general: lo ven y escriben todos los jugadores con sesion. */
export function GeneralChat({ me, fill, flush }: { me: ChatUser; fill?: boolean; flush?: boolean }) {
  return (
    <ChatPanel
      path="/api/chat/general"
      me={me}
      fill={fill}
      flush={flush}
      ariaLabel="Chat general"
      emptyTitle="Todavía no hay mensajes"
      emptyHint="Aquí hablan todos los jugadores: busca gente para armar una pichanga."
      placeholder="Escribe a todos los jugadores…"
      header={
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-night-high" aria-hidden>
            <GeneralChatAvatar />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-label font-semibold text-night-text">Chat general</h2>
            <p className="truncate text-caption text-night-muted">Todos los jugadores de Pichanguito</p>
          </div>
        </div>
      }
    />
  );
}
