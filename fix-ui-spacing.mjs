#!/usr/bin/env node
/**
 * fix-ui-spacing.mjs
 *
 * Usage (run from the project root, next to package.json):
 *   node fix-ui-spacing.mjs --dry-run   # show what would change, write nothing
 *   node fix-ui-spacing.mjs             # apply (originals backed up first)
 *   node fix-ui-spacing.mjs --undo      # restore the originals from backup
 *
 * Optional explicit paths (otherwise files are found by content signature):
 *   --face=src/app/facerecognition/page.tsx
 *   --phone=src/components/ModelWorkspace.tsx
 *   --traffic=src/app/Traffic-Management/page.tsx
 *
 * Safety:
 *  - Only exact, context-anchored strings are replaced (never a bare "p-3").
 *  - Every rule declares how many matches it expects. If the count differs,
 *    the rule is SKIPPED and reported, so nothing is changed blindly.
 *  - All matches are found on the ORIGINAL text and applied in one pass,
 *    so one rule's output can never be re-matched by another rule.
 *  - Sidebar.tsx and globals.css are hard-blocked.
 *  - The first backup of a file is never overwritten by a re-run.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, ".ui-fix-backup");
const MANIFEST = path.join(BACKUP_DIR, "manifest.json");
const PROTECTED = new Set(["Sidebar.tsx", "globals.css"]);
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];

/* ------------------------------------------------------------------ */
/* Rules: [label, find, replace, expect]  (expect: number | "any")     */
/* ------------------------------------------------------------------ */

const FACE = [
  ["input studio card padding", '<div className={`${glass} flex flex-col p-3`}>', '<div className={`${glass} flex flex-col p-5`}>', 1],
  ["settings card padding", '<div className={`${glass} relative p-3`}>', '<div className={`${glass} relative p-5`}>', 1],
  ["results cards padding", '<div className={`${glass} p-3`}>', '<div className={`${glass} p-5`}>', 2],
  ["main grid gap", '<div className="relative grid grid-cols-1 gap-3 lg:grid-cols-12">', '<div className="relative grid grid-cols-1 gap-5 lg:grid-cols-12">', 1],
  ["right column spacing", '<section className="space-y-3 lg:col-span-7">', '<section className="space-y-5 lg:col-span-7">', 1],
  ["input studio title", '<h2 className="text-base font-semibold text-white">Input studio</h2>', '<h2 className="text-xl font-semibold text-white">Input studio</h2>', 1],
  ["input studio subtitle", '<p className="mt-0.5 text-sm text-slate-400">Choose a source', '<p className="mt-1 text-base text-slate-400">Choose a source', 1],
  ["mode tab bar", 'className="flex gap-1 rounded-xl border border-[#1e2a47] bg-[#0a1020] p-1"', 'className="flex gap-1.5 rounded-xl border border-[#1e2a47] bg-[#0a1020] p-1.5"', 1],
  ["panel stacks", '<div className="space-y-3">', '<div className="space-y-4">', 3],
  ["camera info card", '${innerCard} flex items-center justify-between gap-3 p-3.5`', '${innerCard} flex items-center justify-between gap-3 p-4`', 1],
  ["file card", '${innerCard} flex items-center gap-3 p-3.5 transition', '${innerCard} flex items-center gap-3 p-4 transition', 1],
  ["dropzone", 'relative flex min-h-[180px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed p-3 text-center transition', 'relative flex min-h-[240px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed p-6 text-center transition', 1],
  ["camera name", '<p className="text-sm font-medium text-white">', '<p className="text-base font-medium text-white">', 1],
  ["camera hint", '<p className="text-xs text-slate-500">', '<p className="text-sm text-slate-500">', 1],
  ["camera viewport padding", '<div className="bg-[#0b1425] p-3">', '<div className="bg-[#0b1425] p-4">', 1],
  ["viewport header", 'className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2a47] px-4 py-2"', 'className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2a47] px-5 py-3"', 1],
  ["viewport title", '<h2 className="text-sm font-semibold text-white">{viewportTitle}</h2>', '<h2 className="text-base font-semibold text-white">{viewportTitle}</h2>', 1],
  ["viewport footer", 'border-t border-[#1e2a47] px-4 py-2.5 text-xs text-slate-500"', 'border-t border-[#1e2a47] px-5 py-3 text-sm text-slate-500"', 1],
  ["result headers", 'className="mb-2.5 flex flex-wrap items-center justify-between gap-2"', 'className="mb-4 flex flex-wrap items-center justify-between gap-2"', 2],
  ["stat grid", '<div className="mb-2.5 grid grid-cols-2 gap-3 xl:grid-cols-4">', '<div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">', 1],
  ["result lists", '<ul className="space-y-2">', '<ul className="space-y-3">', 2],
  ["result rows", '${innerCard} p-3 transition hover:border-blue-500/40', '${innerCard} p-4 transition hover:border-blue-500/40', 2],
  ["best snapshot card", '<div className={`${innerCard} mb-2.5 p-3`}>', '<div className={`${innerCard} mb-4 p-4`}>', 1],
  ["employee id text", '<p className="text-[11px] text-slate-500">', '<p className="text-xs text-slate-500">', 1],
  ["box info text", 'gap-y-1 text-[11px] text-slate-500"', 'gap-y-1 text-xs text-slate-500"', 1],
  ["seen times text", 'justify-between gap-3 text-[11px] text-slate-500 sm:justify-end sm:gap-3"', 'justify-between gap-3 text-xs text-slate-500 sm:justify-end sm:gap-3"', 1],
  ["metric grids", '<div className="mt-3 grid gap-3 sm:grid-cols-2">', '<div className="mt-4 grid gap-4 sm:grid-cols-2">', 2],
  ["analysis title", '<h2 className="text-lg font-semibold text-white">Analysis results</h2>', '<h2 className="text-xl font-semibold text-white">Analysis results</h2>', 1],
  ["video title", '<h2 className="text-lg font-semibold text-white">Video analysis results</h2>', '<h2 className="text-xl font-semibold text-white">Video analysis results</h2>', 1],
];

