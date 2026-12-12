import mongoose from "mongoose";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import Doctor from "./models/Doctor.js";
import User from "./models/User.js";

dotenv.config();

const staffData = [
  {
    doctorId: "D1",
    name: "Dr. Rajesh Kumar",
    qualification: "MBBS, MD (General Medicine)",
    department: "General Medicine",
    roomNumber: "Room 101",
    avgConsultMinutes: 10,
    baseFee: 500,
  },
  {
    doctorId: "D2",
    name: "Dr. Ananya Nair",
    qualification: "MBBS, DNB (Family Medicine)",
    department: "General Medicine",
    roomNumber: "Room 102",
    avgConsultMinutes: 10,
    baseFee: 500,
  },
  {
    doctorId: "D3",
    name: "Dr. Vikram Shetty",
    qualification: "MBBS, MS (Orthopedics)",
    department: "Orthopedics",
    roomNumber: "Room 103",
    avgConsultMinutes: 15,
    baseFee: 600,
  },
  {
    doctorId: "D4",
    name: "Dr. Meera Joshi",
    qualification: "MBBS, D.Ortho",
    department: "Orthopedics",
    roomNumber: "Room 104",
    avgConsultMinutes: 15,
    baseFee: 600,
  },
  {
    doctorId: "D5",
    name: "Dr. Sneha Rao",
    qualification: "MBBS, MD (Pediatrics)",
    department: "Pediatrics",
    roomNumber: "Room 105",
    avgConsultMinutes: 12,
    baseFee: 500,
  },
  {
    doctorId: "D6",
    name: "Dr. Karthik Menon",
    qualification: "MBBS, DDVL (Dermatology)",
    department: "Dermatology",
    roomNumber: "Room 106",
    avgConsultMinutes: 10,
    baseFee: 550,
  },
  {
    doctorId: "T1",
    name: "Mr. Suresh Babu",
    qualification: "B.Sc. Medical Imaging Technology",
    department: "X-Ray & Scanning",
    roomNumber: "Lab 01",
    avgConsultMinutes: 15,
    baseFee: 800,
  },
];

const accounts = [
  { email: "admin@cliniq.in", name: "Clinic Admin", role: "ADMIN", linkedDoctorId: null },
  { email: "reception@cliniq.in", name: "Front Desk Reception", role: "RECEPTION", linkedDoctorId: null },
  { email: "rajesh@cliniq.in", name: "Dr. Rajesh Kumar", role: "DOCTOR", linkedDoctorId: "D1" },
  { email: "ananya@cliniq.in", name: "Dr. Ananya Nair", role: "DOCTOR", linkedDoctorId: "D2" },
  { email: "vikram@cliniq.in", name: "Dr. Vikram Shetty", role: "DOCTOR", linkedDoctorId: "D3" },
  { email: "meera@cliniq.in", name: "Dr. Meera Joshi", role: "DOCTOR", linkedDoctorId: "D4" },
  { email: "sneha@cliniq.in", name: "Dr. Sneha Rao", role: "DOCTOR", linkedDoctorId: "D5" },
  { email: "karthik@cliniq.in", name: "Dr. Karthik Menon", role: "DOCTOR", linkedDoctorId: "D6" },
  { email: "suresh@cliniq.in", name: "Mr. Suresh Babu", role: "TECHNICIAN", linkedDoctorId: "T1" },
];

async function seedCredentials() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required to seed staff credentials");

  try {
    await mongoose.connect(process.env.MONGO_URI);
    await Doctor.bulkWrite(
      staffData.map((doctor) => ({
        updateOne: {
          filter: { doctorId: doctor.doctorId },
          update: { $setOnInsert: doctor },
          upsert: true,
        },
      }))
    );

    const hashedPassword = await bcrypt.hash("123456", 10);
    await User.bulkWrite(
      accounts.map((account) => ({
        updateOne: {
          filter: { email: account.email },
          update: { $set: { ...account, password: hashedPassword } },
          upsert: true,
        },
      }))
    );

    const seededAccounts = await User.find({
      email: { $in: accounts.map((account) => account.email) },
    });
    const seededByEmail = new Map(seededAccounts.map((user) => [user.email, user]));
    for (const account of accounts) {
      const user = seededByEmail.get(account.email);
      if (
        !user ||
        user.role !== account.role ||
        user.linkedDoctorId !== account.linkedDoctorId ||
        !(await bcrypt.compare("123456", user.password))
      ) {
        throw new Error(`Could not verify credentials for ${account.email}`);
      }
    }

    console.log(`Verified all ${accounts.length} staff accounts; existing patient and visit data was preserved.`);
  } finally {
    await mongoose.disconnect();
  }
}

seedCredentials().catch((err) => {
  console.error("Credential seed failed:", err);
  process.exitCode = 1;
});
