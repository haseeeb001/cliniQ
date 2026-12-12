import { useEffect, useState } from "react";
import { api } from "../api";
import { Activity, FileText, Search, X, HeartPulse } from "lucide-react";
import PrintDocument from "../components/PrintDocument";

export default function PatientDirectory() {
  const [query, setQuery] = useState("");
  const [patients, setPatients] = useState([]);
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [printDoc, setPrintDoc] = useState(null);

  const fetchPatients = async (value = query) => {
    try {
      const response = await api.get("/patients", { params: { q: value } });
      setPatients(response.data);
      setError("");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not load patient directory");
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => fetchPatients(query), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const openHistory = async (patient) => {
    setSelected(patient);
    setHistory(null);
    try {
      const response = await api.get(`/patients/${patient._id}/history`);
      setHistory(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not load patient history");
      setSelected(null);
    }
  };

  return (
    <section className="mx-auto max-w-6xl space-y-5 px-4 py-8">
      <header className="flex items-center gap-3 rounded-2xl border border-teal-100 bg-white/90 p-5 shadow-sm">
        <div className="rounded-xl bg-gradient-to-br from-teal-800 to-emerald-600 p-3 text-white shadow-sm">
          <HeartPulse className="h-5 w-5" />
        </div>
        <div>
          <p className="clinical-kicker">Clinical records</p>
          <h1 className="text-2xl font-black text-slate-900">Patient Medical Directory</h1>
          <p className="mt-1 text-sm text-slate-500">Search by patient name, phone number, or blood group.</p>
        </div>
      </header>
      <label className="flex max-w-xl items-center gap-2 rounded-xl border border-teal-100 bg-white px-3 py-2.5 shadow-sm">
        <Search className="w-4 h-4 text-slate-400" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search patients..." className="w-full outline-none text-sm" />
      </label>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {patients.map((patient) => (
          <button key={patient._id} onClick={() => openHistory(patient)} className="text-left bg-white rounded-xl border border-stone-200 p-4 hover:border-teal-500 hover:shadow-sm">
            <p className="font-bold text-slate-900">{patient.name}</p>
            <p className="text-sm text-slate-600 mt-1">{patient.phone} · {patient.age} · {patient.gender}</p>
            <p className="text-xs text-slate-500 mt-1">Blood group: {patient.bloodGroup || "Unknown"}</p>
          </button>
        ))}
        {!patients.length && !error && <p className="text-sm text-slate-500">No matching patients found.</p>}
      </div>

      {selected && (
        <div className="fixed inset-0 z-40 bg-slate-950/50 p-3 sm:p-6 flex justify-center items-center">
          <section className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl">
            <header className="sticky top-0 z-10 bg-white border-b border-stone-200 p-5 flex justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-900">{selected.name}</h2>
                <p className="text-sm text-slate-500">{selected.age} · {selected.gender} · {selected.phone} · {selected.bloodGroup}</p>
              </div>
              <button onClick={() => { setSelected(null); setHistory(null); }} className="p-2 self-start rounded-lg hover:bg-stone-100" aria-label="Close patient history"><X className="w-5 h-5" /></button>
            </header>
            {!history ? <p className="p-8 text-slate-500">Loading medical timeline...</p> : (
              <div className="p-5 space-y-5">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-red-50 p-4">
                    <h3 className="text-xs uppercase font-bold text-red-800">Allergies</h3>
                    <p className="text-sm mt-1">{history.patient.allergies?.join(", ") || "None recorded"}</p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-4">
                    <h3 className="text-xs uppercase font-bold text-amber-900">Chronic conditions</h3>
                    <p className="text-sm mt-1">{history.patient.chronicConditions?.join(", ") || "None recorded"}</p>
                  </div>
                </div>
                <div>
                  <h3 className="font-bold flex items-center gap-2 mb-3"><Activity className="w-4 h-4 text-teal-700" /> Chronological medical timeline</h3>
                  <div className="space-y-3">
                    {history.visits.map((visit) => (
                      <article key={visit._id} className="border border-stone-200 rounded-xl p-4">
                        <div className="flex flex-wrap justify-between gap-2">
                          <div>
                            <p className="font-bold">Token #{visit.tokenNumber} · {visit.doctor?.name || visit.doctorId} ({visit.doctor?.department || "Department unavailable"})</p>
                            <p className="text-xs text-slate-500">{new Date(visit.createdAt).toLocaleString()} · {visit.status}</p>
                          </div>
                          {visit.status === "COMPLETED" && <button onClick={() => setPrintDoc({ type: "prescription", data: { ...visit, patient: history.patient } })} className="text-xs font-bold text-teal-800 flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Print Rx</button>}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs mt-3 bg-stone-50 p-3 rounded-lg">
                          <span>BP: {visit.vitals?.bp || "—"}</span><span>Temp: {visit.vitals?.temperature || "—"}</span><span>Weight: {visit.vitals?.weight || "—"}</span><span>Symptoms: {visit.vitals?.symptoms || "—"}</span>
                        </div>
                        {(visit.diagnosis || visit.prescription?.length > 0) && (
                          <div className="mt-3 text-sm"><p><strong>Diagnosis:</strong> {visit.diagnosis || "—"}</p>{visit.prescription?.length > 0 && <p className="mt-1"><strong>Prescription:</strong> {visit.prescription.map((item) => `${item.medicine} ${item.dosage} (${item.frequency}, ${item.duration})`).join(" · ")}</p>}</div>
                        )}
                        {visit.labReportSummary && <p className="mt-3 text-sm"><strong>Lab report:</strong> {visit.labReportSummary} {visit.labReportUrl && <a className="text-teal-800 underline" href={visit.labReportUrl} target="_blank" rel="noreferrer">View report</a>}</p>}
                        {visit.referralReason && <p className="mt-2 text-xs text-slate-600"><strong>Referral from {visit.referredFromDoctor?.name || visit.referredFromDoctorId}:</strong> {visit.referralReason}</p>}
                      </article>
                    ))}
                    {!history.visits.length && <p className="text-sm text-slate-500">No visits recorded.</p>}
                  </div>
                </div>
                <div>
                  <h3 className="font-bold mb-2">Billing invoices</h3>
                  <div className="space-y-2">
                    {history.invoices.map((invoice) => (
                      <div key={invoice._id} className="flex items-center justify-between border border-stone-200 rounded-lg p-3 text-sm">
                        <span>{invoice.invoiceNumber} · {new Date(invoice.createdAt).toLocaleDateString()} · ₹{invoice.grandTotal}</span>
                        <button onClick={() => setPrintDoc({ type: "invoice", data: { ...invoice, patient: history.patient } })} className="text-xs text-teal-800 font-bold">Print receipt</button>
                      </div>
                    ))}
                    {!history.invoices.length && <p className="text-sm text-slate-500">No invoices recorded.</p>}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
      {printDoc && <PrintDocument type={printDoc.type} data={printDoc.data} onClose={() => setPrintDoc(null)} />}
    </section>
  );
}
