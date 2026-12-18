"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { faelligeSenden, reservierungenUebernehmen, setAktiv, ueberspringen, wiederPlanen } from "@/lib/bewertung";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function bewertungSchalten(f: FormData): Promise<void> {
  await requireAdmin();
  await setAktiv(s(f, "an") === "1");
  if (s(f, "an") === "1") await reservierungenUebernehmen();
  revalidatePath("/admin/bewertungen");
}

export async function bewertungUeberspringen(f: FormData): Promise<void> {
  await requireAdmin();
  const id = s(f, "id");
  if (id) await ueberspringen(id);
  revalidatePath("/admin/bewertungen");
}

export async function bewertungWiederPlanen(f: FormData): Promise<void> {
  await requireAdmin();
  const id = s(f, "id");
  if (id) await wiederPlanen(id);
  revalidatePath("/admin/bewertungen");
}

/** Jetzt abgleichen und fällige senden (sonst macht das der Cron stündlich). */
export async function bewertungJetzt(): Promise<void> {
  await requireAdmin();
  await reservierungenUebernehmen();
  await faelligeSenden();
  revalidatePath("/admin/bewertungen");
}
