import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
export type Player = {
  id: string;
  seen: number;
  ready: boolean;
  react: number;
  down: number;
  score: number;
  last: number;
};
export const rooms = pgTable("vector_rooms", {
  code: text("code").primaryKey(),
  players: jsonb("players").$type<Player[]>().notNull(),
  updated: timestamp("updated").defaultNow().notNull(),
});
