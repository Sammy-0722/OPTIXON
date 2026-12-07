import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import Logo from "@/components/landing/Logo";
import AuthForm from "./AuthForm";
import BrandPanel from "./BrandPanel";
import type { AuthMode } from "@/lib/auth";

export default function AuthShell({ mode }: { mode: AuthMode }) {
  return (
    <div className="grid min-h-screen bg-[#0a1020] text-slate-200 antialiased lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 transition hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Back to Home
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center py-12">
          <AuthForm mode={mode} />
        </div>
      </div>
      <BrandPanel />
    </div>
  );
}