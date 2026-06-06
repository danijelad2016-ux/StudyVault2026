import { Router, type IRouter } from "express";
import {
  ListSubjectsResponse,
  CreateSubjectBody,
  CreateSubjectResponse,
  DeleteSubjectParams,
  DeleteSubjectResponse,
  RenameSubjectParams,
  RenameSubjectBody,
  RenameSubjectResponse,
} from "@workspace/api-zod";
import { db, subjectsTable, materialsTable } from "@workspace/db";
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

router.patch("/subjects/:name", async (req, res) => {
  const params = RenameSubjectParams.safeParse(req.params);
  const body = RenameSubjectBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const oldName = params.data.name;
  const newName = body.data.name.trim();
  if (!newName) {
    res.status(400).json({ error: "Naziv ne smije biti prazan." });
    return;
  }
  if (newName === oldName) {
    res.json(RenameSubjectResponse.parse(await allSubjectNames()));
    return;
  }
  const [existing] = await db
    .select()
    .from(subjectsTable)
    .where(eq(subjectsTable.name, oldName));
  if (!existing) {
    res.status(400).json({ error: "Predmet ne postoji." });
    return;
  }
  const [clash] = await db
    .select()
    .from(subjectsTable)
    .where(eq(subjectsTable.name, newName));
  if (clash) {
    res.status(400).json({ error: "Predmet s tim nazivom već postoji." });
    return;
  }
  await db
    .update(subjectsTable)
    .set({ name: newName })
    .where(eq(subjectsTable.name, oldName));
  await db
    .update(materialsTable)
    .set({ subject: newName })
    .where(eq(materialsTable.subject, oldName));
  res.json(RenameSubjectResponse.parse(await allSubjectNames()));
});

export default router;