// ModelWorkspace was not attached, so these are the same exact strings as the
// Face Recognition studio (the two screens share the same layout). Rules that
// don't exist in that file are simply reported as "not found".
const PHONE = [
  ["input studio card", '<div className={`${glass} flex flex-col p-3`}>', '<div className={`${glass} flex flex-col p-5`}>', "any"],
  ["glass cards", '<div className={`${glass} p-3`}>', '<div className={`${glass} p-5`}>', "any"],
  ["input studio title", '<h2 className="text-base font-semibold text-white">Input studio</h2>', '<h2 className="text-xl font-semibold text-white">Input studio</h2>', "any"],
  ["input studio subtitle", '<p className="mt-0.5 text-sm text-slate-400">Choose a source', '<p className="mt-1 text-base text-slate-400">Choose a source', "any"],
  ["mode tab bar", 'className="flex gap-1 rounded-xl border border-[#1e2a47] bg-[#0a1020] p-1"', 'className="flex gap-1.5 rounded-xl border border-[#1e2a47] bg-[#0a1020] p-1.5"', "any"],
  ["panel stacks", '<div className="space-y-3">', '<div className="space-y-4">', "any"],
  ["camera name", '<p className="text-sm font-medium text-white">', '<p className="text-base font-medium text-white">', "any"],
  ["camera hint", '<p className="text-xs text-slate-500">', '<p className="text-sm text-slate-500">', "any"],
  ["viewport padding", '<div className="bg-[#0b1425] p-3">', '<div className="bg-[#0b1425] p-4">', "any"],
  ["viewport header", 'className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2a47] px-4 py-2"', 'className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2a47] px-5 py-3"', "any"],
  ["viewport footer", 'border-t border-[#1e2a47] px-4 py-2.5 text-xs text-slate-500"', 'border-t border-[#1e2a47] px-5 py-3 text-sm text-slate-500"', "any"],
  ["result lists", '<ul className="space-y-2">', '<ul className="space-y-3">', "any"],
  ["result rows", '${innerCard} p-3 transition hover:border-blue-500/40', '${innerCard} p-4 transition hover:border-blue-500/40', "any"],
];

