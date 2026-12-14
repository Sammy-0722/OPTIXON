import { Suspense } from "react";
import type { ReactNode } from "react";
import { SetupProvider } from "@/components/setup/SetupProvider";
import SetupShell from "@/components/setup/SetupShell";

/** Same dark surface as the shell, so the wizard never flashes white while the route resolves. */
function SetupLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-[#070c1a] text-slate-400"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="h-5 w-5 animate-spin rounded-full border-2 border-[#1e2a45] border-t-[#2563eb] motion-reduce:animate-none"
        />
        <span className="text-sm">Loading setup…</span>
      </div>
    </div>
  );
}

export default function SetupLayout({ children }: { children: ReactNode }) {
  return (
    <SetupProvider>
      {/* SetupShell calls usePathname(), which needs a Suspense boundary. The provider stays outside it,
          so its GET /api/setup state is kept while the shell suspends. */}
      <Suspense fallback={<SetupLoading />}>
        <SetupShell>{children}</SetupShell>
      </Suspense>
    </SetupProvider>
  );
}