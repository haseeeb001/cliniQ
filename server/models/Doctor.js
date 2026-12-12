import mongoose from "mongoose";

const doctorSchema = new mongoose.Schema(
  {
    doctorId: { type: String, required: true, unique: true }, // D1-D6, T1
    name: { type: String, required: true },
    qualification: { type: String, required: true },
    department: { type: String, required: true },
    roomNumber: { type: String, required: true },
    avgConsultMinutes: { type: Number, required: true },
    baseFee: { type: Number, required: true },
    displayColor: { type: String, default: "#0f766e" },
    shiftStart: { type: String, default: "09:00" },
    shiftEnd: { type: String, default: "18:00" },
    workingDays: {
      type: [String],
      default: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    },
    autoShiftSync: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ["AVAILABLE", "IN_CONSULTATION", "ON_BREAK", "OFF_DUTY"],
      default: "AVAILABLE",
    },
    currentVisit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Visit",
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Doctor", doctorSchema);