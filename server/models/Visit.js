import mongoose from "mongoose";

const prescriptionItemSchema = new mongoose.Schema({
  medicine: { type: String, required: true },
  dosage: { type: String, required: true },     // e.g., "500mg"
  frequency: { type: String, required: true },  // e.g., "1-0-1 (After Food)"
  duration: { type: String, required: true },   // e.g., "5 Days"
});

const visitSchema = new mongoose.Schema(
  {
    tokenNumber: { type: Number, required: true, unique: true },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },
    doctorId: { type: String, required: true },
    referredFromDoctorId: { type: String, default: null },
    referralReason: { type: String, default: "" },
    pendingReferral: {
      targetDoctorId: { type: String, default: null },
      referredByDoctorId: { type: String, default: null },
      reason: { type: String, default: "" },
      isEmergency: { type: Boolean, default: false },
      status: {
        type: String,
        enum: ["PENDING", "ENROLLED"],
        default: "PENDING",
      },
      enrolledVisitId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Visit",
        default: null,
      },
    },
    visitType: {
      type: String,
      enum: ["CONSULTATION", "DIAGNOSTIC"],
      default: "CONSULTATION",
    },
    priority: {
      type: String,
      enum: ["EMERGENCY", "SENIOR", "NORMAL"],
      required: true,
    },
    status: {
      type: String,
      enum: ["WAITING", "IN_CONSULTATION", "COMPLETED", "SKIPPED"],
      default: "WAITING",
    },
    skippedTurns: { type: Number, default: 0 },
    recalled: { type: Boolean, default: false },

    // Triage Vitals (Entered at Reception)
    vitals: {
      bp: { type: String, default: "" },
      temperature: { type: String, default: "" },
      weight: { type: String, default: "" },
      symptoms: { type: String, default: "" },
    },

    // EMR & Digital Prescription (Filled by Doctor / Technician)
    diagnosis: { type: String, default: "" },
    clinicalNotes: { type: String, default: "" },
    prescription: { type: [prescriptionItemSchema], default: [] },
    followUpDate: { type: String, default: "" },
    labReportSummary: { type: String, default: "" },
    labReportUrl: { type: String, default: "" },

    // Timestamps for exact analytics
    calledAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("Visit", visitSchema);