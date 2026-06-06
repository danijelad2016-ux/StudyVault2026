import { Router, type IRouter } from "express";
import {
  ListMaterialsResponse,
  CreateMaterialBody,
  CreateMaterialResponse,
  DeleteMaterialParams,
  DeleteMaterialBody,
  DeleteMaterialResponse,
  GetMaterialFileParams,
  GetMaterialFileResponse,
  UnlockMaterialParams,
  UnlockMaterialBody,
  UnlockMaterialResponse,
  LikeMaterialParams,
  LikeMaterialBody,
  LikeMaterialResponse,
  DownloadMaterialParams,
  DownloadMaterialResponse,
  UpdateMaterialPriceParams,
  UpdateMaterialPriceBody,
  UpdateMaterialPriceResponse,
  UpdateMaterialParams,
  UpdateMaterialBody,
  UpdateMaterialResponse,
} from "@workspace/api-zod";
import {
  db,
  materialsTable,
  materialFilesTable,
  usersTable,
  unlocksTable,
  likesTable,
} from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  ADMIN_NICKNAME,
  UPLOAD_REWARD,
  UPLOAD_REPUTATION,
  UPLOAD_BONUS_EVERY,
  UPLOAD_BONUS_AMOUNT,
  UPLOADER_UNLOCK_REWARD,
  getSettings,
  toCurrentUser,
} from "../lib/store";

const router: IRouter = Router();

router.get("/materials", async (_req, res) => {
  const rows = await db.select().from(materialsTable);
  res.json(ListMaterialsResponse.parse(rows));
});

router.post("/materials", async (req, res) => {
  const parsed = CreateMaterialBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const body = parsed.data;
  const [uploader] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, body.uploader));
  if (!uploader) {
    res.status(400).json({ error: "Korisnik ne postoji." });
    return;
  }
  const settings = await getSettings();
  const [material] = await db
    .insert(materialsTable)
    .values({
      title: body.title,
      subject: body.subject,
      grade: body.grade ?? "",
      year: body.year || settings.currentYear,
      professor: body.professor ?? "",
      date: body.date ?? "",
      uploader: body.uploader,
      coins: settings.defaultPrice,
      type: body.type,
      desc: body.desc ?? "",
    })
    .returning();

  if (body.fileData) {
    await db
      .insert(materialFilesTable)
      .values({ materialId: material.id, data: body.fileData })
      .onConflictDoUpdate({
        target: materialFilesTable.materialId,
        set: { data: body.fileData },
      });
  }

  const newUploads = uploader.uploads + 1;
  let coinGain = UPLOAD_REWARD;
  if (newUploads % UPLOAD_BONUS_EVERY === 0) coinGain += UPLOAD_BONUS_AMOUNT;
  const [updatedUser] = await db
    .update(usersTable)
    .set({
      coins: uploader.coins + coinGain,
      uploads: newUploads,
      reputation: uploader.reputation + UPLOAD_REPUTATION,
    })
    .where(eq(usersTable.nickname, uploader.nickname))
    .returning();
  await db
    .insert(unlocksTable)
    .values({ userNickname: uploader.nickname, materialId: material.id })
    .onConflictDoNothing();

  const user = await toCurrentUser(updatedUser);
  res.json(CreateMaterialResponse.parse({ material, user }));
});

router.delete("/materials/:id", async (req, res) => {
  const params = DeleteMaterialParams.safeParse(req.params);
  const body = DeleteMaterialBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const [material] = await db
    .select()
    .from(materialsTable)
    .where(eq(materialsTable.id, params.data.id));
  if (!material) {
    res.status(400).json({ error: "Materijal ne postoji." });
    return;
  }
  const isAdmin = body.data.nickname === ADMIN_NICKNAME;
  if (!isAdmin && material.uploader !== body.data.nickname) {
    res.status(400).json({ error: "Nemaš ovlasti." });
    return;
  }
  await db
    .delete(materialFilesTable)
    .where(eq(materialFilesTable.materialId, material.id));
  await db.delete(unlocksTable).where(eq(unlocksTable.materialId, material.id));
  await db.delete(likesTable).where(eq(likesTable.materialId, material.id));
  await db.delete(materialsTable).where(eq(materialsTable.id, material.id));
  res.json(DeleteMaterialResponse.parse({ ok: true }));
});

router.get("/materials/:id/file", async (req, res) => {
  const params = GetMaterialFileParams.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Nije pronađeno." });
    return;
  }
  const [file] = await db
    .select()
    .from(materialFilesTable)
    .where(eq(materialFilesTable.materialId, params.data.id));
  if (!file) {
    res.status(404).json({ error: "Datoteka ne postoji." });
    return;
  }
  res.json(GetMaterialFileResponse.parse({ data: file.data }));
});

