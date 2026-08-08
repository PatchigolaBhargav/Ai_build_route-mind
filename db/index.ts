import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

let database: ReturnType<typeof createDb> | null = null;

function createDb() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is unavailable. Connect the Neon integration or pull the Vercel environment variables.");
  }

  return drizzle(neon(databaseUrl), { schema });
}

export function getDb() {
  database ??= createDb();
  return database;
}
