import { requireAdmin } from "@/lib/admin-auth";
import { Chat } from "@/components/admin/crm/assistent";

export const metadata = { title: "Assistent" };

export default async function AssistentSeite() {
  await requireAdmin();
  return (
    <div className="-my-5 h-[calc(100dvh-2.75rem)] lg:-my-6">
      <Chat vollbild />
    </div>
  );
}
