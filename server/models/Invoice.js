import mongoose from "mongoose";

const invoiceItemSchema = new mongoose.Schema({
  description: { type: String, required: true }, // e.g., "Orthopedics Consultation (D3)"
  baseAmount: { type: Number, required: true },
  surchargeAmount: { type: Number, default: 0 },
  totalAmount: { type: Number, required: true },
});

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true }, // e.g., "INV-1001"
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },
    visit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Visit",
      required: true,
    },
    items: { type: [invoiceItemSchema], required: true },
    grandTotal: { type: Number, required: true },
    paymentStatus: {
      type: String,
      enum: ["PAID", "PENDING"],
      default: "PAID",
    },
    paymentMethod: {
      type: String,
      enum: ["CASH", "UPI", "CARD"],
      default: "UPI",
    },
  },
  { timestamps: true }
);

export default mongoose.model("Invoice", invoiceSchema);