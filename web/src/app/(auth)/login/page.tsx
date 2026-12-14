import { Login } from "@/components/Login";

interface LoginPageProps {
  searchParams?: Promise<{
    mode?: string;
    reason?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = searchParams ? await searchParams : {};
  const mode = params.mode === "change-password" ? "change-password" : "normal";
  const reason = params.reason ?? null;

  return <Login initialMode={mode} initialReason={reason} />;
}
