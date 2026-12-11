"use client";
import { MouseEvent, ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSetup } from "./SetupProvider";
import { isStepDone } from "@/lib/setup/progress";
import { STEPS } from "@/lib/setup/types";

const EXIT_MS = 180;

export default function SetupShell({ children }: { children: ReactNode }) {
  const { state: setup, frontier, hydrated } = useSetup();
  const router = useRouter();
  const path = usePathname();
  const active = path.split("/")[2];
  const activeIndex = Math.max(0, STEPS.findIndex((s) => s.slug === active));

  // Step we just left (forward OR backward). `id` changes on every move so the
  // animation restarts cleanly even if the same step is left twice in a row.
  const [pulse, setPulse] = useState<{ slug: string; id: number } | null>(null);
  const prevIndex = useRef(activeIndex);
  const pulseId = useRef(0);

  // Slug of the page currently fading out. It only counts while it equals `active`,
  // so it turns off by itself the moment the route changes.
  const [leavingFrom, setLeavingFrom] = useState<string | null>(null);
  const leaving = leavingFrom !== null && leavingFrom === active;

  useEffect(() => {
    if (activeIndex !== prevIndex.current) {
      pulseId.current += 1;
      setPulse({ slug: STEPS[prevIndex.current].slug, id: pulseId.current });
    }
    prevIndex.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    if (!pulse) return;
    const t = setTimeout(() => setPulse(null), 700);
    return () => clearTimeout(t);
  }, [pulse]);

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

  // Every step uses the same 65vw content width (never below the stepper's minimum).
  // The extra rem is the container's horizontal padding (px-6 = 3rem, lg:px-10 = 5rem),
  // so the CONTENT is exactly 65vw.
  const containerWidth =
    "max-w-[calc(max(65vw,1000px)_+_3rem)] lg:max-w-[calc(max(65vw,1000px)_+_5rem)]";

  return (
    <div className="min-h-screen bg-[#070c1a] text-base text-slate-100 antialiased">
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
        <div className="mx-auto flex h-20 w-full max-w-[5500px] items-center justify-between px-6 lg:px-10">
          <div className="flex items-center gap-6">
            <div className="text-2xl font-extrabold leading-none tracking-tight text-white">
              OPTIXON
              <span className="mt-1.5 block text-[11px] font-semibold tracking-[0.25em] text-blue-500">VIDEO ANALYTICS</span>
            </div>
            {hydrated && Boolean(companyName?.trim()) && (
              <span className="rounded-full border border-[#1e2a45] bg-[#0f1a30] px-4 py-1.5 text-sm font-medium text-slate-300">
                {companyName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-6 text-base font-medium">
            {hydrated && setup?.activated && (
              <Link href="/dashboard" className="text-slate-300 transition-colors hover:text-white">Dashboard</Link>
            )}
            <Link href="/login" className="text-slate-300 transition-colors hover:text-white">Sign out</Link>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-base font-bold text-white ring-2 ring-blue-500/30">
              {avatarLetter}
            </span>
          </div>
        </div>
      </header>

      <div className={`mx-auto w-full px-6 py-10 lg:px-10 ${containerWidth}`}>
        {/* Stepper: clean dark surface. Scrolls sideways only below lg; on desktop it never scrolls,
            so no horizontal scrollbar can appear or shift the layout between routes. */}
        <nav aria-label="Setup steps" className="mb-12 overflow-x-auto lg:overflow-x-visible">
          <ol className="flex w-full min-w-[1000px] items-center rounded-2xl border border-[#1e2a45] bg-[#0d1528] px-6 py-4 shadow-lg shadow-black/30">
            {STEPS.map((st, i) => {
              const isLast = i === STEPS.length - 1;
              const locked = hydrated ? st.n > frontier : st.n > 1;
              const isActive = active === st.slug;
              const done = hydrated && (setup ? isStepDone(setup, st.slug) : false);
              const popping = pulse?.slug === st.slug;

              const circle = `flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-xl font-bold transition-colors duration-300 ${
                isActive
                  ? "bg-blue-600 text-white shadow-md shadow-blue-900/40 ring-4 ring-blue-600/25"
                  : done
                  ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/40"
                  : locked
                  ? "border border-[#1e2a45] text-slate-600"
                  : "border border-[#2a3a5e] bg-[#1a2440] text-slate-200"
              } ${popping ? "sw-step-pop" : ""}`;

              const labelCls = `whitespace-nowrap text-lg transition-colors duration-300 ${
                isActive
                  ? "font-bold text-white"
                  : locked
                  ? "font-medium text-slate-600"
                  : "font-semibold text-slate-200"
              }`;

              const content = (
                <>
                  {/* key changes with each pulse so the animation restarts every time */}
                  <span key={popping ? pulse!.id : 0} className={circle}>
                    {done ? "✓" : st.n}
                  </span>
                  <span className={labelCls}>{st.label}</span>
                </>
              );

              const itemCls = "flex shrink-0 items-center gap-3.5 rounded-full py-1 pl-1 pr-4";

              return (
                <li key={st.slug} className={`flex items-center ${isLast ? "shrink-0" : "min-w-0 flex-1"}`}>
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

                  {/* Connector to the next step. Fills as you advance, retracts as you go back.
                      No track is drawn ahead of progress. */}
                  {!isLast && (
                    <div aria-hidden="true" className="mx-4 h-1 min-w-6 flex-1 overflow-hidden rounded-full">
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
          {hydrated ? (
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