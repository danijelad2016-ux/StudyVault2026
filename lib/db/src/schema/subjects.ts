import { pgTable, serial, text } from "drizzle-orm/pg-core";

export const subjectsTable = pgTable("subjects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export type Subject = typeof subjectsTable.$inferSelect;
