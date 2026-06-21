// src/api/socket.js
import { io } from "socket.io-client";
import { getToken, BASE_URL } from "./client";

let socket = null;

export function getSocket() {
  if (socket) return socket;
  socket = io(BASE_URL, {
    auth: { token: getToken() },
    autoConnect: true,
  });
  return socket;
}

export function reconnectSocketWithFreshToken() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  return getSocket();
}
