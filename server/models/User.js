import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ["ADMIN", "RECEPTION", "DOCTOR", "TECHNICIAN"],
      required: true,
    },
    linkedDoctorId: { type: String, default: null }, // e.g., "D3" for Dr. Vikram, "T1" for X-Ray
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);