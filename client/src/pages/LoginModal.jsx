import { useState } from "react";
import { api } from "../api";
import {
  Activity,
  Eye,
  EyeOff,
  ShieldCheck,
  Mail,
  Lock,
  Sparkles,
  UserCheck,
  ArrowRight,
  Stethoscope,
  HeartPulse,
  CheckCircle2,
} from "lucide-react";

const QUICK_ACCOUNTS = [
  { label: "Reception Desk", email: "reception@cliniq.in", role: "RECEPTION" },
  { label: "Clinic Admin", email: "admin@cliniq.in", role: "ADMIN" },
  { label: "Dr. Rajesh (D1)", email: "rajesh@cliniq.in", role: "DOCTOR" },
  { label: "Dr. Ananya (D2)", email: "ananya@cliniq.in", role: "DOCTOR" },
  { label: "Dr. Vikram (D3)", email: "vikram@cliniq.in", role: "DOCTOR" },
  { label: "Dr. Meera (D4)", email: "meera@cliniq.in", role: "DOCTOR" },
  { label: "Dr. Sneha (D5)", email: "sneha@cliniq.in", role: "DOCTOR" },
  { label: "Dr. Karthik (D6)", email: "karthik@cliniq.in", role: "DOCTOR" },
  { label: "Mr. Suresh (T1)", email: "suresh@cliniq.in", role: "TECHNICIAN" },
];

export default function LoginModal({
  onLoginSuccess,
  onOpenPublicTracker,
  sessionError,
  onRetrySession,
}) {
  const [email, setEmail] = useState("reception@cliniq.in");
  const [password, setPassword] = useState("123456");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e, overrideEmail) => {
    if (e) e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await api.post("/auth/login", { email: overrideEmail || email, password });
      localStorage.setItem("cliniq_token", res.data.token);
      localStorage.setItem("cliniq_user", JSON.stringify(res.data.user));
      onLoginSuccess(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F1F7F5] px-4 py-8 sm:px-6">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-28 h-80 w-80 rounded-full bg-teal-200/50 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-emerald-100/80 blur-3xl" />

      <div className="relative grid w-full max-w-6xl overflow-hidden rounded-[2rem] border border-white bg-white shadow-[0_28px_90px_-35px_rgba(15,76,71,0.35)] lg:grid-cols-[0.92fr_1.08fr]">
        <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-teal-950 via-slate-900 to-emerald-950 p-7 text-white sm:p-10 lg:p-12">
          <div aria-hidden="true" className="absolute -right-16 top-28 h-56 w-56 rounded-full border border-teal-300/10" />
          <div aria-hidden="true" className="absolute -right-8 top-36 h-40 w-40 rounded-full border border-teal-300/10" />

          <div className="relative space-y-9">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3 text-teal-200 shadow-inner">
                <HeartPulse className="h-7 w-7" />
              </div>
              <div>
                <span className="text-2xl font-black tracking-tight">ClinIQ</span>
                <p className="text-xs font-semibold tracking-wide text-teal-200">
                  CLINICAL OPERATIONS PLATFORM
                </p>
              </div>
            </div>

            <div className="max-w-md space-y-4">
              <span className="inline-flex items-center gap-2 rounded-full border border-teal-300/20 bg-teal-300/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-teal-100">
                <Activity className="h-3.5 w-3.5" /> Connected care teams
              </span>
              <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl">
                Better care starts with a clearer clinical day.
              </h1>
              <p className="max-w-sm text-sm leading-6 text-slate-300">
                One secure workspace for reception, consultation, diagnostics, and patient flow.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                <ShieldCheck className="mb-3 h-5 w-5 text-teal-200" />
                <p className="text-sm font-bold">Role-based access</p>
                <p className="mt-1 text-xs leading-5 text-slate-400">Purpose-built views for every clinic team.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                <Stethoscope className="mb-3 h-5 w-5 text-teal-200" />
                <p className="text-sm font-bold">Live patient flow</p>
                <p className="mt-1 text-xs leading-5 text-slate-400">Priority-aware queues and room displays.</p>
              </div>
            </div>

            <div className="flex items-center gap-3 border-t border-white/10 pt-5">
              <div className="rounded-xl bg-emerald-400/10 p-2.5 text-emerald-200">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Secure staff workspace</p>
                <p className="mt-0.5 text-[11px] text-slate-400">Sign in with your clinic-assigned account.</p>
              </div>
            </div>
          </div>

          {onOpenPublicTracker && (
            <div className="relative mt-8 border-t border-white/10 pt-5">
              <p className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
                Patient access
              </p>
              <button
                type="button"
                onClick={onOpenPublicTracker}
                className="group flex w-full items-center justify-between rounded-2xl border border-teal-200/20 bg-teal-50/10 px-4 py-3.5 text-left text-sm font-bold text-white transition hover:border-teal-200/50 hover:bg-teal-500/20"
              >
                <span className="flex items-center gap-3">
                  <UserCheck className="h-5 w-5 text-teal-200" />
                  <span>
                    <span className="block">Track Live Token & Rx</span>
                    <span className="mt-0.5 block text-[11px] font-medium text-slate-300">Open the patient tracker</span>
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </button>
            </div>
          )}
        </section>

        <section className="p-7 sm:p-10 lg:p-12">
          <div className="mb-7 flex items-center gap-3">
            <div className="rounded-xl bg-teal-50 p-2.5 text-teal-800">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.17em] text-teal-800">Staff authentication</p>
              <p className="text-xs text-slate-500">Authorized clinic personnel only</p>
            </div>
          </div>

          <h2 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Welcome back</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Sign in to continue to your clinical workspace.
          </p>

          <div className="mt-5 flex gap-3 rounded-2xl border border-teal-100 bg-teal-50/70 px-4 py-3.5 text-xs leading-5 text-teal-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
            <p>
              Staff accounts are provisioned by an administrator in{" "}
              <span className="font-bold">Admin Analytics → Staff & Doctor Management</span>.
            </p>
          </div>

          {sessionError && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950" role="alert">
              <span>{sessionError}</span>
              <button type="button" onClick={onRetrySession} className="shrink-0 font-bold underline">
                Retry
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="staff-email" className="mb-1.5 block text-xs font-bold text-slate-700">
                Staff email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  id="staff-email"
                  type="email"
                  autoComplete="username"
                  placeholder="name@cliniq.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="staff-password" className="mb-1.5 block text-xs font-bold text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  id="staff-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-2.5 rounded-lg p-2 text-slate-500 transition hover:bg-teal-50 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {showPassword
                    ? <EyeOff className="h-4 w-4" aria-hidden="true" />
                    : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-800 py-3.5 text-sm font-black text-white shadow-lg shadow-teal-900/10 transition hover:bg-teal-900 focus:outline-none focus:ring-4 focus:ring-teal-700/20 disabled:cursor-wait disabled:opacity-70"
            >
              {loading ? "Signing in securely..." : "Sign In to Clinical Workspace"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="mt-7 border-t border-slate-100 pt-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-xs font-black text-slate-800">
                <Sparkles className="h-4 w-4 text-teal-700" /> Demo staff accounts
              </p>
              <span className="text-[10px] font-semibold text-slate-400">Quick sign-in</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("123456");
                    handleSubmit(null, acc.email);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-left text-[11px] font-bold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}