const TRAFFIC = [
  ["section cards padding", '<section className={`${card} p-3`}>', '<section className={`${card} p-5`}>', 4],
  ["settings panel", '`${card} space-y-3 p-3 xl:sticky xl:top-4`', '`${card} space-y-5 p-5 xl:sticky xl:top-4`', 1],
  ["stat card", '<div className={`${card} px-4 py-2`}>', '<div className={`${card} px-5 py-4`}>', 1],
  ["stat value", 'mt-1 block text-2xl font-semibold text-white', 'mt-1 block text-3xl font-semibold text-white', 1],
  ["stat label", '<span className="block text-sm text-slate-400">{label}</span>', '<span className="block text-base text-slate-400">{label}</span>', 1],
  ["page grid", 'className="mt-3 grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_380px]"', 'className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]"', 1],
  ["main column", 'className="min-w-0 space-y-3"', 'className="min-w-0 space-y-5"', 1],
  ["stats grid", 'className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5"', 'className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-5"', 1],
  ["log/objects grid", 'className="grid gap-3 2xl:grid-cols-2"', 'className="grid gap-5 2xl:grid-cols-2"', 1],
  ["log/objects headers", 'className="mb-2 flex items-baseline justify-between"', 'className="mb-4 flex items-baseline justify-between"', 2],
  ["camera stream title", 'className="mb-2 text-base font-semibold text-white"', 'className="mb-4 text-lg font-semibold text-white"', 1],
  ["section titles", 'className="text-base font-semibold text-white"', 'className="text-lg font-semibold text-white"', 5],
  ["source row gap", '<div className="flex flex-col gap-3 md:flex-row">', '<div className="flex flex-col gap-4 md:flex-row">', 1],
  ["status bar", 'border-t border-[#1e2a47] px-4 py-2.5 text-sm text-slate-300"', 'border-t border-[#1e2a47] px-5 py-3 text-base text-slate-300"', 1],
  ["table header", 'bg-[#0f172b] px-4 py-2 text-sm font-medium text-slate-400"', 'bg-[#0f172b] px-5 py-3 text-sm font-medium text-slate-400"', 1],
  ["table rows", 'border-b border-[#1e2a47] px-4 py-2 text-sm transition-colors last:border-b-0', 'border-b border-[#1e2a47] px-5 py-3 text-sm transition-colors last:border-b-0', 1],
  ["objects empty", 'className="p-3 text-center text-sm text-slate-500"', 'className="p-6 text-center text-sm text-slate-500"', 1],
  ["violations empty", 'className="m-auto py-3 text-center text-sm text-slate-500"', 'className="m-auto py-6 text-center text-sm text-slate-500"', 1],
  ["violation card", 'bg-[#0b1425] p-3 transition-colors hover:border-blue-500/40"', 'bg-[#0b1425] p-4 transition-colors hover:border-blue-500/40"', 1],
  ["violation thumbnail", 'h-16 w-24 shrink-0 rounded-md', 'h-20 w-28 shrink-0 rounded-md', 2],
  ["violation detail", 'mt-1.5 truncate text-sm font-semibold text-slate-100', 'mt-1.5 truncate text-base font-semibold text-slate-100', 1],
  ["violation meta", 'className="truncate text-xs text-slate-500"', 'className="truncate text-sm text-slate-500"', 1],
  ["panel section", '<section className="space-y-2">', '<section className="space-y-3">', 1],
  ["panel heading", '<h3 className="text-sm font-medium text-slate-300">', '<h3 className="text-base font-medium text-slate-300">', 1],
  ["panel hint", 'mt-1 text-xs text-slate-500">{hint}', 'mt-1 text-sm text-slate-500">{hint}', 1],
  ["mode button", 'items-start gap-3 rounded-lg border px-4 py-2 text-left transition-colors', 'items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors', 1],
  ["mode title", 'block text-sm font-medium text-slate-100', 'block text-base font-medium text-slate-100', 1],
  ["mode hint", '<span className="block text-xs text-slate-400">', '<span className="block text-sm text-slate-400">', 1],
  ["toggle row", 'rounded-lg border px-4 py-2.5 text-left transition-colors', 'rounded-lg border px-4 py-3 text-left transition-colors', 1],
  ["toggle label", '<span className="text-sm text-slate-100">{label}</span>', '<span className="text-base text-slate-100">{label}</span>', 1],
  ["field height", 'const field = `h-10 w-full', 'const field = `h-11 w-full', 1],
  ["tab bar", 'className="mt-3 flex w-full max-w-2xl gap-1 rounded-xl border border-[#1e2a47] bg-[#0b1425] p-1"', 'className="mt-5 flex w-full max-w-2xl gap-1.5 rounded-xl border border-[#1e2a47] bg-[#0b1425] p-1.5"', 1],
  ["recordings grid", 'grid items-start gap-3 xl:grid-cols-[400px_minmax(0,1fr)]', 'grid items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]', 1],
  ["recordings list", 'max-h-[640px] space-y-2 overflow-y-auto pr-1', 'max-h-[640px] space-y-3 overflow-y-auto pr-1', 1],
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", ".git", ".ui-fix-backup"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".tsx")) out.push(p);
  }
  return out;
}

