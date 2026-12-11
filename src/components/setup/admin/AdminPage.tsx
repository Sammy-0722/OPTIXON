import type { ReactNode } from "react";

/** Page frame for the admin pages: same background, spacing and heading size as the dashboard. */
export default function AdminPage({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#0b1425] p-6 lg:p-8">
      <div className="mb-8">
        <h1 className="text-[40px] font-bold text-white">{title}</h1>
        <p className="mt-1 text-[19px] text-slate-400">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}