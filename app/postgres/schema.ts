import { sql } from "drizzle-orm";
import { bigint, check, date, integer, jsonb, pgPolicy, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const survey = pgTable("survey", {
  chain_id: integer().notNull(),
  factory_address: text().notNull(),
  address: text().notNull(),
  transaction_hash: text().notNull(),
  creator: text().notNull(),
  title: text().notNull(),
  description: text().notNull(),
  target_number: text().notNull(),
  reward_amount: text().notNull(),
  questions: jsonb().$type<{ question: string; options: string[] }[]>().notNull(),
  cover_path: text(),
  created_at: timestamp({ withTimezone: true, mode: "string" }).notNull(),
}, table => [
  primaryKey({ columns: [table.chain_id, table.factory_address, table.address] }),
  pgPolicy("Read published surveys", {
    for: "select",
    to: ["anon", "authenticated"],
    using: sql`true`,
  }),
]).enableRLS();

export const dailyVisitor = pgTable("daily_visitor", {
  day: date().primaryKey(),
  count: bigint({ mode: "number" }).notNull().default(0),
}, table => [
  check("daily_visitor_count_check", sql`${table.count} >= 0`),
  pgPolicy("Read daily visitor totals", { for: "select", to: ["anon", "authenticated"], using: sql`true` }),
]).enableRLS();
