export const ENV = {
  get databaseUrl() { return process.env.DATABASE_URL ?? ""; },
  get sessionSecret() { return process.env.SESSION_SECRET ?? ""; },
};

/** Arrête le démarrage avec un message clair si la configuration est incomplète. */
export function assertEnv() {
  if (!ENV.databaseUrl) throw new Error("DATABASE_URL est absent. Copiez .env.example vers .env et complétez-le.");
  if (ENV.sessionSecret.length < 32) throw new Error("SESSION_SECRET doit contenir au moins 32 caractères (voir .env.example).");
}
