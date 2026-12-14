/**
 * Admin-Login: persoenliche Zugaenge (E-Mail + eigenes Passwort, siehe
 * crm-users.ts) und als Rueckfall das gemeinsame Team-Passwort.
 * Nach erfolgreichem Login wird ein HMAC-signiertes Session-Cookie gesetzt —
 * kein Klartext-Passwort im Cookie.
 *
 * Env:
 *   ADMIN_PASSWORD        — das gemeinsame Passwort
 *   ADMIN_SESSION_SECRET  — langer Zufallswert zum Signieren der Session
 *
 * NUR server-seitig importieren (node:crypto + next/headers).
 */

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getUser } from "./crm-users";
import type { Rolle } from "./crm-typen";

export const ADMIN_COOKIE = "ww_admin";
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 Tage

function secret(): string {
  // .trim(): robust gegen ein versehentlich angehängtes Zeilenende beim Setzen
  // der Env-Variable (z. B. via CLI-Pipe).
  return (process.env.ADMIN_SESSION_SECRET ?? "").trim();
}

/** true, wenn das Session-Secret konfiguriert ist (ohne geht kein Login). */
export function adminConfigured(): boolean {
  return Boolean(secret());
}

/** Zeitkonstanter Passwortvergleich (über SHA-256, damit Längen nicht leaken). */
export function verifyPassword(input: string): boolean {
  const pw = (process.env.ADMIN_PASSWORD ?? "").trim();
  const given = input.trim();
  if (!pw || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(pw).digest();
  return timingSafeEqual(a, b);
}

export type Session = {
  /** null = gemeinsames Team-Passwort (kein persoenlicher Zugang). */
  uid: string | null;
  name: string;
  rolle: Rolle;
};

type Payload = { iat: number; uid?: string };

export function createSessionToken(uid?: string): string {
  const payload: Payload = { iat: Date.now() };
  if (uid) payload.uid = uid;
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function readToken(token: string | undefined): Payload | null {
  if (!token || !secret()) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as Payload;
    if (typeof p.iat !== "number") return null;
    if (Date.now() - p.iat > ADMIN_COOKIE_MAX_AGE * 1000) return null;
    return p;
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string | undefined): boolean {
  return readToken(token) !== null;
}

/**
 * Die aktuelle Sitzung. Persoenliche Zugaenge werden bei jedem Aufruf gegen
 * die Datenbank geprueft: Wer deaktiviert wurde, ist sofort draussen, und eine
 * geaenderte Rolle gilt ohne neues Anmelden.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const store = await cookies();
  const p = readToken(store.get(ADMIN_COOKIE)?.value);
  if (!p) return null;
  if (!p.uid) return { uid: null, name: "Team", rolle: "inhaber" };
  const user = await getUser(p.uid).catch(() => null);
  if (!user || !user.aktiv) return null;
  return { uid: user.id, name: user.name, rolle: user.rolle };
});

export async function isAuthed(): Promise<boolean> {
  return (await getSession()) !== null;
}

/** Jede angemeldete Person, auch die Kueche (nur lesen). */
export async function requireViewer(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  return s;
}

/**
 * Voller Zugriff (Inhaber oder Team). In geschuetzten Server-Komponenten und
 * in JEDER schreibenden Action aufrufen. Die Kueche landet bei den Feiern.
 */
export async function requireAdmin(): Promise<Session> {
  const s = await requireViewer();
  if (s.rolle === "kueche") redirect("/admin/events");
  return s;
}

/** Nur Inhaber: Zugaenge verwalten. */
export async function requireInhaber(): Promise<Session> {
  const s = await requireAdmin();
  if (s.rolle !== "inhaber") redirect("/admin");
  return s;
}
