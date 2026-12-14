"use client";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import {
  Bell,
  Car,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  Menu,
  ScanFace,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Users,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import { useModelAccess } from "@/components/setup/SetupGate";
import { MODULE_ROUTES } from "@/lib/setup/types";
// Keep these two imports exactly as they were in your project.
import logo from "../../2bLogo.png";
import logob from "../../2b-logo.png";

type SubLink = { name: string; href: string; icon: LucideIcon };
type NavItem = {
  name: string;
  icon: LucideIcon;
  href: string;
  children?: SubLink[];   // makes the item expandable; the parent stays a link
};

const navigation: { section: string; items: NavItem[] }[] = [
  {
    section: "OVERVIEW",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { name: "Cameras", href: "/cameras", icon: Video },
      
    ],
  },
  {
    section: "MODELS",
    // hrefs come from MODULE_ROUTES so the sidebar, the route guard and the dashboard links never drift apart
    items: [
      { name: "Face Recognition", href: MODULE_ROUTES.face, icon: ScanFace },
      { name: "Phone Detection", href: MODULE_ROUTES.phone, icon: Smartphone },
      { name: "Traffic Management", href: MODULE_ROUTES.traffic, icon: Car },
    ],
  },
  {
    section: "CONFIGURATION",
    items: [
      { name: "Purchases", href: "/purchases", icon: CreditCard },
      {
        name: "Settings",
        href: "/settings",
        icon: Settings,
        children: [
          { name: "Model settings", href: "/settings/models", icon: SlidersHorizontal },
          { name: "Camera configuration", href: "/settings/cameras", icon: Video },
          { name: "Alerts", href: "/settings/alerts", icon: Bell },
          { name: "People", href: "/settings/people", icon: Users },
        ],
      },
    ],
  },
];

type ModelKey = "face" | "phone" | "traffic";

// Which model each MODELS item belongs to
const MODULE_MODEL: Record<string, ModelKey> = {
  [MODULE_ROUTES.face]: "face",
  [MODULE_ROUTES.phone]: "phone",
  [MODULE_ROUTES.traffic]: "traffic",
};

// Settings sub-links that only show while their model is active
const CHILD_MODEL: Record<string, ModelKey> = {
  "/settings/people": "face",
};

const activeCls = "bg-blue-600/10 text-blue-300 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.3)]";
const idleCls = "text-slate-400 hover:bg-white/[0.05] hover:text-white";

