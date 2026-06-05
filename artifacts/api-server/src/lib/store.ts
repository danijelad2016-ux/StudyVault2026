import { db } from "@workspace/db";
import {
  usersTable,
  unlocksTable,
  likesTable,
  settingsTable,
  subjectsTable,
  type User,
} from "@workspace/db";
import { eq } from "drizzle-orm";

export const ADMIN_NICKNAME = "studyvault";
export const ADMIN_PASSWORD = "admin123";

export const START_COINS = 50;
export const UPLOAD_REWARD = 10;
export const UPLOAD_REPUTATION = 20;
export const UPLOAD_BONUS_EVERY = 10;
export const UPLOAD_BONUS_AMOUNT = 50;
export const UPLOADER_UNLOCK_REWARD = 2;

export const DEFAULT_SUBJECTS = [
  "Matematika",
  "Hrvatski jezik",
  "Engleski jezik",
  "Njemački jezik",
  "Fizika",
  "Kemija",
  "Biologija",
  "Geografija",
  "Povijest",
  "Informatika",
  "Psihologija",
  "Sociologija",
  "Filozofija",
  "Logika",
  "Politika i gospodarstvo",
  "Likovna umjetnost",
  "Glazbena umjetnost",
  "Tjelesna i zdravstvena kultura",
  "Vjeronauk",
  "Etika",
];

export const DEFAULT_SETTINGS = { defaultPrice: 5, currentYear: "2024/25" };

export interface CurrentUserDTO {
  nickname: string;
  isAdmin: boolean;
  coins: number;
  uploads: number;
  reputation: number;
  unlocked: number[];
  likedMaterials: number[];
  grade: string;
  direction: string;
}

export async function toCurrentUser(u: User): Promise<CurrentUserDTO> {
  const [unlockRows, likeRows] = await Promise.all([
    db
      .select({ materialId: unlocksTable.materialId })
      .from(unlocksTable)
      .where(eq(unlocksTable.userNickname, u.nickname)),
    db
      .select({ materialId: likesTable.materialId })
      .from(likesTable)
      .where(eq(likesTable.userNickname, u.nickname)),
  ]);
  return {
    nickname: u.nickname,
    isAdmin: u.nickname === ADMIN_NICKNAME,
    coins: u.coins,
    uploads: u.uploads,
    reputation: u.reputation,
    unlocked: unlockRows.map((r) => r.materialId),
    likedMaterials: likeRows.map((r) => r.materialId),
    grade: u.grade,
    direction: u.direction,
  };
}

export async function getSettings(): Promise<{ defaultPrice: number; currentYear: string }> {
  const rows = await db.select().from(settingsTable);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    defaultPrice: map.has("defaultPrice")
      ? Number(map.get("defaultPrice"))
      : DEFAULT_SETTINGS.defaultPrice,
    currentYear: map.get("currentYear") ?? DEFAULT_SETTINGS.currentYear,
  };
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db
    .insert(settingsTable)
    .values({ key, value })
    .onConflictDoUpdate({ target: settingsTable.key, set: { value } });
}

export async function ensureSeed(): Promise<void> {
  const existing = await db.select({ name: subjectsTable.name }).from(subjectsTable);
  if (existing.length === 0) {
    await db
      .insert(subjectsTable)
      .values(DEFAULT_SUBJECTS.map((name) => ({ name })))
      .onConflictDoNothing();
  }
  const admin = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.nickname, ADMIN_NICKNAME));
  if (admin.length === 0) {
    await db
      .insert(usersTable)
      .values({
        nickname: ADMIN_NICKNAME,
        password: ADMIN_PASSWORD,
        grade: "Admin",
        direction: "Admin",
        coins: 0,
        uploads: 0,
        reputation: 0,
      })
      .onConflictDoNothing();
  }
}
