import { useState, useEffect } from "react";
import { api, socket } from "../api";
import { Search, Clock, FileText, UserCheck } from "lucide-react";
import PrintDocument from "../components/PrintDocument";

export default function PatientTracker() {
  const [tokenInput, setTokenInput] = useState("");
  const [activeToken, setActiveToken] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [printVisit, setPrintVisit] = useState(null);

  const fetchTokenStatus = async (num) => {
    if (!num) return;
    try {
      const res = await api.get(`/track/${num}`);
      setData(res.data);
      setError("");
    } catch (err) {
      setData(null);
      setError(err.response?.data?.error || "Token not found");
    }
  };

  useEffect(() => {
    if (!activeToken) return;
    const refresh = () => fetchTokenStatus(activeToken);
    socket.on("queueUpdated", refresh);
    return () => socket.off("queueUpdated", refresh);
  }, [activeToken]);

  const handleSearch = (e) => {
    e.preventDefault();
    setActiveToken(tokenInput.trim());
    fetchTokenStatus(tokenInput.trim());
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="rounded-2xl border border-teal-100 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-800 to-emerald-600 text-white shadow-sm">
          <UserCheck className="w-6 h-6" />
        </div>
        <p className="clinical-kicker">Patient services</p>
        <h1 className="text-2xl font-black text-slate-900">Patient Live Token & Rx Portal</h1>
        <p className="text-sm text-slate-500 mt-1">
          Enter your token number to track live queue position and view digital prescriptions
        </p>

        <form onSubmit={handleSearch} className="flex gap-2 max-w-md mx-auto mt-5">
          <input
            type="number"
            placeholder="Enter Token # (e.g. 101)"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            required
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm cursor-pointer"
          >
            <Search className="w-4 h-4" /> Track
          </button>
        </form>

        {error && <p className="text-xs font-bold text-red-600 mt-3">{error}</p>}
      </div>

      {data && (
        <div className="space-y-5">
          {/* Live Status Card */}
          <div className="rounded-2xl border border-teal-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <div>
                <span className="text-xs font-bold uppercase text-teal-700">
                  {data.doctor.department} • {data.doctor.roomNumber}
                </span>
                <h2 className="text-2xl font-black text-slate-900">
                  Token #{data.visit.tokenNumber} — {data.visit.patient.name}
                </h2>
                <p className="text-xs text-slate-500">Consulting: {data.doctor.name}</p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-black bg-slate-900 text-white">
                {data.visit.status}
              </span>
            </div>

            {data.visit.status === "WAITING" ? (
              <div className="grid grid-cols-2 gap-4 pt-4">
                <div className="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200 text-center">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Live Queue Position
                  </span>
                  <p className="text-3xl font-black text-teal-800 mt-1">#{data.position}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200 text-center">
                  <span className="text-xs font-bold uppercase text-slate-500 flex items-center justify-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Est. Wait Time
                  </span>
                  <p className="text-3xl font-black text-slate-900 mt-1">
                    {data.estimatedWaitMinutes} mins
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm font-semibold text-slate-700 pt-4">
                {data.visit.status === "IN_CONSULTATION"
                  ? `Please proceed inside ${data.doctor.roomNumber} now.`
                  : data.visit.status === "SKIPPED"
                  ? "Your turn was skipped. Please notify the Reception Desk to be recalled."
                  : "This consultation has been completed."}
              </p>
            )}
          </div>

          {/* Completed Digital Prescriptions */}
          {data.pastVisits?.length > 0 && (
            <div className="space-y-4 rounded-2xl border border-teal-100 bg-white p-6 shadow-sm">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-teal-700" /> Digital Prescriptions & Medical Records
              </h3>
              {data.pastVisits.map((pv) => (
                <div
                  key={pv._id}
                  className="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200 space-y-2"
                >
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-teal-800">
                      Token #{pv.tokenNumber} • Diagnosis: {pv.diagnosis || "General Checkup"}
                    </span>
                    <span className="text-slate-500">
                      {new Date(pv.completedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <button
                    onClick={() => setPrintVisit({ ...pv, patient: data.visit.patient })}
                    className="text-xs font-bold text-teal-800 hover:underline"
                  >
                    Print Rx
                  </button>
                  {pv.clinicalNotes && (
                    <p className="text-xs text-slate-600">Notes: {pv.clinicalNotes}</p>
                  )}
                  {pv.prescription?.length > 0 && (
                    <div className="pt-1 space-y-1">
                      {pv.prescription.map((med, i) => (
                        <div
                          key={i}
                          className="text-xs bg-white px-3 py-1.5 rounded-lg border border-stone-200 flex justify-between"
                        >
                          <strong>
                            {med.medicine} ({med.dosage})
                          </strong>
                          <span className="text-slate-600">
                            {med.frequency} • {med.duration}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {printVisit && <PrintDocument type="prescription" data={printVisit} onClose={() => setPrintVisit(null)} />}
        </div>
      )}
    </div>
  );
}