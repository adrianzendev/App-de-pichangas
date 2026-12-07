import { NightHeading } from "@/components/pichangas/night-ui";
import type { ReactNode } from "react";
import { HOLD_MINUTES } from "@shared/limits";
import { useLocation } from "wouter";
import { BackButton } from "@/components/ui/back-button";
import { Container } from "@/components/ui/Container";
import { ROUTES } from "@/lib/routes";
import { SUPPORT_PHONE_LABEL, SUPPORT_URL } from "@/lib/support";

// Paginas publicas (sin sesion): las tiendas piden una URL de politica de privacidad y de terminos.
// Texto base a revisar con asesoria legal antes de publicar en las tiendas.
const UPDATED = "3 de diciembre de 2026";

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const [, setLocation] = useLocation();
  const goBack = () => (window.history.length > 1 ? window.history.back() : setLocation(ROUTES.root));
  return (
    <main className="min-h-dvh bg-white pb-12 pt-safe-top">
      <Container className="space-y-6 py-page-top">
        <div className="flex items-center gap-2">
          <BackButton onClick={goBack} />
          <NightHeading>{title}</NightHeading>
        </div>
        <p className="text-caption text-night-muted">Última actualización: {UPDATED}</p>
        {children}
      </Container>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <NightHeading level={2}>{title}</NightHeading>
      <div className="space-y-2 text-body text-night-muted">{children}</div>
    </section>
  );
}

function Contact() {
  return (
    <p>
      Escríbenos por WhatsApp al{" "}
      <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-600 hover:underline">
        {SUPPORT_PHONE_LABEL}
      </a>
      .
    </p>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage title="Política de Privacidad">
      <Section title="1. Quiénes somos">
        <p>Pichanguito sirve para encontrar pichangas, reservar cupos y organizar partidos de fútbol. Esta política explica qué datos tratamos y por qué.</p>
      </Section>
      <Section title="2. Datos que recopilamos">
        <p>Datos de la cuenta: nombre, email, WhatsApp y foto de perfil (opcional). Si usas Google, recibimos tu nombre, email y foto.</p>
        <p>Datos del perfil de jugador o anfitrión, todos opcionales: alias, fecha de nacimiento, sexo, posición, ubicación y presentación.</p>
        <p>Datos de uso del servicio: partidos en los que te inscribes u organizas, nombres de tus acompañantes, mensajes de los chats y comprobantes de pago que subes.</p>
        <p>Datos técnicos: dispositivo, navegador, ubicación aproximada por IP y, si activas los avisos, el identificador de tu dispositivo para notificaciones.</p>
      </Section>
      <Section title="3. Para qué los usamos">
        <p>Para crear tu cuenta, mostrarte partidos, gestionar tus cupos, verificar pagos, permitir la comunicación entre jugadores y anfitriones, enviarte avisos del servicio, prevenir fraude y abuso, y mejorar la aplicación.</p>
      </Section>
      <Section title="4. Con quién los compartimos">
        <p>Los demás usuarios ven tu nombre, foto, posición, los nombres de tus acompañantes y los mensajes que escribes en los chats. Los comprobantes de pago los revisa nuestro equipo. No vendemos tus datos.</p>
        <p>Usamos proveedores que tratan datos por encargo nuestro: autenticación (Supabase), base de datos y almacenamiento de archivos, envío de emails, notificaciones push (Google Firebase Cloud Messaging y Apple Push Notification service) y analítica (Meta Pixel y Microsoft Clarity).</p>
      </Section>
      <Section title="5. Conservación">
        <p>Conservamos tus datos mientras tengas la cuenta. Si la eliminas, borramos los datos de tu cuenta (nombre, email, WhatsApp, foto y dispositivos) y no podrás volver a entrar. Tus inscripciones, pagos y mensajes se conservan sin tu nombre para no alterar el historial de los partidos. Para pedir el borrado de los datos de tu perfil de jugador, escríbenos.</p>
      </Section>
      <Section title="6. Tus derechos">
        <p>Puedes acceder, corregir y eliminar tus datos. Para eliminar tu cuenta usa la opción «Eliminar cuenta» en el menú de tu perfil, o entra en esta dirección: /delete-account.</p>
        <Contact />
      </Section>
      <Section title="7. Menores">
        <p>Si eres menor de edad, usa el servicio con el permiso y la supervisión de tu madre, padre o apoderado.</p>
      </Section>
      <Section title="8. Cambios">
        <p>Si cambiamos esta política publicaremos la nueva versión en esta página con su fecha de actualización.</p>
      </Section>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Términos de Servicio">
      <Section title="1. El servicio">
        <p>Pichanguito es una plataforma para encontrar y organizar pichangas. Cada partido tiene un anfitrión, una cancha, un horario, un número de cupos y una cuota por jugador.</p>
      </Section>
      <Section title="2. Tu cuenta">
        <p>Debes dar datos verdaderos y mantener segura tu contraseña. Eres responsable de la actividad de tu cuenta.</p>
      </Section>
      <Section title="3. Cupos y pagos">
        <p>Al reservar tienes {HOLD_MINUTES} minutos para pagar por transferencia a las cuentas indicadas en la aplicación y subir la captura. Si no lo haces, el cupo se libera. Con el comprobante en revisión el cupo se mantiene hasta que lo aprobemos o rechacemos.</p>
        <p>Si el partido está lleno puedes quedar en la lista de suplentes y entrar cuando se libere un cupo. Si un partido se cancela o tienes un problema con un pago, escríbenos.</p>
      </Section>
      <Section title="4. Conducta">
        <p>Respeta las reglas de cada partido. Está prohibido el acoso, la agresión, el contenido ofensivo o ilegal, el spam, el fraude y suplantar a otra persona. Los chats pueden ocultar teléfonos, enlaces y emails.</p>
      </Section>
      <Section title="5. Riesgos del juego">
        <p>El fútbol es una actividad física con riesgo de lesiones. Participa solo si tu estado de salud lo permite.</p>
      </Section>
      <Section title="6. Suspensión">
        <p>Podemos suspender o cerrar cuentas que incumplan estos términos. Puedes eliminar tu cuenta en cualquier momento desde tu perfil.</p>
      </Section>
      <Section title="7. Responsabilidad">
        <p>Hacemos lo posible por que el servicio esté disponible, pero no garantizamos disponibilidad continua. Nuestra responsabilidad se limita a la cuota pagada por el partido en disputa.</p>
      </Section>
      <Section title="8. Contacto">
        <Contact />
      </Section>
    </LegalPage>
  );
}
