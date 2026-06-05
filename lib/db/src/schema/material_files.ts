import { pgTable, serial, integer, text } from "drizzle-orm/pg-core";

export const materialFilesTable = pgTable("material_files", {
  id: serial("id").primaryKey(),
  materialId: integer("material_id").notNull().unique(),
  data: text("data").notNull(),
});

export type MaterialFile = typeof materialFilesTable.$inferSelect;
