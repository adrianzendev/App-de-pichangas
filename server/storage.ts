import { hashPassword, isHashed } from "./password";
import { users, tasks, candidates, tutors, favorites, chatMessages, chatThreads, systemIds, studyAreas, requestTypes, countries, bankAccounts, careers, pushSubscriptions, nativePushTokens, userBlocks, contactFilterRules, type User, type Task, type TaskWithCandidates, type TutorWithUser, type ChatMessage, type ChatThread, type SystemId, type Country, type BankAccount, type PushSubscription, type InsertUser, type InsertChatMessage, type InsertSystemId, type InsertCountry, type InsertBankAccount, type InsertPushSubscription, type NativePushToken, type InsertNativePushToken, activityLogs, type ActivityLog, type InsertActivityLog, type ContactFilterRule, type InsertContactFilterRule, errorLogs, type ErrorLog, type InsertErrorLog } from "@shared/schema";
import { db } from "./db";
import { chatPreviewText } from "@shared/chat-preview";
import { type AlertSeverity } from "@shared/alert-severity";
import { HIDDEN_MESSAGE_TEXT } from "@shared/contact-filter";
import { eq, and, or, desc, sql, inArray, gt } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  
  getUserByEmail(email: string): Promise<User | undefined>;
  /** Guarda el hash del token de activacion de la cuenta (sustituye al anterior: un solo enlace vigente). */
  setActivationToken(userId: string, tokenHash: string, expires: Date): Promise<void>;
  /** Canjea un token vigente: fija la contrasena y lo borra en UN solo UPDATE (un token no se usa dos veces). */
  consumeActivationToken(tokenHash: string, newPassword: string): Promise<{ id: string; email: string } | undefined>;
  createUser(insertUser: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<User>): Promise<User | undefined>;
  
  
  
  
  // Tasks
  
  getTask(id: string): Promise<TaskWithCandidates | undefined>;
  
  
  
   // Returns count of updated tasks
  
  
   // Republish: update deadline, reset status, clear candidates
  
  
  // UNIFIED PRICE SYSTEM - Single source of truth
  
  
  
  
  // Candidates
  
  
  
  
  
  // Tutors
  
  
  
  
  
  /** Perfil por id (enlaces antiguos) o por slug (/tutor/olga-perez). */
  
  getTutorByUserId(userId: string): Promise<TutorWithUser | undefined>;
  
  
  
  
  
  
  
  
  
  
  
  // Specialties (Areas)
  
  
  
  
  
  // Countries
  getCountries(): Promise<Country[]>;
  createCountry(insertCountry: InsertCountry): Promise<Country>;
  updateCountry(id: string, updates: Partial<Country>): Promise<Country | undefined>;
  deleteCountry(id: string): Promise<boolean>;
  
  // Bank Accounts
  getBankAccounts(): Promise<BankAccount[]>;
  getBankAccountsByCountry(countryCode: string): Promise<BankAccount[]>;
  createBankAccount(insertBankAccount: InsertBankAccount): Promise<BankAccount>;
  updateBankAccount(id: string, updates: Partial<BankAccount>): Promise<BankAccount | undefined>;
  deleteBankAccount(id: string): Promise<boolean>;
  
  // Country Settings (min budget per country)
  
  
  
  
  
  
  // Tutor Careers
  
  
  
  
  // Tutor Certifications
  
  
  
  
  // Tutor Courses (admin-assigned course access)
  
  
  
  
  
  // Favorites
  
  
  
  

  // Chat
  createChatMessage(insertMessage: InsertChatMessage): Promise<ChatMessage>;
  resolveChatRoles(senderId: string, receiverId: string, task?: Task): Promise<{ studentId: string; tutorId: string }>;
  
  
  
  
  markMessagesAsDelivered(userId: string): Promise<number>; // Mark all pending messages to this user as delivered
  
  

  // Chat threads (user-centric: un hilo continuo por par estudiante-tutor)
  
  findThreadByPair(userIdA: string, userIdB: string): Promise<ChatThread | undefined>;
  getOrCreateThread(studentId: string, tutorId: string): Promise<ChatThread>;
  
  
  
  
  
  
  
  
  
  

  // Payment Verification
  
  
  
  
  
  
  
  // Admin Alerts
  
  
  
  
  
  
  // Registro de errores del servidor (panel de admin > Errores)
  createErrorLog(log: InsertErrorLog): Promise<ErrorLog>;
  
  
  
  
  
  
  
  
  universityExists(name: string): Promise<boolean>;
  
  
  
  

  // Contact Filter Rules
  getFilterRules(type?: 'blacklist' | 'whitelist'): Promise<ContactFilterRule[]>;
  createFilterRule(rule: InsertContactFilterRule): Promise<ContactFilterRule>;
  deleteFilterRule(id: string): Promise<boolean>;
  seedFilterRulesIfEmpty(): Promise<void>;
  
  // System IDs Management
  createSystemId(insertSystemId: InsertSystemId): Promise<SystemId>;
  
  
  generateSystemCode(entityType: string): Promise<string>;
  
  // Task Deliveries
  
  
  
  
  
  
  // Tutor Viewed Tasks (notification system)
  
  
  
  
  
  
  // User Statistics - Calculate from actual data
  

  // Additional methods
  
  getUsers(): Promise<User[]>;
  
  
  
  sendMessage(message: InsertChatMessage, knownTask?: Task, knownThread?: ChatThread): Promise<ChatMessage>;
  
  // Study Areas and Request Types
  
  
  
  
  
  
  
  
  
  
  seedStudyAreasAndRequestTypes(): Promise<void>;
  
  // Push Subscriptions
  savePushSubscription(subscription: InsertPushSubscription): Promise<PushSubscription>;
  getPushSubscriptions(userId: string): Promise<PushSubscription[]>;
  deletePushSubscription(userId: string, endpoint: string): Promise<boolean>;
  
  
  
  
  
  countOpenTasksForUser(userId: string): Promise<number>;
  anonymizeUser(userId: string): Promise<void>;
  saveNativePushToken(token: InsertNativePushToken): Promise<NativePushToken>;
  getNativePushTokens(userId: string): Promise<NativePushToken[]>;
  deleteNativePushToken(userId: string, token: string): Promise<boolean>;
  deleteNativePushTokenByValue(token: string): Promise<boolean>;

  // Activity Logs
  createActivityLog(log: InsertActivityLog): Promise<ActivityLog>;
  
  
  

  // Task Audit Logs
  
  
  

  // Orphaned Tutor Management
  
  
}

