"use client";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import {
  Bell,
  Car,
  LayoutDashboard,
  Menu,
  ScanFace,
  Settings,
  Smartphone,
  Sparkles,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
// Keep these two imports exactly as they were in your project.
import logo from "../../2bLogo.png";
import logob from "../../2b-logo.png";

const navigation: {
  section: string;
  items: { name: string; href: string; icon: LucideIcon }[];
}[] = [
  {
    section: "OVERVIEW",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { name: "Cameras", href: "/cameras", icon: Video },
      { name: "Alerts", href: "/alerts", icon: Bell },
    ],
  },
  {
    section: "MODULES",
    items: [
      { name: "Face Recognition", href: "/facerecognition", icon: ScanFace },
      { name: "Phone Detection", href: "/phone-detection", icon: Smartphone },
      { name: "Traffic Management", href: "/Traffic-Management", icon: Car },
    ],
  },
  {
    section: "CONFIGURATION",
    items: [
      { name: "Setup Wizard", href: "/setup-wizard", icon: Sparkles },
      { name: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

export default function Sidebar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <>
      <button
        onClick={() => setOpen(!open)}
        aria-label={open ? "Close sidebar" : "Open sidebar"}
        aria-expanded={open}
        className={`fixed top-[18px] z-50 grid h-11 w-11 place-items-center rounded-lg border border-[#243252] bg-[#0f172b]/90 text-slate-200 backdrop-blur transition-all duration-300 hover:border-blue-500/50 hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30 ${
          open ? "left-4 lg:left-[300px]" : "left-4"
        }`}
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {/* mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen shrink-0 flex-col overflow-hidden border-[#1e2a47] bg-[#0c1428] text-slate-300 transition-all duration-300 lg:sticky lg:top-0 ${
          open ? "w-72 border-r" : "w-0"
        }`}
      >
        <div className="pointer-events-none absolute -left-20 -top-20 h-56 w-56 rounded-full bg-blue-600/15 blur-[90px]" />

        <div className="relative flex h-20 shrink-0 items-center gap-3 border-b border-[#1e2a47] pl-20 pr-6 lg:pl-6">
          <Image
            src={logo.src}
            alt="Optixon logo"
            width={48}
            height={56}
            className="h-12 w-10 shrink-0 rounded-lg object-contain"
          />
          <div className="leading-none">
            <h1 className="text-lg font-extrabold tracking-[0.12em] text-white">OPTIXON</h1>
            <p className="mt-1 text-[9px] font-medium tracking-[0.3em] text-blue-500">VIDEO ANALYTICS</p>
          </div>
        </div>

        <nav className="relative flex-1 space-y-7 overflow-y-auto px-3 py-6">
          {navigation.map((group) => (
            <div key={group.section}>
              <p className="mb-2 px-3 text-[11px] font-semibold tracking-[0.18em] text-slate-500">
                {group.section}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/dashbaord" && pathname.startsWith(`${item.href}/`));
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`group relative flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-blue-600/10 text-blue-300 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.3)]"
                          : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                      }`}
                    >
                      {isActive && (
                        <span className="absolute -left-3 top-2 h-6 w-1 rounded-r-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.9)]" />
                      )}
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-blue-400" : "text-slate-500 group-hover:text-slate-300"}`} />
                      <span className="truncate">{item.name}</span>
                    </Link>
                    
                  );
                  
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="relative shrink-0 border-t border-[#1e2a47] p-4">
          <img
            src={logob.src}
            alt="2B Innovations logo"
            className="mx-auto h-[52px] w-auto max-w-full object-contain opacity-90"
          />
        </div>
      </aside>
    </>
  );
}