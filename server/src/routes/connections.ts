import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, requireAdmin } from "../middleware.js";
import { getIO } from "../socket.js";

export const connectionsRouter = Router();

const connectionInputSchema = z.object({
  fromEventId: z.string().min(1),
  toEventId: z.string().min(1),
  label: z.string().max(120).optional().nullable(),
});

connectionsRouter.get("/", requireAuth, async (_req, res) => {
  const connections = await prisma.connection.findMany({ orderBy: { createdAt: "asc" } });
  res.json(connections);
});

connectionsRouter.post("/", requireAuth, requireAdmin, async (req, res) => {
  const parsed = connectionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }
  const { fromEventId, toEventId, label } = parsed.data;

  if (fromEventId === toEventId) {
    return res.status(400).json({ error: "Cannot connect an event to itself" });
  }

  const [fromEvent, toEvent] = await Promise.all([
    prisma.timelineEvent.findUnique({ where: { id: fromEventId } }),
    prisma.timelineEvent.findUnique({ where: { id: toEventId } }),
  ]);
  if (!fromEvent || !toEvent) {
    return res.status(404).json({ error: "One or both events not found" });
  }

  const existing = await prisma.connection.findFirst({
    where: {
      OR: [
        { fromEventId, toEventId },
        { fromEventId: toEventId, toEventId: fromEventId },
      ],
    },
  });
  if (existing) {
    return res.status(409).json({ error: "These events are already connected" });
  }

  const connection = await prisma.connection.create({
    data: { fromEventId, toEventId, label: label || null, createdById: req.user!.sub },
  });

  getIO().emit("connection:created", connection);
  res.status(201).json(connection);
});

connectionsRouter.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  const existing = await prisma.connection.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: "Connection not found" });
  }

  await prisma.connection.delete({ where: { id } });

  getIO().emit("connection:deleted", { id });
  res.status(204).send();
});
