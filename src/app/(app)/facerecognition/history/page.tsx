
export default function RecognitionHistoryPage() {
  return (
    <div className="min-h-screen bg-[#0b1425] p-6 lg:p-6">

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">
          Recognition History
        </h1>

        <p className="mt-2 text-sm text-slate-400">
          Review previous face recognition events.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#111c30]">

        <div className="border-b border-slate-800 p-5">
          <h2 className="font-semibold text-white">
            Recognition Events
          </h2>
        </div>

        <div className="p-16 text-center">
          <p className="text-sm text-slate-400">
            No recognition events available.
          </p>

          <p className="mt-2 text-xs text-slate-500">
            Recognition records will appear here.
          </p>
        </div>

      </div>
    </div>
  );
}
