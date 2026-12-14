"use client";
import { MouseEvent, ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useSetup } from "./SetupProvider";
import { hasFace, isStepDone, stepInfo, visibleSteps } from "@/lib/setup/progress";
import { STEPS } from "@/lib/setup/types";

const EXIT_MS = 180;

export default function SetupShell({ children }: { children: ReactNode }) {
  const { state: setup, frontier, hydrated } = useSetup();
  const router = useRouter();
  const path = usePathname();
  const active = path.split("/")[2];
  const steps = visibleSteps(setup);
  const activeIndex = Math.max(0, steps.findIndex((s) => s.slug === active));

  // Typing /setup/people without Face Recognition sends you to the next step you can open.
  // Only decide once the backend has answered (steps is empty if loading failed).
  const redirectTo =
    hydrated && setup.steps.length > 0 && active === "people" && !hasFace(setup)
      ? STEPS.find((s) => s.n === Math.min(frontier, stepInfo(setup, "cameras").n))?.slug ?? null
      : null;

  useEffect(() => {
    if (redirectTo) router.replace(`/setup/${redirectTo}`);
  }, [redirectTo, router]);

  // Step we just left (forward OR backward). Tracked by slug, so People appearing or disappearing
  // does not count as a move. `id` changes on every move so the animation restarts cleanly.
  const [move, setMove] = useState<{ at: string; left: string | null; id: number }>({ at: active, left: null, id: 0 });
  if (move.at !== active) setMove({ at: active, left: move.at, id: move.id + 1 });

  // Slug of the page currently fading out. It only counts while it equals `active`,
  // so it turns off by itself the moment the route changes.
  const [leavingFrom, setLeavingFrom] = useState<string | null>(null);
  const leaving = leavingFrom !== null && leavingFrom === active;

  useEffect(() => {
    if (!move.left) return;
    const t = setTimeout(() => setMove((m) => ({ ...m, left: null })), 700);
    return () => clearTimeout(t);
  }, [move.left, move.id]);

  // Safety: if a navigation never happens, bring the page back instead of leaving it faded out.
  useEffect(() => {
    if (!leavingFrom) return;
    const t = setTimeout(() => setLeavingFrom(null), 1500);
    return () => clearTimeout(t);
  }, [leavingFrom]);

  // Stepper click: fade the current page out, then navigate.
  function go(e: MouseEvent<HTMLAnchorElement>, slug: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // let new-tab clicks through
    e.preventDefault();
    if (slug === active) return;
    const href = `/setup/${slug}`;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      router.push(href);
      return;
    }
    setLeavingFrom(active ?? "step");
    window.setTimeout(() => router.push(href), EXIT_MS);
  }

  // Only read backend state after hydration, so server HTML and the first client render match.
  const companyName = hydrated ? setup?.company?.name : undefined;
  const avatarLetter = (hydrated ? setup?.company?.name || setup?.company?.contactEmail || "A" : "A")[0].toUpperCase();

  // Every step uses the same 65vw content width (never below 1000px).
  // The extra rem is the container's horizontal padding (px-6 = 3rem, lg:px-10 = 5rem),
  // so the CONTENT is exactly 65vw.
  const containerWidth =
    "max-w-[calc(max(65vw,1000px)_+_3rem)] lg:max-w-[calc(max(65vw,1000px)_+_5rem)]";

  return (
    <div className="min-h-screen bg-[#070c1a] text-sm text-slate-100 antialiased">
      <style>{`
        /* Keep the scrollbar gutter reserved so a tall step (Company, People) and a short one
           (Purchase, Alerts) don't shift the page sideways when the vertical scrollbar appears. */
        html { scrollbar-gutter: stable; }

        @keyframes sw-step-pop {
          0%   { transform: scale(1); }
          40%  { transform: scale(1.18); }
          100% { transform: scale(1); }
        }
        .sw-step-pop { animation: sw-step-pop 600ms cubic-bezier(0.22, 1, 0.36, 1); }

        /* Page entrance: a plain fade. No movement, so changing between tall and short
           steps never reads as a vertical jump. "backwards" fill leaves no styles behind. */
        @keyframes sw-step-enter {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        .sw-step-enter {
          animation: sw-step-enter 260ms ease-out backwards;
        }

        @media (prefers-reduced-motion: reduce) {
          .sw-step-pop, .sw-step-enter { animation: none; }
        }
      `}</style>

      {/* Top bar */}
      <header className="border-b border-[#1e2a45] bg-[#0a1020]">
        <div className="mx-auto flex h-12 w-full max-w-[5500px] items-center justify-between px-6 lg:px-10">
          <div className="flex items-center gap-4">
            <div className="text-sm font-bold leading-none tracking-tight text-white">
              OPTIXON
              <span className="mt-0.5 block text-[9px] font-semibold tracking-[0.25em] text-blue-500">VIDEO ANALYTICS</span>
            </div>
            {hydrated && Boolean(companyName?.trim()) && (
              <span className="rounded-full border border-[#1e2a45] bg-[#0f1a30] px-2.5 py-0.5 text-xs font-medium text-slate-300">
                {companyName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            {hydrated && setup?.activated && (
              <Link href="/dashboard" className="text-slate-300 transition-colors hover:text-white">Dashboard</Link>
            )}
            <Link href="/login" className="text-slate-300 transition-colors hover:text-white">Sign out</Link>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white ring-2 ring-blue-500/30">
              {avatarLetter}
            </span>
          </div>
        </div>
      </header>

      <div className={`mx-auto w-full px-6 pb-6 lg:px-10 ${containerWidth}`}>
        {/* Stepper: scrolls sideways only when the window is too narrow for it. */}
        <nav aria-label="Setup steps" className="my-3 overflow-x-auto">
          <ol className="flex w-full min-w-max items-center rounded-xl border border-[#1e2a45] bg-[#0d1528] px-4 py-2 shadow-lg shadow-black/30">
            {steps.map((st, i) => {
              const isLast = i === steps.length - 1;
              const locked = hydrated ? st.n > frontier : st.n > 1;
              const isActive = active === st.slug;
              const done = hydrated && (setup ? isStepDone(setup, st.slug) : false);
              const popping = move.left === st.slug;

              const circle = `flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors duration-300 ${
                isActive
                  ? "bg-blue-600 text-white ring-2 ring-blue-600/30"
                  : done
                  ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/40"
                  : locked
                  ? "border border-[#1e2a45] text-slate-600"
                  : "border border-[#2a3a5e] bg-[#1a2440] text-slate-200"
              } ${popping ? "sw-step-pop" : ""}`;

              const labelCls = `whitespace-nowrap text-xs transition-colors duration-300 ${
                isActive
                  ? "font-bold text-white"
                  : locked
                  ? "font-medium text-slate-600"
                  : "font-semibold text-slate-200"
              }`;

              const content = (
                <>
                  {/* key changes with each pulse so the animation restarts every time */}
                  <span key={popping ? move.id : 0} className={circle}>
                    {done ? <Check className="h-3.5 w-3.5" aria-label="Done" /> : i + 1}
                  </span>
                  <span className={labelCls}>{st.label}</span>
                </>
              );

              const itemCls = "flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-2";

              return (
                // No min-w-0 here: an item must never be narrower than its content,
                // otherwise its connector spills into the next circle.
                <li key={st.slug} className={`flex items-center ${isLast ? "shrink-0" : "flex-auto"}`}>
                  {locked ? (
                    <span className={`${itemCls} cursor-not-allowed`} aria-disabled="true">{content}</span>
                  ) : (
                    <Link
                      href={`/setup/${st.slug}`}
                      onClick={(e) => go(e, st.slug)}
                      className={`${itemCls} transition hover:bg-white/5`}
                      aria-current={isActive ? "step" : undefined}
                    >
                      {content}
                    </Link>
                  )}

                  {/* Connector to the next step. Fills as you advance, retracts as you go back. */}
                  {!isLast && (
                    <div aria-hidden="true" className="mx-2 h-0.5 min-w-4 flex-1 overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full bg-[#2563eb] transition-[width] duration-500 ease-out motion-reduce:transition-none"
                        style={{ width: i < activeIndex ? "100%" : "0%" }}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <main className="min-h-[60vh]">
          {hydrated && !redirectTo ? (
            <div
              key={active ?? "step"}
              className="sw-step-enter"
              style={
                leaving
                  ? {
                      opacity: 0,
                      transform: "translateY(-6px)",
                      transition: `opacity ${EXIT_MS}ms ease-in, transform ${EXIT_MS}ms ease-in`,
                    }
                  : undefined
              }
            >
              {children}
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}