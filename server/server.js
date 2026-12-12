import express from "express";
import http from "http";
import { Server } from "socket.io";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import User from "./models/User.js";
import Doctor from "./models/Doctor.js";
import Patient from "./models/Patient.js";
import Visit from "./models/Visit.js";
import Invoice from "./models/Invoice.js";
import Appointment from "./models/Appointment.js";

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next();
  try {
    socket.data.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new Error("Invalid or expired authentication token"));
  }
});

app.use(cors());
app.use(express.json());

const STARVATION_LIMIT = 3;

// ============================================================================
// HELPER FUNCTIONS (Priority Ranking, Fee Calculation, Next Token & Invoice)
// ============================================================================

function getPriorityRank(visit) {
  if (visit.priority === "EMERGENCY") return 0;
  if (visit.recalled) return 1;
  if (visit.priority === "NORMAL" && visit.skippedTurns >= STARVATION_LIMIT) return 2;
  if (visit.priority === "SENIOR") return 3;
  return 4;
}

function sortWaitingVisits(visits) {
  return [...visits].sort((a, b) => {
    const rankA = getPriorityRank(a);
    const rankB = getPriorityRank(b);
    if (rankA !== rankB) return rankA - rankB;
    return a.tokenNumber - b.tokenNumber;
  });
}

function calculateCharges(baseFee, age, isEmergency) {
  if (isEmergency && age < 60) {
    const surcharge = Math.round(baseFee * 0.2);
    return { baseAmount: baseFee, surchargeAmount: surcharge, totalAmount: baseFee + surcharge };
  }
  return { baseAmount: baseFee, surchargeAmount: 0, totalAmount: baseFee };
}

function isWithinShift(doctor, now = new Date()) {
  const weekday = now.toLocaleDateString("en-US", { weekday: "short" });
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const workingDays = doctor.workingDays || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return workingDays.includes(weekday) &&
    currentTime >= (doctor.shiftStart || "09:00") &&
    currentTime < (doctor.shiftEnd || "18:00");
}

function getPostVisitStatus(doctor) {
  return doctor.status === "OFF_DUTY" ||
    (doctor.autoShiftSync && !isWithinShift(doctor))
    ? "OFF_DUTY"
    : "AVAILABLE";
}

async function getNextTokenNumber() {
  const lastVisit = await Visit.findOne().sort({ tokenNumber: -1 });
  return lastVisit ? lastVisit.tokenNumber + 1 : 101;
}

async function getNextInvoiceNumber() {
  const count = await Invoice.countDocuments();
  return `INV-${1001 + count}`;
}

function broadcastUpdate(message = "Queue updated") {
  const timestamp = new Date();
  for (const client of io.sockets.sockets.values()) {
    client.emit("queueUpdated", {
      message: client.data.user ? message : "Queue updated",
      timestamp,
    });
  }
}

function getPublicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    linkedDoctorId: user.linkedDoctorId,
  };
}

function signUserToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role, linkedDoctorId: user.linkedDoctorId },
    process.env.JWT_SECRET,
    { expiresIn: "12h" }
  );
}

