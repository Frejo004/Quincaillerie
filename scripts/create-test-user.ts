import "dotenv/config";
import { MIN_PASSWORD_LENGTH } from "@shared/const";
import { hashPassword, verifyPassword } from "../server/_core/auth";
import { closeDb, createUser, getUserByEmail } from "../server/db";
import { createShop, getMembership } from "../server/quincaillerie";

// Crée le compte de test décrit dans .env, avec sa propre boutique. Peut être relancé sans risque.
async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Le compte de test est réservé au développement.");
  const email = (process.env.TEST_USER_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.TEST_USER_PASSWORD ?? "";
  if (!email.includes("@") || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Renseignez dans .env TEST_USER_EMAIL et TEST_USER_PASSWORD (${MIN_PASSWORD_LENGTH} caractères minimum).`);
  }

  let user = await getUserByEmail(email);
  if (user && !(await verifyPassword(password, user.passwordHash))) {
    throw new Error(`Le compte ${email} existe déjà avec un autre mot de passe. Rien n'a été modifié.`);
  }
  if (user) {
    console.log(`Le compte ${email} existe déjà.`);
  } else {
    await createUser({ name: "Compte test", email, passwordHash: await hashPassword(password) });
    user = await getUserByEmail(email);
    if (!user) throw new Error("Le compte n'a pas été créé.");
    console.log(`Compte ${email} créé.`);
  }
  if (!(await getMembership(user.id))) {
    await createShop(user.id, "Boutique test");
    console.log("Boutique « Boutique test » créée.");
  }
}

try {
  await main();
} catch (error) {
  const { message, cause } = error as Error & { cause?: { message?: string } };
  console.error("Création du compte de test impossible :", cause?.message ?? message);
  process.exitCode = 1;
} finally {
  await closeDb();
}
