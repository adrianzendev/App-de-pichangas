import { Express } from "express";
import { MAIN_ADMIN_EMAIL } from "@shared/admin";
import express from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import path from "path";
import fs from "fs";
import { storage } from "./storage";
import { verifyPassword, isHashed } from "./password";
import { insertCountrySchema, insertNativePushTokenSchema } from "@shared/schema";
import { z } from "zod";

const deleteNativeTokenSchema = z.object({ token: z.string().trim().min(1).max(4096) });
import { forceUserOffline } from "./presence-system.js";
import { getVapidPublicKey, sendPushNotification, sendNewUserNotification } from "./push-notifications";
import { sendWelcomeEmail, sendActivationEmail, EMAIL_PREVIEWS } from "./email";
import { DEFAULT_PASSWORD, GENERIC_LOGIN_ERROR, DUMMY_PASSWORD_HASH, passwordProblem, newActivationToken, hashActivationToken, isActivationTokenShape, loginIpLimiter, loginAccountLimiter, registerLimiter, requestActivationIpLimiter, requestActivationAccountLimiter, activateLimiter, changePasswordLimiter } from "./auth-security";
import { registerObjectStorageRoutes, ObjectStorageService } from "./object_storage";
import sharp from "sharp";
import { universitySchema } from "@shared/profile-validation";
import { registerSuperadmin } from "./superadmin";
import { registerPichangas, releaseExpiredHolds, invalidateChatFilterRules } from "./pichangas";
import { registerAdminPichangas } from "./admin-pichangas";
import { registerPichangaRules } from "./pichanga-rules";
import { adminOnlyWrites } from "./auth-guards";
import { IS_DEV } from "./runtime";
import { UPLOAD_MAX_BYTES, EMAIL_MAX, USER_NAME_MAX } from "@shared/limits";
import { IMPERSONATION_MAX_MS } from "./superadmin-rules";
import { getAuthUser, accountBlockedMessage } from "./auth-user";

const objectStorageService = new ObjectStorageService();

async function logActivity(userId: string, action: string, detail?: string, req?: any) {
  try {
    const ipAddress = req ? ((req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket?.remoteAddress || '') : '';
    const userAgent = req?.headers['user-agent'] || '';
    const device = /mobile|android|iphone|ipad/i.test(userAgent) ? 'mobile' : 'desktop';
    await storage.createActivityLog({ userId, action, detail, ipAddress, device });
  } catch (e) {
    console.error('[ActivityLog] Error:', e);
  }
}

// Session-based authentication only (removed global variable for security)

// Configure multer for file uploads
// Subidas: en Vercel el disco es de solo lectura, asi que multer guarda en memoria (file.buffer); fuera de Vercel sigue en disco.
const IS_VERCEL = Boolean(process.env.VERCEL);
const fileBytes = (f: Express.Multer.File): Buffer => f.buffer ?? fs.readFileSync(f.path);
const discardFile = (f: Express.Multer.File) => { if (f.path) { try { fs.unlinkSync(f.path); } catch { /* ya no existe */ } } };

const uploadStorage = IS_VERCEL ? multer.memoryStorage() : multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const filename = `avatar-${Date.now()}-${Math.round(Math.random() * 1E9)}${ext}`;
    cb(null, filename);
  }
});

const upload = multer({
  storage: uploadStorage,
  limits: {
    fileSize: UPLOAD_MAX_BYTES,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'));
    }
  }
});

