"use client";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import logo from "../../2bLogo.png";
import logob from "../../2b-logo.png";
import Image from "next/image";

const navigation = [
  {
    section: "OVERVIEW",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: "▦" },
      { name: "Cameras", href: "/cameras", icon: "▣" },
      { name: "Alerts", href: "/alerts", iocns: "♧" },
      
    ],
  },
  {
    section: "MODULES",
    items: [
      { name: "Face Recongition", href: "/facerecognition", icon: "◎" },
      { name: "Phone Detection", href: "/phone-detection", icon: "▯" },
      {name:"Traffic Management",href:"/Traffic-Management",icon:"🚨"}
    ],
  },
  {
    section: "CONFIGURATION",
    items: [
      { name: "Setup Wizard", href: "/setup-wizard", icon: "✧" },
      { name: "Settings", href: "/settings", icon: "⚙" },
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
        className={`fixed top-4.5 z-50 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-[#111c30] text-2xl text-white transition-all duration-300 hover:bg-slate-800 ${
          open ? "left-75" : "left-4"
        }`}
      >
        {open ? "←" : "☰"}
      </button>
      <aside
        className={`sticky top-0 flex h-screen shrink-0 flex-col overflow-hidden border-slate-800 bg-[#111c30] text-slate-300 transition-all duration-300 ${
          open ? "w-72 border-r" : "w-0"
        }`}
      >
        <div className="flex h-20 items-center gap-4 border-b border-slate-800 px-6">
          <Image
            src={logo.src}
            alt="Optixon logo"
            width={48}
  height={56}
           className="h-14 w-12 shrink-0 rounded-lg  p-1 object-contain"
          />

          <div>
            <h1 className="text-xl font-bold tracking-wider text-white">
              OPTIXON
            </h1>
            <p className="text-xs tracking-[3px] text-blue-400">
              VIDEO ANALYTICS
            </p>
          </div>
        </div>
        <nav className="flex-1 space-y-7 overflow-y-auto px-3 py-6">
          {navigation.map((group) => (
            <div key={group.section}>
              <p className="mb-3 px-3 text-sm font-semibold tracking-widest text-slate-500">
                {group.section}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/dashbaord" &&
                      pathname.startsWith(`${item.href}/`));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-4 rounded-lg px-4 py-3.5 text-lg transition-colors ${
                        isActive
                          ? "bg-blue-600/20 text-blue-400"
                          : "text-slate-400 hover:bg-slate-800 hover:text-white"
                      }`}
                    >
                      <span className="w-7 text-center text-2xl">
                        {item.icon}
                      </span>
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

      <div className="shrink-0 border-t border-slate-800 p-4">
  
</div>
<div className="shrink-0 border-t border-slate-800 p-4">
  <img
    src={logob.src}
    alt="2B Innovations logo"
    className="mx-auto h-[60px] w-auto max-w-full object-contain"
  />
</div>
      </aside>
    </>
  );
}
