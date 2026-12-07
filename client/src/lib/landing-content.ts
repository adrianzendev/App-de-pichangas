// Contenido de la pagina principal (/): una sola fuente para textos e imagenes. Para cambiar una foto basta con tocar LANDING_IMAGES.
/** Imagenes de la portada (client/public/landing). Para cambiar una foto, se reemplaza el archivo o su ruta aqui. */
export const LANDING_IMAGES = {
  friends: "/landing/amigos.png",
  logo: "/landing/logo.png",
} as const;

export const LANDING_HERO_PHOTOS = [
  // Por ahora una sola foto. Para volver al carrusel, agregar mas (hero-cusco/lima/arequipa.webp siguen en public/landing).
  { src: "/landing/hero-cancha.webp", alt: "Jugadores pateando el balón en una cancha de grass sintético", width: 1704, height: 923 },
] as const;

/** Ciudades con foto propia: la imagen ya lleva el nombre y la flecha. */
export const LANDING_CITIES = [
  { name: "Cusco", image: "/landing/ciudad-cusco.png" },
  { name: "Arequipa", image: "/landing/ciudad-arequipa.png" },
] as const;

/** Redes del pie. Sin URL no se muestra el icono (no se inventan enlaces). */
export const LANDING_SOCIAL = [
  { name: "Instagram", icon: "/landing/instagram.png", url: "" },
  { name: "Facebook", icon: "/landing/facebook.png", url: "" },
] as const;

export interface LandingStep { image: string; title: string; text: string }

export const LANDING_STEPS: LandingStep[] = [
  { image: "/landing/paso-elige.png", title: "Elige un partido", text: "Revisa las próximas pichangas en tu ciudad." },
  { image: "/landing/paso-reserva.png", title: "Reserva tu cupo", text: "Asegura tu lugar con un pago rápido y seguro." },
  { image: "/landing/paso-entrada.png", title: "Muestra tu entrada", text: "Llega a la cancha y presenta tu código de reserva." },
];

export const LANDING_FAQ: { q: string; a: string }[] = [
  {
    q: "¿Cómo reservo un cupo en una pichanga?",
    a: "Elige un partido, indica cuántas entradas quieres y paga por transferencia. Tu cupo queda reservado unos minutos mientras envías el comprobante; cuando lo confirmamos, aparece tu entrada con el código QR.",
  },
  {
    q: "¿Qué formas de pago puedo usar?",
    a: "Pagas por transferencia o billetera (por ejemplo Yape) a la cuenta que ves en la pantalla de pago y subes la captura del comprobante. Un administrador lo revisa y te avisamos apenas se confirme.",
  },
  {
    q: "¿Qué pasa si no puedo asistir?",
    a: "Avisa a tu anfitrión desde el chat de la pichanga. Si aún no pagaste, tu reserva vence sola pasados unos minutos y el cupo vuelve a quedar libre para otros jugadores.",
  },
];

/** Secciones a las que enlaza el menu de la cabecera y del pie. */
export const LANDING_NAV = [
  { label: "Pichangas", href: "#pichangas" },
  { label: "Cómo funciona", href: "#como-funciona" },
  { label: "Preguntas frecuentes", href: "#faq" },
] as const;
