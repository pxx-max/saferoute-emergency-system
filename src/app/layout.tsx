import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SafeRoute — Emergency Response & Incident Management System",
  description:
    "Tactical Emergency Command Center for real-time incident registration, response team dispatch, NumPy/Matplotlib analytics, and operational reporting.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-cmd-bg text-slate-100 antialiased tactical-grid">{children}</body>
    </html>
  );
}
