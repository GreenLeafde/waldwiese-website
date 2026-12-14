/**
 * Persoenliche Zugaenge fuers Backend. Passwoerter liegen nur als
 * scrypt-Hash (mit eigenem Salz) in der Datenbank.
 *
 * NUR server-seitig importieren.
 */

import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { getDb } from "./db";
import { ensureCrmSchema } from "./crm";
import { ROLLEN, type Rolle } from "./crm-typen";

export type CrmUser = {
  id: string;
  name: string;
  email: string;
  rolle: Rolle;
  aktiv: boolean;
};

type Zeile = Record<string, unknown>;

function zuUser(r: Zeile): CrmUser {
  const rolle = String(r.rolle) as Rolle;
  return {
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    rolle: rolle in ROLLEN ? rolle : "kueche",
    aktiv: Number(r.aktiv) === 1,
  };
}

function hash(passwort: string): string {
  const salz = randomBytes(16);
  const key = scryptSync(passwort, salz, 64);
  return `scrypt$${salz.toString("base64url")}$${key.toString("base64url")}`;
}

function pruefe(passwort: string, gespeichert: string): boolean {
  const [art, salz, key] = gespeichert.split("$");
  if (art !== "scrypt" || !salz || !key) return false;
  const soll = Buffer.from(key, "base64url");
  const ist = scryptSync(passwort, Buffer.from(salz, "base64url"), soll.length);
  return ist.length === soll.length && timingSafeEqual(ist, soll);
}

export async function listUsers(): Promise<CrmUser[]> {
  await ensureCrmSchema();
  const r = await getDb().execute(
    "SELECT * FROM crm_users ORDER BY aktiv DESC, lower(name)",
  );
  return (r.rows as unknown as Zeile[]).map(zuUser);
}

export async function getUser(id: string): Promise<CrmUser | null> {
  await ensureCrmSchema();
  const r = await getDb().execute({
    sql: "SELECT * FROM crm_users WHERE id=?",
    args: [id],
  });
  const row = (r.rows as unknown as Zeile[])[0];
  return row ? zuUser(row) : null;
}

/** Prueft E-Mail + Passwort. Gibt den Zugang nur zurueck, wenn er aktiv ist. */
export async function loginUser(
  email: string,
  passwort: string,
): Promise<CrmUser | null> {
  await ensureCrmSchema();
  const r = await getDb().execute({
    sql: "SELECT * FROM crm_users WHERE lower(email)=? AND aktiv=1",
    args: [email.trim().toLowerCase()],
  });
  const row = (r.rows as unknown as Zeile[])[0];
  if (!row) {
    // Gleiche Rechenzeit wie bei einem Treffer, damit man Adressen nicht erraet.
    scryptSync(passwort, "kein-treffer-salz", 64);
    return null;
  }
  return pruefe(passwort, String(row.pw_hash)) ? zuUser(row) : null;
}

export async function createUser(e: {
  name: string;
  email: string;
  rolle: Rolle;
  passwort: string;
}): Promise<string | null> {
  await ensureCrmSchema();
  const email = e.email.trim().toLowerCase();
  const da = await getDb().execute({
    sql: "SELECT 1 FROM crm_users WHERE lower(email)=?",
    args: [email],
  });
  if (da.rows.length) return "Für diese E-Mail gibt es schon einen Zugang.";
  await getDb().execute({
    sql: "INSERT INTO crm_users (id,name,email,rolle,pw_hash,aktiv,created_at) VALUES (?,?,?,?,?,1,?)",
    args: [randomUUID(), e.name.trim(), email, e.rolle, hash(e.passwort), Date.now()],
  });
  return null;
}

export async function setUserAktiv(id: string, aktiv: boolean) {
  await ensureCrmSchema();
  await getDb().execute({
    sql: "UPDATE crm_users SET aktiv=? WHERE id=?",
    args: [aktiv ? 1 : 0, id],
  });
}

export async function setUserRolle(id: string, rolle: Rolle) {
  await ensureCrmSchema();
  await getDb().execute({
    sql: "UPDATE crm_users SET rolle=? WHERE id=?",
    args: [rolle, id],
  });
}

export async function setUserPasswort(id: string, passwort: string) {
  await ensureCrmSchema();
  await getDb().execute({
    sql: "UPDATE crm_users SET pw_hash=? WHERE id=?",
    args: [hash(passwort), id],
  });
}
