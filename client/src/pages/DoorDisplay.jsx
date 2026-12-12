import { useState, useEffect } from "react";
import { api, socket } from "../api";
import { Tv, Radio } from "lucide-react";

export default function DoorDisplay({ currentUser }) {
  const [doctors, setDoctors] = useState([]);
  const [lastEvent, setLastEvent] = useState("Live connection active");

  const fetchDisplays = async () => {
    try {
      const res = await api.get("/doctors");
      setDoctors(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchDisplays();
    const onUpdate = (payload) => {
      if (payload?.message) setLastEvent(payload.message);
      fetchDisplays();
    };
    socket.on("queueUpdated", onUpdate);
    return () => socket.off("queueUpdated", onUpdate);
  }, []);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-gradient-to-br from-teal-950 via-slate-950 to-[#071b1c] px-6 py-8 text-white">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-900/80 pb-5">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-500 p-3 text-white shadow-lg shadow-teal-950/30">
              <Tv className="w-6 h-6" />
            </div>
            <div>
              <p className="mb-1 text-[10px] font-black uppercase tracking-[0.18em] text-teal-300">Live clinical monitor</p>
              <h1 className="text-2xl font-black tracking-tight">
                ClinIQ · Live Room Displays
              </h1>
              <p className="text-xs text-slate-400">
                Real-time token status across Consultation Rooms & Diagnostics Lab
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-teal-900 bg-[#102c2e] px-4 py-2 text-xs font-semibold text-emerald-300">
            <Radio className="w-4 h-4 animate-pulse" /> {lastEvent}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {(currentUser?.role === "DOCTOR" || currentUser?.role === "TECHNICIAN"
            ? doctors.filter((doctor) => doctor.doctorId === currentUser.linkedDoctorId)
            : doctors
          ).map((doc) => {
            const effectiveStatus = doc.effectiveStatus || doc.status;
            const displayColor = doc.displayColor || "#0f766e";
            return (
            <div
              key={doc.doctorId}
              className="flex flex-col justify-between rounded-2xl border p-5 shadow-xl shadow-black/15"
              style={{
                borderColor: `${displayColor}99`,
                backgroundColor: "#102c2e",
                boxShadow: `0 18px 36px -18px ${displayColor}66`,
              }}
            >
              <div className="flex items-start justify-between border-b border-teal-900/80 pb-3">
                <div>
                  <span
                    className="text-xs font-black px-2.5 py-0.5 rounded text-white"
                    style={{ backgroundColor: displayColor }}
                  >
                    {doc.roomNumber} • {doc.doctorId}
                  </span>
                  <h2 className="text-lg font-bold text-white mt-2">{doc.name}</h2>
                  <p className="text-xs text-slate-400">{doc.department}</p>
                  <p className="mt-1 text-[11px] font-semibold text-slate-300">
                    Shift: {doc.shiftStart || "09:00"} – {doc.shiftEnd || "18:00"}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    effectiveStatus === "OFF_DUTY"
                      ? "bg-slate-700 text-slate-300"
                      : effectiveStatus === "ON_BREAK"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-emerald-500/20 text-emerald-300"
                  }`}
                >
                  {effectiveStatus.replaceAll("_", " ")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-4">
                <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-700/50">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 block">
                    Now Serving
                  </span>
                  <p className="text-2xl font-black text-white mt-1">
                    {doc.currentVisit ? `#${doc.currentVisit.tokenNumber}` : "—"}
                  </p>
                  <p className="text-xs text-emerald-200 truncate">
                    {doc.currentVisit
                      ? doc.currentVisit.patient.name
                      : effectiveStatus === "OFF_DUTY" ? "Off Duty" : "Room Open"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-700 bg-slate-800/80 p-3.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 block">
                    Next Up
                  </span>
                  <p className="text-2xl font-black text-white mt-1">
                    {doc.nextUp ? `#${doc.nextUp.tokenNumber}` : "—"}
                  </p>
                  <p className="text-xs text-slate-300 truncate">
                    {doc.nextUp
                      ? `${doc.nextUp.patient.name} (${
                          doc.nextUp.recalled ? "RECALLED" : doc.nextUp.priority
                        })`
                      : "Queue Empty"}
                  </p>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}