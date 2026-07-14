import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import { parseCookie } from "cookie";
import { verifyToken, AUTH_COOKIE_NAME } from "./middleware.js";

let io: SocketIOServer | null = null;

export function initSocket(httpServer: HttpServer, clientOrigin: string): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: { origin: clientOrigin, credentials: true },
  });

  io.use((socket, next) => {
    const rawCookie = socket.handshake.headers.cookie;
    if (!rawCookie) return next(new Error("Unauthorized"));
    const parsed = parseCookie(rawCookie);
    const token = parsed[AUTH_COOKIE_NAME];
    const payload = token ? verifyToken(token) : null;
    if (!payload) return next(new Error("Unauthorized"));
    socket.data.user = payload;
    next();
  });

  io.on("connection", () => {
    // No-op: clients just listen for broadcast events.
  });

  return io;
}

export function getIO(): SocketIOServer {
  if (!io) throw new Error("Socket.IO not initialized");
  return io;
}