export default function Sidebar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Groups the user opened or closed by hand, tagged with the route they were set on.
  // Overrides from another route are ignored, so the current group opens by itself after navigation.
  const [manualState, setManualState] = useState<{ path: string; overrides: Record<string, boolean> }>({
    path: pathname,
    overrides: {},
  });
  const manual = manualState.path === pathname ? manualState.overrides : {};
  const toggleGroup = (name: string, expanded: boolean) =>
    setManualState({ path: pathname, overrides: { ...manual, [name]: !expanded } });
  const { isActive } = useModelAccess(); // only models that are purchased AND enabled

  const onPath = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <button
        onClick={() => setOpen(!open)}
        aria-label={open ? "Close sidebar" : "Open sidebar"}
        aria-expanded={open}
        className={`fixed top-3 z-50 grid h-9 w-9 place-items-center rounded-lg border border-[#243252] bg-[#0f172b]/90 text-slate-200 backdrop-blur transition-all duration-300 hover:border-blue-500/50 hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30 ${
          open ? "left-4 lg:left-[268px]" : "left-4"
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
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh shrink-0 flex-col overflow-hidden border-[#1e2a47] bg-[#0c1428] text-slate-300 transition-all duration-300 lg:sticky lg:top-0 lg:self-start ${
          open ? "w-[256px] max-w-[85vw] border-r" : "w-0"
        }`}
      >
        <div className="pointer-events-none absolute -left-20 -top-20 h-56 w-56 rounded-full bg-blue-600/15 blur-[90px]" />

      <div className="relative flex h-14 shrink-0 items-center gap-2.5 pl-16 pr-6 lg:pl-6">
          <Image
            src={logo.src}
            alt="Optixon logo"
            width={44}
            height={52}
            className="h-11 w-9 shrink-0 rounded-lg object-contain"
          />
          <div className="min-w-0 leading-none">
            <h1 className="truncate text-lg font-extrabold tracking-[0.12em] text-white">OPTIXON</h1>
            <p className="mt-1 truncate text-[10px] font-medium tracking-[0.24em] text-blue-400">
              VIDEO ANALYTICS
            </p>
          </div>
        </div>

        <nav className="relative min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5">
          {navigation.map((group) => {
            // Model links only show for models the user bought and has switched on.
            // Gated sub-links (e.g. Settings > People) are pruned the same way.
            const items = group.items
              .filter((item) => {
                const model = MODULE_MODEL[item.href];
                return !model || isActive(model);
              })
              .map((item) =>
                item.children
                  ? {
                      ...item,
                      children: item.children.filter((c) => {
                        const model = CHILD_MODEL[c.href];
                        return !model || isActive(model);
                      }),
                    }
                  : item
              );
            if (items.length === 0) return null; // no empty heading

            return (
              <div key={group.section}>
                <p className="mb-2.5 px-4 text-xs font-semibold tracking-[0.14em] text-slate-400">
                  {group.section}
                </p>
                <div className="space-y-2">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const inSection = onPath(item.href);
                    // A parent is boxed only on its own page; on a sub-page the sub-item is boxed
                    const selected = item.children ? pathname === item.href : inSection;
                    const expanded = manual[item.name] ?? inSection;
                    const panelId = `nav-${item.name.replace(/\s+/g, "-").toLowerCase()}`;

                    const link = (
                      <Link
                        href={item.href}
                        aria-current={selected ? "page" : undefined}
                        onClick={() => item.children && toggleGroup(item.name, expanded)}
                        className={`group relative flex flex-1 items-center gap-3 rounded-lg px-4 py-2 text-sm font-medium leading-5 transition-colors ${
                          selected ? activeCls : inSection ? "text-white hover:bg-white/[0.05]" : idleCls
                        } ${item.children ? "pr-11" : ""}`}
                      >
                        {selected && (
                          <span className="absolute -left-4 top-2.5 h-6 w-1 rounded-r-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.9)]" />
                        )}
                        <Icon className={`h-4 w-4 shrink-0 ${inSection ? "text-blue-400" : "text-slate-500 group-hover:text-slate-300"}`} />
                        <span className="truncate">{item.name}</span>
                      </Link>
                    );

                    if (!item.children) return <div key={item.href} className="flex">{link}</div>;

                    return (
                      <div key={item.href}>
                        <div className="relative flex">
                          {link}
                          <button
                            type="button"
                            onClick={() => toggleGroup(item.name, expanded)}
                            aria-label={`${expanded ? "Collapse" : "Expand"} ${item.name}`}
                            aria-expanded={expanded}
                            aria-controls={panelId}
                            className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-white/[0.08] hover:text-white"
                          >
                            <ChevronDown className={`h-4 w-4 transition-transform duration-300 ease-out ${expanded ? "rotate-180" : ""}`} />
                          </button>
                        </div>

                        <div
                          id={panelId}
                          inert={!expanded}
                          className={`grid transition-[grid-template-rows] duration-300 ease-out ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                        >
                          <div className="overflow-hidden">
                            <div
                              className={`ml-[26px] mt-2 space-y-1.5 border-l border-[#1e2a47] pl-3 transition-all duration-300 ease-out ${
                                expanded ? "translate-y-0 opacity-100" : "-translate-y-1.5 opacity-0"
                              }`}
                            >
                              {item.children.map((child) => {
                                const active = onPath(child.href);
                                const ChildIcon = child.icon;
                                return (
                                  <Link
                                    key={child.href}
                                    href={child.href}
                                    aria-current={active ? "page" : undefined}
                                    className={`flex items-center gap-2.5 rounded-lg px-4 py-2 text-sm font-medium leading-5 transition-colors ${active ? activeCls : idleCls}`}
                                  >
                                    <ChildIcon className={`h-5 w-5 shrink-0 ${active ? "text-blue-400" : "text-slate-500"}`} />
                                    <span className="truncate">{child.name}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

      <div className="relative shrink-0 border-t border-[#1e2a47] px-4 pt-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
          <img
            src={logob.src}
            alt="2B Innovations logo"
            className="mx-auto h-10 w-auto max-w-full object-contain opacity-90"
          />
        </div>
      </aside>
    </>
  );
}