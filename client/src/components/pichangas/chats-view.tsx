import { useMemo } from "react";
import { useLocation } from "wouter";
import { Globe, MessageSquare } from "lucide-react";
import { GeneralChat, MatchChat } from "@/components/pichangas/match-chat";
import { NightListRow } from "@/components/pichangas/night-controls";
import { NightEmpty, NightHeading, PitchButton } from "@/components/pichangas/night-ui";
import { ChatRowSkeleton, LoadError, NightScreen } from "@/components/pichangas/night-states";
import { MobileSubHeader } from "@/components/pichangas/mobile-sub-header";
import { cn } from "@/lib/utils";
import { PLAY_ROUTES } from "@/lib/routes";
import { LIMA_TZ, fmtDateShort } from "@/lib/date-format";
import { coverOf, coverPhotos, dayLabel, hasEnded, time12Label, useChatPreviews, useMyMatches, type ChatPreview, type MatchSummary } from "@/lib/pichangas";

interface ChatsViewProps {
  /** Id (corto) del partido abierto, o "general"; sin id, en escritorio se abre el primero y en movil se ve la lista. */
  selectedId?: string;
  me: { id: string; name: string; avatar?: string | null };
  isDesktop: boolean;
}

/** Vista previa como en cualquier chat: "Tú: texto" o "Nombre: texto"; sin mensajes, `empty`. */
function previewText(p: ChatPreview | null | undefined, meId: string, empty: string): string {
  if (!p) return empty;
  return `${p.userId === meId ? "Tú" : p.name.split(" ")[0]}: ${p.body}`;
}
/** Hora del ultimo mensaje si es de hoy; si no, el dia. Sin mensajes, undefined (la fila muestra el dia y la hora del partido). */
function previewTime(p: ChatPreview | null | undefined) {
  if (!p) return undefined;
  const d = new Date(p.createdAt);
  return d.toDateString() === new Date().toDateString() ? time12Label(p.createdAt) : dayLabel(p.createdAt);
}

