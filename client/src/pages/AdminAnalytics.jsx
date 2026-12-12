import { useState, useEffect } from "react";
import { api, socket } from "../api";
import {
  BarChart3,
  IndianRupee,
  Users,
  AlertCircle,
  CheckCircle2,
  Download,
} from "lucide-react";
import PrintDocument from "../components/PrintDocument";
import DoctorRosterManager from "./DoctorRosterManager";

const LEDGER_COLUMNS = [
  "Invoice Number",
  "Date & Time",
  "Token #",
  "Patient Name",
  "Patient Phone",
  "Doctor ID & Name",
  "Department",
  "Priority Tier",
  "Base Fee (INR)",
  "Emergency Surcharge (INR)",
  "Taxable Value (INR)",
  "GST @ 0% Healthcare Exempt (INR)",
  "Grand Total (INR)",
  "Payment Mode",
  "Payment Status",
];

const todayLocal = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function AdminAnalytics() {
  const [summary, setSummary] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [staff, setStaff] = useState([]);
  const [message, setMessage] = useState("");
  const [printDoc, setPrintDoc] = useState(null);
  const [ledgerDate, setLedgerDate] = useState(todayLocal);
  const [allLedgerDates, setAllLedgerDates] = useState(false);
  const [ledgerRows, setLedgerRows] = useState([]);
  const [ledgerSummary, setLedgerSummary] = useState(null);
  const [ledgerLoaded, setLedgerLoaded] = useState(false);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerToast, setLedgerToast] = useState("");
  const [newDoctor, setNewDoctor] = useState({
    doctorId: "", name: "", qualification: "", department: "", roomNumber: "", avgConsultMinutes: 10, baseFee: 500,
  });
  const [newStaff, setNewStaff] = useState({
    name: "", email: "", password: "", role: "RECEPTION", linkedDoctorId: "",
  });

  const fetchManagementData = async () => {
    try {
      const [doctorResponse, staffResponse] = await Promise.all([api.get("/doctors"), api.get("/users")]);
      setDoctors(doctorResponse.data);
      setStaff(staffResponse.data);
    } catch (err) {
      setMessage(err.response?.data?.error || "Could not load management data");
    }
  };

  const fetchSummary = async () => {
    try {
      const res = await api.get("/analytics/summary");
      setSummary(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchSummary();
    fetchManagementData();
    socket.on("queueUpdated", fetchSummary);
    return () => socket.off("queueUpdated", fetchSummary);
  }, []);

  const addDoctor = async (event) => {
    event.preventDefault();
    try {
      await api.post("/doctors", {
        ...newDoctor,
        avgConsultMinutes: Number(newDoctor.avgConsultMinutes),
        baseFee: Number(newDoctor.baseFee),
      });
      setNewDoctor({ doctorId: "", name: "", qualification: "", department: "", roomNumber: "", avgConsultMinutes: 10, baseFee: 500 });
      setMessage("Doctor or room added");
      fetchManagementData();
    } catch (err) {
      setMessage(err.response?.data?.error || "Could not add doctor or room");
    }
  };

  const updateDoctor = async (doctor) => {
    try {
      await api.put(`/doctors/${doctor.doctorId}`, {
        baseFee: Number(doctor.baseFee),
        roomNumber: doctor.roomNumber,
        avgConsultMinutes: Number(doctor.avgConsultMinutes),
      });
      setMessage(`${doctor.name} updated`);
      fetchManagementData();
    } catch (err) {
      setMessage(err.response?.data?.error || "Could not update doctor");
    }
  };

  const addStaff = async (event) => {
    event.preventDefault();
    try {
      await api.post("/auth/register", {
        ...newStaff,
        linkedDoctorId: ["DOCTOR", "TECHNICIAN"].includes(newStaff.role) ? newStaff.linkedDoctorId : null,
      });
      setNewStaff({ name: "", email: "", password: "", role: "RECEPTION", linkedDoctorId: "" });
      setMessage("Staff account created");
      fetchManagementData();
    } catch (err) {
      setMessage(err.response?.data?.error || "Could not create staff account");
    }
  };

  const deleteDoctor = async (doctorId) => {
    if (!window.confirm(`Remove room ${doctorId}?`)) return;
    try {
      await api.delete(`/doctors/${doctorId}`);
      setMessage("Doctor or room removed");
      fetchManagementData();
    } catch (err) {
      setMessage(err.response?.data?.error || "Could not remove doctor");
    }
  };

  const deleteStaff = async (staffId) => {
    if (!window.confirm("Delete this staff account?")) return;
    try {
      await api.delete(`/users/${staffId}`);
      setMessage("Staff account deleted");
      fetchManagementData();
    } catch (err) {
      setMessage(err.response?.data?.error || "Could not delete staff account");
    }
  };

  const exportLedger = async () => {
    setLedgerLoading(true);
    try {
      const { data } = await api.get("/analytics/export-ledger", {
        params: allLedgerDates ? {} : { date: ledgerDate },
      });
      setLedgerRows(data.rows);
      setLedgerSummary(data.summary);
      setLedgerLoaded(true);

      const escapeCsv = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
      const summaryRow = Array(LEDGER_COLUMNS.length).fill("");
      summaryRow[0] = "SUMMARY TOTALS";
      summaryRow[8] = data.summary.totalBase;
      summaryRow[9] = data.summary.totalSurcharge;
      summaryRow[10] = data.summary.totalBase + data.summary.totalSurcharge;
      summaryRow[11] = 0;
      summaryRow[12] = data.summary.grandTotal;
      const csv = [
        LEDGER_COLUMNS,
        ...data.rows.map((row) => LEDGER_COLUMNS.map((column) => row[column])),
        summaryRow,
      ].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
      const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
      const objectUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");
      downloadLink.href = objectUrl;
      downloadLink.download = `ClinIQ_Audit_Ledger_${allLedgerDates ? "all-dates" : ledgerDate}.csv`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      URL.revokeObjectURL(objectUrl);
      setLedgerToast(`Ledger exported · ${data.summary.totalInvoices} invoices`);
      window.setTimeout(() => setLedgerToast(""), 3500);
    } catch (error) {
      setMessage(error.response?.data?.error || "Could not export the audit ledger");
    } finally {
      setLedgerLoading(false);
    }
  };

  const editDoctor = (doctorId, field, value) => {
    setDoctors((current) => current.map((doctor) => doctor.doctorId === doctorId ? { ...doctor, [field]: value } : doctor));
  };

  if (!summary) {
    return <div className="p-10 text-center text-slate-500">Loading clinic analytics...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-100 bg-white/90 p-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-gradient-to-br from-teal-800 to-emerald-600 p-2.5 text-white shadow-sm">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <p className="clinical-kicker">Administration · clinic insights</p>
            <h1 className="text-xl font-bold text-slate-900">
              Clinic Operations & End-of-Day Summary
            </h1>
            <p className="text-xs text-slate-500">
              Real-time footfall, wait-time performance, and itemized billing ledger
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <select
              value={allLedgerDates ? "all" : "date"}
              onChange={(event) => setAllLedgerDates(event.target.value === "all")}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-2"
              aria-label="Ledger date range"
            >
              <option value="date">Specific date</option>
              <option value="all">All Dates</option>
            </select>
            {!allLedgerDates && (
              <input
                type="date"
                value={ledgerDate}
                onChange={(event) => setLedgerDate(event.target.value)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                aria-label="Ledger date"
              />
            )}
          </label>
          <button
            type="button"
            onClick={exportLedger}
            disabled={ledgerLoading || (!allLedgerDates && !ledgerDate)}
            className="flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2.5 text-xs font-black text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {ledgerLoading ? "Preparing Ledger..." : "Export Day Ledger (.CSV)"}
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
          <span className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1">
            <Users className="w-4 h-4 text-teal-700" /> Total Visits Today
          </span>
          <p className="text-3xl font-black text-slate-900 mt-2">{summary.totalPatientsToday}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
          <span className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Consultations Completed
          </span>
          <p className="text-3xl font-black text-emerald-700 mt-2">{summary.completedCount}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
          <span className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1">
            <AlertCircle className="w-4 h-4 text-red-600" /> Emergency Cases
          </span>
          <p className="text-3xl font-black text-red-700 mt-2">{summary.emergencyCount}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
          <span className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1">
            <IndianRupee className="w-4 h-4 text-amber-600" /> Total Revenue Collected
          </span>
          <p className="text-3xl font-black text-slate-900 mt-2">₹{summary.totalRevenue}</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
          <span className="text-xs font-bold uppercase text-slate-500">Payment Mode Split</span>
          <div className="mt-2 space-y-1 text-xs font-semibold text-slate-700">
            {["UPI", "CASH", "CARD"].map((mode) => (
              <p key={mode} className="flex justify-between gap-3">
                <span>{mode}</span>
                <span>₹{summary.byPaymentMode?.[mode] || 0}</span>
              </p>
            ))}
          </div>
        </div>
      </div>

      {ledgerLoaded && (
        <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-4">
            <div>
              <h2 className="font-black text-slate-900">Audit Ledger Preview</h2>
              <p className="text-xs text-slate-500">
                {ledgerSummary.totalInvoices} invoices · Base ₹{ledgerSummary.totalBase} ·
                Surcharge ₹{ledgerSummary.totalSurcharge} · Grand total ₹{ledgerSummary.grandTotal}
              </p>
            </div>
            <span className="text-xs font-bold text-slate-600">
              GST exempt at 0% · UPI ₹{ledgerSummary.byPaymentMode.UPI || 0} ·
              Cash ₹{ledgerSummary.byPaymentMode.CASH || 0} ·
              Card ₹{ledgerSummary.byPaymentMode.CARD || 0}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-slate-600">
                <tr>
                  {["Invoice Number", "Date & Time", "Patient Name", "Doctor ID & Name", "Priority Tier", "Payment Mode", "Grand Total (INR)"].map((column) => (
                    <th key={column} className="whitespace-nowrap px-4 py-2.5">{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {ledgerRows.slice(0, 10).map((row) => (
                  <tr key={row["Invoice Number"]}>
                    <td className="px-4 py-2 font-mono">{row["Invoice Number"]}</td>
                    <td className="whitespace-nowrap px-4 py-2">{row["Date & Time"]}</td>
                    <td className="px-4 py-2">{row["Patient Name"]}</td>
                    <td className="px-4 py-2">{row["Doctor ID & Name"]}</td>
                    <td className="px-4 py-2">{row["Priority Tier"]}</td>
                    <td className="px-4 py-2">{row["Payment Mode"]}</td>
                    <td className="px-4 py-2 font-bold">₹{row["Grand Total (INR)"]}</td>
                  </tr>
                ))}
                {ledgerRows.length === 0 && (
                  <tr><td colSpan="7" className="px-4 py-6 text-center text-slate-500">No invoices for this date range.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Doctor Performance Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
            Doctor & Lab Performance Breakdown
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAF8F5] text-xs uppercase text-slate-600 border-b border-stone-200">
              <tr>
                <th className="px-6 py-3">ID</th>
                <th className="px-6 py-3">Doctor / Specialist</th>
                <th className="px-6 py-3">Department</th>
                <th className="px-6 py-3">Patients Seen</th>
                <th className="px-6 py-3">Currently Waiting</th>
                <th className="px-6 py-3">Avg Wait Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {summary.doctorStats.map((doc) => (
                <tr key={doc.doctorId} className="hover:bg-stone-50">
                  <td className="px-6 py-3.5 font-black text-teal-800">{doc.doctorId}</td>
                  <td className="px-6 py-3.5 font-bold text-slate-900">{doc.name}</td>
                  <td className="px-6 py-3.5 text-slate-600">{doc.department}</td>
                  <td className="px-6 py-3.5 font-bold text-emerald-700">{doc.patientsSeen}</td>
                  <td className="px-6 py-3.5 text-slate-700">{doc.waitingCount}</td>
                  <td className="px-6 py-3.5 font-semibold text-slate-900">
                    {doc.avgWaitMinutes} mins
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <DoctorRosterManager
        doctors={doctors}
        onDoctorChange={editDoctor}
        onRefresh={fetchManagementData}
        onMessage={setMessage}
      />

      {/* Recent Invoices */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
            Recent Billing & Invoices
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAF8F5] text-xs uppercase text-slate-600 border-b border-stone-200">
              <tr>
                <th className="px-6 py-3">Invoice #</th>
                <th className="px-6 py-3">Patient</th>
                <th className="px-6 py-3">Service Description</th>
                <th className="px-6 py-3">Surcharge</th>
                <th className="px-6 py-3">Total Paid</th>
                <th className="px-6 py-3">Mode</th>
                <th className="px-6 py-3">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {summary.recentInvoices.map((inv) => (
                <tr key={inv._id} className="hover:bg-stone-50">
                  <td className="px-6 py-3.5 font-mono font-bold text-slate-900">
                    {inv.invoiceNumber}
                  </td>
                  <td className="px-6 py-3.5 font-semibold text-slate-800">
                    {inv.patient?.name}
                  </td>
                  <td className="px-6 py-3.5 text-slate-600">{inv.items[0]?.description}</td>
                  <td className="px-6 py-3.5 text-red-600 font-semibold">
                    {inv.items[0]?.surchargeAmount > 0 ? `+₹${inv.items[0].surchargeAmount}` : "₹0"}
                  </td>
                  <td className="px-6 py-3.5 font-black text-emerald-700">₹{inv.grandTotal}</td>
                  <td className="px-6 py-3.5 text-xs font-bold text-slate-600">
                    {inv.paymentMethod}
                  </td>
                  <td className="px-6 py-3.5"><button onClick={() => setPrintDoc({ type: "invoice", data: inv })} className="text-xs font-bold text-teal-800 hover:underline">Print Receipt</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-5">
        <div>
          <h2 className="text-lg font-black">Staff & Doctor Management</h2>
          <p className="text-xs text-slate-500">Manage clinic rooms, consultation details, and staff access.</p>
        </div>
        {message && <p className="text-sm font-semibold text-teal-800">{message}</p>}
        <form onSubmit={addDoctor} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <input required placeholder="Doctor ID (e.g. D7)" value={newDoctor.doctorId} onChange={(event) => setNewDoctor({ ...newDoctor, doctorId: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input required placeholder="Doctor / staff name" value={newDoctor.name} onChange={(event) => setNewDoctor({ ...newDoctor, name: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input required placeholder="Qualification" value={newDoctor.qualification} onChange={(event) => setNewDoctor({ ...newDoctor, qualification: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input required placeholder="Department" value={newDoctor.department} onChange={(event) => setNewDoctor({ ...newDoctor, department: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input required placeholder="Room number" value={newDoctor.roomNumber} onChange={(event) => setNewDoctor({ ...newDoctor, roomNumber: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input required type="number" min="1" placeholder="Consult minutes" value={newDoctor.avgConsultMinutes} onChange={(event) => setNewDoctor({ ...newDoctor, avgConsultMinutes: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input required type="number" min="0" placeholder="Base fee" value={newDoctor.baseFee} onChange={(event) => setNewDoctor({ ...newDoctor, baseFee: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <button className="rounded-lg bg-teal-700 text-white text-sm font-bold px-3 py-2">Add Doctor / Room</button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead><tr className="border-b text-xs uppercase text-slate-500"><th className="p-2">Doctor / ID</th><th className="p-2">Fee</th><th className="p-2">Room</th><th className="p-2">Minutes</th><th className="p-2">Actions</th></tr></thead>
            <tbody>{doctors.map((doctor) => <tr key={doctor.doctorId} className="border-b">
              <td className="p-2"><strong>{doctor.name}</strong><span className="block text-xs text-slate-500">{doctor.doctorId} · {doctor.department}</span></td>
              <td className="p-2"><input type="number" min="0" value={doctor.baseFee} onChange={(event) => editDoctor(doctor.doctorId, "baseFee", event.target.value)} className="w-24 rounded border px-2 py-1" /></td>
              <td className="p-2"><input value={doctor.roomNumber} onChange={(event) => editDoctor(doctor.doctorId, "roomNumber", event.target.value)} className="w-28 rounded border px-2 py-1" /></td>
              <td className="p-2"><input type="number" min="1" value={doctor.avgConsultMinutes} onChange={(event) => editDoctor(doctor.doctorId, "avgConsultMinutes", event.target.value)} className="w-20 rounded border px-2 py-1" /></td>
              <td className="p-2 whitespace-nowrap"><button onClick={() => updateDoctor(doctor)} className="font-bold text-teal-800 mr-3">Save</button><button onClick={() => deleteDoctor(doctor.doctorId)} className="font-bold text-red-700">Remove</button></td>
            </tr>)}</tbody>
          </table>
        </div>
        <form onSubmit={addStaff} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2 border-t border-stone-200 pt-5">
          <input required placeholder="Staff name" value={newStaff.name} onChange={(event) => setNewStaff({ ...newStaff, name: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input required type="email" placeholder="Email" value={newStaff.email} onChange={(event) => setNewStaff({ ...newStaff, email: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input required minLength="6" type="password" placeholder="Temporary password" value={newStaff.password} onChange={(event) => setNewStaff({ ...newStaff, password: event.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <select value={newStaff.role} onChange={(event) => setNewStaff({ ...newStaff, role: event.target.value, linkedDoctorId: "" })} className="px-3 py-2 border rounded-lg text-sm bg-white"><option>RECEPTION</option><option>DOCTOR</option><option>TECHNICIAN</option><option>ADMIN</option></select>
          {["DOCTOR", "TECHNICIAN"].includes(newStaff.role) && <select required value={newStaff.linkedDoctorId} onChange={(event) => setNewStaff({ ...newStaff, linkedDoctorId: event.target.value })} className="px-3 py-2 border rounded-lg text-sm bg-white"><option value="">Assign room</option>{doctors.map((doctor) => <option key={doctor.doctorId} value={doctor.doctorId}>{doctor.doctorId} · {doctor.name}</option>)}</select>}
          <button className="rounded-lg bg-slate-900 text-white text-sm font-bold px-3 py-2">Create Staff Account</button>
        </form>
        <div className="space-y-2">
          {staff.map((user) => <div key={user._id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-stone-50 p-3 text-sm">
            <span><strong>{user.name}</strong> · {user.email} · {user.role}{user.linkedDoctorId ? ` · ${user.linkedDoctorId}` : ""}</span>
            <button onClick={() => deleteStaff(user._id)} className="text-xs font-bold text-red-700">Delete Account</button>
          </div>)}
        </div>
      </section>
      {printDoc && <PrintDocument type={printDoc.type} data={printDoc.data} onClose={() => setPrintDoc(null)} />}
      {ledgerToast && (
        <div role="status" className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-xl">
          {ledgerToast}
        </div>
      )}
    </div>
  );
}