// app/layout.tsx  — ROOT layout: no topbar, no shell. Shared by every route.
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OPTIXON Video Analytics",
  description: "Know what your cameras see, without watching them.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-[#0a1020]">
      <body className="min-h-screen bg-[#0a1020] text-slate-200 antialiased">{children}</body>
    </html>
  );
}