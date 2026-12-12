import mongoose from "mongoose";

const patientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    age: { type: Number, required: true, min: 1, max: 120 },
    gender: {
      type: String,
      enum: ["Male", "Female", "Other"],
      default: "Male",
    },
    phone: { type: String, required: true, unique: true, trim: true },
    bloodGroup: { type: String, default: "Unknown" },
    allergies: { type: [String], default: [] },
    chronicConditions: { type: [String], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model("Patient", patientSchema);