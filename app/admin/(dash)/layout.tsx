import { Inter } from "next/font/google";
import { requireViewer } from "@/lib/admin-auth";
import { AdminShell } from "@/components/admin/admin-shell";

const inter = Inter({ subsets: ["latin"], variable: "--font-crm", display: "swap" });

export const metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default async function DashLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sess = await requireViewer();
  return (
    <div className={`${inter.variable} crm`}>
      <AdminShell name={sess.name} rolle={sess.rolle}>
        {children}
      </AdminShell>
    </div>
  );
}
