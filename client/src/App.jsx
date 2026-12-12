import { useEffect, useState } from "react";
import ReceptionDesk from "./pages/ReceptionDesk";
import DoctorWorkspace from "./pages/DoctorWorkspace";
import DoorDisplay from "./pages/DoorDisplay";
import PatientTracker from "./pages/PatientTracker";
import PatientDirectory from "./pages/PatientDirectory";
import AdminAnalytics from "./pages/AdminAnalytics";
import LoginModal from "./pages/LoginModal";
import { HeartPulse, LogOut } from "lucide-react";
import { api, socket } from "./api";

const TABS = [
  { id: "analytics", label: "Admin Analytics", roles: ["ADMIN"] },
  { id: "reception", label: "Reception Desk", roles: ["ADMIN", "RECEPTION"] },
  { id: "directory", label: "Patient Directory", roles: ["ADMIN", "RECEPTION"] },
  { id: "doctor", label: "Doctor / Lab EMR", roles: ["ADMIN", "DOCTOR", "TECHNICIAN"] },
  { id: "display", label: "Live Door Displays", roles: ["ADMIN", "RECEPTION", "DOCTOR", "TECHNICIAN"] },
  { id: "tracker", label: "Patient Tracker", roles: ["ADMIN", "RECEPTION"] },
];

function getSavedUser() {
  try {
    const saved = localStorage.getItem("cliniq_user");
    if (!localStorage.getItem("cliniq_token")) {
      localStorage.removeItem("cliniq_user");
      return null;
    }
    return saved ? JSON.parse(saved) : null;
  } catch {
    localStorage.removeItem("cliniq_token");
    localStorage.removeItem("cliniq_user");
    return null;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState("reception");
  const [currentUser, setCurrentUser] = useState(getSavedUser);
  const [publicTracker, setPublicTracker] = useState(false);
  const [authLoading, setAuthLoading] = useState(() => Boolean(localStorage.getItem("cliniq_token")));
  const [authCheckKey, setAuthCheckKey] = useState(0);
  const [sessionError, setSessionError] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("cliniq_token");
    if (!token) {
      setCurrentUser(null);
      setAuthLoading(false);
      return undefined;
    }

    let active = true;
    setAuthLoading(true);
    api.get("/auth/me")
      .then(({ data }) => {
        if (!active) return;
        localStorage.setItem("cliniq_user", JSON.stringify(data.user));
        setCurrentUser(data.user);
        setSessionError("");
      })
      .catch((error) => {
        if (!active) return;
        setCurrentUser(null);
        socket.disconnect();
        if (error.response?.status === 401) {
          localStorage.removeItem("cliniq_token");
          localStorage.removeItem("cliniq_user");
          setSessionError("");
        } else {
          setSessionError("Could not verify the saved staff session. Check the connection and try again.");
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authCheckKey]);

  const handleLoginSuccess = (user) => {
    socket.disconnect();
    setCurrentUser(user);
    setSessionError("");
    socket.connect();
    setPublicTracker(false);
    setActiveTab(user.role === "ADMIN" ? "analytics" : user.role === "RECEPTION" ? "reception" : "doctor");
  };

  const handleLogout = () => {
    socket.disconnect();
    localStorage.removeItem("cliniq_token");
    localStorage.removeItem("cliniq_user");
    setCurrentUser(null);
    setSessionError("");
    setActiveTab("reception");
  };

  if (authLoading) {
    return (
      <div className="clinical-page flex min-h-screen items-center justify-center text-sm font-semibold text-slate-600">
        <div className="flex items-center gap-3 rounded-2xl border border-teal-100 bg-white px-5 py-4 shadow-sm">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
            <HeartPulse className="h-5 w-5" />
          </span>
          Verifying secure clinical session...
        </div>
      </div>
    );
  }

  if (!currentUser && !publicTracker) {
    return (
      <LoginModal
        onLoginSuccess={handleLoginSuccess}
        sessionError={sessionError}
        onRetrySession={() => setAuthCheckKey((key) => key + 1)}
        onOpenPublicTracker={() => {
          setPublicTracker(true);
          socket.connect();
        }}
      />
    );
  }

  if (!currentUser && publicTracker) {
    return (
      <div className="clinical-page min-h-screen">
        <div className="no-print border-b border-teal-100 bg-white/95 p-3 shadow-sm backdrop-blur">
          <button
            onClick={() => setPublicTracker(false)}
            className="rounded-lg px-3 py-2 text-sm font-bold text-teal-800 transition hover:bg-teal-50"
          >
            ← Back to staff sign in
          </button>
        </div>
        <PatientTracker />
      </div>
    );
  }

  const visibleTabs = TABS.filter((tab) => tab.roles.includes(currentUser.role));
  const visibleTab = visibleTabs.some((tab) => tab.id === activeTab) ? activeTab : visibleTabs[0]?.id;

  return (
    <div className="flex min-h-screen flex-col bg-[#F1F7F5]">
      <header className="no-print sticky top-0 z-40 border-b border-teal-100 bg-white/95 shadow-[0_4px_18px_-14px_rgba(15,76,71,0.5)] backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2">
          <div className="flex min-w-fit items-center gap-2.5">
            <div className="rounded-xl bg-gradient-to-br from-teal-800 to-emerald-600 p-2.5 text-white shadow-sm shadow-teal-900/20">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-black tracking-tight text-slate-900">ClinIQ</span>
              <span className="ml-2 hidden text-[10px] font-black uppercase tracking-[0.12em] text-teal-800 sm:inline-block">
                Clinical operations
              </span>
            </div>
          </div>
          <nav aria-label="Clinical workspaces" className="flex items-center gap-1 overflow-x-auto">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition sm:text-sm ${
                  visibleTab === tab.id
                    ? "bg-teal-800 text-white shadow-sm shadow-teal-900/15"
                    : "text-slate-600 hover:bg-teal-50 hover:text-teal-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-xl border border-teal-100 bg-teal-50/70 px-3 py-2 text-xs font-bold text-teal-950 md:inline">
              {currentUser.name} ({currentUser.role})
            </span>
            <button onClick={handleLogout} className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-800">
              <LogOut className="w-3.5 h-3.5" /> Exit
            </button>
          </div>
        </div>
      </header>
      <main className="clinical-page flex-1">
        {visibleTab === "reception" && <ReceptionDesk />}
        {visibleTab === "directory" && <PatientDirectory />}
        {visibleTab === "doctor" && <DoctorWorkspace currentUser={currentUser} />}
        {visibleTab === "display" && <DoorDisplay currentUser={currentUser} />}
        {visibleTab === "tracker" && <PatientTracker />}
        {visibleTab === "analytics" && <AdminAnalytics />}
      </main>
    </div>
  );
}