function findFile(files, test) {
  const hits = files.filter((f) => !PROTECTED.has(path.basename(f)) && test(fs.readFileSync(f, "utf8")));
  return hits.length === 1 ? hits[0] : hits.length > 1 ? hits : null;
}

function readManifest() {
  return fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : {};
}

function applyRules(label, file, rules, dry) {
  if (PROTECTED.has(path.basename(file))) throw new Error(`Refusing to touch protected file: ${file}`);
  const original = fs.readFileSync(file, "utf8");
  const edits = [];
  const report = [];

  for (const [name, find, replace, expect] of rules) {
    const hits = [];
    let i = original.indexOf(find);
    while (i !== -1) {
      hits.push(i);
      i = original.indexOf(find, i + find.length);
    }
    const ok = expect === "any" ? hits.length > 0 : hits.length === expect;
    if (!ok) {
      report.push(`  skip  ${name} (expected ${expect}, found ${hits.length})`);
      continue;
    }
    for (const h of hits) edits.push({ start: h, end: h + find.length, replace, name });
    report.push(`  ok    ${name} x${hits.length}`);
  }

  edits.sort((a, b) => a.start - b.start);
  for (let k = 1; k < edits.length; k++) {
    if (edits[k].start < edits[k - 1].end) {
      throw new Error(`Overlapping rules "${edits[k - 1].name}" and "${edits[k].name}" in ${label}. Nothing was written.`);
    }
  }

  let out = original;
  for (const e of [...edits].reverse()) out = out.slice(0, e.start) + e.replace + out.slice(e.end);

  console.log(`\n${label}  (${rel(file)})`);
  report.forEach((r) => console.log(r));

  if (out === original) return console.log("  no changes");
  if (dry) return console.log(`  [dry run] ${edits.length} edit(s) would be applied`);

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const manifest = readManifest();
  const key = rel(file);
  if (!manifest[key]) {
    const backupName = key.replace(/[\\/]/g, "__") + ".bak";
    fs.writeFileSync(path.join(BACKUP_DIR, backupName), original);
    manifest[key] = backupName;
    fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  }
  fs.writeFileSync(file, out);
  console.log(`  wrote ${edits.length} edit(s)`);
}

function undo() {
  const manifest = readManifest();
  const keys = Object.keys(manifest);
  if (!keys.length) return console.log("Nothing to undo: no backup found.");
  for (const key of keys) {
    const target = path.join(ROOT, key);
    fs.copyFileSync(path.join(BACKUP_DIR, manifest[key]), target);
    console.log(`restored ${key}`);
  }
  fs.rmSync(BACKUP_DIR, { recursive: true, force: true });
  console.log("Backup removed. Done.");
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

if (flag("--undo")) {
  undo();
  process.exit(0);
}

const dry = flag("--dry-run");
const all = walk(path.join(ROOT, "src")).concat(walk(path.join(ROOT, "app")));

const targets = [
  ["Face Recognition", "face", FACE, (s) => s.includes("Recognition Settings") && s.includes("Input studio")],
  ["Phone Detection (ModelWorkspace)", "phone", PHONE, (s) => s.includes("Input studio") && s.includes("Snapshots") && !s.includes("Recognition Settings")],
  ["Traffic Management", "traffic", TRAFFIC, (s) => s.includes("TrafficFrame") && s.includes("Violations log")],
];

for (const [label, key, rules, test] of targets) {
  let file = opt(key) ? path.resolve(ROOT, opt(key)) : findFile(all, test);
  if (!file) {
    console.log(`\n${label}: file not found. Pass --${key}=path/to/file.tsx`);
    continue;
  }
  if (Array.isArray(file)) {
    console.log(`\n${label}: several candidates, pass --${key}=path:\n  ${file.map(rel).join("\n  ")}`);
    continue;
  }
  applyRules(label, file, rules, dry);
}

console.log(dry ? "\nDry run finished. Nothing was written." : "\nDone. Undo any time with: node fix-ui-spacing.mjs --undo");