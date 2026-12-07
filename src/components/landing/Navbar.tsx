"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import Logo from "./Logo";

const links = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#capabilities", label: "Capabilities" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-colors ${
        scrolled || open ? "border-white/[0.07] bg-[#0a1020]/75 backdrop-blur-xl" : "border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-[78px] max-w-[1920px] items-center justify-between px-4 sm:px-6 lg:px-10 2xl:px-16">
        <Logo />

        <nav className="hidden items-center gap-30 md:flex" aria-label="Primary">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="text-xl text-slate-400 transition hover:text-white">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className="rounded-lg border border-[#1e2a47] px-4 py-2 text-[20px]font-medium text-white transition hover:border-slate-500 hover:bg-white/[0.04]">
            Log In
          </Link>
          <Link href="/signup" className="rounded-lg bg-blue-600 px-4 py-2 text-[20px] font-medium text-white shadow-[0_0_24px_-6px_rgba(37,99,235,0.8)] transition hover:bg-blue-500">
            Get Started
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          className="grid h-10 w-10 place-items-center rounded-lg border border-[#1e2a47] text-white md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-white/[0.07] px-4 sm:px-6 lg:px-10 2xl:px-16 pb-5 pt-3 md:hidden">
          {links.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block py-2.5 text-sm text-slate-300">
              {l.label}
            </a>
          ))}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/login" className="rounded-lg border border-[#1e2a47] py-2.5 text-center text-sm font-medium text-white">Log In</Link>
            <Link href="/signup" className="rounded-lg bg-blue-600 py-2.5 text-center text-sm font-medium text-white">Get Started</Link>
          </div>
        </div>
      )}
    </header>
  );
}