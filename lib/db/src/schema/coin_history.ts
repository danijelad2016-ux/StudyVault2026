import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const coinHistoryTable = pgTable("coin_history", {
  id: serial("id").primaryKey(),
  userNickname: text("user_nickname").notNull(),
  amount: integer("amount").notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CoinHistory = typeof coinHistoryTable.$inferSelect;
