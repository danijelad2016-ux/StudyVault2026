import { Router, type IRouter } from "express";
import {
  RegisterBody,
  RegisterResponse,
  LoginBody,
  LoginResponse,
  GetMeQueryParams,
  GetMeResponse,
} from "@workspace/api-zod";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  ADMIN_NICKNAME,
  ADMIN_PASSWORD,
  START_COINS,
  toCurrentUser,
} from "../lib/store";

const router: IRouter = Router();

router.post("/auth/register", async (req, res) => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const { nickname, password, grade, direction } = parsed.data;
  const existing = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, nickname));
  if (existing.length > 0) {
    res.status(400).json({ error: "Nadimak je već zauzet." });
    return;
  }
  if (nickname === ADMIN_NICKNAME) {
    res.status(400).json({ error: "Nadimak je rezerviran." });
    return;
  }
  const [created] = await db
    .insert(usersTable)
    .values({
      nickname,
      password,
      grade: grade || "1. razred",
      direction: direction || "Učenik",
      coins: START_COINS,
      uploads: 0,
      reputation: 0,
    })
    .returning();
  const user = await toCurrentUser(created);
  res.json(RegisterResponse.parse({ user }));
});

router.post("/auth/login", async (req, res) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const { nickname, password } = parsed.data;
  const [found] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, nickname));
  if (!found) {
    res.status(400).json({ error: "Korisnik ne postoji." });
    return;
  }
  const validPassword =
    nickname === ADMIN_NICKNAME
      ? password === ADMIN_PASSWORD || password === found.password
      : password === found.password;
  if (!validPassword) {
    res.status(400).json({ error: "Pogrešna lozinka." });
    return;
  }
  const user = await toCurrentUser(found);
  res.json(LoginResponse.parse({ user }));
});

router.get("/auth/me", async (req, res) => {
  const parsed = GetMeQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Neispravni podaci." });
    return;
  }
  const [found] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, parsed.data.nickname));
  if (!found) {
    res.status(400).json({ error: "Korisnik ne postoji." });
    return;
  }
  const user = await toCurrentUser(found);
  res.json(GetMeResponse.parse({ user }));
});

export default router;
