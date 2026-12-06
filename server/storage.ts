import { hashPassword, isHashed } from "./password";
import { SUPPORT_PHONE } from "@shared/site";
import { users, systemIds, countries, bankAccounts, pushSubscriptions, nativePushTokens, contactFilterRules, type User, type SystemId, type Country, type BankAccount, type PushSubscription, type InsertUser, type InsertSystemId, type InsertCountry, type InsertBankAccount, type InsertPushSubscription, type NativePushToken, type InsertNativePushToken, activityLogs, type ActivityLog, type InsertActivityLog, type ContactFilterRule, type InsertContactFilterRule, errorLogs, type ErrorLog, type InsertErrorLog } from "@shared/schema";
import { db } from "./db";
import { eq, and, or, desc, sql, gt, getTableColumns, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserBySupabaseUid(uid: string): Promise<User | undefined>;
  findSupabaseUser(uid: string, email?: string): Promise<User | undefined>;
  createSupabaseUser(user: InsertUser): Promise<User | undefined>;
  linkSupabaseUser(user: User, uid: string, avatar: string | null): Promise<User | undefined>;
  /** Guarda el hash del token de activacion de la cuenta (sustituye al anterior: un solo enlace vigente). */
  setActivationToken(userId: string, tokenHash: string, expires: Date): Promise<void>;
  /** Canjea un token vigente: fija la contrasena y lo borra en UN solo UPDATE (un token no se usa dos veces). */
  consumeActivationToken(tokenHash: string, newPassword: string): Promise<{ id: string; email: string } | undefined>;
  createUser(insertUser: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<User>): Promise<User | undefined>;
  
  
  
  
  // Tasks
  
  
  
  
  
   // Returns count of updated tasks
  
  
   // Republish: update deadline, reset status, clear candidates
  
  
  // UNIFIED PRICE SYSTEM - Single source of truth
  
  
  
  
  // Candidates
  
  
  
  
  
  // Tutors
  
  
  
  
  
  /** Perfil por id (enlaces antiguos) o por slug (/tutor/olga-perez). */
  
  
  
  
  
  
  
  
  
  
  
  
  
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
  
  
  
  
  
  
   // Mark all pending messages to this user as delivered
  
  

  // Chat threads (user-centric: un hilo continuo por par estudiante-tutor)
  
  
  
  
  
  
  
  
  
  
  
  
  

  // Payment Verification
  
  
  
  
  
  
  
  // Admin Alerts
  
  
  
  
  
  
  // Registro de errores del servidor (panel de admin > Errores)
  createErrorLog(log: InsertErrorLog): Promise<ErrorLog>;
  
  
  
  
  
  
  
  
  
  
  
  
  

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
  
  
  
  
  
  // Study Areas and Request Types
  
  
  
  
  
  
  
  
  
  
  
  
  // Push Subscriptions
  savePushSubscription(subscription: InsertPushSubscription): Promise<PushSubscription>;
  getPushSubscriptions(userId: string): Promise<PushSubscription[]>;
  deletePushSubscription(userId: string, endpoint: string): Promise<boolean>;
  
  
  
  
  
  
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

  /** INSERT ... RETURNING de una fila. */
  private async insertOne<T extends PgTable>(table: T, values: T["$inferInsert"]): Promise<T["$inferSelect"]> {
    const [row] = await db.insert(table).values(values).returning();
    return row as T["$inferSelect"];
  }

  /** DELETE ... WHERE: true si borro al menos una fila. */
  private async deleteWhere(table: PgTable, where: SQL | undefined): Promise<boolean> {
    const result = await db.delete(table).where(where);
    return result.rowCount !== null && result.rowCount > 0;
  }

  // System IDs Management
  async createSystemId(insertSystemId: InsertSystemId): Promise<SystemId> {
    return this.insertOne(systemIds, insertSystemId);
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

  async getUserBySupabaseUid(uid: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.supabaseUid, uid));
    return user;
  }

  async findSupabaseUser(uid: string, email?: string): Promise<User | undefined> {
    const byUid = eq(users.supabaseUid, uid);
    const [user] = await db.select().from(users)
      .where(email ? or(byUid, sql`LOWER(TRIM(${users.email})) = ${email}`) : byUid)
      .orderBy(sql`${byUid} DESC NULLS LAST`)
      .limit(1);
    return user;
  }

  async linkSupabaseUser(user: User, uid: string, avatar: string | null): Promise<User | undefined> {
    const [linked] = await db.update(users).set({
      supabaseUid: uid,
      avatar: avatar ? sql`COALESCE(NULLIF(${users.avatar}, ''), ${avatar})` : undefined,
    }).where(and(eq(users.id, user.id), sql`${users.supabaseUid} IS NOT DISTINCT FROM ${user.supabaseUid}`)).returning();
    return linked;
  }

  async createSupabaseUser(user: InsertUser): Promise<User | undefined> {
    // Both rows are committed together. If another request won the email race,
    // RETURNING is empty and the caller resolves the existing account.
    const created = db.$with("created_user", getTableColumns(users)).as(
      db.insert(users).values(user).onConflictDoNothing().returning().getSQL(),
    );
    const tracking = db.$with("created_tracking", {}).as(sql`
      INSERT INTO ${systemIds} (entity_type, entity_id, system_code, display_name)
      SELECT 'user', ${created.id}, 'USR-' || LPAD(next_code, GREATEST(4, LENGTH(next_code)), '0'), ${created.name}
      FROM ${created}
      CROSS JOIN (
        SELECT (COALESCE(MAX(SUBSTRING(system_code FROM '[0-9]+$')::bigint), 0) + 1)::text AS next_code
        FROM ${systemIds} WHERE entity_type = 'user'
      ) AS codes
    `);
    const [row] = await db.with(created, tracking).select().from(created);
    return row;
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

  // Countries
  async getCountries(): Promise<Country[]> {
    return await db.select().from(countries).where(eq(countries.isActive, true));
  }

  async createCountry(insertCountry: InsertCountry): Promise<Country> {
    return this.insertOne(countries, insertCountry);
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
    return this.insertOne(bankAccounts, insertBankAccount);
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
    return this.deleteWhere(bankAccounts, eq(bankAccounts.id, id));
  }

  async createErrorLog(log: InsertErrorLog): Promise<ErrorLog> {
    return this.insertOne(errorLogs, log);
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
    return this.insertOne(contactFilterRules, rule);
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

    const localPhone = SUPPORT_PHONE.slice(2);
    const whitelistTerms = [localPhone, `+${SUPPORT_PHONE}`, SUPPORT_PHONE];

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

  // Push Subscriptions
  async savePushSubscription(subscription: InsertPushSubscription): Promise<PushSubscription> {
    return this.insertOne(pushSubscriptions, subscription);
  }

  async getPushSubscriptions(userId: string): Promise<PushSubscription[]> {
    return await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  }

  async deletePushSubscription(userId: string, endpoint: string): Promise<boolean> {
    return this.deleteWhere(pushSubscriptions, and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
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
      await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
      await tx.delete(nativePushTokens).where(eq(nativePushTokens.userId, userId));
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
    return this.deleteWhere(nativePushTokens, and(eq(nativePushTokens.userId, userId), eq(nativePushTokens.token, token)));
  }

  // Para limpiar tokens que FCM reporta como invalidos.
  async deleteNativePushTokenByValue(token: string): Promise<boolean> {
    return this.deleteWhere(nativePushTokens, eq(nativePushTokens.token, token));
  }

  // Activity Logs
  async createActivityLog(log: InsertActivityLog): Promise<ActivityLog> {
    return this.insertOne(activityLogs, log);
  }
}

export const storage = new DatabaseStorage();
