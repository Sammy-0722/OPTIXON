// Compact sizing for the setup wizard (src/components/setup/stepStyles.ts)
const card = "w-full rounded-xl border border-[#1e2a45] bg-[#0d1528] shadow-lg shadow-black/30";
export const panel = `${card} p-5`;
export const panelSm = `${card} p-4`;
export const cardTitle = "mb-3 text-base font-semibold text-white";

export const labelCls = "mb-1.5 block text-xs font-medium text-slate-300";
export const mutedCls = "text-xs text-slate-500";
export const bodyCls = "text-sm text-slate-300";

const control =
  "w-full rounded-lg border border-[#1e2a45] bg-[#0a1020] text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#2563eb] disabled:opacity-60";
export const controlCls = `${control} h-9 px-3`;
export const fileCls = `${control} px-3 py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-[#2563eb]/15 file:px-3 file:py-1 file:text-xs file:text-blue-300`;

export const checkRow =
  "flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#1e2a45] bg-[#0a1020] px-3 py-2 text-sm text-slate-200";
export const checkBox = "h-4 w-4 shrink-0 accent-[#2563eb]";

const btn =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
export const primaryBtn = `${btn} h-9 bg-[#2563eb] px-4 text-sm text-white hover:bg-blue-500`;
export const ghostBtn = `${btn} h-9 border border-[#1e2a45] px-3.5 text-sm text-slate-200 hover:border-slate-500`;
export const smallBtn = `${btn} border border-[#1e2a45] px-3 py-1.5 text-xs text-slate-200 hover:border-slate-500`;

export const chip = "rounded-md border border-[#1e2a45] bg-[#0a1020] px-2 py-0.5 text-xs text-slate-300";
const badge = "rounded-full border px-2.5 py-0.5 text-xs font-medium";
export const badgeOk = `${badge} border-emerald-500/30 bg-emerald-500/10 text-emerald-400`;
export const badgeWarn = `${badge} border-amber-500/30 bg-amber-500/10 text-amber-400`;
export const footerBar = "flex justify-end border-t border-[#1e2a45] pt-4";