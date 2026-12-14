type Variant = "cards" | "table" | "form" | "dashboard";

function Bar({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-md bg-[#18253a] ${className}`} />;
}

function Header() {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-3">
        <Bar className="h-9 w-72 max-w-full" />
        <Bar className="h-4 w-96 max-w-full" />
      </div>
      <Bar className="h-9 w-32" />
    </div>
  );
}

/** Same card grid the cameras page renders. Reused by CameraConfig's in-page loading state. */
export function CardGridSkeleton() {
  return (
    <div role="status" aria-busy="true" className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0f1a2f]">
          <div className="aspect-video animate-pulse bg-[#0a1324]" />
          <div className="space-y-3 p-6">
            <Bar className="h-5 w-2/3" />
            <Bar className="h-4 w-1/3" />
            <Bar className="h-9 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PageSkeleton({ variant = "cards" }: { variant?: Variant }) {
  return (
    <div role="status" aria-busy="true" className="skeleton-delay min-h-screen p-4 sm:p-6 lg:p-6">
      <span className="sr-only">Loading…</span>
      <Header />

      {variant === "cards" && <CardGridSkeleton />}

      {variant === "table" && (
        <div className="rounded-xl border border-slate-800 bg-[#0f1a2f] p-5">
          <div className="space-y-4">
            {Array.from({ length: 7 }).map((_, i) => (
              <Bar key={i} className="h-10 w-full" />
            ))}
          </div>
        </div>
      )}

      {variant === "form" && (
        <div className="max-w-3xl space-y-6 rounded-xl border border-slate-800 bg-[#0f1a2f] p-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Bar className="h-4 w-32" />
              <Bar className="h-11 w-full" />
            </div>
          ))}
        </div>
      )}

      {variant === "dashboard" && (
        <div className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-3 rounded-xl border border-slate-800 bg-[#0f1a2f] p-5">
                <Bar className="h-4 w-24" />
                <Bar className="h-8 w-20" />
              </div>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Bar className="h-72 w-full rounded-xl" />
            <Bar className="h-72 w-full rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
}