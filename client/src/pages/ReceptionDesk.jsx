import { useState, useEffect } from "react";
import { api, socket } from "../api";
import {
  UserPlus,
  Search,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Stethoscope,
} from "lucide-react";
import PrintDocument from "../components/PrintDocument";

const TODAY_LOCAL = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const DEPARTMENTS = [
  "General Medicine",
  "Orthopedics",
  "Pediatrics",
  "Dermatology",
  "X-Ray & Scanning",
];

function isWithinDoctorShift(doctor, now = new Date()) {
  const weekday = now.toLocaleDateString("en-US", { weekday: "short" });
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return (doctor.workingDays || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]).includes(weekday) &&
    currentTime >= (doctor.shiftStart || "09:00") &&
    currentTime < (doctor.shiftEnd || "18:00");
}

function isDoctorOnDuty(doctor) {
  const status = doctor.effectiveStatus || doctor.status;
  return status !== "OFF_DUTY" &&
    status !== "ON_BREAK" &&
    (doctor.autoShiftSync === false || isWithinDoctorShift(doctor));
}

export default function ReceptionDesk() {
  const [doctors, setDoctors] = useState([]);
  const [mode, setMode] = useState("walk-in");
  const [appointments, setAppointments] = useState([]);
  const [appointmentForm, setAppointmentForm] = useState({
    patientName: "",
    age: "",
    gender: "Male",
    phone: "",
    department: "General Medicine",
    doctorId: "",
    appointmentDate: TODAY_LOCAL,
    timeSlot: "",
    reason: "",
  });
  const [printDoc, setPrintDoc] = useState(null);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("Male");
  const [bloodGroup, setBloodGroup] = useState("Unknown");
  const [allergies, setAllergies] = useState("");
  const [chronicConditions, setChronicConditions] = useState("");
  const [department, setDepartment] = useState("General Medicine");
  const [doctorId, setDoctorId] = useState("AUTO");
  const [isEmergency, setIsEmergency] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("UPI");

  // Triage Vitals
  const [bp, setBp] = useState("");
  const [temperature, setTemperature] = useState("");
  const [weight, setWeight] = useState("");
  const [symptoms, setSymptoms] = useState("");

  // Lookup, Receipt & Recall States
  const [lookupStatus, setLookupStatus] = useState("");
  const [issuedReceipt, setIssuedReceipt] = useState(null);
  const [pendingReferralVisitId, setPendingReferralVisitId] = useState("");
  const [pendingReferralTargetId, setPendingReferralTargetId] = useState("");
  const [recallToken, setRecallToken] = useState("");
  const [recallFeedback, setRecallFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchDoctors = async () => {
    try {
      const res = await api.get("/doctors");
      setDoctors(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAppointments = async () => {
    try {
      const response = await api.get("/appointments", { params: { status: "SCHEDULED" } });
      setAppointments(response.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchDoctors();
    fetchAppointments();
    const refresh = () => {
      fetchDoctors();
      fetchAppointments();
    };
    socket.on("queueUpdated", refresh);
    return () => socket.off("queueUpdated", refresh);
  }, []);

  const deptDoctors = doctors.filter((d) => d.department === department);
  const onDutyDeptDoctors = deptDoctors.filter(isDoctorOnDuty);

  useEffect(() => {
    if (!pendingReferralVisitId) {
      setDoctorId("AUTO");
      return;
    }

    const referralDoctor = doctors.find((doctor) => doctor.doctorId === pendingReferralTargetId);
    if (referralDoctor) {
      setDepartment(referralDoctor.department);
      setDoctorId(referralDoctor.doctorId);
    }
  }, [department, doctors.length, pendingReferralVisitId, pendingReferralTargetId]);

  const handlePhoneLookup = async () => {
    if (!phone.trim()) return;
    setLookupStatus("Searching...");
    try {
      const res = await api.get(`/patients/phone/${phone.trim()}`);
      const p = res.data.patient;
      setName(p.name);
      setAge(String(p.age));
      setGender(p.gender || "Male");
      setBloodGroup(p.bloodGroup || "Unknown");
      setAllergies((p.allergies || []).join(", "));
      setChronicConditions((p.chronicConditions || []).join(", "));
      const pendingReferral = res.data.pendingReferrals?.[0];
      if (pendingReferral) {
        const targetDoctor = doctors.find((doctor) => doctor.doctorId === pendingReferral.targetDoctorId);
        setPendingReferralVisitId(pendingReferral.sourceVisitId);
        setPendingReferralTargetId(pendingReferral.targetDoctorId);
        setIsEmergency(Boolean(pendingReferral.isEmergency));
        if (targetDoctor) {
          setDepartment(targetDoctor.department);
          setDoctorId(targetDoctor.doctorId);
        }
        setLookupStatus(
          `Pending referral found — enrol for ${targetDoctor?.name || pendingReferral.targetDoctorId}${
            pendingReferral.isEmergency ? " · Doctor marked this referral emergency; you may change the priority below." : ""
          }`
        );
      } else {
        setPendingReferralVisitId("");
        setPendingReferralTargetId("");
        setIsEmergency(false);
        setLookupStatus(`Returning Patient Found (${res.data.visits.length} prior visits)`);
      }
    } catch {
      setPendingReferralVisitId("");
      setPendingReferralTargetId("");
      setIsEmergency(false);
      setLookupStatus("New Patient — fill details below");
    }
  };

  // Live Fee Preview Calculation
  const activeDoc =
    doctorId === "AUTO"
      ? onDutyDeptDoctors.reduce(
          (min, d) => (!min || d.waitingCount < min.waitingCount ? d : min),
          null
        )
      : doctors.find((d) => d.doctorId === doctorId);
  const assignmentAvailable = doctorId === "AUTO"
    ? onDutyDeptDoctors.length > 0
    : onDutyDeptDoctors.some((doctor) => doctor.doctorId === doctorId);

  const numericAge = Number(age) || 0;
  const baseFee = activeDoc ? activeDoc.baseFee : 0;
  const surcharge = isEmergency && numericAge > 0 && numericAge < 60 ? Math.round(baseFee * 0.2) : 0;
  const totalFee = baseFee + surcharge;

  const handleRegister = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post("/visits/register", {
        name,
        age: numericAge,
        gender,
        phone,
        bloodGroup,
        allergies: allergies
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        chronicConditions: chronicConditions
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        department,
        doctorId,
        isEmergency,
        paymentMethod,
        pendingReferralVisitId: pendingReferralVisitId || undefined,
        vitals: { bp, temperature, weight, symptoms },
      });

      setIssuedReceipt(res.data);
      setName("");
      setAge("");
      setPhone("");
      setBp("");
      setTemperature("");
      setWeight("");
      setSymptoms("");
      setIsEmergency(false);
      setPendingReferralVisitId("");
      setPendingReferralTargetId("");
      setLookupStatus("");
      fetchDoctors();
    } catch (err) {
      alert(err.response?.data?.error || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecall = async (e) => {
    e.preventDefault();
    if (!recallToken.trim()) return;
    try {
      const res = await api.patch(`/visits/recall/${recallToken.trim()}`);
      setRecallFeedback(
        `Token #${res.data.tokenNumber} (${res.data.patient.name}) recalled to NEXT UP!`
      );
      setRecallToken("");
      fetchDoctors();
    } catch (err) {
      setRecallFeedback(err.response?.data?.error || "Token not found in SKIPPED status");
    }
  };

  const updateAppointment = (field, value) => {
    setAppointmentForm((current) => ({ ...current, [field]: value }));
  };

  const handleBookAppointment = async (event) => {
    event.preventDefault();
    try {
      await api.post("/appointments", {
        ...appointmentForm,
        doctorId: appointmentForm.doctorId || appointmentDoctors[0]?.doctorId,
        age: Number(appointmentForm.age),
      });
      setAppointmentForm((current) => ({ ...current, patientName: "", age: "", phone: "", timeSlot: "", reason: "" }));
      fetchAppointments();
    } catch (err) {
      alert(err.response?.data?.error || "Could not book appointment");
    }
  };

  const handleAppointmentCheckIn = async (appointmentId) => {
    try {
      const response = await api.post(`/appointments/${appointmentId}/check-in`);
      setIssuedReceipt(response.data);
      fetchAppointments();
      fetchDoctors();
    } catch (err) {
      alert(err.response?.data?.error || "Could not check in appointment");
    }
  };

  const handleCancelAppointment = async (appointmentId) => {
    try {
      await api.patch(`/appointments/${appointmentId}/cancel`);
      fetchAppointments();
    } catch (err) {
      alert(err.response?.data?.error || "Could not cancel appointment");
    }
  };

  const appointmentDoctors = doctors.filter((doctor) => doctor.department === appointmentForm.department);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-100 bg-white/90 p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-gradient-to-br from-teal-800 to-emerald-600 p-3 text-white shadow-sm">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <p className="clinical-kicker">Reception workspace</p>
            <h1 className="text-xl font-black text-slate-900">Patient Intake & Queue Control</h1>
            <p className="text-xs text-slate-500">Triage, appointments, and on-duty room availability.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setMode("walk-in")} className={`rounded-xl px-4 py-2 text-sm font-bold transition ${mode === "walk-in" ? "bg-teal-800 text-white shadow-sm" : "border border-slate-200 bg-white text-slate-700 hover:bg-teal-50"}`}>Walk-in Check-In</button>
          <button onClick={() => setMode("appointments")} className={`rounded-xl px-4 py-2 text-sm font-bold transition ${mode === "appointments" ? "bg-teal-800 text-white shadow-sm" : "border border-slate-200 bg-white text-slate-700 hover:bg-teal-50"}`}>Appointments</button>
        </div>
      </header>
      {mode === "appointments" && (
        <div className="grid lg:grid-cols-2 gap-5">
          <form onSubmit={handleBookAppointment} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
            <h2 className="text-lg font-black">Book New Appointment</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <input required placeholder="Patient name" value={appointmentForm.patientName} onChange={(event) => updateAppointment("patientName", event.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
              <input required type="tel" placeholder="Phone" value={appointmentForm.phone} onChange={(event) => updateAppointment("phone", event.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
              <input required type="number" min="1" max="120" placeholder="Age" value={appointmentForm.age} onChange={(event) => updateAppointment("age", event.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
              <select value={appointmentForm.gender} onChange={(event) => updateAppointment("gender", event.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 text-sm bg-white"><option>Male</option><option>Female</option><option>Other</option></select>
              <select required value={appointmentForm.department} onChange={(event) => { const department = event.target.value; const firstDoctor = doctors.find((doctor) => doctor.department === department); setAppointmentForm((current) => ({ ...current, department, doctorId: firstDoctor?.doctorId || "" })); }} className="px-3 py-2 rounded-lg border border-stone-300 text-sm bg-white">{[...new Set(doctors.map((doctor) => doctor.department))].map((department) => <option key={department}>{department}</option>)}</select>
              <select required value={appointmentForm.doctorId || appointmentDoctors[0]?.doctorId || ""} onChange={(event) => updateAppointment("doctorId", event.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 text-sm bg-white">{appointmentDoctors.map((doctor) => <option key={doctor.doctorId} value={doctor.doctorId}>{doctor.name} · {doctor.roomNumber}</option>)}</select>
              <input required type="date" min={TODAY_LOCAL} value={appointmentForm.appointmentDate} onChange={(event) => updateAppointment("appointmentDate", event.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
              <input required placeholder="Time slot (e.g. 10:30 AM)" value={appointmentForm.timeSlot} onChange={(event) => updateAppointment("timeSlot", event.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
            </div>
            <textarea placeholder="Reason for visit" value={appointmentForm.reason} onChange={(event) => updateAppointment("reason", event.target.value)} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" rows="2" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-teal-700 text-white font-bold text-sm">Book Appointment</button>
          </form>
          <section className="bg-white rounded-2xl border border-stone-200 p-5">
            <h2 className="text-lg font-black mb-3">Scheduled Appointments</h2>
            <div className="space-y-3 max-h-[560px] overflow-y-auto">
              {appointments.map((appointment) => (
                <article key={appointment._id} className="border border-stone-200 rounded-xl p-3">
                  <div className="flex justify-between gap-3">
                    <div><p className="font-bold">{appointment.patientName} · {appointment.age}</p><p className="text-xs text-slate-600">{appointment.phone} · {appointment.department}</p><p className="text-xs text-slate-500">{appointment.appointmentDate} · {appointment.timeSlot} · {appointment.reason}</p></div>
                    <div className="flex flex-col gap-2 shrink-0">
                      <button onClick={() => handleAppointmentCheckIn(appointment._id)} className="text-xs font-bold rounded-lg bg-teal-700 text-white px-3 py-1.5">Check In & Issue Token</button>
                      <button onClick={() => handleCancelAppointment(appointment._id)} className="text-xs font-bold rounded-lg border border-red-200 text-red-700 px-3 py-1.5">Cancel</button>
                    </div>
                  </div>
                </article>
              ))}
              {!appointments.length && <p className="text-sm text-slate-500">No scheduled appointments.</p>}
            </div>
          </section>
        </div>
      )}
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 ${mode !== "walk-in" ? "hidden" : ""}`}>
      {/* LEFT COLUMN: Walk-In Triage & Registration Form */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200 shadow-sm p-6">
        <div className="flex items-center justify-between border-b border-stone-200 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-teal-700 text-white">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Walk-In Patient Registration</h1>
              <p className="text-xs text-slate-500">
                Patient profile, vitals, priority routing & instant billing
              </p>
            </div>
          </div>
          {numericAge >= 60 && (
            <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
              Senior Citizen Priority (60+)
            </span>
          )}
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          {/* Phone Lookup Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end bg-[#FAF8F5] p-3.5 rounded-xl border border-stone-200">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Patient Mobile Number
              </label>
              <input
                type="text"
                placeholder="e.g. 9845012345"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <button
              type="button"
              onClick={handlePhoneLookup}
              className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition cursor-pointer"
            >
              <Search className="w-4 h-4" /> Lookup Profile
            </button>
            {lookupStatus && (
              <p className="sm:col-span-3 text-xs font-semibold text-teal-700">{lookupStatus}</p>
            )}
          </div>

          {/* Demographics */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                placeholder="Patient Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">Age</label>
              <input
                type="number"
                min="1"
                max="120"
                placeholder="Age"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
          </div>

          {/* Medical Profile */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Blood Group
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
              >
                {["Unknown", "A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                  <option key={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Known Allergies
              </label>
              <input
                type="text"
                placeholder="e.g. Penicillin, Dust"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Chronic Conditions
              </label>
              <input
                type="text"
                placeholder="e.g. Diabetes, BP"
                value={chronicConditions}
                onChange={(e) => setChronicConditions(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
          </div>

          {/* Triage Vitals */}
          <div className="bg-[#FAF8F5] p-3.5 rounded-xl border border-stone-200 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Triage Vitals & Chief Complaint
            </p>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="BP (e.g. 120/80)"
                value={bp}
                onChange={(e) => setBp(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white border border-stone-300 text-sm"
              />
              <input
                type="text"
                placeholder="Temp (e.g. 98.6°F)"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white border border-stone-300 text-sm"
              />
              <input
                type="text"
                placeholder="Weight (kg)"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white border border-stone-300 text-sm"
              />
            </div>
            <input
              type="text"
              placeholder="Primary Symptoms / Reason for Visit..."
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-sm"
            />
          </div>

          {/* Department & Doctor Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Department
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white font-medium"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Doctor / Lab Assignment
              </label>
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                disabled={Boolean(pendingReferralVisitId)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white font-medium"
              >
                <option value="AUTO">AUTO — Shortest Queue Assignment</option>
                {deptDoctors.map((d) => (
                  <option key={d.doctorId} value={d.doctorId} disabled={!isDoctorOnDuty(d)}>
                    [{d.doctorId}] {d.name} ({!isDoctorOnDuty(d) ? "OFF DUTY" : `${d.waitingCount} waiting`})
                  </option>
                ))}
              </select>
              {onDutyDeptDoctors.length === 0 && (
                <p className="mt-1 text-xs font-semibold text-slate-600">
                  No on-duty doctors currently available in this department.
                </p>
              )}
            </div>
          </div>

          {/* Emergency Toggle & Payment Method */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-stone-200 bg-stone-50">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isEmergency}
                onChange={(e) => setIsEmergency(e.target.checked)}
                className="w-4 h-4 accent-red-600"
              />
              <span className="text-sm font-bold text-red-700 flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" /> Emergency Case
              </span>
              <span className="text-xs text-slate-500">
                ({pendingReferralVisitId && isEmergency
                  ? "Doctor-recommended; untick to change to normal priority"
                  : numericAge >= 60 ? "Senior Exemption: ₹0 Extra" : "+20% Surcharge"})
              </span>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600">Payment:</span>
              {["UPI", "CASH", "CARD"].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    paymentMethod === m
                      ? "bg-teal-700 text-white"
                      : "bg-white border border-stone-300 text-slate-700"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Fee Summary & Submit */}
          <div className="flex items-center justify-between pt-2">
            <div>
              <p className="text-xs text-slate-500">
                Total Payable ({activeDoc ? activeDoc.name : "Select Doctor"})
              </p>
              <p className="text-2xl font-extrabold text-slate-900">
                ₹{totalFee}{" "}
                {surcharge > 0 && (
                  <span className="text-xs font-semibold text-red-600">
                    (includes ₹{surcharge} emergency fee)
                  </span>
                )}
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || !assignmentAvailable}
              className="px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-md transition cursor-pointer"
            >
              {submitting ? "Issuing Token..." : "Issue Token & Generate Invoice"}
            </button>
          </div>
        </form>
      </div>

      {/* RIGHT COLUMN: Live Department Queues, Generated Receipt & Recall Box */}
      <div className="lg:col-span-5 space-y-5">
        {/* Issued Token & Invoice Card */}
        {issuedReceipt && (
          <div className="bg-emerald-50 border-2 border-emerald-600 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5 text-emerald-800 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5" /> Token & Invoice Generated
              </span>
              <span className="text-xs font-mono font-bold bg-white px-2.5 py-1 rounded-lg border border-emerald-300">
                {issuedReceipt.invoice.invoiceNumber}
              </span>
            </div>
            <div className="flex items-baseline justify-between my-2">
              <div>
                <p className="text-3xl font-black text-slate-900">
                  Token #{issuedReceipt.visit.tokenNumber}
                </p>
                <p className="text-sm font-semibold text-slate-700">
                  {issuedReceipt.visit.patient.name} ({issuedReceipt.visit.priority})
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-teal-800">{issuedReceipt.doctor.name}</p>
                <p className="text-xs font-semibold text-slate-600">
                  {issuedReceipt.doctor.roomNumber} • Paid ₹{issuedReceipt.invoice.grandTotal}
                </p>
              </div>
              <button onClick={() => setPrintDoc({ type: "invoice", data: { ...issuedReceipt.invoice, patient: issuedReceipt.visit.patient, visit: issuedReceipt.visit } })} className="mt-2 px-3 py-1.5 rounded-lg bg-white border border-emerald-500 text-xs font-bold text-emerald-800">Print Receipt</button>
            </div>
          </div>
        )}

        {/* Recall Skipped Patient Widget */}
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5 mb-3">
            <RotateCcw className="w-4 h-4 text-amber-600" /> Recall Absent / Skipped Patient
          </h2>
          <form onSubmit={handleRecall} className="flex gap-2">
            <input
              type="number"
              placeholder="Enter Skipped Token # (e.g. 102)"
              value={recallToken}
              onChange={(e) => setRecallToken(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm cursor-pointer"
            >
              Recall
            </button>
          </form>
          {recallFeedback && (
            <p className="mt-2 text-xs font-semibold text-amber-800">{recallFeedback}</p>
          )}
        </div>

        {/* Live Doctor Queue Overview */}
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5 mb-3">
            <Stethoscope className="w-4 h-4 text-teal-700" /> Live Department Load
          </h2>
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {doctors.map((doc) => {
              const effectiveStatus = doc.effectiveStatus || doc.status;
              return (
                <div
                  key={doc.doctorId}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#FAF8F5] border border-stone-200"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black px-2 py-0.5 rounded bg-slate-800 text-white">
                        {doc.doctorId}
                      </span>
                      <p className="text-sm font-bold text-slate-900">{doc.name}</p>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {doc.department} • {doc.roomNumber} • {doc.shiftStart || "09:00"} – {doc.shiftEnd || "18:00"}
                    </p>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        effectiveStatus === "OFF_DUTY"
                          ? "bg-slate-200 text-slate-700"
                          : effectiveStatus === "ON_BREAK"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-teal-100 text-teal-800"
                      }`}
                    >
                      {effectiveStatus === "OFF_DUTY" ? "OFF DUTY" : effectiveStatus.replaceAll("_", " ")}
                    </span>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {doc.currentVisit
                        ? `Serving #${doc.currentVisit.tokenNumber}`
                        : effectiveStatus === "OFF_DUTY"
                          ? "Off schedule"
                          : effectiveStatus === "ON_BREAK"
                            ? "On Break"
                            : `${doc.waitingCount} Waiting · Room Free`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      </div>
      {printDoc && <PrintDocument type={printDoc.type} data={printDoc.data} onClose={() => setPrintDoc(null)} />}
    </div>
  );
}