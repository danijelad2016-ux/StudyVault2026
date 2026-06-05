import { Router, type IRouter } from "express";
import {
  ListSubjectsResponse,
  CreateSubjectBody,
  CreateSubjectResponse,
  DeleteSubjectParams,
  DeleteSubjectResponse,
} from "@workspace/api-zod";
import { db, subjectsTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

const router: IRouter = Router();

async function allSubjectNames(): Promise<string[]> {
  const rows = await db
    .select({ name: subjectsTable.name })
    .from(subjectsTable)
    .orderBy(asc(subjectsTable.name));
  return rows.map((r) => r.name);
}

router.get("/subjects", async (_req, res) => {
  res.json(ListSubjectsResponse.parse(await allSubjectNames()));
});

router.post("/subjects", async (req, res) => {
  const parsed = CreateSubjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  await db
    .insert(subjectsTable)
    .values({ name: parsed.data.name })
    .onConflictDoNothing();
  res.json(CreateSubjectResponse.parse(await allSubjectNames()));
});

router.delete("/subjects/:name", async (req, res) => {
  const params = DeleteSubjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  await db.delete(subjectsTable).where(eq(subjectsTable.name, params.data.name));
  res.json(DeleteSubjectResponse.parse(await allSubjectNames()));
});

export default router;
