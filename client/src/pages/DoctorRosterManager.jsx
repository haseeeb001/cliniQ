import { useState } from "react";
import { api } from "../api";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DEFAULT_WORKING_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function DoctorRosterManager({
  doctors,
  onDoctorChange,
  onRefresh,
  onMessage,
}) {
  const [handoverTargets, setHandoverTargets] = useState({});
  const [busyDoctorId, setBusyDoctorId] = useState("");

  const saveShift = async (doctor) => {
    setBusyDoctorId(doctor.doctorId);
    try {
      await api.patch(`/doctors/${doctor.doctorId}/roster`, {
        shiftStart: doctor.shiftStart || "09:00",
        shiftEnd: doctor.shiftEnd || "18:00",
        workingDays: doctor.workingDays || DEFAULT_WORKING_DAYS,
        autoShiftSync: doctor.autoShiftSync !== false,
      });
      onMessage(`${doctor.name} shift saved`);
      onRefresh();
    } catch (error) {
      onMessage(error.response?.data?.error || "Could not save shift schedule");
    } finally {
      setBusyDoctorId("");
    }
  };

  const handover = async (doctor) => {
    const targetDoctorId = handoverTargets[doctor.doctorId];
    if (!targetDoctorId) return;
    setBusyDoctorId(doctor.doctorId);
    try {
      const { data } = await api.post(`/doctors/${doctor.doctorId}/handover`, {
        targetDoctorId,
      });
      onMessage(
        `Shift handover complete: ${data.transferredCount} waiting patients transferred to ${targetDoctorId}`
      );
      onRefresh();
    } catch (error) {
      onMessage(error.response?.data?.error || "Could not complete shift handover");
    } finally {
      setBusyDoctorId("");
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-black text-slate-900">Doctor Roster & Shift Schedule</h2>
        <p className="text-xs text-slate-500">
          Set working days and hours; automatic shift sync marks rooms off duty outside their schedule.
        </p>
      </div>
      <div className="space-y-3">
        {doctors.map((doctor) => {
          const workingDays = doctor.workingDays || DEFAULT_WORKING_DAYS;
          const targets = doctors.filter((target) =>
            target.doctorId !== doctor.doctorId &&
            target.department === doctor.department &&
            target.status === "AVAILABLE" &&
            target.effectiveStatus !== "OFF_DUTY"
          );
          const effectiveStatus = doctor.effectiveStatus || doctor.status;

          return (
            <article key={doctor.doctorId} className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-black text-slate-900">{doctor.name}</h3>
                  <p className="text-xs text-slate-600">{doctor.doctorId} · {doctor.department} · {doctor.roomNumber}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                  effectiveStatus === "OFF_DUTY"
                    ? "bg-slate-200 text-slate-700"
                    : effectiveStatus === "ON_BREAK"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                }`}>
                  {effectiveStatus.replaceAll("_", " ")}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="text-xs font-bold text-slate-700">
                  Shift starts
                  <input
                    type="time"
                    value={doctor.shiftStart || "09:00"}
                    onChange={(event) => onDoctorChange(doctor.doctorId, "shiftStart", event.target.value)}
                    className="mt-1 block rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-bold text-slate-700">
                  Shift ends
                  <input
                    type="time"
                    value={doctor.shiftEnd || "18:00"}
                    onChange={(event) => onDoctorChange(doctor.doctorId, "shiftEnd", event.target.value)}
                    className="mt-1 block rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                  />
                </label>
                <div className="min-w-[280px] flex-1">
                  <p className="mb-1.5 text-xs font-bold text-slate-700">Working days</p>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((day) => {
                      const selected = workingDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onDoctorChange(
                            doctor.doctorId,
                            "workingDays",
                            selected
                              ? workingDays.filter((workingDay) => workingDay !== day)
                              : [...workingDays, day]
                          )}
                          className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                            selected
                              ? "border-teal-700 bg-teal-700 text-white"
                              : "border-stone-300 bg-white text-slate-600"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="flex items-center gap-2 pb-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={doctor.autoShiftSync !== false}
                    onChange={(event) => onDoctorChange(doctor.doctorId, "autoShiftSync", event.target.checked)}
                    className="h-4 w-4 accent-teal-700"
                  />
                  Auto shift sync
                </label>
                <button
                  type="button"
                  onClick={() => saveShift(doctor)}
                  disabled={busyDoctorId === doctor.doctorId}
                  className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-black text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  Save Shift
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-200 pt-3">
                <span className="text-xs font-bold text-slate-700">Shift handover</span>
                <select
                  value={handoverTargets[doctor.doctorId] || ""}
                  onChange={(event) => setHandoverTargets((current) => ({
                    ...current,
                    [doctor.doctorId]: event.target.value,
                  }))}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">Select on-duty colleague</option>
                  {targets.map((target) => (
                    <option key={target.doctorId} value={target.doctorId}>
                      {target.doctorId} · {target.name} ({target.waitingCount || 0} waiting)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handover(doctor)}
                  disabled={!handoverTargets[doctor.doctorId] || busyDoctorId === doctor.doctorId}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-black text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                >
                  Transfer Queue & Set Off Duty
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
