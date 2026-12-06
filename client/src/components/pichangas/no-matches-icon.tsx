/** Foto de perfil del chat general (el balon de la marca); va dentro del circulo de la fila o del encabezado. */
export function GeneralChatAvatar() {
  return <img src="/brand/chat-general.webp" alt="" width={192} height={192} className="size-6 object-contain" loading="lazy" decoding="async" />;
}

/** Icono de los chats (burbuja con balon) para sus estados vacios y de error. */
export function ChatsIcon() {
  return <img src="/brand/chat-icon.webp" alt="" width={256} height={256} className="size-24 object-contain" loading="lazy" decoding="async" />;
}

/** Chat sin mensajes todavia: el mismo icono de los chats (burbuja con balon). */
export function NoMessagesIcon() {
  return <img src="/brand/chat-icon.webp" alt="" width={256} height={256} className="size-28 object-contain" loading="lazy" decoding="async" />;
}

// Ilustracion del estado vacio "no hay partidos programados" (balon + calendario tachado). Un solo origen para el feed y Mis entradas.
export function NoMatchesIcon() {
  return <img src="/brand/sin-partidos.webp" alt="" width={160} height={129} className="h-32 w-auto" loading="lazy" decoding="async" />;
}
