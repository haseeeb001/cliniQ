import { useEffect, useState } from "react";
import { api, socket } from "../api";
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Coffee,
  FileText,
  HeartPulse,
  Play,
  Plus,
  Printer,
  ScanLine,
  SkipForward,
  Trash2,
  UserRound,
} from "lucide-react";
import PrintDocument from "../components/PrintDocument";

const SCAN_MODES = [
  "Chest PA View",
  "Knee AP/Lateral",
  "Spine X-Ray",
  "Ultrasound Abdomen",
  "ECG",
  "Blood Panel",
];

const COMMON_MEDICINES = [
  "Paracetamol",
  "Cetirizine",
  "Amoxicillin",
  "Ibuprofen",
  "Omeprazole",
  "ORS",
];

const FREQUENCIES = ["1-0-1", "1-1-1", "0-0-1", "SOS"];

const NOTE_TEMPLATES = {
  "General Medicine": [
    { label: "Viral Fever", diagnosis: "Viral fever", notes: "Hydration, rest, and symptomatic treatment advised." },
    { label: "URI", diagnosis: "Upper respiratory infection", notes: "Assess respiratory symptoms and provide supportive care." },
    { label: "Hypertension Review", diagnosis: "Hypertension review", notes: "Review blood pressure control and current medication adherence." },
  ],
  Orthopedics: [
    { label: "Sprain / Fracture Assessment", diagnosis: "Musculoskeletal injury assessment", notes: "Assess injury mechanism, range of motion, and imaging requirements." },
    { label: "Physiotherapy", diagnosis: "Musculoskeletal condition", notes: "Discuss mobility, rehabilitation, and physiotherapy plan." },
    { label: "Joint Pain", diagnosis: "Joint pain", notes: "Assess pain location, duration, mobility, and associated symptoms." },
  ],
  Pediatrics: [
    { label: "Weight-based Dosing", diagnosis: "Pediatric assessment", notes: "Confirm current weight and use an age-appropriate, weight-based medication plan." },
    { label: "Immunization Check", diagnosis: "Immunization review", notes: "Review immunization history and due vaccinations with caregiver." },
    { label: "Pediatric Fever", diagnosis: "Pediatric fever", notes: "Assess fever duration, hydration, and associated warning signs." },
  ],
  Dermatology: [
    { label: "Topical Regimen", diagnosis: "Dermatologic condition", notes: "Review affected area and provide a clear topical application regimen." },
    { label: "Dermatitis", diagnosis: "Dermatitis", notes: "Document distribution, potential triggers, and skin-care guidance." },
    { label: "Patch Test", diagnosis: "Patch test evaluation", notes: "Document suspected contact triggers and patch test plan." },
  ],
};

function priorityStyle(visit) {
  if (visit.priority === "EMERGENCY") return "bg-red-100 text-red-800";
  if (visit.recalled) return "bg-amber-100 text-amber-800";
  if (visit.priority === "NORMAL" && visit.skippedTurns >= 3) return "bg-purple-100 text-purple-800";
  if (visit.priority === "SENIOR") return "bg-blue-100 text-blue-800";
  return "bg-stone-200 text-slate-700";
}

function priorityLabel(visit) {
  if (visit.recalled) return "RECALLED";
  if (visit.priority === "NORMAL" && visit.skippedTurns >= 3) return "ANTI-STARVATION";
  return visit.priority;
}

function SafetyAlerts({ patient, diagnostic = false }) {
  const alerts = [];
  if (patient.age < 18) alerts.push("Pediatric patient");
  if (patient.age >= 60) alerts.push("Senior patient");
  if (diagnostic && patient.gender === "Female" && patient.age >= 12 && patient.age <= 55) {
    alerts.push("Pregnancy status not documented — confirm before imaging");
  }

  return (
    <div className="space-y-2">
      {patient.allergies?.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p><strong>Allergy alert:</strong> {patient.allergies.join(", ")}</p>
        </div>
      )}
      {patient.chronicConditions?.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <strong>Chronic conditions:</strong> {patient.chronicConditions.join(", ")}
        </div>
      )}
      {alerts.map((alert) => (
        <div key={alert} className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs font-semibold text-orange-900">
          {alert}
        </div>
      ))}
    </div>
  );
}

