import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";

export const unlocksTable = pgTable("unlocks", {
  id: serial("id").primaryKey(),
  userNickname: text("user_nickname").notNull(),
  materialId: integer("material_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Unlock = typeof unlocksTable.$inferSelect;
