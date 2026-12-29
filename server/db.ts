import { eq, getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { users, type User } from "../drizzle/schema";
import { ENV } from "./_core/env";

/** Compte tel qu'il peut circuler dans l'application : jamais l'empreinte du mot de passe. */
export type PublicUser = Omit<User, "passwordHash">;

const { passwordHash: _passwordHash, ...publicColumns } = getTableColumns(users);

function createDb(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 10 });
  // Sans écouteur, une connexion inactive coupée par PostgreSQL arrêterait le serveur.
  pool.on("error", error => console.error("[Database] Connexion inactive perdue :", error.message));
  return drizzle(pool);
}

let _db: ReturnType<typeof createDb> | null = null;

// Créée à la première utilisation pour que les outils et tests fonctionnent sans base.
export async function getDb() {
  if (!_db && ENV.databaseUrl) _db = createDb(ENV.databaseUrl);
  return _db;
}

export async function closeDb() {
  await _db?.$client.end();
  _db = null;
}

async function dbOrThrow() {
  const db = await getDb();
  if (!db) throw new Error("La base de données n’est pas disponible.");
  return db;
}

export async function getUserById(id: number): Promise<PublicUser | null> {
  const db = await dbOrThrow();
  const rows = await db.select(publicColumns).from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ?? null;
}

/** Réservé à la connexion : contient l'empreinte du mot de passe. */
export async function getUserByEmail(email: string): Promise<User | null> {
  const db = await dbOrThrow();
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return rows[0] ?? null;
}

/** Renvoie null si l'adresse e-mail est déjà utilisée. */
export async function createUser(values: { name: string; email: string; passwordHash: string }): Promise<PublicUser | null> {
  const db = await dbOrThrow();
  const rows = await db.insert(users).values(values).onConflictDoNothing({ target: users.email }).returning(publicColumns);
  return rows[0] ?? null;
}

export async function touchLastSignedIn(id: number) {
  const db = await dbOrThrow();
  await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, id));
}
