// Run from the frontend root: node scale-ui-2.mjs   (safe to run again)
import fs from "node:fs";
import path from "node:path";

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const swap = (s, pairs) => pairs.reduce((out, [a, b]) => out.replace(a, b), s);
const cls = (name) => new RegExp(`(?<![\\w-])${name.replace(/[.[\]()]/g, "\\$&")}(?![\\w.\\[-])`, "g");
const map = (s, list) => swap(s, list.map(([a, b]) => [cls(a), b]));

const size = (n) => n >= 36 ? "text-2xl" : n >= 26 ? "text-xl" : n >= 20 ? "text-lg" : n >= 15 ? "text-sm" : "text-xs";
const PX = /text-\[(\d+)px\]/g;

function common(s) {
  // headings and table headers first, then every other pixel size
  s = s.replace(/<(h1|h2|h3|th)\b[^>]*?>/g, (tag, t) => {
    const to = { h1: "text-2xl", h2: "text-lg", h3: "text-base", th: "text-xs" }[t];
    return tag.replace(/text-\[(1[3-9]|[2-9]\d)px\]|(?<![\w-])text-2xl(?![\w-])/g, to);
  });
  s = s.replace(PX, (m, n) => (+n >= 13 ? size(+n) : m));
  return map(s, [["text-x", "text-sm"], ["text-l", "text-base"], ["text-m", "text-sm"]]); // not real Tailwind classes
}

const perFile = {
  "/sidebar.tsx": (s) => map(
    s.replace(/(mb-2\.5 px-4 )text-sm/, "$1text-xs"),
    [["w-[350px]", "w-[256px]"], ["lg:left-[362px]", "lg:left-[268px]"], ["top-[18px]", "top-3"],
     ["h-11", "h-9"], ["w-11", "w-9"], ["h-20", "h-16"], ["pl-20", "pl-16"], ["leading-7", "leading-5"],
     ["py-3", "py-2"], ["py-2.5", "py-2"], ["h-6 w-6", "h-4 w-4"], ["space-y-6", "space-y-4"]]),
  "/topbar.tsx": (s) => map(s, [["h-20", "h-16"], ["pl-20", "pl-16"], ["h-10 w-10", "h-9 w-9"], ["h-9 w-9", "h-8 w-8"]]),
  "/studio.tsx": (s) => map(s, [["p-6", "p-4"], ["p-5", "p-4"], ["px-6", "px-4"], ["py-3", "py-2"], ["h-12", "h-10"]]),
  "/kit.tsx": (s) => map(s, [["p-6", "p-4"], ["p-5", "p-4"], ["px-6", "px-4"], ["py-3", "py-2"], ["h-12", "h-10"]]),
  "dashboard/page.tsx": (s) => map(s, [["p-6", "p-4"], ["p-5", "p-4"], ["h-52", "h-40"], ["mt-8", "mt-6"], ["lg:p-6", "lg:p-5"]]),
  "/multilivestream.tsx": (s) => map(
    s.replace("text-amber-400 text-2xl", "text-amber-400"),
    [["px-7 py-5", "px-3.5 py-2"], ["px-5 py-3", "px-3.5 py-2"], ["xl:grid-cols-[minmax(0,1fr)_460px]", "xl:grid-cols-[minmax(0,1fr)_360px]"],
     ["min-h-[560px]", "min-h-[420px]"], ["[&_th]:!p-4", "[&_th]:!p-3"], ["[&_td]:!p-4", "[&_td]:!p-3"]]),
};

const hit = new Set();
let tm = 0;
for (const file of walk("src").filter((f) => /\.(tsx|ts|css)$/.test(f))) {
  const key = file.replaceAll("\\", "/").toLowerCase();
  const before = fs.readFileSync(file, "utf8");
  let s = before.replace(/[ \t]*<style\b[^>]*>(?:(?!<\/style>)[\s\S])*?\.tm-text(?:(?!<\/style>)[\s\S])*<\/style>\r?\n?/g, () => (tm++, ""));
  s = s.replace(/\.tm-text[^{}`]*\{[^{}]*font-size[^{}]*\}/g, () => (tm++, ""));
  if (key.endsWith(".css")) {
    if (key.endsWith("globals.css")) { hit.add("globals.css"); s = s.replace(/(html\s*\{[^}]*?font-size:\s*)[^;]+;[^\n]*/, "$190%;"); }
  } else {
    s = common(s);
    for (const [suffix, fn] of Object.entries(perFile))
      if (key.endsWith(suffix)) { hit.add(suffix); s = fn(s); }
  }
  if (s !== before) { fs.writeFileSync(file, s); console.log("updated:", file); }
}
console.log(`\n.tm-text overrides removed: ${tm}`);
for (const k of [...Object.keys(perFile), "globals.css"]) if (!hit.has(k)) console.log("NOT FOUND, tell me its path:", k);