import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware.js";
import { getIO } from "../socket.js";

export const commentsRouter = Router();

const commentInputSchema = z.object({
  body: z.string().min(1).max(2000),
});

// GET /api/events/:eventId/comments
commentsRouter.get("/events/:eventId/comments", requireAuth, async (req, res) => {
  const comments = await prisma.comment.findMany({
    where: { eventId: String(req.params.eventId) },
    orderBy: { createdAt: "asc" },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
  res.json(comments);
});

// POST /api/events/:eventId/comments
commentsRouter.post("/events/:eventId/comments", requireAuth, async (req, res) => {
  const parsed = commentInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input" });
  }

  const eventId = String(req.params.eventId);
  const event = await prisma.timelineEvent.findUnique({ where: { id: eventId } });
  if (!event) {
    return res.status(404).json({ error: "Event not found" });
  }

  const comment = await prisma.comment.create({
    data: {
      body: parsed.data.body,
      eventId,
      authorId: req.user!.sub,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });

  getIO().emit("comment:created", comment);
  res.status(201).json(comment);
});

// DELETE /api/comments/:id
commentsRouter.delete("/comments/:id", requireAuth, async (req, res) => {
  const id = String(req.params.id);
  const comment = await prisma.comment.findUnique({ where: { id } });
  if (!comment) {
    return res.status(404).json({ error: "Comment not found" });
  }

  const isAuthor = comment.authorId === req.user!.sub;
  const isAdmin = req.user!.role === "ADMIN";
  if (!isAuthor && !isAdmin) {
    return res.status(403).json({ error: "Not allowed to delete this comment" });
  }

  await prisma.comment.delete({ where: { id } });

  getIO().emit("comment:deleted", { id, eventId: comment.eventId });
  res.status(204).send();
});
