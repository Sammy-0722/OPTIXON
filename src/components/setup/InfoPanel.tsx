import { ReactNode } from "react";

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-[#0c1424] px-1.5 py-0.5 font-mono text-[11px] text-slate-100">
      {children}
    </code>
  );
}

export default function InfoPanel({ title, items }: { title: string; items: ReactNode[] }) {
  return (
    <aside className="rounded-xl border border-[#1e2a45] bg-[#0b1324]/90 p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-400">{title}</h3>
      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span aria-hidden="true" className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#2563eb]" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}