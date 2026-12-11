// app/(app)/layout.tsx — dashboard shell. Only routes inside the (app) group get this.
// Adjust the import paths if your Sidebar/Topbar live somewhere else.
import Sidebar from "@/components/layout/sidebar";
import Topbar from "@/components/layout/topbar";
import SetupGate from "@/components/setup/SetupGate";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SetupGate>
      <div className="flex min-h-screen bg-[#0b1425] text-slate-200">
        <Sidebar />
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(37,99,235,0.14),transparent)]" />
          <Topbar />
          <main className="relative flex-1">{children}</main>
        </div>
      </div>
    </SetupGate>
  );
}