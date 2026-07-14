import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, requireAdmin } from "../middleware.js";
import { getIO } from "../socket.js";

export const categoriesRouter = Router();

const categoryInputSchema = z.object({
  name: z.string().min(1).max(60),
  order: z.number().int().optional(),
});

categoriesRouter.get("/", requireAuth, async (_req, res) => {
  const categories = await prisma.category.findMany({ orderBy: { order: "asc" } });
  res.json(categories);
});

categoriesRouter.post("/", requireAuth, requireAdmin, async (req, res) => {
  const parsed = categoryInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  let order = parsed.data.order;
  if (order === undefined) {
    const last = await prisma.category.findFirst({ orderBy: { order: "desc" } });
    order = (last?.order ?? -1) + 1;
  }

  const category = await prisma.category.create({
    data: { name: parsed.data.name, order },
  });

  getIO().emit("category:created", category);
  res.status(201).json(category);
});

categoriesRouter.put("/:id", requireAuth, requireAdmin, async (req, res) => {
  const parsed = categoryInputSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const id = String(req.params.id);
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: "Category not found" });
  }

  const category = await prisma.category.update({
    where: { id },
    data: parsed.data,
  });

  getIO().emit("category:updated", category);
  res.json(category);
});

categoriesRouter.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: "Category not found" });
  }

  const eventCount = await prisma.timelineEvent.count({ where: { categoryId: id } });
  if (eventCount > 0) {
    return res.status(409).json({
      error: `Cannot delete: ${eventCount} event(s) still use this category. Reassign or delete them first.`,
      eventCount,
    });
  }

  await prisma.category.delete({ where: { id } });

  getIO().emit("category:deleted", { id });
  res.status(204).send();
});
