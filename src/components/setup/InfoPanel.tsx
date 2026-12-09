import { ReactNode } from "react";

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-[#0c1424] px-2 py-0.5 font-mono text-lg text-slate-100">
      {children}
    </code>
  );
}

export default function InfoPanel({ title, items }: { title: string; items: ReactNode[] }) {
  return (
    <aside className="rounded-xl border border-[#1e2a45] bg-[#0b1324]/90 p-6 lg:p-8">
      <h3 className="mb-6 text-base font-semibold uppercase tracking-[0.16em] text-blue-400">{title}</h3>
      <ul className="space-y-5 text-lg leading-relaxed text-slate-200">
        {items.map((item, i) => (
          <li key={i} className="flex gap-4">
            <span aria-hidden="true" className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563eb]" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}