router.post("/materials/:id/unlock", async (req, res) => {
  const params = UnlockMaterialParams.safeParse(req.params);
  const body = UnlockMaterialBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const [material] = await db
    .select()
    .from(materialsTable)
    .where(eq(materialsTable.id, params.data.id));
  if (!material) {
    res.status(400).json({ error: "Materijal ne postoji." });
    return;
  }
  const [u] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, body.data.nickname));
  if (!u) {
    res.status(400).json({ error: "Korisnik ne postoji." });
    return;
  }
  const already = await db
    .select()
    .from(unlocksTable)
    .where(eq(unlocksTable.userNickname, u.nickname));
  if (already.some((r) => r.materialId === material.id)) {
    res.status(400).json({ error: "Materijal je već otključan." });
    return;
  }
  if (u.coins < material.coins) {
    res.status(400).json({ error: "Nemaš dovoljno coina." });
    return;
  }
  const [updated] = await db
    .update(usersTable)
    .set({ coins: u.coins - material.coins })
    .where(eq(usersTable.nickname, u.nickname))
    .returning();
  await db
    .insert(unlocksTable)
    .values({ userNickname: u.nickname, materialId: material.id })
    .onConflictDoNothing();
  if (material.uploader && material.uploader !== u.nickname) {
    await db
      .update(usersTable)
      .set({ coins: sql`${usersTable.coins} + ${UPLOADER_UNLOCK_REWARD}` })
      .where(eq(usersTable.nickname, material.uploader));
  }
  const user = await toCurrentUser(updated);
  res.json(UnlockMaterialResponse.parse({ user }));
});

router.post("/materials/:id/like", async (req, res) => {
  const params = LikeMaterialParams.safeParse(req.params);
  const body = LikeMaterialBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const [material] = await db
    .select()
    .from(materialsTable)
    .where(eq(materialsTable.id, params.data.id));
  if (!material) {
    res.status(400).json({ error: "Materijal ne postoji." });
    return;
  }
  const [u] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, body.data.nickname));
  if (!u) {
    res.status(400).json({ error: "Korisnik ne postoji." });
    return;
  }
  if (material.uploader === u.nickname) {
    res.status(400).json({ error: "Ne možeš lajkati vlastiti materijal." });
    return;
  }
  const unlocked = await db
    .select()
    .from(unlocksTable)
    .where(eq(unlocksTable.userNickname, u.nickname));
  if (!unlocked.some((r) => r.materialId === material.id)) {
    res.status(400).json({ error: "Otključaj materijal prije lajkanja." });
    return;
  }
  const existing = await db
    .select()
    .from(likesTable)
    .where(eq(likesTable.userNickname, u.nickname));
  if (!existing.some((r) => r.materialId === material.id)) {
    await db
      .insert(likesTable)
      .values({ userNickname: u.nickname, materialId: material.id })
      .onConflictDoNothing();
    await db
      .update(materialsTable)
      .set({ likes: sql`${materialsTable.likes} + 1` })
      .where(eq(materialsTable.id, material.id));
  }
  const user = await toCurrentUser(u);
  res.json(LikeMaterialResponse.parse({ user }));
});

router.patch("/materials/:id/price", async (req, res) => {
  const params = UpdateMaterialPriceParams.safeParse(req.params);
  const body = UpdateMaterialPriceBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  if (body.data.nickname !== ADMIN_NICKNAME) {
    res.status(400).json({ error: "Nemaš ovlasti." });
    return;
  }
  const [updated] = await db
    .update(materialsTable)
    .set({ coins: body.data.coins })
    .where(eq(materialsTable.id, params.data.id))
    .returning();
  if (!updated) {
    res.status(400).json({ error: "Materijal ne postoji." });
    return;
  }
  res.json(UpdateMaterialPriceResponse.parse(updated));
});

router.patch("/materials/:id", async (req, res) => {
  const params = UpdateMaterialParams.safeParse(req.params);
  const body = UpdateMaterialBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  if (body.data.nickname !== ADMIN_NICKNAME) {
    res.status(400).json({ error: "Nemaš ovlasti." });
    return;
  }
  const { nickname: _nickname, ...rest } = body.data;
  const fields = Object.fromEntries(
    Object.entries(rest).filter(([, v]) => v !== undefined),
  );
  if (Object.keys(fields).length === 0) {
    res.status(400).json({ error: "Ništa za ažuriranje." });
    return;
  }
  const [updated] = await db
    .update(materialsTable)
    .set(fields)
    .where(eq(materialsTable.id, params.data.id))
    .returning();
  if (!updated) {
    res.status(400).json({ error: "Materijal ne postoji." });
    return;
  }
  res.json(UpdateMaterialResponse.parse(updated));
});

router.post("/materials/:id/download", async (req, res) => {
  const params = DownloadMaterialParams.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Nije pronađeno." });
    return;
  }
  const result = await db
    .update(materialsTable)
    .set({ downloads: sql`${materialsTable.downloads} + 1` })
    .where(eq(materialsTable.id, params.data.id))
    .returning({ id: materialsTable.id });
  if (result.length === 0) {
    res.status(404).json({ error: "Materijal ne postoji." });
    return;
  }
  res.json(DownloadMaterialResponse.parse({ ok: true }));
});

export default router;