export async function registerRoutes(app: Express): Promise<Server> {
  // Serve uploaded files statically with proper 404 handling
  // This prevents Vite from serving HTML when files don't exist
  const uploadsPath = path.join(process.cwd(), 'uploads');
  app.use('/uploads', (req, res, next) => {
    const filePath = path.join(uploadsPath, decodeURIComponent(req.path));
    // Check if file exists before serving
    fs.access(filePath, fs.constants.F_OK, (err) => {
      if (err) {
        // File doesn't exist - return 404 instead of falling through to Vite
        return res.status(404).json({ error: 'File not found' });
      }
      // File exists, serve it
      next();
    });
  }, express.static(uploadsPath));

  // Impersonacion del super admin + auditoria. Antes del RBAC: "stop" lo llama una sesion que ya no es admin.
  // Antes de toda ruta /api: el modo solo lectura solo alcanza a las rutas registradas despues.
  registerSuperadmin(app);

  // Register Object Storage routes for persistent file storage
  registerObjectStorageRoutes(app);

  // Pichangas: canchas, partidos, anotarse/bajarse.
  registerPichangas(app);
  registerAdminPichangas(app);
  registerPichangaRules(app);

  // Centralized RBAC middleware for all /api/admin/* routes.
  // Admin: full access.
  // Agent: sin permisos delegados en el panel de pichangas.
  // Others: 403.
  app.use('/api/admin', async (req: any, res: any, next: any) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ message: "Authentication required" });
    if (user.userType === 'admin') return next(); // full access
    if (user.userType === 'agent') return res.status(403).json({ message: "No tienes permiso para esta acción" });
    return res.status(403).json({ message: "Acceso restringido al administrador" });
  });

  // Ninguna respuesta de /api lleva el campo `password`: muchas rutas devuelven `{ ...user }` o usuarios
  // anidados (tutors, tasks), asi que se filtra en un solo punto en vez de ruta por ruta.
  app.use('/api', (_req, res, next) => {
    res.json = (body: any) => res.type('json').send(JSON.stringify(body, (k, v) => (k === 'password' || k === 'activationTokenHash' || k === 'activationTokenExpires' ? undefined : v)));
    next();
  });

  // System configuration endpoints (bank accounts, country settings) are admin-only.
  // Non-GET requests require admin role.
  app.use('/api/bank-accounts', adminOnlyWrites);
  app.use('/api/countries', adminOnlyWrites);
  // In-memory session tracker: userId -> timestamp (ms) of last logged visit
  // A new "visit" is recorded when the user is inactive for >= SESSION_GAP_MS
  const visitSessionTracker = new Map<string, number>();
  const SESSION_GAP_MS = 30 * 60 * 1000; // 30 minutes

  // Middleware to update last_seen and log per-session visits for authenticated users
  // last_seen: escritura fire-and-forget y throttled (1/30s por usuario). Antes
  // era un `await` por CADA request /api/*, un viaje a la BD bloqueando el
  // handler (incluido /api/chat/send). La presencia en vivo ya viene del WS.
  const lastSeenWrittenAt = new Map<string, number>();
  const LAST_SEEN_THROTTLE_MS = 30 * 1000;
  app.use(async (req, res, next) => {
    const user = getAuthUser(req);
    // Impersonando: ni last_seen ni 'visit' del usuario real (los pondria como activo sin estarlo).
    if (user && !req.session.impersonatorId && req.path.startsWith('/api/')) {
      try {
        const nowTs = Date.now();
        if (nowTs - (lastSeenWrittenAt.get(user.id) ?? 0) >= LAST_SEEN_THROTTLE_MS) {
          lastSeenWrittenAt.set(user.id, nowTs);
          storage.updateUserLastSeen(user.id).catch(() => lastSeenWrittenAt.delete(user.id));
        }

        // Log a "visit" event each time the user starts a new session
        // (first request, or after 30+ min of inactivity).
        // The chart still counts DISTINCT users per day so multiple visits/day don't inflate it.
        const now = Date.now();
        const lastVisit = visitSessionTracker.get(user.id);
        if (!lastVisit || now - lastVisit > SESSION_GAP_MS) {
          visitSessionTracker.set(user.id, now);
          await logActivity(user.id, 'visit', undefined, req);
        }
      } catch (error) {
        // Continue even if update fails
      }
    }
    next();
  });

  // Dev-only: previsualizar plantillas de correo sin enviar nada — disabled in production
  app.get("/dev/email-preview", (req, res) => {
    if (!IS_DEV) {
      return res.status(404).send("Not found");
    }
    const links = Object.entries(EMAIL_PREVIEWS)
      .map(([key, { label }]) => `<li><a href="/dev/email-preview/${key}">${label}</a></li>`)
      .join("");
    res.send(`<!DOCTYPE html><html><body style="font-family:sans-serif;padding:24px;">
      <h1>Email previews</h1><ul>${links}</ul></body></html>`);
  });

  app.get("/dev/email-preview/:type", (req, res) => {
    if (!IS_DEV) {
      return res.status(404).send("Not found");
    }
    const preview = EMAIL_PREVIEWS[req.params.type];
    if (!preview) return res.status(404).send("Unknown preview type");
    res.send(preview.html());
  });

  // Dev-only quick login (no password required) — disabled in production
  app.post("/api/auth/dev-login", async (req, res) => {
    if (!IS_DEV) {
      return res.status(404).json({ message: "Not found" });
    }
    try {
      const { email } = req.body;
      const normalizedEmail = email?.toLowerCase().trim();
      const user = await storage.getUserByEmail(normalizedEmail);
      if (!user) return res.status(401).json({ message: "Usuario no encontrado" });
      // Igual que el login real: una cuenta pausada, suspendida o eliminada no entra.
      const blocked = accountBlockedMessage(user);
      if (blocked) return res.status(403).json({ message: blocked });

      let userType = "student";
      if (user.email === MAIN_ADMIN_EMAIL) {
        userType = "admin";
      } else if ((user as any).role === "agent") {
        userType = "agent";
      }

      const userWithType = { ...user, userType };
      await storage.updateUserLastSeen(user.id);
      req.session.user = userWithType;
      // Esperar a que la sesion quede escrita antes de responder — sin esto
      // el cliente podia recargar y pedir /api/user/current antes de que el
      // guardado (Postgres session store) terminara, viendose como "no logueado".
      const saveError = await new Promise<Error | null>((resolve) => {
        req.session.save((err) => resolve(err ?? null));
      });
      if (saveError) {
        console.error('Session save error:', saveError);
        return res.status(500).json({ message: "Error al guardar la sesión, intenta de nuevo" });
      }
      logActivity(user.id, 'login', `Inicio de sesión rápido como ${userType}`, req);
      res.json({ user: userWithType, message: "Inicio de sesión exitoso" });
    } catch (error) {
      console.error("[POST /api/auth/dev-login] error:", error);
      res.status(500).json({ message: "Error del servidor" });
    }
  });

  // Genera un enlace de activacion de un solo uso (vence en 24 h) y lo envia por Resend. En la base solo queda su SHA-256.
  // `kind`: "new" = cuenta creada por el admin; "reset" = la persona pidio definir o restablecer su contrasena.
  const sendActivationLink = async (user: { id: string; email: string; name: string }, kind: 'new' | 'reset'): Promise<void> => {
    const { token, hash, expires } = newActivationToken();
    await storage.setActivationToken(user.id, hash, expires);
    await sendActivationEmail(user.email, user.name, token, kind);
  };

  // Migracion al vuelo a Supabase Auth: las cuentas anteriores a Supabase tienen su contrasena como hash local y Supabase no la
  // conoce. Si Supabase rechazo el login, el cliente llama aqui: se comprueba el hash local y, si coincide, se crea (o se le
  // define esa contrasena a) el usuario en Supabase y se borra el hash viejo. El cliente reintenta entonces el login normal.
  // Solo cuentas sin `supabase_uid` (las ya vinculadas no pueden usar su hash viejo) y con los mismos limites y error unico del login.
  app.post("/api/auth/legacy-migrate", loginIpLimiter, loginAccountLimiter, async (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      const normalizedEmail = typeof email === "string" ? email.toLowerCase().trim() : "";
      const user = normalizedEmail ? await storage.getUserByEmail(normalizedEmail) : undefined;
      const localHash = (user as any)?.password as string | null | undefined;
      // Siempre se corre un scrypt (hash de relleno si no hay clave local) para igualar tiempos.
      const verified = typeof password === "string" && verifyPassword(password, localHash || DUMMY_PASSWORD_HASH);
      if (!user || !localHash || (user as any).supabaseUid || !verified || password === DEFAULT_PASSWORD) {
        return res.status(401).json({ message: GENERIC_LOGIN_ERROR });
      }
      const blockedMsg = accountBlockedMessage(user);
      if (blockedMsg) return res.status(403).json({ message: blockedMsg });

      const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!supabaseUrl || !serviceKey) {
        console.error("[POST /api/auth/legacy-migrate] falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
        return res.status(503).json({ message: "No pudimos migrar tu cuenta. Usa «¿Olvidaste tu contraseña?»." });
      }
      const headers = { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": "application/json" };

      let created = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
        method: "POST", headers, body: JSON.stringify({ email: normalizedEmail, password, email_confirm: true }),
      });
      if (!created.ok) {
        const body = (await created.json().catch(() => ({}))) as { error_code?: string; code?: string };
        const exists = created.status === 422 && (body.error_code === "email_exists" || body.code === "email_exists");
        if (!exists) {
          console.error("[POST /api/auth/legacy-migrate] Supabase rechazo la creacion:", created.status, body.error_code ?? body.code);
          return res.status(502).json({ message: "No pudimos migrar tu cuenta. Usa «¿Olvidaste tu contraseña?»." });
        }
        // Ya hay un usuario de Supabase con ese correo (p. ej. entro antes con Google): se le define esta contrasena.
        const found = await fetch(`${supabaseUrl}/auth/v1/admin/users?filter=${encodeURIComponent(normalizedEmail)}&per_page=10`, { headers });
        const list = found.ok ? ((await found.json().catch(() => ({}))) as { users?: { id: string; email?: string }[] }) : {};
        const match = list.users?.find((u) => u.email?.toLowerCase() === normalizedEmail);
        if (!match) return res.status(502).json({ message: "No pudimos migrar tu cuenta. Usa «¿Olvidaste tu contraseña?»." });
        created = await fetch(`${supabaseUrl}/auth/v1/admin/users/${match.id}`, {
          method: "PUT", headers, body: JSON.stringify({ password, email_confirm: true }),
        });
        if (!created.ok) {
          console.error("[POST /api/auth/legacy-migrate] no se pudo definir la contrasena:", created.status);
          return res.status(502).json({ message: "No pudimos migrar tu cuenta. Usa «¿Olvidaste tu contraseña?»." });
        }
      }
      // Ya vive en Supabase: el hash local se borra para que no pueda reutilizarse. El enlace con `supabase_uid` lo hace el
      // servidor en el primer inicio de sesion (por correo; ver auth-user.ts).
      await storage.updateUser(user.id, { password: null } as any);
      logActivity(user.id, "password_set", "Cuenta migrada a Supabase Auth con su contraseña anterior", req);
      res.json({ ok: true });
    } catch (error) {
      console.error("[POST /api/auth/legacy-migrate] error:", error);
      res.status(500).json({ message: "Error del servidor" });
    }
  });

  // Authentication endpoints
  app.post("/api/auth/login", loginIpLimiter, loginAccountLimiter, async (req, res) => {
    try {
      const { email, password } = req.body ?? {};

      // Normalize email to lowercase for case-insensitive comparison
      const normalizedEmail = typeof email === "string" ? email.toLowerCase().trim() : "";
      const user = normalizedEmail ? await storage.getUserByEmail(normalizedEmail) : undefined;
      const userPassword = (user as any)?.password as string | null | undefined;

      // UN solo error para todo fallo (cuenta inexistente, clave incorrecta, cuenta de Google o sin activar): no revela que
      // correos estan registrados. Siempre se corre un scrypt (contra un hash de relleno si no hay clave local) para que
      // el tiempo de respuesta tampoco lo delate. La clave por defecto "123456" NUNCA entra, aunque coincida con el hash.
      const verified = typeof password === "string" && verifyPassword(password, userPassword || DUMMY_PASSWORD_HASH);
      if (!user || !userPassword || !verified || password === DEFAULT_PASSWORD) {
        return res.status(401).json({ message: GENERIC_LOGIN_ERROR });
      }
      // Migracion al vuelo: contrasena vieja en texto plano -> se re-guarda con hash (updateUser lo hace).
      if (!isHashed(userPassword)) await storage.updateUser(user.id, { password } as any);
      const blockedMsg = accountBlockedMessage(user);
      if (blockedMsg) {
        return res.status(403).json({ message: blockedMsg });
      }
      
      // Determine userType with fast single query
      let userType = "student"; // default
      console.log("User email:", user.email);
      
      if (user.email === MAIN_ADMIN_EMAIL) {
        userType = "admin";
        console.log("Detected as ADMIN");
      } else if ((user as any).role === "agent") {
        userType = "agent";
        console.log("Detected as AGENT");
      }
      
      const userWithType = { ...user, userType };
      console.log("Final userType:", userType);
      
      // Update last_seen when user logs in (no bloquea la respuesta)
      storage.updateUserLastSeen(user.id).catch((e) => console.error('[Login] updateUserLastSeen:', e));
      
      // Store user in session only (no global variable for security)
      req.session.user = userWithType;

      // Esperar el guardado antes de responder — mismo motivo que dev-login arriba.
      const saveError = await new Promise<Error | null>((resolve) => {
        req.session.save((err) => resolve(err ?? null));
      });
      if (saveError) {
        console.error('Session save error:', saveError);
        return res.status(500).json({ message: "Error al guardar la sesión, intenta de nuevo" });
      }

      logActivity(user.id, 'login', `Inicio de sesión como ${userType}`, req);

      // Backfill supabaseUid for existing users who don't have it stored yet
      if (!(user as any).supabaseUid) {
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (supabaseUrl && serviceKey) {
          fetch(
            `${supabaseUrl}/auth/v1/admin/users?filter=${encodeURIComponent(normalizedEmail)}&per_page=10`,
            { headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey } }
          ).then(async r => {
            if (!r.ok) return;
            const data = await r.json() as { users?: { id: string; email: string }[] };
            const match = data.users?.find(u => u.email?.toLowerCase() === normalizedEmail);
            if (match?.id) {
              await storage.updateUser(user.id, { supabaseUid: match.id } as any);
            }
          }).catch((err) => {
            console.error('[Login] Error al obtener supabaseUid para', normalizedEmail, err);
          });
        }
      }

      res.json({ 
        user: userWithType,
        message: "Inicio de sesión exitoso"
      });
    } catch (error) {
      console.error("[POST /api/auth/login] error:", error);
      res.status(500).json({ message: "Error del servidor" });
    }
  });

  app.post("/api/auth/register", registerLimiter, async (req, res) => {
    try {
      const { email, password, university, country, whatsapp } = req.body;
      // El cliente nunca elige su tipo de cuenta: la sesion arranca siempre como "student"

      // Normalize email to lowercase for consistent storage
      const normalizedEmail = email?.toLowerCase().trim();
      if (!normalizedEmail) {
        return res.status(400).json({ message: "Email requerido" });
      }
      const passwordIssue = passwordProblem(password);
      if (passwordIssue) {
        return res.status(400).json({ message: passwordIssue });
      }
      // El registro ya no pide nombre/pais/whatsapp: el onboarding los completa
      // al entrar. name es notNull, asi que cae al prefijo del email (igual que Google).
      const name = (req.body.name as string | undefined)?.trim() || normalizedEmail.split('@')[0];

      // Check if user already exists (fast single query)
      const existingUser = await storage.getUserByEmail(normalizedEmail);
      
      if (existingUser) {
        return res.status(400).json({ message: "Este email ya está registrado" });
      }
      
      // Parse User-Agent for device info
      const userAgent = req.headers['user-agent'] || '';
      const registrationDevice = /mobile|android|iphone|ipad/i.test(userAgent) 
        ? (/ipad/i.test(userAgent) ? 'tablet' : 'mobile') 
        : 'desktop';
      
      // Detect browser
      let registrationBrowser = 'Unknown';
      if (/chrome/i.test(userAgent) && !/edge|edg/i.test(userAgent)) registrationBrowser = 'Chrome';
      else if (/safari/i.test(userAgent) && !/chrome/i.test(userAgent)) registrationBrowser = 'Safari';
      else if (/firefox/i.test(userAgent)) registrationBrowser = 'Firefox';
      else if (/edge|edg/i.test(userAgent)) registrationBrowser = 'Edge';
      else if (/opera|opr/i.test(userAgent)) registrationBrowser = 'Opera';
      
      // Detect OS
      let registrationOS = 'Unknown';
      if (/iphone|ipad/i.test(userAgent)) registrationOS = 'iOS';
      else if (/android/i.test(userAgent)) registrationOS = 'Android';
      else if (/windows/i.test(userAgent)) registrationOS = 'Windows';
      else if (/macintosh|mac os/i.test(userAgent)) registrationOS = 'macOS';
      else if (/linux/i.test(userAgent)) registrationOS = 'Linux';
      
      // Get IP address
      const registrationIP = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() 
        || req.socket.remoteAddress 
        || 'Unknown';
      
      // Try to get location from IP (using free ip-api.com service)
      let registrationCity = '';
      let registrationCountry = '';
      try {
        const ipForGeo = registrationIP === '::1' || registrationIP === '127.0.0.1' ? '' : registrationIP;
        if (ipForGeo) {
          const geoResponse = await fetch(`http://ip-api.com/json/${ipForGeo}?fields=city,country`);
          if (geoResponse.ok) {
            const geoData = await geoResponse.json();
            registrationCity = geoData.city || '';
            registrationCountry = geoData.country || '';
          }
        }
      } catch (geoError) {
        console.log('[REGISTER] Could not get geolocation:', geoError);
      }
      
      // Create new user with normalized email and registration tracking
      const newUser = await storage.createUser({
        name,
        email: normalizedEmail,
        university,
        country,
        whatsapp,
        password, // la elegida por la persona; antes se ignoraba y la cuenta quedaba con la clave por defecto
        rating: "0.0",
        tasksPublished: 0,
        tasksCompleted: 0,
        status: "active",
        registrationDevice,
        registrationBrowser,
        registrationOS,
        registrationIP,
        registrationCity,
        registrationCountry,
      });

      const userWithType = { ...newUser, userType: "student" };
      
      req.session.user = userWithType;
      await new Promise<void>((resolve) => {
        req.session.save((err) => {
          if (err) console.error('[REGISTER] Session save error:', err);
          resolve();
        });
      });

      console.log(`[REGISTER] Auto-login for new user: ${normalizedEmail}`);
      
      logActivity(newUser.id, 'register', `Registro como student: ${name}`, req);

      // Notify admin about the new user
      sendNewUserNotification(name, normalizedEmail, 'student', registrationCountry).catch(err =>
        console.error('[Push] Error notifying admin of new user:', err)
      );

      sendWelcomeEmail(normalizedEmail, name)
        .catch(err => console.error('[EMAIL] Welcome email error:', err));

      res.json({ 
        user: userWithType,
        message: "Cuenta creada exitosamente"
      });
    } catch (error) {
      console.error("[POST /api/auth/register] error:", error);
      res.status(500).json({ message: "Error del servidor" });
    }
  });

  app.post("/api/auth/social-login", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

      if (!accessToken) {
        return res.status(401).json({ message: "Token de autenticación requerido" });
      }

      // Verify the token with Supabase and extract the authenticated user's identity
      const supabaseUrl = process.env.SUPABASE_URL;
      if (!supabaseUrl) {
        return res.status(500).json({ message: "Configuración de autenticación incompleta" });
      }

      const supabaseResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
        },
      });

      if (!supabaseResponse.ok) {
        return res.status(401).json({ message: "Token inválido o expirado" });
      }

      const supabaseUser = await supabaseResponse.json() as { id?: string; email?: string; user_metadata?: { full_name?: string; name?: string; avatar_url?: string } };
      const email = supabaseUser.email;
      const supabaseAuthUid = supabaseUser.id;
      const name = supabaseUser.user_metadata?.full_name || supabaseUser.user_metadata?.name || email?.split('@')[0];

      if (!email) {
        return res.status(401).json({ message: "No se pudo obtener el email del proveedor" });
      }

      const normalizedEmail = email.toLowerCase().trim();
      let user = await storage.getUserByEmail(normalizedEmail);

      const isNewUser = !user;

      if (!user) {
        // Auto-register new social user (no password — social only)
        const userAgent = req.headers['user-agent'] || '';
        const registrationDevice = /mobile|android|iphone|ipad/i.test(userAgent) ? 'mobile' : 'desktop';
        user = await storage.createUser({
          name: name || normalizedEmail.split('@')[0],
          email: normalizedEmail,
          university: '',
          country: '',
          whatsapp: '',
          password: null, // Google: sin contrasena local (el login por email ya lo bloquea)
          rating: "0.0",
          tasksPublished: 0,
          tasksCompleted: 0,
          status: "active",
          registrationDevice,
          registrationBrowser: 'Google OAuth',
          registrationOS: '',
          registrationIP: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || '',
          registrationCity: '',
          registrationCountry: '',
          supabaseUid: supabaseAuthUid || null,
        } as any);
        sendNewUserNotification(name || normalizedEmail, normalizedEmail, 'student', '').catch(() => {});
        sendWelcomeEmail(normalizedEmail, name || normalizedEmail.split('@')[0])
          .catch(err => console.error('[EMAIL] Welcome email error (social):', err));
      }

      // Determine userType
      // Save supabaseUid for existing users who don't have it stored yet
      if (supabaseAuthUid && !(user as any).supabaseUid) {
        await storage.updateUser(user.id, { supabaseUid: supabaseAuthUid } as any);
        (user as any).supabaseUid = supabaseAuthUid;
      }

      const socialBlockedMsg = accountBlockedMessage(user);
      if (socialBlockedMsg) {
        return res.status(403).json({ message: socialBlockedMsg });
      }

      let userType = "student";
      if (user.email === MAIN_ADMIN_EMAIL) {
        userType = "admin";
      } else if ((user as any).role === "agent") {
        userType = "agent";
      }

      const userWithType = { ...user, userType };
      await storage.updateUserLastSeen(user.id);
      req.session.user = userWithType;
      await new Promise<void>((resolve) => {
        req.session.save((err) => {
          if (err) console.error('[social-login] Session save error:', err);
          resolve();
        });
      });
      logActivity(user.id, 'login', `Inicio de sesión social (Google) como ${userType}`, req);

      res.json({ user: userWithType, message: "Inicio de sesión exitoso", isNewUser });
    } catch (error) {
      console.error('[social-login] Error:', error);
      res.status(500).json({ message: "Error del servidor" });
    }
  });

  // Reset password in our DB after Supabase confirms it
  // Requires a valid Supabase access token (Bearer) to prevent unauthenticated account takeover
  app.post("/api/auth/reset-password-confirm", async (req, res) => {
    try {
      const { newPassword } = req.body;
      const authHeader = req.headers.authorization || '';
      const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

      if (!accessToken || !newPassword) {
        return res.status(400).json({ message: "Datos incompletos o token faltante" });
      }
      const resetIssue = passwordProblem(newPassword);
      if (resetIssue) {
        return res.status(400).json({ message: resetIssue });
      }

      // Verify the Supabase token and get the authenticated user's email
      const supabaseUrl = process.env.SUPABASE_URL;
      if (!supabaseUrl) {
        return res.status(500).json({ message: "Configuración de autenticación incompleta" });
      }

      const supabaseResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
        },
      });

      if (!supabaseResponse.ok) {
        return res.status(401).json({ message: "Token inválido o expirado. Solicita un nuevo enlace de recuperación." });
      }

      const supabaseUser = await supabaseResponse.json() as { email?: string };
      const verifiedEmail = supabaseUser.email?.toLowerCase().trim();

      if (!verifiedEmail) {
        return res.status(401).json({ message: "No se pudo verificar la identidad del usuario." });
      }

      const user = await storage.getUserByEmail(verifiedEmail);
      if (!user) return res.status(404).json({ message: "Usuario no encontrado" });

      await storage.updateUser(user.id, { password: newPassword } as any);
      res.json({ message: "Contraseña actualizada" });
    } catch (error) {
      console.error('[reset-password-confirm] Error:', error);
      res.status(500).json({ message: "Error del servidor" });
    }
  });

  // ---- Definir o restablecer la contrasena con un enlace de un solo uso enviado por correo (Resend) ----
  // Respuesta SIEMPRE igual, exista o no la cuenta (no revela que correos estan registrados); el envio va despues de responder.
  app.post("/api/auth/request-activation", requestActivationIpLimiter, requestActivationAccountLimiter, async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.toLowerCase().trim() : "";
    res.json({ message: "Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña. Revisa también el spam." });
    if (!email || email.length > EMAIL_MAX) return;
    try {
      const user = await storage.getUserByEmail(email);
      if (!user || accountBlockedMessage(user)) return;
      await sendActivationLink(user, 'reset');
    } catch (error) {
      console.error("[POST /api/auth/request-activation] error:", error);
    }
  });

  // Canjea el enlace: fija la contrasena y lo invalida en un solo UPDATE. Valida la clave ANTES de gastar el token.
  app.post("/api/auth/activate", activateLimiter, async (req, res) => {
    const invalidLink = "El enlace no es válido o ya venció. Solicita uno nuevo.";
    try {
      const { token, password } = req.body ?? {};
      if (!isActivationTokenShape(token)) return res.status(400).json({ message: invalidLink });
      const issue = passwordProblem(password);
      if (issue) return res.status(400).json({ message: issue });
      const user = await storage.consumeActivationToken(hashActivationToken(token), password);
      if (!user) return res.status(400).json({ message: invalidLink });
      logActivity(user.id, 'password_set', 'Contraseña definida con enlace de activación', req);
      res.json({ message: "Contraseña restablecida. Ya puedes iniciar sesión.", email: user.email });
    } catch (error) {
      console.error("[POST /api/auth/activate] error:", error);
      res.status(500).json({ message: "Error del servidor" });
    }
  });

  // Get current user and update last_seen
  app.get("/api/user/current", async (req, res) => {
    try {
      // The Bearer middleware already resolved a fresh row for this route.
      if (req.authUser) return res.json(req.authUser);

      const sessionUser = getAuthUser(req);
      if (sessionUser) {
        const freshUser = await storage.getUser(sessionUser.id);
        // Al impersonar, una cuenta pausada/suspendida se puede ver igual.
        if (freshUser && !req.session.impersonatorId && accountBlockedMessage(freshUser)) {
          // Cuenta pausada/suspendida despues de iniciar sesion: cerrar la sesion
          return req.session.destroy(() => {
            res.status(401).json({ message: accountBlockedMessage(freshUser) });
          });
        }
        if (freshUser) {
          // Add userType based on email and tutor table
          let userType = "student"; // default
          console.log("Current user endpoint - User email:", freshUser.email);
          
          if (freshUser.email === MAIN_ADMIN_EMAIL) {
            userType = "admin";
            console.log("Current user detected as ADMIN");
          } else if ((freshUser as any).role === "agent") {
            userType = "agent";
            console.log("Current user detected as AGENT with permissions:", (freshUser as any).agentPermissions);
          }
          
          console.log("Final userType for current user:", userType);
          
          const userWithType = { ...freshUser, userType };

          // Las consultas de arriba tardan: si entre tanto se inicio o termino una impersonacion (o se cerro sesion), guardar
          // la copia leida al entrar desharia ese cambio. Se relee la sesion y, si ya es de otro usuario, no se escribe:
          // con el 409 el cliente reintenta y obtiene la identidad correcta.
          const sameUser = await new Promise<boolean>((resolve) => {
            req.session.reload((err) => resolve(!err && (getAuthUser(req)?.id === sessionUser.id)));
          });
          if (!sameUser) return res.status(409).json({ message: "La sesión cambió" });

          // Update session with fresh data including userType
          req.session.user = userWithType;
          res.json(req.session.impersonatorId
            ? { ...userWithType, impersonating: true, impersonationExpiresAt: (req.session.impersonationStartedAt ?? 0) + IMPERSONATION_MAX_MS }
            : userWithType);
        } else {
          // Sesion de un usuario que ya no existe (cuenta borrada): cerrarla y responder 401, para que el
          // cliente vaya a /login. Con 404 la app se quedaba en el spinner sin salida.
          req.session.destroy(() => {
            res.status(401).json({ message: "No user logged in" });
          });
        }
      } else {
        res.status(401).json({ message: "No user logged in" });
      }
    } catch (error) {
      console.error("Error getting current user:", error);
      res.status(500).json({ message: "Failed to get current user" });
    }
  });

  // Logout endpoint
  app.post("/api/auth/logout", async (req, res) => {
    // Impersonando: cerrar sesion no debe tocar last_seen, presencia ni push del usuario impersonado.
    const userId = req.session.impersonatorId ? undefined : getAuthUser(req)?.id;

    // Update last_seen to current time when logging out. Sin await: son escrituras a la base (~150 ms cada una)
    // y el usuario no debe esperarlas para salir; se registran los fallos igual.
    if (userId) {
      storage.updateUserLastSeen(userId).catch((error) => console.error("Error updating last_seen on logout:", error));
      // Baja de la suscripcion push web en esta misma peticion (antes era otra ida y vuelta previa desde el cliente).
      const pushEndpoint = req.body?.pushEndpoint;
      if (typeof pushEndpoint === "string" && pushEndpoint) {
        storage.deletePushSubscription(userId, pushEndpoint).catch((error) => console.error("Error removing push subscription on logout:", error));
      }
    }

    if (userId) {
      logActivity(userId, 'logout', 'Cerró sesión', req);
    }
    
    // FORCE OFFLINE IMMEDIATELY ON LOGOUT
    if (userId) {
      console.log(`[AUTH_LOGOUT] 🚪 User ${userId.slice(0,8)} logging out - FORCE cleaning presence`);
      
      try {
        forceUserOffline(userId);
        console.log(`[AUTH_LOGOUT] ✅ Forced offline for ${userId.slice(0,8)}`);
      } catch (error) {
        console.log(`[AUTH_LOGOUT] ❌ Failed to force offline: ${error}`);
      }
    }
    
    // Responde dentro del callback; la cookie se limpia aunque la destruccion falle.
    // Mismos atributos que la cookie de sesion (server/index.ts) para que el navegador la reconozca.
    req.session.destroy((err) => {
      if (err) console.error('Session destroy error:', err);
      res.clearCookie('pichanguito.session', {
        httpOnly: true,
        secure: req.secure,
        sameSite: req.secure ? 'none' : 'lax',
        path: '/',
      });
      res.json({ message: "Logout successful" });
    });
  });

  // ========== TUTOR COURSE ACCESS ENDPOINTS (Admin-assigned) ==========
  
  // Admin endpoint to change any user's password
  app.patch("/api/admin/users/:userId/password", async (req, res) => {
    try {
      // Verify admin is logged in
      const currentUser = getAuthUser(req);
      if (!currentUser || currentUser.email !== MAIN_ADMIN_EMAIL) {
        return res.status(403).json({ message: "Solo el admin puede cambiar contraseñas" });
      }

      const { userId } = req.params;
      const { newPassword } = req.body;

      const adminPasswordIssue = passwordProblem(newPassword);
      if (adminPasswordIssue) {
        return res.status(400).json({ message: adminPasswordIssue });
      }

      const updated = await storage.updateUser(userId, { password: newPassword });
      if (!updated) {
        return res.status(404).json({ message: "Usuario no encontrado" });
      }

      res.json({ message: "Contraseña actualizada correctamente" });
    } catch (error) {
      console.error("Error updating user password:", error);
      res.status(500).json({ message: "Error al actualizar contraseña" });
    }
  });

  // =============================================
  // ADMIN ALERTS endpoints
  // =============================================

  // =============================================
  // CONTACT FILTER RULES endpoints
  // =============================================

  app.get("/api/admin/contact-filter-rules", async (req, res) => {
    try {
      const user = getAuthUser(req);
      if (!user || user.email !== MAIN_ADMIN_EMAIL) {
        return res.status(403).json({ message: "Acceso denegado" });
      }
      const rules = await storage.getFilterRules();
      res.json(rules);
    } catch (error) {
      console.error("[GET /api/admin/contact-filter-rules] error:", error);
      res.status(500).json({ message: "Error al obtener reglas" });
    }
  });

  app.post("/api/admin/contact-filter-rules", async (req, res) => {
    try {
      const user = getAuthUser(req);
      if (!user || user.email !== MAIN_ADMIN_EMAIL) {
        return res.status(403).json({ message: "Acceso denegado" });
      }
      const { type, value, description } = req.body;
      if (!type || !value || !['blacklist', 'whitelist'].includes(type)) {
        return res.status(400).json({ message: "type y value son requeridos" });
      }
      const rule = await storage.createFilterRule({
        type,
        value: value.trim().toLowerCase(),
        description: description || null,
        isActive: true,
      });
      invalidateChatFilterRules();
      res.json(rule);
    } catch (error) {
      console.error("[POST /api/admin/contact-filter-rules] error:", error);
      res.status(500).json({ message: "Error al crear regla" });
    }
  });

  app.delete("/api/admin/contact-filter-rules/:id", async (req, res) => {
    try {
      const user = getAuthUser(req);
      if (!user || user.email !== MAIN_ADMIN_EMAIL) {
        return res.status(403).json({ message: "Acceso denegado" });
      }
      const deleted = await storage.deleteFilterRule(req.params.id);
      if (!deleted) return res.status(404).json({ message: "Regla no encontrada" });
      invalidateChatFilterRules();
      res.json({ message: "Regla eliminada" });
    } catch (error) {
      console.error("[DELETE /api/admin/contact-filter-rules/:id] error:", error);
      res.status(500).json({ message: "Error al eliminar regla" });
    }
  });

  // =============================================
  // RETROACTIVE TASK SCAN endpoint
  // =============================================

  // =============================================
  // RETROACTIVE MESSAGE SCAN endpoint
  // =============================================

  // ========== COUNTRIES ENDPOINTS ==========
  app.get("/api/countries", async (req, res) => {
    try {
      const countries = await storage.getCountries();
      res.set('Cache-Control', 'public, max-age=600');
      res.json(countries);
    } catch (error) {
      console.error("[GET /api/countries] error:", error);
      res.status(500).json({ message: "Error al obtener países" });
    }
  });

  app.post("/api/countries", async (req, res) => {
    try {
      const { code, name, flag, phoneCode } = req.body;
      if (!code || !name) {
        return res.status(400).json({ message: "Código y nombre son requeridos" });
      }
      const parsed = insertCountrySchema.safeParse({ code: String(code).toUpperCase(), name, flag, phoneCode, isActive: true });
      if (!parsed.success) return res.status(400).json({ message: "Datos inválidos" });
      const country = await storage.createCountry(parsed.data);
      res.status(201).json(country);
    } catch (error) {
      console.error("[POST /api/countries] error:", error);
      res.status(500).json({ message: "Error al crear país" });
    }
  });

  app.patch("/api/countries/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const parsed = insertCountrySchema.partial().strict().safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: "Datos inválidos" });
      const country = await storage.updateCountry(id, parsed.data);
      if (!country) {
        return res.status(404).json({ message: "País no encontrado" });
      }
      res.json(country);
    } catch (error) {
      console.error("[PATCH /api/countries/:id] error:", error);
      res.status(500).json({ message: "Error al actualizar país" });
    }
  });

  app.delete("/api/countries/:id", async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteCountry(id);
      res.json({ success: true });
    } catch (error) {
      console.error("[DELETE /api/countries/:id] error:", error);
      res.status(500).json({ message: "Error al eliminar país" });
    }
  });

  // ========== BANK ACCOUNTS ENDPOINTS ==========
  app.get("/api/bank-accounts", async (req, res) => {
    try {
      const accounts = await storage.getBankAccounts();
      res.set('Cache-Control', 'public, max-age=300');
      res.json(accounts);
    } catch (error) {
      console.error("[GET /api/bank-accounts] error:", error);
      res.status(500).json({ message: "Error al obtener cuentas bancarias" });
    }
  });

  app.get("/api/bank-accounts/country/:countryCode", async (req, res) => {
    try {
      const { countryCode } = req.params;
      const accounts = await storage.getBankAccountsByCountry(countryCode.toUpperCase());
      res.set('Cache-Control', 'public, max-age=300');
      res.json(accounts);
    } catch (error) {
      console.error("[GET /api/bank-accounts/country/:countryCode] error:", error);
      res.status(500).json({ message: "Error al obtener cuentas bancarias" });
    }
  });

  app.post("/api/bank-accounts", async (req, res) => {
    try {
      const { countryCode, bankName, accountHolder, accountNumber, accountType, currency } = req.body;
      if (!countryCode || !bankName || !accountHolder || !accountNumber || !accountType) {
        return res.status(400).json({ message: "Todos los campos son requeridos" });
      }
      const account = await storage.createBankAccount({
        countryCode: countryCode.toUpperCase(),
        bankName,
        accountHolder,
        accountNumber,
        accountType,
        currency: currency || "PEN",
        isActive: true
      });
      res.status(201).json(account);
    } catch (error) {
      console.error("[POST /api/bank-accounts] error:", error);
      res.status(500).json({ message: "Error al crear cuenta bancaria" });
    }
  });

  app.patch("/api/bank-accounts/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const account = await storage.updateBankAccount(id, req.body);
      if (!account) {
        return res.status(404).json({ message: "Cuenta bancaria no encontrada" });
      }
      res.json(account);
    } catch (error) {
      console.error("[PATCH /api/bank-accounts/:id] error:", error);
      res.status(500).json({ message: "Error al actualizar cuenta bancaria" });
    }
  });

  app.delete("/api/bank-accounts/:id", async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteBankAccount(id);
      res.json({ success: true });
    } catch (error) {
      console.error("[DELETE /api/bank-accounts/:id] error:", error);
      res.status(500).json({ message: "Error al eliminar cuenta bancaria" });
    }
  });

  // Get all users (for admin and login quick access)
  app.get("/api/users", async (req, res) => {
    try {
      const caller = getAuthUser(req);
      if (!IS_DEV && (!caller || caller.userType !== 'admin')) {
        return res.status(403).json({ message: "Acceso restringido al administrador" });
      }
      const users = await storage.getUsers();
      // Add userType to each user
      const usersWithType = users.map((user: any) => {
        let userType = "student"; // default
        
        if (user.email === MAIN_ADMIN_EMAIL) {
          userType = "admin";
        }
        
        return { ...user, userType };
      });
      
      res.json(usersWithType);
    } catch (error) {
      console.error("[GET /api/users] error:", error);
      res.status(500).json({ message: "Failed to get users" });
    }
  });

  // Update current user profile
  // Solo estos campos los puede editar el propio usuario (lo que envian profile-section y
  // tutor-profile-simple). role, status, agentPermissions, password, rating, contadores, etc. NO.
  // El email NO es editable aqui: el login vive en supabase.auth y editarlo solo en la BD lo desincroniza (se cambia via soporte).
  const EDITABLE_PROFILE_FIELDS = ['name', 'university', 'whatsapp', 'country'] as const;
  const PROFILE_FIELD_MAX = 200;

  app.put("/api/user/current", async (req, res) => {
    try {
      if (!getAuthUser(req)) {
        return res.status(401).json({ message: "Authentication required" });
      }

      const updates: Record<string, string> = {};
      for (const field of EDITABLE_PROFILE_FIELDS) {
        const value = req.body?.[field];
        if (value === undefined) continue;
        if (typeof value !== 'string' || value.length > (field === 'name' ? USER_NAME_MAX : PROFILE_FIELD_MAX)) {
          return res.status(400).json({ message: `Valor invalido en "${field}"` });
        }
        updates[field] = value.trim();
      }
      if ('university' in updates) {
        const university = universitySchema.safeParse(updates.university);
        if (!university.success) {
          return res.status(400).json({ message: university.error.issues[0]?.message ?? "Universidad no valida" });
        }
        updates.university = university.data; // normalizada (espacios colapsados, sin caracteres de control)
      }
      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ message: "No hay campos validos para actualizar" });
      }
      if ('name' in updates && !updates.name) {
        return res.status(400).json({ message: "El nombre no puede estar vacio" });
      }

      const user = await storage.updateUser(getAuthUser(req)!.id, updates);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      res.json(user);
    } catch (error) {
      console.error("[PUT /api/user/current] error:", error);
      res.status(500).json({ message: "Failed to update user profile" });
    }
  });

  // Upload profile photo - Uses Object Storage for persistence
  app.post("/api/user/upload-photo", upload.single('profilePhoto'), async (req, res) => {
    try {
      const currentUser = getAuthUser(req);
      console.log(`[PHOTO_UPLOAD] 📷 Request received for user: ${currentUser?.id || 'NO_USER'}`);
      
      if (!currentUser) {
        console.log(`[PHOTO_UPLOAD] ❌ No user in session`);
        return res.status(401).json({ message: "Sesión expirada" });
      }
      
      console.log(`[PHOTO_UPLOAD] 📁 File received: ${req.file ? req.file.originalname : 'NO_FILE'}`);
      
      let profilePhotoUrl: string;
      
      if (req.file) {
        // Upload to Object Storage for persistent storage
        try {
          console.log(`[PHOTO_UPLOAD] 🔄 Uploading to Object Storage...`);
          
          const rawBuffer = fileBytes(req.file);
          console.log(`[PHOTO_UPLOAD] 📦 File buffer size: ${rawBuffer.length} bytes`);
          const fileBuffer = await sharp(rawBuffer)
            .resize(400, 400, { fit: 'cover', position: 'center' })
            .jpeg({ quality: 85 })
            .toBuffer();
          console.log(`[PHOTO_UPLOAD] 🗜️ Optimized: ${rawBuffer.length} → ${fileBuffer.length} bytes`);

          const objectPath = await objectStorageService.uploadObjectEntity(fileBuffer, 'image/jpeg');
          
          profilePhotoUrl = objectPath;
          console.log(`[PHOTO_UPLOAD] ✅ Uploaded to Object Storage: ${objectPath}`);
          
          // Clean up local temp file
          discardFile(req.file);
        } catch (objStorageError) {
          console.error("[PHOTO_UPLOAD] ❌ Object Storage upload failed:", objStorageError);
          try { discardFile(req.file); } catch (e) {}
          return res.status(500).json({ message: "Error al subir la foto. Por favor intenta de nuevo." });
        }
      } else {
        profilePhotoUrl = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(currentUser.name)}&backgroundColor=8b2fe0`;
      }
      
      console.log(`[PHOTO_UPLOAD] 💾 Saving avatar URL to database: ${profilePhotoUrl}`);
      const updatedUser = await storage.updateUser(currentUser.id, { 
        avatar: profilePhotoUrl 
      });
      
      console.log(`[PHOTO_UPLOAD] 📝 Database updated, user avatar: ${updatedUser?.avatar}`);
      
      if (updatedUser) {
        const userWithType = { ...updatedUser, userType: currentUser.userType };
        req.session.user = userWithType;
        console.log(`[PHOTO_UPLOAD] 🔄 Session updated with new avatar`);
      }
      
      console.log(`[PHOTO_UPLOAD] ✅ SUCCESS - Sending response with photoUrl: ${profilePhotoUrl}`);
      logActivity(currentUser.id, 'upload_file', 'Subió foto de perfil', req);
      res.json({ photoUrl: profilePhotoUrl, user: updatedUser });
    } catch (error) {
      console.error("[PHOTO_UPLOAD] ❌ Error:", error);
      res.status(500).json({ message: "Failed to upload photo" });
    }
  });

  // Delete profile photo
  app.delete("/api/user/delete-photo", async (req, res) => {
    try {
      const currentUser = getAuthUser(req);
      
      console.log("[PHOTO_DELETE] Request received");
      console.log("[PHOTO_DELETE] Current user:", currentUser?.id, currentUser?.name);
      
      if (!currentUser) {
        console.log("[PHOTO_DELETE] ERROR: No authenticated user");
        return res.status(401).json({ message: "Authentication required" });
      }
      
      // Update user to remove avatar (set to null)
      const updatedUser = await storage.updateUser(currentUser.id, { 
        avatar: null 
      });
      
      // CRITICAL: Update session and memory with fresh data immediately
      if (updatedUser) {
        // Preserve userType from current session
        const userWithType = { ...updatedUser, userType: currentUser.userType };
        req.session.user = userWithType;
        console.log("[PHOTO_DELETE] Session updated - avatar removed");
      }
      
      console.log("[PHOTO_DELETE] User photo deleted successfully");
      
      res.json({ 
        message: "Photo deleted successfully", 
        user: updatedUser 
      });
    } catch (error) {
      console.error("[PHOTO_DELETE] Error:", error);
      res.status(500).json({ message: "Failed to delete photo" });
    }
  });

  // Change password (demo mode - password is fixed at "123456")
  app.post("/api/user/change-password", changePasswordLimiter, async (req, res) => {
    try {
      const sessionUser = getAuthUser(req);
      if (!sessionUser) {
        return res.status(401).json({ message: "Debes iniciar sesión" });
      }

      const { currentPassword, newPassword } = req.body ?? {};
      if (typeof currentPassword !== "string" || !currentPassword || typeof newPassword !== "string" || !newPassword) {
        return res.status(400).json({ message: "Faltan campos requeridos" });
      }

      const user = await storage.getUser(sessionUser.id);
      if (!user) {
        return res.status(404).json({ message: "Usuario no encontrado" });
      }
      const stored = (user as any).password as string | null | undefined;
      if (!stored) {
        // Cuenta de Google o aun sin activar: no hay clave actual que comprobar; se define con un enlace al correo.
        return res.status(400).json({ message: "Tu cuenta no tiene contraseña. Usa «Olvidé mi contraseña» para definir una." });
      }
      if (currentPassword === DEFAULT_PASSWORD || !verifyPassword(currentPassword, stored)) {
        return res.status(400).json({ message: "La contraseña actual es incorrecta" });
      }
      const issue = passwordProblem(newPassword);
      if (issue) {
        return res.status(400).json({ message: issue });
      }

      await storage.updateUser(user.id, { password: newPassword } as any);
      logActivity(user.id, 'password_change', 'Cambio de contraseña', req);
      res.json({ message: "Contraseña actualizada exitosamente" });
    } catch (error) {
      console.error("[POST /api/user/change-password] error:", error);
      res.status(500).json({ message: "Error al cambiar la contraseña" });
    }
  });

  // Cambiar el correo (identidad de la cuenta): exige la contrasena actual y un correo libre. Solo cuentas con contrasena local.
  app.post("/api/user/change-email", changePasswordLimiter, async (req, res) => {
    try {
      const sessionUser = getAuthUser(req);
      if (!sessionUser) return res.status(401).json({ message: "Debes iniciar sesión" });

      const { newEmail, currentPassword } = req.body ?? {};
      if (typeof newEmail !== "string" || typeof currentPassword !== "string" || !currentPassword) {
        return res.status(400).json({ message: "Faltan campos requeridos" });
      }
      const email = newEmail.toLowerCase().trim();
      if (!z.string().email().max(EMAIL_MAX).safeParse(email).success) {
        return res.status(400).json({ message: "Escribe un correo válido" });
      }

      const user = await storage.getUser(sessionUser.id);
      if (!user) return res.status(404).json({ message: "Usuario no encontrado" });
      if (email === user.email.toLowerCase()) return res.status(400).json({ message: "Ese ya es tu correo" });

      const stored = (user as any).password as string | null | undefined;
      if (!stored) {
        return res.status(400).json({ message: "Tu cuenta no tiene contraseña (Google o sin activar): no puedes cambiar el correo desde aquí." });
      }
      if (currentPassword === DEFAULT_PASSWORD || !verifyPassword(currentPassword, stored)) {
        return res.status(400).json({ message: "La contraseña actual es incorrecta" });
      }
      if (await storage.getUserByEmail(email)) {
        return res.status(400).json({ message: "Ese correo ya está registrado" });
      }

      const oldEmail = user.email;
      const updated = await storage.updateUser(user.id, { email } as any);
      if (!updated) return res.status(404).json({ message: "Usuario no encontrado" });

      // Supabase Auth guarda su propio correo: se mantiene alineado (si falla, la cuenta de la app ya quedo cambiada y se registra).
      const supabaseUrl = process.env.SUPABASE_URL;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (supabaseUrl && serviceKey) {
        try {
          const headers = { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": "application/json" };
          let uid = (user as any).supabaseUid as string | undefined;
          if (!uid) {
            const listRes = await fetch(`${supabaseUrl}/auth/v1/admin/users?filter=${encodeURIComponent(oldEmail)}&per_page=10`, { headers });
            if (listRes.ok) {
              const listData = await listRes.json() as { users?: { id: string; email: string }[] };
              uid = listData.users?.find((u) => u.email?.toLowerCase() === oldEmail.toLowerCase())?.id;
            }
          }
          if (uid) {
            const upRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${uid}`, { method: "PUT", headers, body: JSON.stringify({ email, email_confirm: true }) });
            if (!upRes.ok) console.error(`[CHANGE_EMAIL] Supabase Auth update failed (${upRes.status}):`, await upRes.text());
          }
        } catch (supaErr) {
          console.error("[CHANGE_EMAIL] Supabase Auth update error:", supaErr);
        }
      }

      if (req.session.user) req.session.user = { ...req.session.user, email } as any;
      logActivity(user.id, "email_change", "Cambio de correo", req);
      res.json({ email });
    } catch (error) {
      console.error("[POST /api/user/change-email] error:", error);
      res.status(500).json({ message: "Error al cambiar el correo" });
    }
  });

  // Seed default filter rules on startup (non-blocking)
  storage.seedFilterRulesIfEmpty().catch((e: any) => console.error('[FILTER_SEED] Error:', e));

  // =============================
  // UNIFIED PRICE SYSTEM ENDPOINTS - Single source of truth
  // =============================
  
  const httpServer = createServer(app);

  // Tareas programadas en Vercel (cron): no hay un proceso encendido que ejecute los setInterval de arriba. Vercel llama a este GET
  // con "Authorization: Bearer <CRON_SECRET>". Sin CRON_SECRET configurado el endpoint queda cerrado (503).
  app.get("/api/cron/jobs", async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret) return res.status(503).json({ message: "CRON_SECRET no configurado" });
    if (req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ message: "No autorizado" });
    const result: Record<string, string> = {};
    const run = async (name: string, fn: () => Promise<unknown>) => {
      try { result[name] = String((await fn()) ?? "ok"); } catch (error) { console.error(`[CRON] ${name}:`, error); result[name] = "error"; }
    };
    await run("reservas_vencidas", () => releaseExpiredHolds());
    res.json({ ok: true, ...result });
  });

  // =====================================================
  // PUSH NOTIFICATIONS ENDPOINTS
  // =====================================================
  
  // Get VAPID public key for client subscription
  app.get("/api/push/vapid-public-key", (req, res) => {
    const publicKey = getVapidPublicKey();
    if (publicKey) {
      res.json({ publicKey });
    } else {
      res.status(503).json({ message: "Push notifications not configured" });
    }
  });

  // Subscribe to push notifications - uses session for security
  app.post("/api/push/subscribe", async (req, res) => {
    try {
      const user = getAuthUser(req);
      if (!user) {
        return res.status(401).json({ message: "Authentication required" });
      }

      const { subscription } = req.body;
      
      if (!subscription) {
        return res.status(400).json({ message: "Missing subscription" });
      }

      const { endpoint, keys } = subscription;
      if (!endpoint || !keys?.p256dh || !keys?.auth) {
        return res.status(400).json({ message: "Invalid subscription format" });
      }

      const saved = await storage.savePushSubscription({
        userId: user.id, // Use authenticated user ID, not client-provided
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: req.get('User-Agent') || null,
      });

      console.log(`[Push] Subscription saved for user ${user.id}`);
      res.json({ success: true, subscriptionId: saved.id });
    } catch (error) {
      console.error('[Push] Error saving subscription:', error);
      res.status(500).json({ message: "Error saving subscription" });
    }
  });

  // Unsubscribe from push notifications - uses session for security
  app.post("/api/push/unsubscribe", async (req, res) => {
    try {
      const user = getAuthUser(req);
      if (!user) {
        return res.status(401).json({ message: "Authentication required" });
      }

      const { endpoint } = req.body;
      
      if (!endpoint) {
        return res.status(400).json({ message: "Missing endpoint" });
      }

      const deleted = await storage.deletePushSubscription(user.id, endpoint);
      console.log(`[Push] Subscription removed for user ${user.id}: ${deleted}`);
      res.json({ success: deleted });
    } catch (error) {
      console.error('[Push] Error removing subscription:', error);
      res.status(500).json({ message: "Error removing subscription" });
    }
  });

  // =====================================================
  // SEGURIDAD DE LA COMUNIDAD Y CUENTA (requisitos de App Store / Google Play)
  // =====================================================

  // Eliminar la propia cuenta (Apple 5.1.1(v) / Google Play). Anonimiza al usuario y cierra la sesion; ver storage.anonymizeUser.
  app.delete("/api/user/account", async (req, res) => {
    try {
      const sessionUser = getAuthUser(req);
      if (!sessionUser) return res.status(401).json({ message: "Authentication required" });
      if (sessionUser.email === MAIN_ADMIN_EMAIL || ['admin', 'agent'].includes(sessionUser.userType)) {
        return res.status(403).json({ message: "Las cuentas de administración no se pueden eliminar desde la app." });
      }
      if (req.body?.confirmation !== 'ELIMINAR') {
        return res.status(400).json({ message: "Escribe ELIMINAR para confirmar." });
      }
      const user = await storage.getUser(sessionUser.id);
      await storage.anonymizeUser(sessionUser.id);

      // Supabase Auth: se borra el usuario del proveedor para que el correo pueda volver a registrarse. Best effort.
      const supabaseUrl = process.env.SUPABASE_URL;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const supabaseUid = (user as any)?.supabaseUid;
      if (supabaseUrl && serviceKey && supabaseUid) {
        fetch(`${supabaseUrl}/auth/v1/admin/users/${supabaseUid}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
        }).catch((err) => console.error('[Account] No se pudo borrar el usuario de Supabase Auth:', err.message));
      }

      req.session.destroy(() => {
        res.clearCookie('pichanguito.session');
        res.json({ success: true });
      });
    } catch (error) {
      console.error('[Account] Error deleting account:', error);
      res.status(500).json({ message: "No se pudo eliminar la cuenta" });
    }
  });

  // Registrar el token de push nativo (FCM/APNs) del dispositivo. El usuario sale de la sesion, nunca del cuerpo.
  app.post("/api/push/native-token", async (req, res) => {
    try {
      const user = getAuthUser(req);
      if (!user) {
        return res.status(401).json({ message: "Authentication required" });
      }
      const parsed = insertNativePushTokenSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid token payload" });
      }
      await storage.saveNativePushToken({ ...parsed.data, userId: user.id });
      res.json({ success: true });
    } catch (error) {
      console.error('[Push] Error saving native token:', error);
      res.status(500).json({ message: "Error saving token" });
    }
  });

  // Quitar el token nativo (desactivar avisos o cerrar sesion). Solo borra tokens del usuario autenticado.
  app.delete("/api/push/native-token", async (req, res) => {
    try {
      const user = getAuthUser(req);
      const parsed = deleteNativeTokenSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Missing token" });
      }
      // Con sesion: solo borra tokens propios. Sin sesion: se acepta poseer el token (es un secreto del dispositivo,
      // imposible de adivinar) para reintentar el borrado de un logout hecho sin conexion, cuando la sesion ya no existe.
      const deleted = user
        ? await storage.deleteNativePushToken(user.id, parsed.data.token)
        : await storage.deleteNativePushTokenByValue(parsed.data.token);
      res.json({ success: deleted });
    } catch (error) {
      console.error('[Push] Error removing native token:', error);
      res.status(500).json({ message: "Error removing token" });
    }
  });

  // Test push notification (admin only)
  app.post("/api/push/test", async (req, res) => {
    try {
      const user = getAuthUser(req);
      if (!user || user.email !== MAIN_ADMIN_EMAIL) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const { userId, title, body } = req.body;
      
      if (!userId) {
        return res.status(400).json({ message: "Missing userId" });
      }

      const result = await sendPushNotification(userId, {
        title: title || 'Prueba de notificación',
        body: body || 'Esta es una notificación de prueba de Pichanguito',
        tag: 'test',
      });

      res.json({ ...result, success: true });
    } catch (error) {
      console.error('[Push] Error sending test notification:', error);
      res.status(500).json({ message: "Error sending notification" });
    }
  });

  // Clean server without old WebSocket conflicts
  console.log('[SERVER] HTTP server created for new presence system');

  return httpServer;
}
