import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    patientName: { type: String, required: true, trim: true },
    age: { type: Number, required: true, min: 1, max: 120 },
    gender: { type: String, enum: ["Male", "Female", "Other"], default: "Male" },
    phone: { type: String, required: true, trim: true },
    department: { type: String, required: true },
    doctorId: { type: String, required: true },
    appointmentDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    timeSlot: { type: String, required: true, trim: true },
    reason: { type: String, default: "" },
    status: {
      type: String,
      enum: ["SCHEDULED", "CHECKED_IN", "CANCELLED"],
      default: "SCHEDULED",
    },
    linkedTokenNumber: { type: Number, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("Appointment", appointmentSchema);