function WaitingQueue({ doctor, referralDoctors, onSkip, diagnostic = false }) {
  const queue = doctor.waitingQueue || [];
  const doctorsById = new Map(referralDoctors.map((item) => [item.doctorId, item]));

  return (
    <aside className={`rounded-2xl border p-5 shadow-sm ${diagnostic ? "border-indigo-200 bg-indigo-50/50" : "border-stone-200 bg-white"}`}>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-black text-slate-900">{diagnostic ? "Incoming Scan Orders" : "Prioritized Waiting Room"}</h2>
          <p className="text-xs text-slate-500">{queue.length} waiting · priority-sorted live queue</p>
        </div>
        <span className={`rounded-lg px-2.5 py-1 text-xs font-black ${diagnostic ? "bg-indigo-100 text-indigo-900" : "bg-teal-100 text-teal-900"}`}>
          {queue.length}
        </span>
      </div>
      {queue.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white/70 p-6 text-center text-sm text-slate-500">
          No {diagnostic ? "scan orders" : "patients"} waiting.
        </div>
      ) : (
        <div className="space-y-2.5">
          {queue.map((visit, index) => {
            const referringDoctor = doctorsById.get(visit.referredFromDoctorId);
            return (
              <article key={visit._id} className="rounded-xl border border-stone-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-500">#{index + 1} · Token #{visit.tokenNumber}</p>
                    <p className="mt-0.5 font-bold text-slate-900">{visit.patient?.name}</p>
                    <p className="text-xs text-slate-600">{visit.patient?.age}y · {visit.patient?.gender}</p>
                  </div>
                  <span className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-black ${priorityStyle(visit)}`}>
                    {priorityLabel(visit)}
                  </span>
                </div>
                {diagnostic && (
                  <div className="mt-2 border-t border-stone-100 pt-2 text-xs text-slate-600">
                    <p><strong>From:</strong> {referringDoctor?.name || visit.referredFromDoctorId || "Walk-in"}</p>
                    <p className="mt-1"><strong>Order:</strong> {visit.referralReason || visit.vitals?.symptoms || "No instructions recorded"}</p>
                  </div>
                )}
                <button onClick={() => onSkip(visit._id)} className="mt-2 flex items-center gap-1 text-xs font-bold text-amber-800 hover:underline">
                  <SkipForward className="h-3.5 w-3.5" /> Mark absent
                </button>
              </article>
            );
          })}
        </div>
      )}
    </aside>
  );
}

export default function DoctorWorkspace({ currentUser }) {
  const [doctors, setDoctors] = useState([]);
  const [referralDoctors, setReferralDoctors] = useState([]);
  const [adminSelectedDoctorId, setAdminSelectedDoctorId] = useState("D3");
  const [diagnosis, setDiagnosis] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [prescription, setPrescription] = useState([]);
  const [referralTargetId, setReferralTargetId] = useState("T1");
  const [referralNotes, setReferralNotes] = useState("");
  const [urgentReferral, setUrgentReferral] = useState(false);
  const [referralMessage, setReferralMessage] = useState("");
  const [labReportSummary, setLabReportSummary] = useState("");
  const [labReportUrl, setLabReportUrl] = useState("");
  const [scanModality, setScanModality] = useState("");
  const [patientHistoryVisits, setPatientHistoryVisits] = useState([]);
  const [printVisit, setPrintVisit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverTargetId, setHandoverTargetId] = useState("");
  const [handoverSaving, setHandoverSaving] = useState(false);
  const [displayColorSaving, setDisplayColorSaving] = useState(false);

  const selectedDoctorId = currentUser?.role === "ADMIN"
    ? adminSelectedDoctorId
    : currentUser?.linkedDoctorId || "";

  const fetchDoctors = async () => {
    try {
      const [doctorResponse, referralResponse] = await Promise.all([
        api.get("/doctors"),
        api.get("/referral-targets"),
      ]);
      setDoctors(doctorResponse.data);
      setReferralDoctors(referralResponse.data);
    } catch (error) {
      console.error("Could not refresh doctor queues:", error);
    }
  };

  useEffect(() => {
    fetchDoctors();
    socket.on("queueUpdated", fetchDoctors);
    return () => socket.off("queueUpdated", fetchDoctors);
  }, []);

  const activeDoctor = doctors.find((doctor) => doctor.doctorId === selectedDoctorId);
  const currentVisit = activeDoctor?.currentVisit;
  const isDiagnosticRoom = selectedDoctorId === "T1" ||
    activeDoctor?.department === "X-Ray & Scanning" ||
    currentVisit?.visitType === "DIAGNOSTIC";

  useEffect(() => {
    if (!currentVisit?.patient?._id) return;
    let active = true;
    api.get(`/patients/${currentVisit.patient._id}/history`)
      .then(({ data }) => {
        if (active) setPatientHistoryVisits(data.visits || []);
      })
      .catch((error) => console.error("Could not load patient diagnostic history:", error));
    return () => {
      active = false;
    };
  }, [currentVisit?._id, currentVisit?.patient?._id]);

  const clearClinicalForm = () => {
    setDiagnosis("");
    setClinicalNotes("");
    setFollowUpDate("");
    setPrescription([]);
    setReferralNotes("");
    setUrgentReferral(false);
    setReferralMessage("");
    setLabReportSummary("");
    setLabReportUrl("");
    setScanModality("");
  };

  const handleCallNext = async () => {
    try {
      await api.post(`/doctors/${selectedDoctorId}/call-next`);
      clearClinicalForm();
      fetchDoctors();
    } catch (error) {
      alert(error.response?.data?.error || "Could not call the next patient");
    }
  };

  const handleSkipVisit = async (visitId) => {
    try {
      await api.patch(`/visits/${visitId}/skip`);
      fetchDoctors();
    } catch (error) {
      alert(error.response?.data?.error || "Could not mark the patient absent");
    }
  };

  const handleToggleBreak = async () => {
    if (!activeDoctor) return;
    const nextStatus = ["ON_BREAK", "OFF_DUTY"].includes(activeDoctor.status)
      ? "AVAILABLE"
      : "ON_BREAK";
    try {
      await api.patch(`/doctors/${selectedDoctorId}/status`, { status: nextStatus });
      fetchDoctors();
    } catch (error) {
      alert(error.response?.data?.error || "Could not update room status");
    }
  };

  const handleDisplayColorChange = async (displayColor) => {
    if (!activeDoctor) return;
    setDisplayColorSaving(true);
    try {
      await api.patch(`/doctors/${selectedDoctorId}/display-color`, { displayColor });
      fetchDoctors();
    } catch (error) {
      alert(error.response?.data?.error || "Could not update the live display color");
    } finally {
      setDisplayColorSaving(false);
    }
  };

  const handleHandover = async () => {
    if (!activeDoctor || !handoverTargetId) return;
    setHandoverSaving(true);
    try {
      const { data } = await api.post(`/doctors/${selectedDoctorId}/handover`, {
        targetDoctorId: handoverTargetId,
      });
      setReferralMessage(
        `Shift handover complete: ${data.transferredCount} waiting patients transferred to ${handoverTargetId}`
      );
      setHandoverOpen(false);
      setHandoverTargetId("");
      fetchDoctors();
    } catch (error) {
      alert(error.response?.data?.error || "Could not complete shift handover");
    } finally {
      setHandoverSaving(false);
    }
  };

  const addMedication = (medicine = "") => {
    setPrescription((current) => [
      ...current,
      { medicine, dosage: "", frequency: "1-0-1", duration: "" },
    ]);
  };

  const quickAddMedicine = (medicine) => {
    setPrescription((current) => {
      const emptyIndex = current.findIndex((item) => !item.medicine.trim());
      if (emptyIndex === -1) return [...current, { medicine, dosage: "", frequency: "1-0-1", duration: "" }];
      return current.map((item, index) => index === emptyIndex ? { ...item, medicine } : item);
    });
  };

  const updateMedication = (index, field, value) => {
    setPrescription((current) => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [field]: value } : item
    ));
  };

  const removeMedication = (index) => {
    setPrescription((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const saveVisit = async () => {
    if (!currentVisit) return false;
    const cleanPrescription = prescription.filter((item) => item.medicine.trim());
    if (cleanPrescription.some((item) => !item.dosage.trim() || !item.duration.trim())) {
      alert("Complete dosage and duration for each prescribed medicine.");
      return false;
    }
    setSaving(true);
    try {
      await api.post(`/visits/${currentVisit._id}/complete`, {
        diagnosis,
        clinicalNotes,
        prescription: cleanPrescription,
        followUpDate,
      });
      clearClinicalForm();
      fetchDoctors();
      return true;
    } catch (error) {
      alert(error.response?.data?.error || "Failed to save consultation");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteConsultation = async (event) => {
    event.preventDefault();
    await saveVisit();
  };

  const handleReferPatient = async () => {
    if (!currentVisit || !referralTargetId) return;
    try {
      const response = await api.post(`/visits/${currentVisit._id}/refer`, {
        targetDoctorId: referralTargetId,
        isEmergency: urgentReferral,
        referralNotes,
      });
      const target = response.data.doctor;
      setReferralMessage(
        response.data.pendingEnrolment
          ? `Referral recorded for ${target.name}. Patient must enrol at Reception before a token is issued.`
          : `Referred to ${target.name} · Token #${response.data.visit.tokenNumber} · Invoice ₹${response.data.invoice.grandTotal}`
      );
      setReferralNotes("");
      setUrgentReferral(false);
      fetchDoctors();
    } catch (error) {
      alert(error.response?.data?.error || "Could not refer patient");
    }
  };

  const handlePublishScan = async () => {
    if (!currentVisit || !labReportSummary.trim()) return;
    const reportSummary = scanModality
      ? `Modality: ${scanModality}\n${labReportSummary.trim()}`
      : labReportSummary.trim();
    setSaving(true);
    try {
      await api.post(`/visits/${currentVisit._id}/complete`, {
        diagnosis: "Diagnostic Scan Completed",
        clinicalNotes: reportSummary,
        prescription: [],
        labReportSummary: reportSummary,
        labReportUrl,
      });
      clearClinicalForm();
      fetchDoctors();
    } catch (error) {
      alert(error.response?.data?.error || "Could not publish diagnostic report");
    } finally {
      setSaving(false);
    }
  };

  const handleReferBack = async () => {
    if (!currentVisit?.referredFromDoctorId || !labReportSummary.trim()) return;
    const reportSummary = scanModality
      ? `Modality: ${scanModality}\n${labReportSummary.trim()}`
      : labReportSummary.trim();
    setSaving(true);
    try {
      await api.post(`/visits/${currentVisit._id}/complete`, {
        diagnosis: "Diagnostic Scan Completed",
        clinicalNotes: reportSummary,
        prescription: [],
        labReportSummary: reportSummary,
        labReportUrl,
      });
      const response = await api.post(`/visits/${currentVisit._id}/refer`, {
        targetDoctorId: currentVisit.referredFromDoctorId,
        isEmergency: currentVisit.priority === "EMERGENCY",
        referralNotes: `Diagnostic results ready${scanModality ? ` · ${scanModality}` : ""}`,
      });
      clearClinicalForm();
      setReferralMessage(
        response.data.pendingEnrolment
          ? "Results recorded. Patient must enrol at Reception for the return visit token."
          : `Results returned to ordering doctor · Token #${response.data.visit.tokenNumber}`
      );
      fetchDoctors();
    } catch (error) {
      alert(error.response?.data?.error || "Could not return results to the ordering doctor");
    } finally {
      setSaving(false);
    }
  };

  const applyTemplate = (template) => {
    setDiagnosis(template.diagnosis);
    setClinicalNotes(template.notes);
  };

  const previewPrescription = () => {
    if (!currentVisit) return;
    setPrintVisit({
      ...currentVisit,
      patient: currentVisit.patient,
      diagnosis,
      clinicalNotes,
      prescription: prescription.filter((item) => item.medicine.trim()),
      followUpDate,
    });
  };

  if (!selectedDoctorId) {
    return <div className="mx-auto max-w-3xl p-8 text-center text-slate-600">No clinical room is assigned to this staff account.</div>;
  }

  if (!activeDoctor) {
    return <div className="mx-auto max-w-3xl p-8 text-center text-slate-600">Loading assigned clinical room…</div>;
  }

  const previousDiagnostics = patientHistoryVisits.filter((visit) =>
    visit.labReportSummary || visit.labReportUrl
  );
  const templates = NOTE_TEMPLATES[activeDoctor.department] || [];
  const referringDoctor = referralDoctors.find((doctor) =>
    doctor.doctorId === currentVisit?.referredFromDoctorId
  );
  const currentPatientCount = activeDoctor.currentVisit ? 1 : 0;
  const effectiveStatus = activeDoctor.effectiveStatus || activeDoctor.status;
  const handoverTargets = referralDoctors.filter((doctor) =>
    doctor.doctorId !== selectedDoctorId &&
    doctor.department === activeDoctor.department &&
    doctor.status === "AVAILABLE" &&
    doctor.effectiveStatus === "AVAILABLE"
  );

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      <header className={`rounded-2xl border p-5 shadow-sm ${isDiagnosticRoom ? "border-indigo-200 bg-indigo-50/70" : "border-stone-200 bg-white"}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`rounded-xl p-3 text-white ${isDiagnosticRoom ? "bg-indigo-700" : "bg-teal-700"}`}>
              {isDiagnosticRoom ? <ScanLine className="h-5 w-5" /> : <HeartPulse className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-lg px-2.5 py-1 text-xs font-black text-white ${isDiagnosticRoom ? "bg-indigo-700" : "bg-teal-700"}`}>
                  {activeDoctor.doctorId}
                </span>
                <h1 className="text-xl font-black text-slate-900">{activeDoctor.name}</h1>
                <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  {activeDoctor.roomNumber} · {activeDoctor.department}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {isDiagnosticRoom ? "Radiology & Diagnostics Console" : "Physician Consultation & EMR Console"}
                {" · "}{currentPatientCount} active · {activeDoctor.waitingCount || 0} waiting
                {" · Shift "}{activeDoctor.shiftStart || "09:00"}–{activeDoctor.shiftEnd || "18:00"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {currentUser?.role === "ADMIN" && (
              <select
                value={selectedDoctorId}
                onChange={(event) => setAdminSelectedDoctorId(event.target.value)}
                className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold"
                aria-label="Select clinical room"
              >
                {doctors.map((doctor) => (
                  <option key={doctor.doctorId} value={doctor.doctorId}>
                    {doctor.doctorId} · {doctor.name}
                  </option>
                ))}
              </select>
            )}
            <span className={`rounded-lg px-3 py-2 text-xs font-black ${
              effectiveStatus === "OFF_DUTY"
                ? "bg-slate-200 text-slate-700"
                : effectiveStatus === "ON_BREAK"
                  ? "bg-amber-100 text-amber-900"
                  : "bg-emerald-100 text-emerald-900"
            }`}>
              {effectiveStatus.replaceAll("_", " ")}
            </span>
            {["DOCTOR", "TECHNICIAN"].includes(currentUser?.role) && (
              <label className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700">
                <span>Display color</span>
                <input
                  type="color"
                  value={activeDoctor.displayColor || "#0f766e"}
                  disabled={displayColorSaving}
                  onChange={(event) => handleDisplayColorChange(event.target.value)}
                  className="h-7 w-10 cursor-pointer border-0 bg-transparent p-0"
                  aria-label="Live display color"
                />
              </label>
            )}
            <button
              onClick={handleToggleBreak}
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-stone-50"
            >
              <Coffee className="mr-1 inline h-4 w-4" />
              {["ON_BREAK", "OFF_DUTY"].includes(activeDoctor.status) ? "Set Available" : "Take Break"}
            </button>
            <button
              type="button"
              onClick={() => setHandoverOpen(true)}
              className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              Shift Handover
            </button>
            <button
              onClick={handleCallNext}
              disabled={
                !activeDoctor.waitingCount ||
                effectiveStatus === "ON_BREAK" ||
                effectiveStatus === "OFF_DUTY"
              }
              className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50 ${isDiagnosticRoom ? "bg-indigo-700 hover:bg-indigo-800" : "bg-teal-700 hover:bg-teal-800"}`}
            >
              <Play className="h-4 w-4" /> Call Next Patient
            </button>
          </div>
        </div>
      </header>

      {referralMessage && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          {referralMessage}
        </p>
      )}

      {handoverOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="handover-title"
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl"
          >
            <div>
              <h2 id="handover-title" className="text-lg font-black text-slate-900">Shift Handover</h2>
              <p className="text-xs text-slate-600">
                Transfer waiting patients from {activeDoctor.doctorId} to an available colleague in {activeDoctor.department}, then mark this room off duty.
              </p>
            </div>
            <select
              value={handoverTargetId}
              onChange={(event) => setHandoverTargetId(event.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">Select an on-duty colleague</option>
              {handoverTargets.map((doctor) => (
                <option key={doctor.doctorId} value={doctor.doctorId}>
                  {doctor.doctorId} · {doctor.name}
                </option>
              ))}
            </select>
            {handoverTargets.length === 0 && (
              <p className="text-xs font-semibold text-slate-600">No on-duty colleague is currently available in this department.</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHandoverOpen(false)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleHandover}
                disabled={!handoverTargetId || handoverSaving}
                className="rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-black text-white disabled:opacity-50"
              >
                {handoverSaving ? "Transferring..." : "Transfer & Set Off Duty"}
              </button>
            </div>
          </section>
        </div>
      )}

      {isDiagnosticRoom ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="space-y-5 lg:col-span-8">
            {!currentVisit ? (
              <div className="rounded-2xl border border-dashed border-indigo-300 bg-white p-12 text-center">
                <ScanLine className="mx-auto mb-3 h-10 w-10 text-indigo-300" />
                <h2 className="font-bold text-slate-800">No scan order in the lab</h2>
                <p className="mt-1 text-sm text-slate-500">Call the next priority-sorted diagnostic order when ready.</p>
              </div>
            ) : (
              <>
                <article className="space-y-4 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl bg-indigo-100 p-3 text-indigo-800"><UserRound className="h-5 w-5" /></div>
                      <div>
                        <p className="text-xs font-black uppercase tracking-wide text-indigo-800">Incoming Scan Order · Token #{currentVisit.tokenNumber}</p>
                        <h2 className="text-xl font-black text-slate-900">{currentVisit.patient.name}</h2>
                        <p className="text-sm text-slate-600">{currentVisit.patient.age}y · {currentVisit.patient.gender} · {currentVisit.patient.bloodGroup || "Blood group unknown"}</p>
                      </div>
                    </div>
                    <span className={`rounded-full px-3 py-1.5 text-xs font-black ${priorityStyle(currentVisit)}`}>
                      {priorityLabel(currentVisit)}
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-indigo-50 p-3 text-sm">
                      <p className="text-[11px] font-black uppercase text-indigo-800">Referring doctor</p>
                      <p className="mt-1 font-bold text-slate-900">{referringDoctor?.name || currentVisit.referredFromDoctorId || "Walk-in / not specified"}</p>
                    </div>
                    <div className="rounded-xl bg-[#FAF8F5] p-3 text-sm">
                      <p className="text-[11px] font-black uppercase text-slate-600">Requested scan & clinical reason</p>
                      <p className="mt-1 font-semibold text-slate-800">{currentVisit.referralReason || currentVisit.vitals?.symptoms || "No scan instructions recorded."}</p>
                    </div>
                  </div>
                  <SafetyAlerts patient={currentVisit.patient} diagnostic />
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-stone-50 p-3 text-xs sm:grid-cols-4">
                    <p><strong>BP:</strong> {currentVisit.vitals?.bp || "—"}</p>
                    <p><strong>Temp:</strong> {currentVisit.vitals?.temperature || "—"}</p>
                    <p><strong>Weight:</strong> {currentVisit.vitals?.weight || "—"}</p>
                    <p><strong>Symptoms:</strong> {currentVisit.vitals?.symptoms || "—"}</p>
                  </div>
                </article>

                <form onSubmit={(event) => { event.preventDefault(); handlePublishScan(); }} className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-black text-indigo-950">
                      <ScanLine className="h-5 w-5" /> Diagnostic Capture & Report
                    </h2>
                    <p className="mt-1 text-xs text-indigo-900/70">Select the modality, record findings, and publish the result to the medical timeline.</p>
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-black uppercase tracking-wide text-slate-700">Scan modality / view</p>
                    <div className="flex flex-wrap gap-2">
                      {SCAN_MODES.map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setScanModality(mode)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-bold ${scanModality === mode ? "border-indigo-700 bg-indigo-700 text-white" : "border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-100"}`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-black uppercase text-slate-700">Technician findings & impression</label>
                    <textarea
                      required
                      rows="5"
                      value={labReportSummary}
                      onChange={(event) => setLabReportSummary(event.target.value)}
                      placeholder="Record technical observations, findings, and impression..."
                      className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-black uppercase text-slate-700">Imaging / report link</label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="url"
                        value={labReportUrl}
                        onChange={(event) => setLabReportUrl(event.target.value)}
                        placeholder="PACS / DICOM / cloud report URL (optional)"
                        className="min-w-[220px] flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setLabReportUrl("https://viewer.dicomlibrary.com/")}
                        className="rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
                      >
                        Attach Sample DICOM Viewer URL
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 border-t border-indigo-200 pt-4">
                    <button type="submit" disabled={saving || !labReportSummary.trim()} className="flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-black text-white hover:bg-indigo-800 disabled:opacity-50">
                      <CheckCircle className="h-4 w-4" /> Publish Report & Complete Scan
                    </button>
                    {currentVisit.referredFromDoctorId && (
                      <button type="button" disabled={saving || !labReportSummary.trim()} onClick={handleReferBack} className="rounded-xl border border-amber-400 bg-amber-100 px-4 py-2.5 text-sm font-black text-amber-950 hover:bg-amber-200 disabled:opacity-50">
                        Refer Back to Ordering Doctor
                      </button>
                    )}
                    <button type="button" onClick={() => handleSkipVisit(currentVisit._id)} className="ml-auto flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700">
                      <SkipForward className="h-4 w-4" /> Mark absent
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
          <div className="lg:col-span-4">
            <WaitingQueue doctor={activeDoctor} referralDoctors={referralDoctors} onSkip={handleSkipVisit} diagnostic />
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="space-y-5 lg:col-span-8">
            {!currentVisit ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center shadow-sm">
                <Activity className="mx-auto mb-3 h-10 w-10 text-stone-300" />
                <h2 className="font-bold text-slate-800">No Patient Currently in Room</h2>
                <p className="mt-1 text-sm text-slate-500">Call the next priority-sorted patient to begin a consultation.</p>
              </div>
            ) : (
              <>
                <article className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-black uppercase tracking-wide text-teal-800">Active consultation · Token #{currentVisit.tokenNumber}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-black text-slate-900">{currentVisit.patient.name}</h2>
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${priorityStyle(currentVisit)}`}>{priorityLabel(currentVisit)}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {currentVisit.patient.age}y · {currentVisit.patient.gender} · {currentVisit.patient.bloodGroup || "Blood group unknown"} · {currentVisit.patient.phone}
                      </p>
                    </div>
                    <button onClick={() => handleSkipVisit(currentVisit._id)} className="flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-200">
                      <SkipForward className="h-3.5 w-3.5" /> Patient absent
                    </button>
                  </div>

                  <SafetyAlerts patient={currentVisit.patient} />

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ["Blood pressure", currentVisit.vitals?.bp],
                      ["Temperature", currentVisit.vitals?.temperature],
                      ["Weight", currentVisit.vitals?.weight],
                      ["Symptoms", currentVisit.vitals?.symptoms],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl bg-[#FAF8F5] p-3">
                        <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">{label}</p>
                        <p className="mt-1 text-sm font-bold text-slate-900">{value || "Not recorded"}</p>
                      </div>
                    ))}
                  </div>
                </article>

                {previousDiagnostics.length > 0 && (
                  <section className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
                    <h3 className="mb-3 flex items-center gap-2 font-black text-indigo-950">
                      <ScanLine className="h-4 w-4" /> Recent Lab / X-Ray Results
                    </h3>
                    <div className="space-y-2">
                      {previousDiagnostics.map((visit) => {
                        const reportDoctor = referralDoctors.find((doctor) => doctor.doctorId === visit.doctorId);
                        return (
                          <article key={visit._id} className="rounded-xl border border-indigo-100 bg-white p-3 text-sm">
                            <p className="text-[11px] font-bold text-indigo-800">
                              Token #{visit.tokenNumber} · {reportDoctor?.name || visit.doctorId} · {visit.completedAt ? new Date(visit.completedAt).toLocaleDateString() : "Report"}
                            </p>
                            <p className="mt-1 text-slate-800">{visit.labReportSummary || "Report available"}</p>
                            {visit.labReportUrl && (
                              <a href={visit.labReportUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-bold text-indigo-800 underline">
                                Open imaging / report
                              </a>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}

                <form onSubmit={handleCompleteConsultation} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <div>
                    <h3 className="text-lg font-black text-slate-900">Clinical Assessment & Plan</h3>
                    {templates.length > 0 && (
                      <>
                        <p className="mb-2 mt-3 text-[11px] font-black uppercase tracking-wide text-slate-500">Department note templates</p>
                        <div className="flex flex-wrap gap-2">
                          {templates.map((template) => (
                            <button key={template.label} type="button" onClick={() => applyTemplate(template)} className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900 hover:bg-teal-100">
                              {template.label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-black uppercase text-slate-700">
                      Diagnosis
                      <input required value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} placeholder="Clinical diagnosis" className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-normal normal-case" />
                    </label>
                    <label className="text-xs font-black uppercase text-slate-700">
                      Follow-up date
                      <input type="date" value={followUpDate} onChange={(event) => setFollowUpDate(event.target.value)} className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-normal normal-case" />
                    </label>
                  </div>
                  <label className="block text-xs font-black uppercase text-slate-700">
                    Clinical notes
                    <textarea rows="3" value={clinicalNotes} onChange={(event) => setClinicalNotes(event.target.value)} placeholder="Assessment, plan, observations, and advice..." className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-normal normal-case" />
                  </label>

                  <div className="space-y-3 border-t border-stone-200 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 font-black text-slate-900"><FileText className="h-4 w-4 text-teal-700" /> Digital Prescription</h3>
                      <div className="flex gap-2">
                        <button type="button" onClick={previewPrescription} disabled={!currentVisit} className="flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-50">
                          <Printer className="h-3.5 w-3.5" /> Preview / Print Rx
                        </button>
                        <button type="button" onClick={() => addMedication()} className="flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900">
                          <Plus className="h-3.5 w-3.5" /> Add medicine
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {COMMON_MEDICINES.map((medicine) => (
                        <button key={medicine} type="button" onClick={() => quickAddMedicine(medicine)} className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-300">
                          + {medicine}
                        </button>
                      ))}
                    </div>
                    <datalist id="common-cliniq-medicines">
                      {COMMON_MEDICINES.map((medicine) => <option key={medicine} value={medicine} />)}
                    </datalist>
                    {prescription.map((item, index) => (
                      <div key={index} className="grid grid-cols-2 gap-2 rounded-xl bg-[#FAF8F5] p-3 sm:grid-cols-12">
                        <input list="common-cliniq-medicines" value={item.medicine} onChange={(event) => updateMedication(index, "medicine", event.target.value)} placeholder="Medicine" className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs sm:col-span-3" />
                        <input required={Boolean(item.medicine.trim())} value={item.dosage} onChange={(event) => updateMedication(index, "dosage", event.target.value)} placeholder="Dosage (e.g. 500 mg)" className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs sm:col-span-3" />
                        <select value={item.frequency} onChange={(event) => updateMedication(index, "frequency", event.target.value)} className="rounded-lg border border-stone-300 bg-white px-2 py-2 text-xs sm:col-span-2">
                          {FREQUENCIES.map((frequency) => <option key={frequency}>{frequency}</option>)}
                        </select>
                        <input required={Boolean(item.medicine.trim())} value={item.duration} onChange={(event) => updateMedication(index, "duration", event.target.value)} placeholder="Duration" className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs sm:col-span-3" />
                        <button type="button" onClick={() => removeMedication(index)} aria-label="Remove medicine" className="flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700 sm:col-span-1">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                    <div>
                      <h3 className="font-black text-amber-950">Internal Specialist / Imaging Referral</h3>
                      <p className="text-xs text-amber-900/80">Send the patient to another doctor or the X-Ray & Scanning lab.</p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <select value={referralTargetId} onChange={(event) => setReferralTargetId(event.target.value)} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm">
                        {referralDoctors.filter((doctor) => doctor.doctorId !== selectedDoctorId).map((doctor) => (
                          <option key={doctor.doctorId} value={doctor.doctorId}>[{doctor.doctorId}] {doctor.name} · {doctor.department}</option>
                        ))}
                      </select>
                      <label className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-bold text-red-800">
                        <input type="checkbox" checked={urgentReferral} onChange={(event) => setUrgentReferral(event.target.checked)} />
                        Urgent priority
                      </label>
                    </div>
                    <textarea rows="2" value={referralNotes} onChange={(event) => setReferralNotes(event.target.value)} placeholder="Referral reason, requested scan, or instructions..." className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm" />
                    <button type="button" onClick={handleReferPatient} disabled={!currentVisit || !referralTargetId} className="rounded-lg bg-amber-700 px-4 py-2 text-xs font-black text-white hover:bg-amber-800 disabled:opacity-50">
                      Refer Patient
                    </button>
                  </div>

                  <div className="flex justify-end border-t border-stone-200 pt-4">
                    <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-black text-white hover:bg-teal-800 disabled:opacity-50">
                      <CheckCircle className="h-4 w-4" /> Complete Visit & Save EMR
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
          <div className="lg:col-span-4">
            <WaitingQueue doctor={activeDoctor} referralDoctors={referralDoctors} onSkip={handleSkipVisit} />
          </div>
        </div>
      )}
      {printVisit && <PrintDocument type="prescription" data={printVisit} onClose={() => setPrintVisit(null)} />}
    </main>
  );
}