// ============================================================================
// 1. AUTHENTICATION ROUTES
// ============================================================================

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(401).json({ error: "Invalid email or password" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: "Invalid email or password" });

    res.json({ token: signUserToken(user), user: getPublicUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function requireApiAccess(req, res, next) {
  const isPublicLogin = req.method === "POST" && req.path === "/auth/login";
  const isPublicRead =
    (req.method === "GET" && req.path === "/doctors") ||
    (req.method === "GET" && req.path.startsWith("/track/"));
  if (isPublicLogin) return next();

  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) {
    if (isPublicRead) return next();
    return res.status(401).json({ error: "Authentication required" });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired authentication token" });
  }

  if (isPublicRead) return next();

  const { role, linkedDoctorId } = req.user;
  if (role === "ADMIN") return next();

  const path = req.path;
  const method = req.method;
  if (method === "GET" && path === "/auth/me") return next();
  const doctorAction = path.match(/^\/doctors\/([^/]+)\/(call-next|status|handover|display-color)$/);
  const visitAction = path.match(/^\/visits\/([^/]+)\/(complete|refer|skip)$/);
  const patientHistoryAction = method === "GET" && path.match(/^\/patients\/([^/]+)\/history$/);
  const invoiceVisitAction = method === "GET" && path.match(/^\/invoices\/visit\/([^/]+)$/);

  if (role === "RECEPTION") {
    const permitted =
      (method === "POST" && path === "/visits/register") ||
      (method === "GET" && (path === "/visits" || path === "/patients" || path.startsWith("/patients/"))) ||
      (method === "GET" && path.startsWith("/invoices/")) ||
      (path === "/appointments" && ["GET", "POST"].includes(method)) ||
      (method === "POST" && /^\/appointments\/[^/]+\/check-in$/.test(path)) ||
      (method === "PATCH" && /^\/appointments\/[^/]+\/cancel$/.test(path)) ||
      (method === "PATCH" && /^\/visits\/recall\/\d+$/.test(path)) ||
      (method === "GET" && path === "/doctors");
    if (permitted) return next();
  }

  if (role === "DOCTOR" || role === "TECHNICIAN") {
    const permitted =
      (method === "GET" && (path === "/doctors" || path === "/visits")) ||
      (method === "GET" && path === "/referral-targets") ||
      (method === "GET" && path.startsWith("/invoices/")) ||
      Boolean(patientHistoryAction) ||
      (doctorAction && doctorAction[1] === linkedDoctorId) ||
      (visitAction && ["complete", "refer", "skip"].includes(visitAction[2]));
    if (permitted) {
      if (doctorAction && doctorAction[1] !== linkedDoctorId) {
        return res.status(403).json({ error: "You may only access your assigned room" });
      }
      if (visitAction) {
        const visit = await Visit.findById(visitAction[1]).select("doctorId");
        if (!visit || visit.doctorId !== linkedDoctorId) {
          return res.status(403).json({ error: "You may only update visits assigned to your room" });
        }
      }
      if (patientHistoryAction) {
        const hasAssignedVisit = await Visit.exists({
          patient: patientHistoryAction[1],
          doctorId: linkedDoctorId,
        });
        if (!hasAssignedVisit) {
          return res.status(403).json({ error: "You may only access history for your assigned patients" });
        }
      }
      if (invoiceVisitAction) {
        const hasAssignedVisit = await Visit.exists({
          _id: invoiceVisitAction[1],
          doctorId: linkedDoctorId,
        });
        if (!hasAssignedVisit) {
          return res.status(403).json({ error: "You may only access invoices for your assigned visits" });
        }
      }
      return next();
    }
  }

  return res.status(403).json({ error: "You do not have permission to access this resource" });
}

app.use("/api", requireApiAccess);

app.get("/api/auth/me", async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) return res.status(401).json({ error: "Staff account no longer exists" });
    res.json({ user: { ...user.toObject(), id: user._id.toString() } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password, role, linkedDoctorId } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      password.length < 6 ||
      !role
    ) {
      return res.status(400).json({ error: "Name, email, role, and a password of at least 6 characters are required" });
    }
    if (!["ADMIN", "RECEPTION", "DOCTOR", "TECHNICIAN"].includes(role)) {
      return res.status(400).json({ error: "Invalid staff role" });
    }
    if (["DOCTOR", "TECHNICIAN"].includes(role)) {
      if (typeof linkedDoctorId !== "string" || !linkedDoctorId.trim()) {
        return res.status(400).json({ error: "A linked doctor or room is required for this role" });
      }
      const assignedDoctor = await Doctor.findOne({ doctorId: linkedDoctorId });
      if (!assignedDoctor) return res.status(400).json({ error: "A valid linked doctor or room is required" });
    }
    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) return res.status(400).json({ error: "Email already registered" });

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: await bcrypt.hash(password, 10),
      role,
      linkedDoctorId: ["DOCTOR", "TECHNICIAN"].includes(role) ? linkedDoctorId : null,
    });
    res.status(201).json({ token: signUserToken(user), user: getPublicUser(user) });
  } catch (err) {
    res.status(400).json({
      error: err.code === 11000 ? "Email already registered" : err.message,
    });
  }
});

