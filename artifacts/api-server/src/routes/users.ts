import { Router, type IRouter } from "express";
import {
  ListUsersResponse,
  DeleteUserParams,
  DeleteUserResponse,
  ChangeNicknameParams,
  ChangeNicknameBody,
  ChangeNicknameResponse,
  ChangePasswordParams,
  ChangePasswordBody,
  ChangePasswordResponse,
} from "@workspace/api-zod";
import {
  db,
  usersTable,
  materialsTable,
  materialFilesTable,
  unlocksTable,
  likesTable,
  reportsTable,
} from "@workspace/db";
import { eq, desc, inArray } from "drizzle-orm";
import { ADMIN_NICKNAME, toCurrentUser } from "../lib/store";

const router: IRouter = Router();

router.get("/users", async (_req, res) => {
  const rows = await db
    .select({
      nickname: usersTable.nickname,
      coins: usersTable.coins,
      uploads: usersTable.uploads,
      reputation: usersTable.reputation,
    })
    .from(usersTable)
    .orderBy(desc(usersTable.reputation));
  res.json(ListUsersResponse.parse(rows.filter((r) => r.nickname !== ADMIN_NICKNAME)));
});

router.delete("/users/:nickname", async (req, res) => {
  const params = DeleteUserParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const nickname = params.data.nickname;
  if (nickname === ADMIN_NICKNAME) {
    res.status(400).json({ error: "Ne možeš obrisati admina." });
    return;
  }
  const mats = await db
    .select({ id: materialsTable.id })
    .from(materialsTable)
    .where(eq(materialsTable.uploader, nickname));
  const matIds = mats.map((m) => m.id);
  if (matIds.length > 0) {
    await db
      .delete(materialFilesTable)
      .where(inArray(materialFilesTable.materialId, matIds));
    await db.delete(unlocksTable).where(inArray(unlocksTable.materialId, matIds));
    await db.delete(likesTable).where(inArray(likesTable.materialId, matIds));
    await db.delete(materialsTable).where(eq(materialsTable.uploader, nickname));
  }
  await db.delete(unlocksTable).where(eq(unlocksTable.userNickname, nickname));
  await db.delete(likesTable).where(eq(likesTable.userNickname, nickname));
  await db.delete(usersTable).where(eq(usersTable.nickname, nickname));
  res.json(DeleteUserResponse.parse({ ok: true }));
});

router.post("/users/:nickname/nickname", async (req, res) => {
  const params = ChangeNicknameParams.safeParse(req.params);
  const body = ChangeNicknameBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const oldNick = params.data.nickname;
  const newNick = body.data.newNickname.trim();
  if (oldNick === ADMIN_NICKNAME || newNick === ADMIN_NICKNAME) {
    res.status(400).json({ error: "Taj nadimak nije dostupan." });
    return;
  }
  const [current] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, oldNick));
  if (!current) {
    res.status(400).json({ error: "Korisnik ne postoji." });
    return;
  }
  const taken = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, newNick));
  if (taken.length > 0) {
    res.status(400).json({ error: "Nadimak je već zauzet." });
    return;
  }
  const [updated] = await db
    .update(usersTable)
    .set({ nickname: newNick })
    .where(eq(usersTable.nickname, oldNick))
    .returning();
  await db
    .update(materialsTable)
    .set({ uploader: newNick })
    .where(eq(materialsTable.uploader, oldNick));
  await db
    .update(unlocksTable)
    .set({ userNickname: newNick })
    .where(eq(unlocksTable.userNickname, oldNick));
  await db
    .update(likesTable)
    .set({ userNickname: newNick })
    .where(eq(likesTable.userNickname, oldNick));
  await db
    .update(reportsTable)
    .set({ reportedBy: newNick })
    .where(eq(reportsTable.reportedBy, oldNick));
  const user = await toCurrentUser(updated);
  res.json(ChangeNicknameResponse.parse({ user }));
});

router.post("/users/:nickname/password", async (req, res) => {
  const params = ChangePasswordParams.safeParse(req.params);
  const body = ChangePasswordBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const [current] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, params.data.nickname));
  if (!current) {
    res.status(400).json({ error: "Korisnik ne postoji." });
    return;
  }
  if (current.password !== body.data.oldPassword) {
    res.status(400).json({ error: "Stara lozinka nije ispravna." });
    return;
  }
  await db
    .update(usersTable)
    .set({ password: body.data.newPassword })
    .where(eq(usersTable.nickname, params.data.nickname));
  res.json(ChangePasswordResponse.parse({ ok: true }));
});

export default router;
