import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash("admin1234", 12);
  const viewerPasswordHash = await bcrypt.hash("viewer1234", 12);

  const admin = await prisma.user.upsert({
    where: { email: "admin@example.com" },
    update: {},
    create: {
      email: "admin@example.com",
      passwordHash: adminPasswordHash,
      name: "Alice Admin",
      role: "ADMIN",
    },
  });

  await prisma.user.upsert({
    where: { email: "viewer@example.com" },
    update: {},
    create: {
      email: "viewer@example.com",
      passwordHash: viewerPasswordHash,
      name: "Victor Viewer",
      role: "VIEWER",
    },
  });

  const defaultCategoryNames = ["Governance", "Communication", "Paradigm Shift", "Content"];
  const categoryByName: Record<string, { id: string }> = {};
  for (const [index, name] of defaultCategoryNames.entries()) {
    let category = await prisma.category.findFirst({ where: { name } });
    if (!category) {
      category = await prisma.category.create({ data: { name, order: index } });
    }
    categoryByName[name] = category;
  }

  const existingEvents = await prisma.timelineEvent.count();
  if (existingEvents === 0) {
    const baseYear = 2024;
    const sampleEvents = [
      { title: "Project Kickoff", type: "MILESTONE" as const, month: 0, day: 15, category: "Governance" },
      { title: "Research Phase", type: "EVENT" as const, month: 0, day: 20, endMonth: 2, endDay: 1, category: "Paradigm Shift" },
      { title: "Design Sprint", type: "EVENT" as const, month: 2, day: 5, endMonth: 2, endDay: 25, category: "Paradigm Shift" },
      { title: "Prototype Complete", type: "MILESTONE" as const, month: 3, day: 1, category: "Paradigm Shift" },
      { title: "User Testing Round 1", type: "EVENT" as const, month: 3, day: 10, endMonth: 4, endDay: 5, category: "Content" },
      { title: "Beta Launch", type: "MILESTONE" as const, month: 5, day: 1, category: "Governance" },
      { title: "Feedback Iteration", type: "EVENT" as const, month: 5, day: 5, endMonth: 7, endDay: 1, category: "Communication" },
      { title: "Marketing Campaign", type: "EVENT" as const, month: 7, day: 1, endMonth: 8, endDay: 15, category: "Communication" },
      { title: "Public Launch", type: "MILESTONE" as const, month: 9, day: 1, category: "Governance" },
      { title: "Post-launch Review", type: "EVENT" as const, month: 10, day: 1, endMonth: 10, endDay: 20, category: "Content" },
    ];

    for (const e of sampleEvents) {
      await prisma.timelineEvent.create({
        data: {
          title: e.title,
          description: `Sample ${e.type.toLowerCase()}: ${e.title}`,
          type: e.type,
          startDate: new Date(baseYear, e.month, e.day),
          endDate: "endMonth" in e ? new Date(baseYear, e.endMonth, e.endDay) : null,
          createdById: admin.id,
          categoryId: categoryByName[e.category].id,
        },
      });
    }
  }

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