app.get("/api/users", async (req, res) => {
  try {
    res.json(await User.find().select("-password").sort({ name: 1 }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/users/:id", async (req, res) => {
  try {
    if (req.user.id === req.params.id) {
      return res.status(400).json({ error: "You cannot delete your own account" });
    }
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ error: "Staff account not found" });
    res.json({ message: "Staff account deleted" });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ============================================================================
// 2. DOCTOR & ROOM DISPLAY ROUTES
// ============================================================================

app.get("/api/doctors", async (req, res) => {
  try {
    const doctorFilter = ["DOCTOR", "TECHNICIAN"].includes(req.user?.role)
      ? { doctorId: req.user.linkedDoctorId }
      : {};
    const doctors = await Doctor.find(doctorFilter).populate({
      path: "currentVisit",
      populate: { path: "patient" },
    });

    const enriched = await Promise.all(
      doctors.map(async (doc) => {
        const waitingVisits = await Visit.find({
          doctorId: doc.doctorId,
          status: "WAITING",
        }).populate("patient");

        const sortedQueue = sortWaitingVisits(waitingVisits);
        const effectiveStatus =
          doc.autoShiftSync &&
          !isWithinShift(doc) &&
          doc.status !== "IN_CONSULTATION"
            ? "OFF_DUTY"
            : doc.status;
        return {
          ...doc.toObject(),
          effectiveStatus,
          waitingCount: sortedQueue.length,
          nextUp: sortedQueue.length > 0 ? sortedQueue[0] : null,
          waitingQueue: sortedQueue,
        };
      })
    );

    if (!req.user) {
      return res.json(enriched.map(({ currentVisit, nextUp, waitingQueue, ...doctor }) => ({
        ...doctor,
        currentVisit: null,
        nextUp: null,
        waitingQueue: [],
      })));
    }
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/referral-targets", async (req, res) => {
  try {
    const targets = await Doctor.find()
      .select("doctorId name department roomNumber baseFee status shiftStart shiftEnd workingDays autoShiftSync")
      .sort({ department: 1, name: 1 });
    res.json(targets.map((doctor) => ({
      ...doctor.toObject(),
      effectiveStatus:
        doctor.autoShiftSync &&
        !isWithinShift(doctor) &&
        doctor.status !== "IN_CONSULTATION"
          ? "OFF_DUTY"
          : doctor.status,
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/doctors", async (req, res) => {
  try {
    const doctor = await Doctor.create(req.body);
    broadcastUpdate(`${doctor.name} room added`);
    res.status(201).json(doctor);
  } catch (err) {
    res.status(err.code === 11000 ? 409 : 400).json({ error: err.message });
  }
});

app.put("/api/doctors/:doctorId", async (req, res) => {
  try {
    const { baseFee, roomNumber, avgConsultMinutes } = req.body;
    const doctor = await Doctor.findOneAndUpdate(
      { doctorId: req.params.doctorId },
      { baseFee, roomNumber, avgConsultMinutes },
      { new: true, runValidators: true }
    );
    if (!doctor) return res.status(404).json({ error: "Doctor or room not found" });
    broadcastUpdate(`${doctor.name} room details updated`);
    res.json(doctor);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete("/api/doctors/:doctorId", async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ doctorId: req.params.doctorId });
    if (!doctor) return res.status(404).json({ error: "Doctor or room not found" });
    if (doctor.currentVisit) return res.status(409).json({ error: "Cannot remove a room with an active visit" });
    const waitingCount = await Visit.countDocuments({
      doctorId: doctor.doctorId,
      status: { $in: ["WAITING", "IN_CONSULTATION"] },
    });
    if (waitingCount) return res.status(409).json({ error: "Cannot remove a room with queued or active visits" });
    await User.updateMany({ linkedDoctorId: doctor.doctorId }, { linkedDoctorId: null });
    await Doctor.deleteOne({ _id: doctor._id });
    broadcastUpdate(`${doctor.name} room removed`);
    res.json({ message: "Doctor or room removed" });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch("/api/doctors/:doctorId/status", async (req, res) => {
  try {
    const { status } = req.body;
    const doctor = await Doctor.findOneAndUpdate(
      { doctorId: req.params.doctorId },
      { status },
      { new: true }
    );
    broadcastUpdate(`${doctor.name} status changed to ${status}`);
    res.json(doctor);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/doctors/:doctorId/display-color", async (req, res) => {
  try {
    const { displayColor } = req.body;
    if (typeof displayColor !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(displayColor)) {
      return res.status(400).json({ error: "Choose a valid 6-digit hex display color" });
    }

    const doctor = await Doctor.findOneAndUpdate(
      { doctorId: req.params.doctorId },
      { displayColor },
      { new: true, runValidators: true }
    );
    if (!doctor) return res.status(404).json({ error: "Doctor or room not found" });

    broadcastUpdate(`${doctor.name} live display color updated`);
    res.json(doctor);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/doctors/:doctorId/roster", async (req, res) => {
  try {
    const { shiftStart, shiftEnd, workingDays, autoShiftSync } = req.body;
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    const validDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    if (
      !timePattern.test(shiftStart || "") ||
      !timePattern.test(shiftEnd || "") ||
      shiftEnd <= shiftStart ||
      !Array.isArray(workingDays) ||
      workingDays.some((day) => !validDays.includes(day)) ||
      typeof autoShiftSync !== "boolean"
    ) {
      return res.status(400).json({ error: "Invalid roster schedule" });
    }

    const doctor = await Doctor.findOneAndUpdate(
      { doctorId: req.params.doctorId },
      { shiftStart, shiftEnd, workingDays: [...new Set(workingDays)], autoShiftSync },
      { new: true, runValidators: true }
    );
    if (!doctor) return res.status(404).json({ error: "Doctor or room not found" });
    broadcastUpdate(`${doctor.name} roster updated`);
    res.json(doctor);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/doctors/:doctorId/handover", async (req, res) => {
  try {
    const { targetDoctorId } = req.body;
    const sourceDoctor = await Doctor.findOne({ doctorId: req.params.doctorId });
    if (!sourceDoctor) return res.status(404).json({ error: "Doctor or room not found" });
    if (!targetDoctorId || targetDoctorId === sourceDoctor.doctorId) {
      return res.status(400).json({ error: "Choose another doctor in the same department" });
    }

    const targetDoctor = await Doctor.findOne({
      doctorId: targetDoctorId,
      department: sourceDoctor.department,
    });
    if (!targetDoctor) {
      return res.status(400).json({ error: "Target doctor must be in the same department" });
    }
    if (
      targetDoctor.status !== "AVAILABLE" ||
      (targetDoctor.autoShiftSync && !isWithinShift(targetDoctor))
    ) {
      return res.status(400).json({ error: "Target doctor is not currently on duty and available" });
    }

    const { modifiedCount } = await Visit.updateMany(
      { doctorId: sourceDoctor.doctorId, status: "WAITING" },
      { doctorId: targetDoctor.doctorId }
    );
    sourceDoctor.status = "OFF_DUTY";
    await sourceDoctor.save();
    broadcastUpdate(
      `Shift handover: ${modifiedCount} waiting patients transferred from ${sourceDoctor.doctorId} to ${targetDoctor.doctorId}`
    );
    res.json({
      doctorId: sourceDoctor.doctorId,
      targetDoctorId: targetDoctor.doctorId,
      transferredCount: modifiedCount,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// 3. PATIENT PROFILE ROUTES
// ============================================================================

app.get("/api/patients", async (req, res) => {
  try {
    const query = req.query.q?.trim();
    const filter = query
      ? {
          $or: [
            { name: { $regex: query, $options: "i" } },
            { phone: { $regex: query, $options: "i" } },
            { bloodGroup: { $regex: query, $options: "i" } },
          ],
        }
      : {};
    const patients = await Patient.find(filter).sort({ updatedAt: -1 }).limit(50);
    res.json(patients);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/patients/phone/:phone", async (req, res) => {
  try {
    const patient = await Patient.findOne({ phone: req.params.phone.trim() });
    if (!patient) return res.status(404).json({ message: "Patient not found" });

    const visits = await Visit.find({ patient: patient._id }).sort({ createdAt: -1 });
    const invoices = await Invoice.find({ patient: patient._id }).sort({ createdAt: -1 });
    const pendingReferrals = visits
      .filter((visit) =>
        visit.pendingReferral?.targetDoctorId &&
        visit.pendingReferral.status !== "ENROLLED"
      )
      .map((visit) => ({
        sourceVisitId: visit._id,
        targetDoctorId: visit.pendingReferral.targetDoctorId,
        referredByDoctorId: visit.pendingReferral.referredByDoctorId,
        reason: visit.pendingReferral.reason,
        sourceVisitToken: visit.tokenNumber,
      }));
    res.json({ patient, visits, invoices, pendingReferrals });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/patients/:id/history", async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id);
    if (!patient) return res.status(404).json({ error: "Patient not found" });
    const visits = await Visit.find({ patient: patient._id }).sort({ createdAt: -1 });
    const doctors = await Doctor.find().select("doctorId name department");
    const doctorById = new Map(doctors.map((doctor) => [doctor.doctorId, doctor]));
    const enrichedVisits = visits.map((visit) => ({
      ...visit.toObject(),
      doctor: doctorById.get(visit.doctorId) || null,
      referredFromDoctor: doctorById.get(visit.referredFromDoctorId) || null,
    }));
    const invoices = await Invoice.find({ patient: patient._id })
      .populate("visit")
      .sort({ createdAt: -1 });
    res.json({ patient, visits: enrichedVisits, invoices });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/appointments", async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.date) filter.appointmentDate = req.query.date;
    res.json(await Appointment.find(filter).sort({ appointmentDate: 1, timeSlot: 1 }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/appointments", async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ doctorId: req.body.doctorId });
    if (!doctor || doctor.department !== req.body.department) {
      return res.status(400).json({ error: "Select a valid doctor in the requested department" });
    }
    const appointment = await Appointment.create(req.body);
    res.status(201).json(appointment);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/appointments/:id/check-in", async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ error: "Appointment not found" });
    if (appointment.status !== "SCHEDULED") {
      return res.status(409).json({ error: "Only scheduled appointments can be checked in" });
    }

    const patient = await Patient.findOneAndUpdate(
      { phone: appointment.phone },
      {
        name: appointment.patientName,
        age: appointment.age,
        gender: appointment.gender,
        phone: appointment.phone,
      },
      { new: true, upsert: true, runValidators: true }
    );
    const doctor = await Doctor.findOne({ doctorId: appointment.doctorId });
    if (!doctor) return res.status(400).json({ error: "Assigned doctor or room no longer exists" });

    const priority = patient.age >= 60 ? "SENIOR" : "NORMAL";
    const tokenNumber = await getNextTokenNumber();
    const visit = await Visit.create({
      tokenNumber,
      patient: patient._id,
      doctorId: doctor.doctorId,
      visitType: doctor.doctorId === "T1" ? "DIAGNOSTIC" : "CONSULTATION",
      priority,
      status: "WAITING",
      vitals: { symptoms: appointment.reason || "" },
    });
    const invoiceNumber = await getNextInvoiceNumber();
    const invoice = await Invoice.create({
      invoiceNumber,
      patient: patient._id,
      visit: visit._id,
      items: [{
        description: `${doctor.department} - ${doctor.name} (${doctor.doctorId})`,
        baseAmount: doctor.baseFee,
        surchargeAmount: 0,
        totalAmount: doctor.baseFee,
      }],
      grandTotal: doctor.baseFee,
      paymentStatus: "PAID",
      paymentMethod: req.body.paymentMethod || "UPI",
    });
    appointment.status = "CHECKED_IN";
    appointment.linkedTokenNumber = tokenNumber;
    await appointment.save();

    broadcastUpdate(`Appointment checked in for token #${tokenNumber}`);
    res.status(201).json({
      appointment,
      visit: await Visit.findById(visit._id).populate("patient"),
      doctor,
      invoice,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch("/api/appointments/:id/cancel", async (req, res) => {
  try {
    const appointment = await Appointment.findOneAndUpdate(
      { _id: req.params.id, status: "SCHEDULED" },
      { status: "CANCELLED" },
      { new: true }
    );
    if (!appointment) return res.status(404).json({ error: "Scheduled appointment not found" });
    res.json(appointment);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ============================================================================
// 4. REGISTRATION, TRIAGE & QUEUE WORKFLOW ROUTES
// ============================================================================

// Register Walk-in / Appointment + Create Patient Profile + Issue Token + Generate Invoice
app.post("/api/visits/register", async (req, res) => {
  try {
    const {
      name,
      age,
      gender,
      phone,
      bloodGroup,
      allergies,
      chronicConditions,
      department,
      doctorId, // Pass "AUTO" or specific ID like "D3"
      isEmergency,
      vitals,
      paymentMethod,
      pendingReferralVisitId,
    } = req.body;

    // 1. Resolve Doctor (Shortest-Queue AUTO or manual selection)
    let selectedDoctor;
    if (doctorId === "AUTO") {
      const deptDoctors = await Doctor.find({
        department,
        status: { $nin: ["ON_BREAK", "OFF_DUTY"] },
      });
      const onDutyDoctors = deptDoctors.filter(
        (doctor) => !doctor.autoShiftSync || isWithinShift(doctor)
      );
      if (onDutyDoctors.length === 0) {
        return res.status(400).json({
          error: "No on-duty doctors currently available in this department",
        });
      }

      let minQueue = Infinity;
      for (const doc of onDutyDoctors) {
        const count = await Visit.countDocuments({
          doctorId: doc.doctorId,
          status: "WAITING",
        });
        if (count < minQueue) {
          minQueue = count;
          selectedDoctor = doc;
        }
      }
    } else {
      selectedDoctor = await Doctor.findOne({ doctorId });
      if (!selectedDoctor) return res.status(404).json({ error: "Doctor not found" });
    }

    // 2. Upsert Master Patient Profile after confirming a room can accept the visit.
    const patient = await Patient.findOneAndUpdate(
      { phone: phone.trim() },
      {
        name: name.trim(),
        age: Number(age),
        gender: gender || "Male",
        phone: phone.trim(),
        bloodGroup: bloodGroup || "Unknown",
        allergies: Array.isArray(allergies) ? allergies : [],
        chronicConditions: Array.isArray(chronicConditions) ? chronicConditions : [],
      },
      { new: true, upsert: true, runValidators: true }
    );

    // 3. Determine Priority & Charges
    const priority = isEmergency ? "EMERGENCY" : Number(age) >= 60 ? "SENIOR" : "NORMAL";
    const charges = calculateCharges(selectedDoctor.baseFee, Number(age), Boolean(isEmergency));
    const tokenNumber = await getNextTokenNumber();

    // 4. Create Visit Token
    let sourceVisit = null;
    if (pendingReferralVisitId) {
      sourceVisit = await Visit.findById(pendingReferralVisitId).populate("patient");
      if (
        !sourceVisit ||
        sourceVisit.patient._id.toString() !== patient._id.toString() ||
        sourceVisit.pendingReferral?.targetDoctorId !== selectedDoctor.doctorId ||
        sourceVisit.pendingReferral.status === "ENROLLED"
      ) {
        return res.status(400).json({
          error: "Pending referral does not match this patient and selected service",
        });
      }
    }

    const visit = await Visit.create({
      tokenNumber,
      patient: patient._id,
      doctorId: selectedDoctor.doctorId,
      referredFromDoctorId: sourceVisit?.pendingReferral?.referredByDoctorId || null,
      referralReason: sourceVisit?.pendingReferral?.reason || "",
      visitType: selectedDoctor.doctorId === "T1" ? "DIAGNOSTIC" : "CONSULTATION",
      priority,
      status: "WAITING",
      vitals: sourceVisit
        ? {
            bp: sourceVisit.vitals?.bp || "",
            temperature: sourceVisit.vitals?.temperature || "",
            weight: sourceVisit.vitals?.weight || "",
            symptoms: sourceVisit.vitals?.symptoms || "",
          }
        : vitals || {},
    });

    if (sourceVisit) {
      sourceVisit.pendingReferral.status = "ENROLLED";
      sourceVisit.pendingReferral.enrolledVisitId = visit._id;
      await sourceVisit.save();
    }

    // 5. Generate Itemized Invoice
    const invoiceNumber = await getNextInvoiceNumber();
    const invoice = await Invoice.create({
      invoiceNumber,
      patient: patient._id,
      visit: visit._id,
      items: [
        {
          description: `${selectedDoctor.department} - ${selectedDoctor.name} (${selectedDoctor.doctorId})`,
          baseAmount: charges.baseAmount,
          surchargeAmount: charges.surchargeAmount,
          totalAmount: charges.totalAmount,
        },
      ],
      grandTotal: charges.totalAmount,
      paymentStatus: "PAID",
      paymentMethod: paymentMethod || "UPI",
    });

    const populatedVisit = await Visit.findById(visit._id).populate("patient");
    broadcastUpdate(`Token #${tokenNumber} issued for ${selectedDoctor.name}`);

    res.status(201).json({
      visit: populatedVisit,
      doctor: selectedDoctor,
      invoice,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get all visits (filterable by doctorId or status)
app.get("/api/visits", async (req, res) => {
  try {
    const filter = {};
    if (["DOCTOR", "TECHNICIAN"].includes(req.user?.role)) {
      filter.doctorId = req.user.linkedDoctorId;
    } else if (req.query.doctorId) {
      filter.doctorId = req.query.doctorId;
    }
    if (req.query.status) filter.status = req.query.status;

    const visits = await Visit.find(filter).populate("patient").sort({ createdAt: -1 });
    res.json(visits);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Call Next Patient for a Doctor / Technician
app.post("/api/doctors/:doctorId/call-next", async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ doctorId: req.params.doctorId });
    if (!doctor) return res.status(404).json({ error: "Doctor not found" });
    if (
      doctor.status === "ON_BREAK" ||
      doctor.status === "OFF_DUTY" ||
      (doctor.autoShiftSync && !isWithinShift(doctor))
    ) {
      return res.status(409).json({ error: "This room is not currently on duty" });
    }

    // Complete previous patient if still active
    if (doctor.currentVisit) {
      await Visit.findByIdAndUpdate(doctor.currentVisit, {
        status: "COMPLETED",
        completedAt: new Date(),
      });
    }

    const waitingVisits = await Visit.find({
      doctorId: doctor.doctorId,
      status: "WAITING",
    }).populate("patient");

    const sortedQueue = sortWaitingVisits(waitingVisits);

    if (sortedQueue.length === 0) {
      doctor.currentVisit = null;
      doctor.status = getPostVisitStatus(doctor);
      await doctor.save();
      broadcastUpdate(`${doctor.name} has no waiting patients`);
      return res.json({ message: "No waiting patients in queue", currentVisit: null });
    }

    const nextVisit = sortedQueue[0];

    // Increment skippedTurns for remaining NORMAL waiting patients (Anti-Starvation)
    await Visit.updateMany(
      {
        doctorId: doctor.doctorId,
        status: "WAITING",
        _id: { $ne: nextVisit._id },
        priority: "NORMAL",
      },
      { $inc: { skippedTurns: 1 } }
    );

    nextVisit.status = "IN_CONSULTATION";
    nextVisit.recalled = false;
    nextVisit.calledAt = new Date();
    await nextVisit.save();

    doctor.currentVisit = nextVisit._id;
    doctor.status = "IN_CONSULTATION";
    await doctor.save();

    broadcastUpdate(`Token #${nextVisit.tokenNumber} called into ${doctor.roomNumber}`);
    res.json({ currentVisit: nextVisit, doctor });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Skip an Absent Patient (either from waiting list or currently called)
app.patch("/api/visits/:visitId/skip", async (req, res) => {
  try {
    const visit = await Visit.findById(req.params.visitId).populate("patient");
    if (!visit) return res.status(404).json({ error: "Visit not found" });

    // If this patient was currently in the room, free the doctor first
    const doctor = await Doctor.findOne({ doctorId: visit.doctorId });
    if (doctor && doctor.currentVisit && doctor.currentVisit.toString() === visit._id.toString()) {
      doctor.currentVisit = null;
      doctor.status = getPostVisitStatus(doctor);
      await doctor.save();
    }

    visit.status = "SKIPPED";
    await visit.save();

    broadcastUpdate(`Token #${visit.tokenNumber} marked as SKIPPED`);
    res.json(visit);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Recall a Skipped Patient back into the queue (goes right behind Emergencies)
app.patch("/api/visits/recall/:tokenNumber", async (req, res) => {
  try {
    const visit = await Visit.findOne({
      tokenNumber: Number(req.params.tokenNumber),
      status: "SKIPPED",
    }).populate("patient");

    if (!visit) {
      return res.status(404).json({ error: "No skipped patient found with that token number" });
    }

    visit.status = "WAITING";
    visit.recalled = true;
    await visit.save();

    broadcastUpdate(`Token #${visit.tokenNumber} recalled to queue`);
    res.json(visit);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// 5. EMR CONSULTATION COMPLETION & ONE-CLICK X-RAY REFERRAL
// ============================================================================

app.post("/api/visits/:visitId/complete", async (req, res) => {
  try {
    const {
      diagnosis,
      clinicalNotes,
      prescription,
      followUpDate,
      labReportSummary,
      labReportUrl,
    } = req.body;
    const visit = await Visit.findById(req.params.visitId).populate("patient");
    if (!visit) return res.status(404).json({ error: "Visit not found" });

    visit.diagnosis = diagnosis || "";
    visit.clinicalNotes = clinicalNotes || "";
    visit.prescription = prescription || [];
    visit.followUpDate = followUpDate || "";
    if (labReportSummary !== undefined) visit.labReportSummary = labReportSummary;
    if (labReportUrl !== undefined) visit.labReportUrl = labReportUrl;
    visit.status = "COMPLETED";
    visit.completedAt = new Date();
    await visit.save();

    const doctor = await Doctor.findOne({ doctorId: visit.doctorId });
    if (doctor && doctor.currentVisit && doctor.currentVisit.toString() === visit._id.toString()) {
      doctor.currentVisit = null;
      doctor.status = getPostVisitStatus(doctor);
      await doctor.save();
    }

    broadcastUpdate(`Consultation completed for Token #${visit.tokenNumber}`);
    res.json(visit);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Refer a patient to any other doctor or diagnostic room.
app.post("/api/visits/:visitId/refer", async (req, res) => {
  try {
    const { targetDoctorId, isEmergency, referralNotes } = req.body;
    const sourceVisit = await Visit.findById(req.params.visitId).populate("patient");
    if (!sourceVisit) return res.status(404).json({ error: "Source visit not found" });

    if (!targetDoctorId || targetDoctorId === sourceVisit.doctorId) {
      return res.status(400).json({ error: "Select a different target doctor or lab" });
    }
    const targetDoctor = await Doctor.findOne({ doctorId: targetDoctorId });
    if (!targetDoctor) return res.status(404).json({ error: "Referral target not found" });
    const patient = sourceVisit.patient;

    const requiresReceptionEnrolment =
      targetDoctor.department === "X-Ray & Scanning" ||
      sourceVisit.visitType === "DIAGNOSTIC";

    if (requiresReceptionEnrolment) {
      sourceVisit.pendingReferral = {
        targetDoctorId: targetDoctor.doctorId,
        referredByDoctorId: sourceVisit.visitType === "DIAGNOSTIC"
          ? sourceVisit.referredFromDoctorId
          : sourceVisit.doctorId,
        reason: referralNotes || "",
        status: "PENDING",
        enrolledVisitId: null,
      };
      await sourceVisit.save();

      broadcastUpdate(
        `Referral recorded for ${patient.name}; reception enrolment required for ${targetDoctor.name}`
      );
      return res.status(201).json({
        visit: await Visit.findById(sourceVisit._id).populate("patient"),
        doctor: targetDoctor,
        pendingEnrolment: true,
        invoice: null,
      });
    }

    const priority = isEmergency ? "EMERGENCY" : patient.age >= 60 ? "SENIOR" : "NORMAL";
    const charges = calculateCharges(targetDoctor.baseFee, patient.age, Boolean(isEmergency));
    const tokenNumber = await getNextTokenNumber();

    const referredVisit = await Visit.create({
      tokenNumber,
      patient: patient._id,
      doctorId: targetDoctor.doctorId,
      referredFromDoctorId: sourceVisit.doctorId,
      referralReason: referralNotes || "",
      diagnosis: sourceVisit.diagnosis || "",
      clinicalNotes: sourceVisit.clinicalNotes || "",
      labReportSummary: sourceVisit.labReportSummary || "",
      labReportUrl: sourceVisit.labReportUrl || "",
      visitType: targetDoctor.doctorId === "T1" ? "DIAGNOSTIC" : "CONSULTATION",
      priority,
      status: "WAITING",
      vitals: {
        bp: sourceVisit.vitals?.bp || "",
        temperature: sourceVisit.vitals?.temperature || "",
        weight: sourceVisit.vitals?.weight || "",
        symptoms: sourceVisit.vitals?.symptoms || "",
      },
    });

    const invoiceNumber = await getNextInvoiceNumber();
    const invoice = await Invoice.create({
      invoiceNumber,
      patient: patient._id,
      visit: referredVisit._id,
      items: [
        {
          description: `${targetDoctor.department} Referral - ${targetDoctor.name} (${targetDoctor.roomNumber})`,
          baseAmount: charges.baseAmount,
          surchargeAmount: charges.surchargeAmount,
          totalAmount: charges.totalAmount,
        },
      ],
      grandTotal: charges.totalAmount,
      paymentStatus: "PAID",
      paymentMethod: "UPI",
    });

    broadcastUpdate(`Patient ${patient.name} referred to ${targetDoctor.name} (Token #${tokenNumber})`);
    res.status(201).json({
      visit: await Visit.findById(referredVisit._id).populate("patient"),
      doctor: targetDoctor,
      invoice,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/invoices/visit/:visitId", async (req, res) => {
  try {
    const invoice = await Invoice.findOne({ visit: req.params.visitId })
      .populate("patient")
      .populate("visit");
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    res.json(invoice);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ============================================================================
// 6. PATIENT LIVE TRACKER & ADMIN ANALYTICS ROUTES
// ============================================================================

// Live Tracker by Token Number (for Patient Mobile View)
app.get("/api/track/:tokenNumber", async (req, res) => {
  try {
    const visit = await Visit.findOne({
      tokenNumber: Number(req.params.tokenNumber),
    }).populate("patient");

    if (!visit) return res.status(404).json({ error: "Token not found" });

    const doctor = await Doctor.findOne({ doctorId: visit.doctorId });
    const pastVisits = await Visit.find({
      patient: visit.patient._id,
      status: "COMPLETED",
    }).sort({ completedAt: -1 });

    if (visit.status !== "WAITING") {
      return res.json({
        visit,
        doctor,
        position: 0,
        estimatedWaitMinutes: 0,
        pastVisits,
      });
    }

    const waitingVisits = await Visit.find({
      doctorId: visit.doctorId,
      status: "WAITING",
    });
    const sorted = sortWaitingVisits(waitingVisits);
    const index = sorted.findIndex((v) => v.tokenNumber === visit.tokenNumber);
    const position = index + 1;
    const activeOffset = doctor.currentVisit ? 1 : 0;
    const estimatedWaitMinutes = (position - 1 + activeOffset) * doctor.avgConsultMinutes;

    res.json({
      visit,
      doctor,
      position,
      estimatedWaitMinutes,
      pastVisits,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin End-of-Day Analytics & Billing Summary
app.get("/api/analytics/summary", async (req, res) => {
  try {
    const doctors = await Doctor.find();
    const allVisits = await Visit.find().populate("patient");
    const invoices = await Invoice.find().populate("patient").populate("visit").sort({ createdAt: -1 });

    const totalRevenue = invoices.reduce((sum, inv) => sum + inv.grandTotal, 0);
    const byPaymentMode = { UPI: 0, CASH: 0, CARD: 0 };
    invoices.forEach((invoice) => {
      if (Object.prototype.hasOwnProperty.call(byPaymentMode, invoice.paymentMethod)) {
        byPaymentMode[invoice.paymentMethod] += invoice.grandTotal;
      }
    });
    const completedVisits = allVisits.filter((v) => v.status === "COMPLETED");
    const waitingVisits = allVisits.filter((v) => v.status === "WAITING");
    const emergencyCount = allVisits.filter((v) => v.priority === "EMERGENCY").length;

    const doctorStats = doctors.map((doc) => {
      const docCompleted = completedVisits.filter((v) => v.doctorId === doc.doctorId);
      const docWaiting = waitingVisits.filter((v) => v.doctorId === doc.doctorId);

      let totalWaitMs = 0;
      let counted = 0;
      docCompleted.forEach((v) => {
        if (v.calledAt && v.createdAt) {
          totalWaitMs += new Date(v.calledAt) - new Date(v.createdAt);
          counted++;
        }
      });

      const avgWaitMinutes =
        counted > 0 ? Math.round((totalWaitMs / counted / 60000) * 10) / 10 : 0;

      return {
        doctorId: doc.doctorId,
        name: doc.name,
        department: doc.department,
        roomNumber: doc.roomNumber,
        patientsSeen: docCompleted.length,
        waitingCount: docWaiting.length,
        avgWaitMinutes,
      };
    });

    res.json({
      totalPatientsToday: allVisits.length,
      completedCount: completedVisits.length,
      waitingCount: waitingVisits.length,
      emergencyCount,
      totalRevenue,
      byPaymentMode,
      doctorStats,
      recentInvoices: invoices.slice(0, 15),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/analytics/export-ledger", async (req, res) => {
  try {
    const filter = {};
    if (req.query.date) {
      const date = String(req.query.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ error: "Date must use YYYY-MM-DD format" });
      }
      const [year, month, day] = date.split("-").map(Number);
      const parsedDate = new Date(Date.UTC(year, month - 1, day));
      if (
        parsedDate.getUTCFullYear() !== year ||
        parsedDate.getUTCMonth() !== month - 1 ||
        parsedDate.getUTCDate() !== day
      ) {
        return res.status(400).json({ error: "Invalid ledger date" });
      }
      const start = new Date(`${date}T00:00:00+05:30`);
      filter.createdAt = {
        $gte: start,
        $lt: new Date(start.getTime() + 24 * 60 * 60 * 1000),
      };
    }

    const [invoices, doctors] = await Promise.all([
      Invoice.find(filter)
        .populate("patient")
        .populate("visit")
        .sort({ createdAt: 1 }),
      Doctor.find().select("doctorId name department"),
    ]);
    const doctorById = new Map(doctors.map((doctor) => [doctor.doctorId, doctor]));
    const byPaymentMode = { UPI: 0, CASH: 0, CARD: 0 };
    let totalBase = 0;
    let totalSurcharge = 0;
    let grandTotal = 0;

    const rows = invoices.map((invoice) => {
      const baseAmount = invoice.items.reduce((sum, item) => sum + (item.baseAmount || 0), 0);
      const surchargeAmount = invoice.items.reduce((sum, item) => sum + (item.surchargeAmount || 0), 0);
      const doctor = invoice.visit ? doctorById.get(invoice.visit.doctorId) : null;
      totalBase += baseAmount;
      totalSurcharge += surchargeAmount;
      grandTotal += invoice.grandTotal || 0;
      if (Object.prototype.hasOwnProperty.call(byPaymentMode, invoice.paymentMethod)) {
        byPaymentMode[invoice.paymentMethod] += invoice.grandTotal || 0;
      }

      return {
        "Invoice Number": invoice.invoiceNumber,
        "Date & Time": invoice.createdAt.toISOString(),
        "Token #": invoice.visit?.tokenNumber ?? "",
        "Patient Name": invoice.patient?.name || "",
        "Patient Phone": invoice.patient?.phone || "",
        "Doctor ID & Name": doctor
          ? `${doctor.doctorId} - ${doctor.name}`
          : invoice.visit?.doctorId || "",
        Department: doctor?.department || "",
        "Priority Tier": invoice.visit?.priority || "NORMAL",
        "Base Fee (INR)": baseAmount,
        "Emergency Surcharge (INR)": surchargeAmount,
        "Taxable Value (INR)": baseAmount + surchargeAmount,
        "GST @ 0% Healthcare Exempt (INR)": 0,
        "Grand Total (INR)": invoice.grandTotal,
        "Payment Mode": invoice.paymentMethod,
        "Payment Status": invoice.paymentStatus,
      };
    });

    res.json({
      rows,
      summary: {
        totalInvoices: invoices.length,
        totalBase,
        totalSurcharge,
        grandTotal,
        byPaymentMode,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

io.on("connection", (socket) => {
  console.log("Real-time client connected:", socket.id);
});

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("Connected to MongoDB (cliniq)");
    server.listen(PORT, () => console.log(`ClinIQ API running on http://localhost:${PORT}`));
  })
  .catch((err) => console.error("MongoDB connection failed:", err));