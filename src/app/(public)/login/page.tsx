import AuthShell from "@/components/auth/AuthShell";

export const metadata = { title: "Log in · OPTIXON" };

export default function LoginPage() {
  return <AuthShell mode="login" />;
}