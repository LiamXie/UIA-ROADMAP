import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, requireAdmin } from "../middleware.js";
import { getIO } from "../socket.js";

export const eventsRouter = Router();

const eventInputSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional().nullable(),
  location: z.string().max(500).optional().nullable(),
  type: z.enum(["EVENT", "MILESTONE", "TARGET"]),
  startDate: z.coerce.date().optional().nullable(),
  endDate: z.coerce.date().optional().nullable(),
  posX: z.number().optional().nullable(),
  posY: z.number().optional().nullable(),
  color: z.string().max(20).optional().nullable(),
  categoryId: z.string().min(1),
});

eventsRouter.get("/", requireAuth, async (_req, res) => {
  const events = await prisma.timelineEvent.findMany({
    orderBy: { startDate: "asc" },
    include: { _count: { select: { comments: true } } },
  });
  res.json(events);
});

eventsRouter.post("/", requireAuth, requireAdmin, async (req, res) => {
  const parsed = eventInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }
  const data = parsed.data;
  if (data.type !== "TARGET" && !data.startDate) {
    return res.status(400).json({ error: "startDate is required for dated events" });
  }
  if (data.type === "TARGET" && (data.posX == null || data.posY == null)) {
    return res.status(400).json({ error: "posX and posY are required for target events" });
  }
  if (data.type !== "TARGET" && data.endDate && data.startDate && data.endDate < data.startDate) {
    return res.status(400).json({ error: "endDate must not be before startDate" });
  }

  const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
  if (!category) {
    return res.status(400).json({ error: "Unknown categoryId" });
  }

  const event = await prisma.timelineEvent.create({
    data: { ...data, createdById: req.user!.sub },
    include: { _count: { select: { comments: true } } },
  });

  getIO().emit("event:created", event);
  res.status(201).json(event);
});

eventsRouter.put("/:id", requireAuth, requireAdmin, async (req, res) => {
  const parsed = eventInputSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const id = String(req.params.id);
  const existing = await prisma.timelineEvent.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: "Event not found" });
  }

  const data = parsed.data;
  const startDate = data.startDate === undefined ? existing.startDate : data.startDate;
  const endDate = data.endDate === undefined ? existing.endDate : data.endDate;
  const type = data.type ?? existing.type;
  if (type !== "TARGET" && !startDate) {
    return res.status(400).json({ error: "startDate is required for dated events" });
  }
  if (type === "TARGET" && ((data.posX === undefined && existing.posX == null) || (data.posY === undefined && existing.posY == null))) {
    return res.status(400).json({ error: "posX and posY are required for target events" });
  }
  if (type !== "TARGET" && endDate && startDate && endDate < startDate) {
    return res.status(400).json({ error: "endDate must not be before startDate" });
  }

  if (data.categoryId) {
    const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
    if (!category) {
      return res.status(400).json({ error: "Unknown categoryId" });
    }
  }

  const event = await prisma.timelineEvent.update({
    where: { id },
    data,
    include: { _count: { select: { comments: true } } },
  });

  getIO().emit("event:updated", event);
  res.json(event);
});

eventsRouter.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  const existing = await prisma.timelineEvent.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: "Event not found" });
  }

  await prisma.timelineEvent.delete({ where: { id } });

  getIO().emit("event:deleted", { id });
  res.status(204).send();
});
