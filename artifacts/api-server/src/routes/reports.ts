import { Router, type IRouter } from "express";
import {
  ListReportsResponse,
  CreateReportBody,
  CreateReportResponse,
  DeleteReportParams,
  DeleteReportResponse,
} from "@workspace/api-zod";
import { db, reportsTable, unlocksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/reports", async (_req, res) => {
  const rows = await db.select().from(reportsTable);
  const out = rows.map((r) => ({
    id: r.id,
    materialId: r.materialId,
    materialTitle: r.materialTitle,
    reportedBy: r.reportedBy,
    reason: r.reason,
    date: r.createdAt.toLocaleDateString("hr-HR"),
  }));
  res.json(ListReportsResponse.parse(out));
});

router.post("/reports", async (req, res) => {
  const parsed = CreateReportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const { materialId, materialTitle, reportedBy, reason } = parsed.data;
  const unlocked = await db
    .select()
    .from(unlocksTable)
    .where(
      and(
        eq(unlocksTable.userNickname, reportedBy),
        eq(unlocksTable.materialId, materialId),
      ),
    );
  if (unlocked.length === 0) {
    res.status(400).json({ error: "Otključaj materijal prije prijave." });
    return;
  }
  const existing = await db
    .select()
    .from(reportsTable)
    .where(
      and(
        eq(reportsTable.materialId, materialId),
        eq(reportsTable.reportedBy, reportedBy),
      ),
    );
  if (existing.length === 0) {
    await db
      .insert(reportsTable)
      .values({ materialId, materialTitle, reportedBy, reason });
  }
  res.json(CreateReportResponse.parse({ ok: true }));
});

router.delete("/reports/:id", async (req, res) => {
  const params = DeleteReportParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  await db.delete(reportsTable).where(eq(reportsTable.id, params.data.id));
  res.json(DeleteReportResponse.parse({ ok: true }));
});

export default router;
