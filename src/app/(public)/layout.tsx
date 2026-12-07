// app/(public)/layout.tsx — landing, /login, /signup. Intentionally no dashboard topbar.
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}