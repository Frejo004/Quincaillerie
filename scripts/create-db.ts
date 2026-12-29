import "dotenv/config";
import pg from "pg";

// Crée la base nommée dans DATABASE_URL si elle n'existe pas encore.
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL est absent. Copiez .env.example vers .env et complétez-le.");

const url = new URL(connectionString);
const name = decodeURIComponent(url.pathname.slice(1));
if (!name) throw new Error("DATABASE_URL doit contenir le nom de la base.");
url.pathname = "/postgres";

const client = new pg.Client({ connectionString: url.toString() });
try {
  await client.connect();
  const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
  if (rowCount) {
    console.log(`La base « ${name} » existe déjà.`);
  } else {
    await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    console.log(`Base « ${name} » créée.`);
  }
} catch (error) {
  console.error("Création de la base impossible :", (error as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}
