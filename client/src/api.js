import axios from "axios";
import { io } from "socket.io-client";

export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const api = axios.create({
  baseURL: `${API_BASE}/api`,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("cliniq_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const socket = io(API_BASE, {
  autoConnect: true,
  auth: (callback) => callback({ token: localStorage.getItem("cliniq_token") }),
});