export default function Topbar() {
  return (
    
      <header className="flex h-20 shrink-0 items-center justify-between border-b border-slate-800 bg-[#111c30] pl-20 pr-6">
      <div className="flex w-full max-w-md items-center gap-3 rounded-lg border border-slate-800 bg-[#0b1425] px-4 py-2">
        <span className=" text-slate-500">⌕</span>
        <input
          type="search"
          placeholder="Search cameras,detections,alerts....."
          className="w-full bg-transparent text-base text-white outline-none placeholder:text-slate-500"
        />
      </div>
      <div className="ml-6 flex shrink-0 items-center gap-5">
        <div className="relative cursor-pointer text-lg text-slate-400 hover:text-white">
          ♧
          <span className="absolute -right-1 -top-2 h-2 w-2 rounded-full bg-red-500" />
        </div>
        <div className="h-7 w-px bg-slate-700" />
        <div className=" flex items-center gap-3">
          <div className=" flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
            A
          </div>
          <div className="hidden sm :block">
            <p className="text-xs font-semibold text-white">Admin User</p>
            <p className="text-[10px] text-slate-500">Administrator</p>
          </div>
        </div>
      </div>
    </header>
  );
}