export class DatabaseStorage implements IStorage {
  // Helper method to generate unique system codes
  async generateSystemCode(entityType: string): Promise<string> {
    const prefix = {
      'user': 'USR',
      'task': 'TSK', 
      'tutor': 'TUT',
      'candidate': 'CND'
    }[entityType] || 'ENT';

    // Get the highest existing code for this type
    const [lastCode] = await db
      .select({ systemCode: systemIds.systemCode })
      .from(systemIds)
      .where(eq(systemIds.entityType, entityType))
      .orderBy(desc(systemIds.systemCode))
      .limit(1);

    let nextNumber = 1;
    if (lastCode?.systemCode) {
      const match = lastCode.systemCode.match(/(\d+)$/);
      if (match) {
        nextNumber = parseInt(match[1]) + 1;
      }
    }

    return `${prefix}-${nextNumber.toString().padStart(4, '0')}`;
  }

  // System IDs Management
  async createSystemId(insertSystemId: InsertSystemId): Promise<SystemId> {
    const [systemId] = await db
      .insert(systemIds)
      .values(insertSystemId)
      .returning();
    return systemId;
  }

  // Users
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(sql`LOWER(TRIM(${users.email})) = LOWER(TRIM(${email}))`);
    return user;
  }

  async setActivationToken(userId: string, tokenHash: string, expires: Date): Promise<void> {
    await db.update(users).set({ activationTokenHash: tokenHash, activationTokenExpires: expires }).where(eq(users.id, userId));
  }

  async consumeActivationToken(tokenHash: string, newPassword: string): Promise<{ id: string; email: string } | undefined> {
    const [row] = await db
      .update(users)
      .set({ password: hashPassword(newPassword), activationTokenHash: null, activationTokenExpires: null })
      .where(and(eq(users.activationTokenHash, tokenHash), gt(users.activationTokenExpires, new Date())))
      .returning({ id: users.id, email: users.email });
    return row;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    // Sin password explicito la cuenta queda SIN contrasena local (NULL), igual que las de Google: la define con un enlace de
    // activacion por correo. Antes se asignaba el hash de "123456" a toda cuenta creada sin clave.
    const password = insertUser.password === undefined ? null : insertUser.password && !isHashed(insertUser.password) ? hashPassword(insertUser.password) : insertUser.password;
    const [user] = await db.insert(users).values({ ...insertUser, password }).returning();

    // Create system ID for tracking
    const systemCode = await this.generateSystemCode('user');
    await this.createSystemId({
      entityType: 'user',
      entityId: user.id,
      systemCode,
      displayName: user.name,
      status: 'active'
    });
    
    return user;
  }

  async updateUser(id: string, updates: Partial<User>): Promise<User | undefined> {
    if (updates.password && !isHashed(updates.password)) updates = { ...updates, password: hashPassword(updates.password) };
    const [user] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async updateUserLastSeen(id: string): Promise<void> {
    await db
      .update(users)
      .set({ lastSeen: new Date() })
      .where(eq(users.id, id));
  }

  // OPTIMIZED: Direct query instead of loading ALL tasks
  async getTask(id: string): Promise<TaskWithCandidates | undefined> {
    try {
      const [task] = await db
        .select()
        .from(tasks)
        .where(eq(tasks.id, id))
        .limit(1);
      
      if (!task) return undefined;

      // Get user info
      const [taskUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, task.userId))
        .limit(1);

      // Get candidates with tutor info
      const taskCandidates = await db
        .select()
        .from(candidates)
        .where(eq(candidates.taskId, task.id));

      const candidatesWithTutors = await Promise.all(
        taskCandidates.map(async (candidate) => {
          const [tutor] = await db
            .select()
            .from(users)
            .where(eq(users.id, candidate.tutorId))
            .limit(1);
          return { ...candidate, tutor: tutor || null };
        })
      );

      return {
        ...task,
        user: taskUser || null,
        candidates: candidatesWithTutors
      };
    } catch (error) {
      console.error("Error in getTask:", error);
      return undefined;
    }
  }

  // FAST: Lightweight task lookup for chat validation (no candidates/user data)
  async getTaskBasic(id: string): Promise<Task | undefined> {
    const [task] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, id))
      .limit(1);
    return task;
  }

  async getTutorByUserId(userId: string): Promise<TutorWithUser | undefined> {
    const [row] = await db.select({ tutor: tutors, user: users }).from(tutors).leftJoin(users, eq(tutors.user_id, users.id)).where(eq(tutors.user_id, userId));
    if (!row) return undefined;
    return { ...row.tutor, user: row.user ?? undefined } as TutorWithUser;
  }

  // Countries
  async getCountries(): Promise<Country[]> {
    return await db.select().from(countries).where(eq(countries.isActive, true));
  }

  async createCountry(insertCountry: InsertCountry): Promise<Country> {
    const [country] = await db.insert(countries).values(insertCountry).returning();
    return country;
  }

  async updateCountry(id: string, updates: Partial<Country>): Promise<Country | undefined> {
    const [country] = await db
      .update(countries)
      .set(updates)
      .where(eq(countries.id, id))
      .returning();
    return country;
  }

  async deleteCountry(id: string): Promise<boolean> {
    const result = await db.update(countries).set({ isActive: false }).where(eq(countries.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // Bank Accounts
  async getBankAccounts(): Promise<BankAccount[]> {
    return await db.select().from(bankAccounts);
  }

  async getBankAccountsByCountry(countryCode: string): Promise<BankAccount[]> {
    return await db.select().from(bankAccounts).where(eq(bankAccounts.countryCode, countryCode));
  }

  async createBankAccount(insertBankAccount: InsertBankAccount): Promise<BankAccount> {
    const [account] = await db.insert(bankAccounts).values(insertBankAccount).returning();
    return account;
  }

  async updateBankAccount(id: string, updates: Partial<BankAccount>): Promise<BankAccount | undefined> {
    const [account] = await db
      .update(bankAccounts)
      .set(updates)
      .where(eq(bankAccounts.id, id))
      .returning();
    return account;
  }

  async deleteBankAccount(id: string): Promise<boolean> {
    const result = await db.delete(bankAccounts).where(eq(bankAccounts.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // Chat
  async createChatMessage(insertMessage: InsertChatMessage, knownTask?: Task, knownThread?: ChatThread): Promise<ChatMessage> {
    // Determine student/tutor - we need to check user types or infer from task.
    // knownTask: el caller (routes.ts) ya trajo el task para validar el
    // request, se reusa para no repetir la query. Si no llega, getTaskBasic
    // (1 query) — nunca getTask (task+user+candidates+N tutores por
    // candidato), aqui solo se usan columnas planas (userId/assignedTutorId).
    const task = knownTask ?? (insertMessage.taskId ? await this.getTaskBasic(insertMessage.taskId) : undefined);
    let studentId: string;
    let tutorId: string;

    const ADMIN_ID = 'admin-001';
    if (insertMessage.senderId === ADMIN_ID || insertMessage.receiverId === ADMIN_ID) {
      // Admin notification: task.userId is always the real student; the
      // non-admin party is either that same student (admin->student) or
      // the real tutor (admin->tutor). Never use 'admin-001' as a thread
      // participant id — falls back to task.assignedTutorId when the
      // other party IS the student, so student+tutor keep one real thread.
      const otherParty = insertMessage.senderId === ADMIN_ID ? insertMessage.receiverId : insertMessage.senderId;
      studentId = task?.userId ?? otherParty;
      tutorId = otherParty !== studentId ? otherParty : ((task as any)?.assignedTutorId ?? otherParty);
    } else {
      ({ studentId, tutorId } = await this.resolveChatRoles(insertMessage.senderId, insertMessage.receiverId, task));
    }

    // User-centric: cada mensaje nuevo (aunque llegue por el flujo viejo
    // task-scoped) queda enganchado a un hilo continuo por par estudiante-tutor.
    const thread = knownThread ?? (tutorId ? await this.getOrCreateThread(studentId, tutorId) : undefined);

    // insert del mensaje + preview del hilo en paralelo (1 viaje menos); el
    // update no depende del id del mensaje.
    const [[msg]] = await Promise.all([
      db.insert(chatMessages).values({ ...insertMessage, threadId: thread?.id }).returning(),
      thread
        ? db
            .update(chatThreads)
            .set({ lastMessage: chatPreviewText(insertMessage.message, insertMessage.attachments, insertMessage.attachmentNames), lastMessageAt: new Date() })
            .where(eq(chatThreads.id, thread.id))
        : Promise.resolve(),
    ]);

    // (chatRooms ya no se lee en ningun endpoint — superado por chatThreads,
    // ver comentario arriba. Se dejo de escribir aqui: eran 2 round-trips
    // seriales por mensaje sin ningun lector.)

    return msg;
  }

  // Deriva alumno/tutor para un mensaje sin depender de un task: si hay
  // task se usa su dueno (comportamiento original), si no hay task (DM
  // directo) se resuelve por perfil de tutor real — evita asumir
  // "sender = alumno" cuando el tutor es quien inicia el chat. Compartido
  // entre createChatMessage y el escaneo de contacto (rutas de chat).
  async resolveChatRoles(senderId: string, receiverId: string, task?: Task): Promise<{ studentId: string; tutorId: string }> {
    if (task && task.userId === senderId) return { studentId: senderId, tutorId: receiverId };
    if (task && task.userId === receiverId) return { studentId: receiverId, tutorId: senderId };
    const senderIsTutor = !!(await this.getTutorByUserId(senderId));
    return senderIsTutor
      ? { studentId: receiverId, tutorId: senderId }
      : { studentId: senderId, tutorId: receiverId };
  }

  private pairKey(userIdA: string, userIdB: string): string {
    return [userIdA, userIdB].sort().join('_');
  }

  // Solo-lectura: no crea fila. Usado por el check del boton "Chatear"
  // (no debe crear un thread vacio antes del primer mensaje real, ver
  // getOrCreateThread mas abajo que si crea, para el camino de envio).
  async findThreadByPair(userIdA: string, userIdB: string): Promise<ChatThread | undefined> {
    const pairKey = this.pairKey(userIdA, userIdB);
    const [existing] = await db.select().from(chatThreads).where(eq(chatThreads.pairKey, pairKey)).limit(1);
    return existing;
  }

  async getOrCreateThread(studentId: string, tutorId: string): Promise<ChatThread> {
    const existing = await this.findThreadByPair(studentId, tutorId);
    if (existing) return existing;

    const pairKey = this.pairKey(studentId, tutorId);
    const [created] = await db
      .insert(chatThreads)
      .values({ studentId, tutorId, pairKey })
      .onConflictDoNothing({ target: chatThreads.pairKey })
      .returning();
    if (created) return created;

    // Otra request gano la carrera de insercion; leer la fila ya creada.
    const [row] = await db.select().from(chatThreads).where(eq(chatThreads.pairKey, pairKey)).limit(1);
    return row;
  }

  async markMessagesAsDelivered(userId: string): Promise<number> {
    const now = new Date();
    const result = await db
      .update(chatMessages)
      .set({ deliveredAt: now })
      .where(and(
        eq(chatMessages.receiverId, userId),
        sql`delivered_at IS NULL`
      ))
      .returning({ id: chatMessages.id });
    
    return result.length;
  }

  async createErrorLog(log: InsertErrorLog): Promise<ErrorLog> {
    const [row] = await db.insert(errorLogs).values(log).returning();
    return row;
  }

  async universityExists(name: string): Promise<boolean> {
    const res = await db.execute(sql`SELECT 1 FROM universities WHERE lower(name) = lower(${name}) LIMIT 1`);
    return res.rows.length > 0;
  }

  // Contact Filter Rules
  async getFilterRules(type?: 'blacklist' | 'whitelist'): Promise<ContactFilterRule[]> {
    if (type) {
      return await db
        .select()
        .from(contactFilterRules)
        .where(and(eq(contactFilterRules.type, type), eq(contactFilterRules.isActive, true)))
        .orderBy(contactFilterRules.value);
    }
    return await db
      .select()
      .from(contactFilterRules)
      .where(eq(contactFilterRules.isActive, true))
      .orderBy(contactFilterRules.type, contactFilterRules.value);
  }

  async createFilterRule(rule: InsertContactFilterRule): Promise<ContactFilterRule> {
    const [created] = await db.insert(contactFilterRules).values(rule).returning();
    return created;
  }

  async deleteFilterRule(id: string): Promise<boolean> {
    const result = await db.delete(contactFilterRules).where(eq(contactFilterRules.id, id));
    return (result.rowCount ?? 0) > 0;
  }

  async seedFilterRulesIfEmpty(): Promise<void> {
    const existing = await db.select({ id: contactFilterRules.id }).from(contactFilterRules).limit(1);
    if (existing.length > 0) return;

    const blacklistTerms = [
      'wsp', 'whatsapp', 'wasap', 'whats',
      'celular', 'mi número', 'mi numero', 'mi cel',
      'instagram', 'telegram', 'tiktok',
      'escríbeme por fuera', 'escribeme por fuera',
      'por fuera', 'fuera del chat',
      'número personal', 'numero personal',
      'wa.me', 'instagram.com', 't.me',
    ];

    const whitelistTerms = [
      '935436864',
      '+51935436864',
      '51935436864',
    ];

    for (const value of blacklistTerms) {
      await db.insert(contactFilterRules).values({ type: 'blacklist', value, isActive: true });
    }
    for (const value of whitelistTerms) {
      await db.insert(contactFilterRules).values({ type: 'whitelist', value, description: 'Número Yape admin', isActive: true });
    }
  }

  async getUsers(): Promise<User[]> {
    return await db.select().from(users);
  }

  async sendMessage(message: InsertChatMessage, knownTask?: Task, knownThread?: ChatThread): Promise<ChatMessage> {
    return this.createChatMessage(message, knownTask, knownThread);
  }

  async seedStudyAreasAndRequestTypes(): Promise<void> {
    // ─── Carreras universitarias → tabla careers ──────────────────────────────
    const careerList = [
      // Ingeniería y Tecnología
      { name: 'Ingeniería Civil', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería de Sistemas / Informática', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Industrial', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Mecánica', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Eléctrica', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Electrónica', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Química', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería de Minas', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Ambiental', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Biomédica', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería de Telecomunicaciones', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Agronómica', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería de Alimentos', category: 'Ingeniería y Tecnología' },
      { name: 'Ingeniería Naval', category: 'Ingeniería y Tecnología' },
      { name: 'Ciencias de la Computación', category: 'Ingeniería y Tecnología' },
      // Ciencias de la Salud
      { name: 'Medicina Humana', category: 'Ciencias de la Salud' },
      { name: 'Enfermería', category: 'Ciencias de la Salud' },
      { name: 'Odontología', category: 'Ciencias de la Salud' },
      { name: 'Farmacia y Bioquímica', category: 'Ciencias de la Salud' },
      { name: 'Nutrición y Dietética', category: 'Ciencias de la Salud' },
      { name: 'Obstetricia', category: 'Ciencias de la Salud' },
      { name: 'Tecnología Médica', category: 'Ciencias de la Salud' },
      { name: 'Veterinaria y Zootecnia', category: 'Ciencias de la Salud' },
      // Ciencias Económicas y Empresariales
      { name: 'Administración de Empresas', category: 'Ciencias Económicas y Empresariales' },
      { name: 'Contaduría Pública / Contabilidad', category: 'Ciencias Económicas y Empresariales' },
      { name: 'Economía', category: 'Ciencias Económicas y Empresariales' },
      { name: 'Finanzas', category: 'Ciencias Económicas y Empresariales' },
      { name: 'Marketing / Mercadotecnia', category: 'Ciencias Económicas y Empresariales' },
      { name: 'Negocios Internacionales / Comercio Exterior', category: 'Ciencias Económicas y Empresariales' },
      { name: 'Gestión Pública', category: 'Ciencias Económicas y Empresariales' },
      { name: 'Turismo y Hotelería', category: 'Ciencias Económicas y Empresariales' },
      { name: 'Gastronomía', category: 'Ciencias Económicas y Empresariales' },
      // Ciencias Sociales y Humanidades
      { name: 'Derecho y Ciencias Políticas', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Psicología', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Sociología', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Trabajo Social', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Historia', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Filosofía', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Antropología', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Ciencias de la Comunicación / Periodismo', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Literatura y Lingüística', category: 'Ciencias Sociales y Humanidades' },
      { name: 'Idiomas / Traducción e Interpretación', category: 'Ciencias Sociales y Humanidades' },
      // Ciencias Exactas y Naturales
      { name: 'Matemáticas', category: 'Ciencias Exactas y Naturales' },
      { name: 'Estadística', category: 'Ciencias Exactas y Naturales' },
      { name: 'Física', category: 'Ciencias Exactas y Naturales' },
      { name: 'Química', category: 'Ciencias Exactas y Naturales' },
      { name: 'Biología', category: 'Ciencias Exactas y Naturales' },
      { name: 'Biotecnología', category: 'Ciencias Exactas y Naturales' },
      // Arte, Diseño y Educación
      { name: 'Arquitectura', category: 'Arte, Diseño y Educación' },
      { name: 'Diseño Gráfico', category: 'Arte, Diseño y Educación' },
      { name: 'Diseño Industrial', category: 'Arte, Diseño y Educación' },
      { name: 'Bellas Artes / Artes Visuales', category: 'Arte, Diseño y Educación' },
      { name: 'Educación / Pedagogía', category: 'Arte, Diseño y Educación' },
      { name: 'Educación Física', category: 'Arte, Diseño y Educación' },
    ];

    // 1 lectura + 1 insert por lote (antes 1 SELECT + INSERT por carrera: ~55 viajes a Neon en cada arranque)
    const existingCareers = new Set((await db.select({ name: careers.name }).from(careers)).map(r => r.name));
    const newCareers = careerList.filter(c => !existingCareers.has(c.name)).map(c => ({ name: c.name, category: c.category }));
    if (newCareers.length > 0) await db.insert(careers).values(newCareers);

    // ─── Materias/cursos universitarios → tabla study_areas ──────────────────
    const areas = [
      // Matemáticas
      { value: 'calculo_i', label: 'Cálculo I' },
      { value: 'calculo_ii', label: 'Cálculo II' },
      { value: 'calculo_iii', label: 'Cálculo III (Multivariable)' },
      { value: 'algebra_lineal', label: 'Álgebra Lineal' },
      { value: 'algebra', label: 'Álgebra' },
      { value: 'geometria_analitica', label: 'Geometría Analítica' },
      { value: 'ecuaciones_diferenciales', label: 'Ecuaciones Diferenciales' },
      { value: 'matematicas_discretas', label: 'Matemáticas Discretas' },
      { value: 'calculo_numerico', label: 'Cálculo Numérico' },
      { value: 'probabilidad_estadistica', label: 'Probabilidad y Estadística' },
      { value: 'estadistica_i', label: 'Estadística I' },
      { value: 'estadistica_ii', label: 'Estadística II (Inferencial)' },
      { value: 'estadistica_aplicada', label: 'Estadística Aplicada' },
      { value: 'analisis_matematico', label: 'Análisis Matemático' },
      { value: 'matematica_financiera', label: 'Matemática Financiera' },
      // Física
      { value: 'fisica_i', label: 'Física I (Mecánica)' },
      { value: 'fisica_ii', label: 'Física II (Electricidad y Magnetismo)' },
      { value: 'fisica_iii', label: 'Física III (Óptica y Ondas)' },
      { value: 'termodinamica', label: 'Termodinámica' },
      { value: 'mecanica_clasica', label: 'Mecánica Clásica' },
      { value: 'optica', label: 'Óptica' },
      { value: 'fisica_moderna', label: 'Física Moderna / Cuántica' },
      // Química
      { value: 'quimica_general', label: 'Química General' },
      { value: 'quimica_organica', label: 'Química Orgánica' },
      { value: 'quimica_analitica', label: 'Química Analítica' },
      { value: 'quimica_inorganica', label: 'Química Inorgánica' },
      { value: 'bioquimica', label: 'Bioquímica' },
      { value: 'fisicoquimica', label: 'Fisicoquímica' },
      { value: 'quimica_ambiental', label: 'Química Ambiental' },
      // Biología
      { value: 'biologia_general', label: 'Biología General' },
      { value: 'biologia_celular', label: 'Biología Celular y Molecular' },
      { value: 'genetica', label: 'Genética' },
      { value: 'microbiologia', label: 'Microbiología' },
      { value: 'ecologia', label: 'Ecología' },
      { value: 'botanica', label: 'Botánica' },
      { value: 'zoologia', label: 'Zoología' },
      { value: 'biotecnologia', label: 'Biotecnología' },
      // Ingeniería Civil y Mecánica
      { value: 'resistencia_materiales', label: 'Resistencia de Materiales' },
      { value: 'mecanica_fluidos', label: 'Mecánica de Fluidos' },
      { value: 'estructuras_i', label: 'Estructuras I' },
      { value: 'estructuras_ii', label: 'Estructuras II' },
      { value: 'topografia', label: 'Topografía' },
      { value: 'hidraulica', label: 'Hidráulica' },
      { value: 'geotecnia', label: 'Geotecnia / Mecánica de Suelos' },
      { value: 'concreto_armado', label: 'Diseño en Concreto Armado' },
      { value: 'dibujo_tecnico', label: 'Dibujo Técnico' },
      { value: 'autocad', label: 'AutoCAD' },
      { value: 'diseño_maquinas', label: 'Diseño de Máquinas' },
      { value: 'manufactura', label: 'Procesos de Manufactura' },
      // Ingeniería Eléctrica / Electrónica
      { value: 'circuitos_electricos_i', label: 'Circuitos Eléctricos I' },
      { value: 'circuitos_electricos_ii', label: 'Circuitos Eléctricos II' },
      { value: 'electronica_i', label: 'Electrónica I' },
      { value: 'electronica_ii', label: 'Electrónica II' },
      { value: 'maquinas_electricas', label: 'Máquinas Eléctricas' },
      { value: 'control_automatico', label: 'Control Automático' },
      { value: 'telecomunicaciones', label: 'Telecomunicaciones' },
      { value: 'procesamiento_senales', label: 'Procesamiento de Señales' },
      // Computación / Sistemas
      { value: 'programacion_i', label: 'Programación I' },
      { value: 'programacion_ii', label: 'Programación II' },
      { value: 'programacion_oo', label: 'Programación Orientada a Objetos' },
      { value: 'estructuras_datos', label: 'Estructuras de Datos' },
      { value: 'algoritmos', label: 'Algoritmos y Complejidad' },
      { value: 'base_datos_i', label: 'Base de Datos I' },
      { value: 'base_datos_ii', label: 'Base de Datos II' },
      { value: 'sistemas_operativos', label: 'Sistemas Operativos' },
      { value: 'redes_computadoras', label: 'Redes de Computadoras' },
      { value: 'ingenieria_software', label: 'Ingeniería de Software' },
      { value: 'inteligencia_artificial', label: 'Inteligencia Artificial' },
      { value: 'aprendizaje_automatico', label: 'Aprendizaje Automático (ML)' },
      { value: 'desarrollo_web', label: 'Desarrollo Web' },
      { value: 'ciberseguridad', label: 'Ciberseguridad' },
      { value: 'arquitectura_computadoras', label: 'Arquitectura de Computadoras' },
      { value: 'compiladores', label: 'Diseño de Compiladores' },
      // Ciencias de la Salud
      { value: 'anatomia_humana', label: 'Anatomía Humana' },
      { value: 'fisiologia_humana', label: 'Fisiología Humana' },
      { value: 'histologia', label: 'Histología y Embriología' },
      { value: 'parasitologia', label: 'Parasitología' },
      { value: 'patologia', label: 'Patología General' },
      { value: 'farmacologia', label: 'Farmacología' },
      { value: 'semiologia', label: 'Semiología Médica' },
      { value: 'medicina_interna', label: 'Medicina Interna' },
      { value: 'cirugia_general', label: 'Cirugía General' },
      { value: 'pediatria', label: 'Pediatría' },
      { value: 'ginecologia', label: 'Ginecología y Obstetricia' },
      { value: 'psiquiatria', label: 'Psiquiatría' },
      { value: 'salud_publica', label: 'Salud Pública y Epidemiología' },
      { value: 'enfermeria_basica', label: 'Enfermería Básica' },
      { value: 'nutricion_basica', label: 'Nutrición Básica' },
      // Derecho
      { value: 'intro_derecho', label: 'Introducción al Derecho' },
      { value: 'derecho_civil', label: 'Derecho Civil' },
      { value: 'derecho_penal', label: 'Derecho Penal' },
      { value: 'derecho_constitucional', label: 'Derecho Constitucional' },
      { value: 'derecho_laboral', label: 'Derecho Laboral' },
      { value: 'derecho_comercial', label: 'Derecho Comercial / Mercantil' },
      { value: 'derecho_internacional', label: 'Derecho Internacional' },
      { value: 'derecho_tributario', label: 'Derecho Tributario / Fiscal' },
      { value: 'derecho_administrativo', label: 'Derecho Administrativo' },
      { value: 'derecho_procesal', label: 'Derecho Procesal' },
      // Psicología y Ciencias Sociales
      { value: 'psicologia_general', label: 'Psicología General' },
      { value: 'psicologia_social', label: 'Psicología Social' },
      { value: 'psicologia_clinica', label: 'Psicología Clínica' },
      { value: 'psicologia_organizacional', label: 'Psicología Organizacional' },
      { value: 'psicologia_educativa', label: 'Psicología Educativa' },
      { value: 'psicologia_desarrollo', label: 'Psicología del Desarrollo' },
      { value: 'sociologia_general', label: 'Sociología General' },
      { value: 'metodos_investigacion', label: 'Métodos de Investigación' },
      { value: 'trabajo_social_basico', label: 'Trabajo Social Básico' },
      // Contabilidad y Finanzas
      { value: 'contabilidad_general', label: 'Contabilidad General' },
      { value: 'contabilidad_costos', label: 'Contabilidad de Costos' },
      { value: 'contabilidad_financiera', label: 'Contabilidad Financiera' },
      { value: 'auditoria', label: 'Auditoría' },
      { value: 'finanzas_i', label: 'Finanzas I' },
      { value: 'finanzas_ii', label: 'Finanzas II (Corporativas)' },
      { value: 'tributacion', label: 'Tributación / Impuestos' },
      { value: 'analisis_financiero', label: 'Análisis Financiero' },
      { value: 'contabilidad_gerencial', label: 'Contabilidad Gerencial' },
      { value: 'niif', label: 'Normas NIIF / IFRS' },
      // Economía y Administración
      { value: 'microeconomia', label: 'Microeconomía' },
      { value: 'macroeconomia', label: 'Macroeconomía' },
      { value: 'economia_internacional', label: 'Economía Internacional' },
      { value: 'economia_publica', label: 'Economía Pública' },
      { value: 'administracion_general', label: 'Administración General' },
      { value: 'gestion_empresarial', label: 'Gestión Empresarial' },
      { value: 'recursos_humanos', label: 'Recursos Humanos' },
      { value: 'marketing_i', label: 'Marketing I' },
      { value: 'marketing_digital', label: 'Marketing Digital' },
      { value: 'logistica', label: 'Logística y Cadena de Suministro' },
      { value: 'comercio_internacional', label: 'Comercio Internacional' },
      { value: 'emprendimiento', label: 'Emprendimiento e Innovación' },
      { value: 'plan_negocios', label: 'Plan de Negocios' },
      { value: 'investigacion_mercados', label: 'Investigación de Mercados' },
      { value: 'gestion_proyectos', label: 'Gestión de Proyectos' },
      // Investigación y metodología
      { value: 'metodologia_investigacion', label: 'Metodología de la Investigación' },
      { value: 'redaccion_academica', label: 'Redacción Académica' },
      { value: 'seminario_tesis', label: 'Seminario de Tesis' },
      { value: 'investigacion_operaciones', label: 'Investigación de Operaciones' },
      { value: 'simulacion_sistemas', label: 'Simulación de Sistemas' },
      // Idiomas
      { value: 'ingles_i', label: 'Inglés I' },
      { value: 'ingles_ii', label: 'Inglés II' },
      { value: 'ingles_iii', label: 'Inglés III' },
      { value: 'ingles_tecnico', label: 'Inglés Técnico' },
      { value: 'frances_i', label: 'Francés I' },
      { value: 'portugues_i', label: 'Portugués I' },
      { value: 'traduccion_tecnica', label: 'Traducción Técnica' },
      // Humanidades
      { value: 'historia_universal', label: 'Historia Universal' },
      { value: 'historia_america', label: 'Historia de América' },
      { value: 'filosofia', label: 'Filosofía' },
      { value: 'etica_profesional', label: 'Ética Profesional' },
      { value: 'literatura', label: 'Literatura' },
      { value: 'linguistica', label: 'Lingüística' },
      { value: 'comunicacion_oral', label: 'Comunicación Oral y Escrita' },
      // Arquitectura y Diseño
      { value: 'diseno_arquitectonico', label: 'Diseño Arquitectónico' },
      { value: 'urbanismo', label: 'Urbanismo y Planificación' },
      { value: 'diseno_grafico', label: 'Diseño Gráfico' },
      { value: 'diseno_web', label: 'Diseño Web / UX-UI' },
      { value: 'ilustracion_digital', label: 'Ilustración Digital' },
      { value: 'fotografia', label: 'Fotografía' },
      { value: 'historia_arte', label: 'Historia del Arte' },
      // Educación
      { value: 'didactica_general', label: 'Didáctica General' },
      { value: 'pedagogia', label: 'Pedagogía' },
      { value: 'curriculum', label: 'Currículum y Planificación Educativa' },
      { value: 'educacion_especial', label: 'Educación Especial' },
    ];

    const types = [
      { value: 'ensayo', label: 'Ensayo' },
      { value: 'ensayo_argumentativo', label: 'Ensayo argumentativo' },
      { value: 'ensayo_critico', label: 'Ensayo crítico' },
      { value: 'ensayo_descriptivo', label: 'Ensayo descriptivo' },
      { value: 'ensayo_expositivo', label: 'Ensayo expositivo' },
      { value: 'ensayo_narrativo', label: 'Ensayo narrativo' },
      { value: 'tesis', label: 'Tesis' },
      { value: 'anteproyecto', label: 'Anteproyecto de tesis' },
      { value: 'protocolo_investigacion', label: 'Protocolo de investigación' },
      { value: 'examen', label: 'Examen' },
      { value: 'examen_parcial', label: 'Examen parcial' },
      { value: 'examen_final', label: 'Examen final' },
      { value: 'cuestionario', label: 'Cuestionario' },
      { value: 'investigacion', label: 'Investigación' },
      { value: 'revision_literatura', label: 'Revisión de literatura' },
      { value: 'revision_bibliografica', label: 'Revisión bibliográfica' },
      { value: 'articulo_cientifico', label: 'Artículo científico' },
      { value: 'reporte', label: 'Reporte' },
      { value: 'reporte_tecnico', label: 'Reporte técnico' },
      { value: 'informe_laboratorio', label: 'Informe de laboratorio' },
      { value: 'practica_laboratorio', label: 'Práctica de laboratorio' },
      { value: 'caso_estudio', label: 'Caso de estudio' },
      { value: 'monografia', label: 'Monografía' },
      { value: 'presentacion', label: 'Presentación' },
      { value: 'diapositivas', label: 'Diapositivas (PowerPoint / Canva)' },
      { value: 'video_explicativo', label: 'Video explicativo' },
      { value: 'podcast_academico', label: 'Podcast académico' },
      { value: 'ejercicios', label: 'Ejercicios' },
      { value: 'ejercicios_resueltos', label: 'Ejercicios con solución' },
      { value: 'problema_resuelto', label: 'Problema resuelto' },
      { value: 'tutoria', label: 'Tutoría' },
      { value: 'tarea', label: 'Tarea' },
      { value: 'trabajo_practico', label: 'Trabajo práctico' },
      { value: 'proyecto_final', label: 'Proyecto final' },
      { value: 'propuesta_proyecto', label: 'Propuesta de proyecto' },
      { value: 'evaluacion_proyecto', label: 'Evaluación de proyecto' },
      { value: 'resumen', label: 'Resumen' },
      { value: 'resumen_ejecutivo', label: 'Resumen ejecutivo / Abstract' },
      { value: 'resumen_clase', label: 'Resumen de clase' },
      { value: 'apuntes', label: 'Apuntes organizados' },
      { value: 'analisis', label: 'Análisis' },
      { value: 'analisis_texto', label: 'Análisis de texto' },
      { value: 'analisis_datos', label: 'Análisis de datos' },
      { value: 'analisis_financiero', label: 'Análisis financiero' },
      { value: 'analisis_foda', label: 'Análisis FODA / DAFO' },
      { value: 'estadisticas', label: 'Estadísticas' },
      { value: 'encuesta', label: 'Encuesta' },
      { value: 'entrevista_estructurada', label: 'Entrevista estructurada' },
      { value: 'diseno_experimental', label: 'Diseño experimental' },
      { value: 'simulacion', label: 'Simulación' },
      { value: 'modelo_matematico', label: 'Modelo matemático' },
      { value: 'formulacion_hipotesis', label: 'Formulación de hipótesis' },
      { value: 'marco_teorico', label: 'Marco teórico' },
      { value: 'marco_metodologico', label: 'Marco metodológico' },
      { value: 'introduccion_academica', label: 'Introducción académica' },
      { value: 'conclusiones', label: 'Conclusiones' },
      { value: 'discusion_resultados', label: 'Discusión de resultados' },
      { value: 'mapa_conceptual', label: 'Mapa conceptual' },
      { value: 'mapa_mental', label: 'Mapa mental' },
      { value: 'cuadro_comparativo', label: 'Cuadro comparativo' },
      { value: 'linea_tiempo', label: 'Línea del tiempo' },
      { value: 'diagrama_flujo', label: 'Diagrama de flujo' },
      { value: 'diagrama_uml', label: 'Diagrama UML' },
      { value: 'base_datos', label: 'Base de datos' },
      { value: 'codigo_fuente', label: 'Código fuente / Programa' },
      { value: 'app', label: 'Aplicación (App)' },
      { value: 'pagina_web', label: 'Página web' },
      { value: 'plan_negocios', label: 'Plan de negocios' },
      { value: 'plan_marketing', label: 'Plan de marketing' },
      { value: 'estado_resultados', label: 'Estado de resultados' },
      { value: 'balance_general', label: 'Balance general' },
      { value: 'flujo_caja', label: 'Flujo de caja' },
      { value: 'traduccion', label: 'Traducción' },
      { value: 'correccion_estilo', label: 'Corrección de estilo' },
      { value: 'correccion_ortografica', label: 'Corrección ortográfica' },
      { value: 'formateo_apa', label: 'Formateo APA' },
      { value: 'formateo_mla', label: 'Formateo MLA' },
      { value: 'formateo_chicago', label: 'Formateo Chicago' },
      { value: 'citacion_bibliografia', label: 'Citación / Bibliografía' },
      { value: 'portafolio', label: 'Portafolio académico' },
      { value: 'diario_reflexivo', label: 'Diario reflexivo' },
      { value: 'reseña', label: 'Reseña' },
      { value: 'critica_literaria', label: 'Crítica literaria' },
      { value: 'comentario_texto', label: 'Comentario de texto' },
      { value: 'parafrasis', label: 'Paráfrasis' },
      { value: 'ficha_tecnica', label: 'Ficha técnica' },
      { value: 'ficha_bibliografica', label: 'Ficha bibliográfica' },
      { value: 'guia_estudio', label: 'Guía de estudio' },
      { value: 'plan_estudios', label: 'Plan de estudios' },
      { value: 'cronograma', label: 'Cronograma de actividades' },
      { value: 'acta_reunion', label: 'Acta de reunión' },
      { value: 'minuta', label: 'Minuta' },
      { value: 'debate', label: 'Debate' },
      { value: 'disertacion', label: 'Disertación oral' },
      { value: 'carta_presentacion', label: 'Carta de presentación' },
      { value: 'carta_motivacion', label: 'Carta de motivación' },
      { value: 'curriculum_vitae', label: 'Currículum Vitae (CV)' },
      { value: 'informe_pasantia', label: 'Informe de pasantía' },
      { value: 'informe_social', label: 'Informe social / comunitario' },
      { value: 'dictamen', label: 'Dictamen / Peritaje' },
      { value: 'contrato', label: 'Contrato (borrador académico)' },
      { value: 'demanda_juridica', label: 'Demanda jurídica (académica)' },
      { value: 'historia_clinica', label: 'Historia clínica (académica)' },
      { value: 'caso_clinico', label: 'Caso clínico' },
      { value: 'plan_tratamiento', label: 'Plan de tratamiento' },
      { value: 'plan_clase', label: 'Plan de clase / sesión' },
      { value: 'material_didactico', label: 'Material didáctico' },
      { value: 'rubrica_evaluacion', label: 'Rúbrica de evaluación' },
      { value: 'bitacora', label: 'Bitácora / Cuaderno de campo' },
      { value: 'otro', label: 'Otro' },
    ];

    const existingAreas = new Set((await db.select({ value: studyAreas.value }).from(studyAreas)).map(r => r.value));
    const newAreas = areas.filter(a => !existingAreas.has(a.value));
    if (newAreas.length > 0) await db.insert(studyAreas).values(newAreas);

    const existingTypes = new Set((await db.select({ value: requestTypes.value }).from(requestTypes)).map(r => r.value));
    const newTypes = types.filter(t => !existingTypes.has(t.value));
    if (newTypes.length > 0) await db.insert(requestTypes).values(newTypes);
  }

  // Push Subscriptions
  async savePushSubscription(subscription: InsertPushSubscription): Promise<PushSubscription> {
    const [sub] = await db.insert(pushSubscriptions).values(subscription).returning();
    return sub;
  }

  async getPushSubscriptions(userId: string): Promise<PushSubscription[]> {
    return await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  }

  async deletePushSubscription(userId: string, endpoint: string): Promise<boolean> {
    const result = await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // Pedidos con dinero o trabajo en curso: impiden eliminar la cuenta hasta que se cierren.
  async countOpenTasksForUser(userId: string): Promise<number> {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(tasks)
      .where(and(
        or(eq(tasks.userId, userId), eq(tasks.assignedTutorId, userId)),
        inArray(tasks.status, ['payment_pending', 'in_progress']),
      ));
    return row?.n ?? 0;
  }

  // Eliminacion de cuenta pedida por el propio usuario: se anonimiza en vez de borrar, porque los pagos, pedidos y
  // mensajes tambien pertenecen a la otra parte (que no debe perder su historial). Se borra todo dato personal.
  async anonymizeUser(userId: string): Promise<void> {
    await db.transaction(async (tx) => {
      await tx.update(users).set({
        name: 'Usuario eliminado',
        email: `deleted-${userId}@deleted.invalid`,
        password: null,
        university: null,
        avatar: null,
        whatsapp: null,
        status: 'deleted',
        supabaseUid: null,
        registrationIP: null,
        registrationCity: null,
        registrationCountry: null,
        registrationDevice: null,
        registrationBrowser: null,
        registrationOS: null,
      }).where(eq(users.id, userId));
      await tx.update(tutors).set({ bio: null, profession: null, specialties: [], isVerified: false }).where(eq(tutors.user_id, userId));
      await tx.update(tasks).set({ status: 'cancelled' }).where(and(eq(tasks.userId, userId), eq(tasks.status, 'active')));
      await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
      await tx.delete(nativePushTokens).where(eq(nativePushTokens.userId, userId));
      await tx.delete(favorites).where(eq(favorites.userId, userId));
      await tx.delete(userBlocks).where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)));
      await tx.delete(activityLogs).where(eq(activityLogs.userId, userId));
    });
  }

  // Push nativo (FCM/APNs). El token es unico: si otra cuenta lo registra en el mismo dispositivo, se reasigna.
  async saveNativePushToken(input: InsertNativePushToken): Promise<NativePushToken> {
    const [row] = await db.insert(nativePushTokens).values(input)
      .onConflictDoUpdate({
        target: nativePushTokens.token,
        set: { userId: input.userId, platform: input.platform, appVersion: input.appVersion ?? null, lastUsed: new Date() },
      })
      .returning();
    return row;
  }

  async getNativePushTokens(userId: string): Promise<NativePushToken[]> {
    return await db.select().from(nativePushTokens).where(eq(nativePushTokens.userId, userId));
  }

  // Solo borra si el token es de ese usuario: nadie puede quitar el token de otra cuenta.
  async deleteNativePushToken(userId: string, token: string): Promise<boolean> {
    const result = await db.delete(nativePushTokens).where(and(eq(nativePushTokens.userId, userId), eq(nativePushTokens.token, token)));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // Para limpiar tokens que FCM reporta como invalidos.
  async deleteNativePushTokenByValue(token: string): Promise<boolean> {
    const result = await db.delete(nativePushTokens).where(eq(nativePushTokens.token, token));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // Activity Logs
  async createActivityLog(log: InsertActivityLog): Promise<ActivityLog> {
    const [result] = await db.insert(activityLogs).values(log).returning();
    return result;
  }
}

export const storage = new DatabaseStorage();