// Pestaña "Chats": el chat general (todos los jugadores) y un chat por pichanga (solo para quienes tienen cupo).
export function ChatsView({ selectedId, me, isDesktop }: ChatsViewProps) {
  const [, setLocation] = useLocation();
  const { data: all = [], isLoading, isError, refetch, isRefetching } = useMyMatches();
  const { data: previews } = useChatPreviews();

  // Proximos primero (el mas cercano arriba) y luego los pasados (el mas reciente arriba). Los cancelados no tienen chat.
  const chats = useMemo(() => {
    const mine = all.filter((m) => m.status !== "cancelled" && (m.playerPaid || m.organizerId === me.id));
    const upcoming = mine.filter((m) => !hasEnded(m)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const past = mine.filter((m) => hasEnded(m)).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    // Como en cualquier app de chat: arriba los que tienen actividad reciente; sin mensajes, por fecha del partido.
    const last = (m: MatchSummary) => previews?.matches[m.id]?.createdAt ?? "";
    const withMsg = [...upcoming, ...past].filter((m) => last(m)).sort((a, b) => last(b).localeCompare(last(a)));
    return [...withMsg, ...[...upcoming, ...past].filter((m) => !last(m))];
  }, [all, me.id, previews]);

  const generalOpen = selectedId === "general";
  const selected = generalOpen ? undefined : (selectedId ? chats.find((m) => m.id.startsWith(selectedId)) : undefined) ?? (isDesktop && !selectedId ? chats[0] : undefined);
  // Sin ningun partido, en escritorio se abre el chat general.
  const showGeneral = generalOpen || (isDesktop && !selectedId && !selected && !isLoading);
  // Una URL de chat que no es tuya (no pagaste ese partido, se cancelo): se avisa, no se muestra otro chat bajo esa URL.
  const notAvailable = !!selectedId && !generalOpen && !selected && !isLoading;
  const hasChatOpen = showGeneral || !!selected || notAvailable;
  // Movil con un chat abierto: el chat usa toda la altura (la cabecera y la barra inferior se ocultan en el armazon).
  const mobileChatOpen = !isDesktop && (hasChatOpen || !!selectedId);

  const list = (
    <ul className="flex flex-1 flex-col space-y-1" aria-label="Chats">
      <li>
        <NightListRow active={showGeneral} icon={<Globe className="size-icon-lg" />} title="Chat general" subtitle={previewText(previews?.general, me.id, "Todos los jugadores")} metaBottom={previewTime(previews?.general)} onClick={() => setLocation(PLAY_ROUTES.chatGeneral)} />
      </li>
      {chats.map((m: MatchSummary) => {
        const on = selected?.id === m.id;
        return (
          <li key={m.id}>
            <NightListRow active={on} icon={<img src={coverPhotos(m)[0] || coverOf(m.venue)} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />} title={m.title} subtitle={previewText(previews?.matches[m.id], me.id, "Aún sin mensajes")} meta={`${hasEnded(m) ? fmtDateShort(m.startsAt, LIMA_TZ) : dayLabel(m.startsAt)} ${time12Label(m.startsAt)}`} metaBottom={previewTime(previews?.matches[m.id])} onClick={() => setLocation(PLAY_ROUTES.chat(m))} />
          </li>
        );
      })}
      {chats.length === 0 && !isLoading && (
        <li className="flex flex-1 flex-col">
          <NightEmpty
            icon={<MessageSquare className="size-icon-empty" />}
            title="Aún no tienes chats de pichangas"
            description="Cuando pagues tu entrada de un partido, su chat del equipo aparece aquí."
            action={<PitchButton onClick={() => setLocation(PLAY_ROUTES.feed)}>Buscar partidos</PitchButton>}
          />
        </li>
      )}
    </ul>
  );

  const chat = notAvailable
    ? <NightEmpty icon={<MessageSquare className="size-icon-empty" />} title="Ese chat no está disponible" description="Solo ves los chats de las pichangas en las que estás inscrito." action={<PitchButton onClick={() => setLocation(PLAY_ROUTES.chats)}>Ver mis chats</PitchButton>} />
    : showGeneral
      ? <GeneralChat me={me} fill />
      : selected && <MatchChat key={selected.id} matchId={selected.id} me={me} fill />;

  let body;
  if (isLoading && !generalOpen) {
    body = (
      <div aria-busy="true" aria-live="polite">
        <span className="sr-only">Cargando chats…</span>
        {[0, 1, 2, 3].map((i) => <ChatRowSkeleton key={i} />)}
      </div>
    );
  } else if (isError && !generalOpen) {
    body = <LoadError icon={<MessageSquare className="size-icon-empty" />} title="No pudimos cargar tus chats" onRetry={() => void refetch()} retrying={isRefetching} />;
  } else if (isDesktop) {
    body = (
      <div className="flex min-h-0 flex-1 gap-6">
        <div className="scrollbar-on-scroll flex w-80 shrink-0 flex-col overflow-y-auto">{list}</div>
        <div className="flex min-w-0 flex-1 flex-col">{chat}</div>
      </div>
    );
  } else if (hasChatOpen) {
    body = <div className="flex min-h-0 flex-1 flex-col">{chat}</div>;
  } else {
    body = list;
  }

  // Movil con un chat abierto: cabecera propia (volver a la lista + nombre del chat) y el chat ocupa el resto de la pantalla.
  if (mobileChatOpen) {
    const title = notAvailable ? "Chat" : showGeneral ? "Chat general" : selected?.title ?? "Chat";
    return (
      <div className="flex h-dvh flex-col">
        <MobileSubHeader title={title} onBack={() => setLocation(PLAY_ROUTES.chats)} />
        <div className="flex min-h-0 flex-1 flex-col px-page-h py-3">{body}</div>
      </div>
    );
  }

  return (
    <NightScreen className="gap-4 lg:h-dvh lg:flex-none">
      <NightHeading>Chats</NightHeading>
      {body}
    </NightScreen>
  );
}
