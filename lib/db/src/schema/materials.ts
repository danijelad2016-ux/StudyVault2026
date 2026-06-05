import { pgTable, text, serial, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const materialsTable = pgTable("materials", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  subject: text("subject").notNull(),
  grade: text("grade").notNull().default(""),
  year: text("year").notNull().default(""),
  professor: text("professor").notNull().default(""),
  date: text("date").notNull().default(""),
  uploader: text("uploader").notNull(),
  coins: integer("coins").notNull().default(5),
  type: text("type").notNull(),
  likes: integer("likes").notNull().default(0),
  downloads: integer("downloads").notNull().default(0),
  hot: boolean("hot").notNull().default(false),
  desc: text("desc").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertMaterialSchema = createInsertSchema(materialsTable).omit({ id: true, createdAt: true });
export type InsertMaterial = z.infer<typeof insertMaterialSchema>;
export type Material = typeof materialsTable.$inferSelect;
