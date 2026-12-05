import "dotenv/config";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to run database migrations.");
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationDir = path.resolve(currentDir, "../migrations");
const migrationFiles = [
  "001_core_schema.sql",
  "002_chat_tables.sql",
];

const sql = postgres(databaseUrl, {
  prepare: false,
  max: 1,
  idle_timeout: 5,
  connect_timeout: 10,
});

try {
  for (const file of migrationFiles) {
    const source = await readFile(path.join(migrationDir, file), "utf8");
    console.log(`Applying ${file}...`);
    await sql.unsafe(source);
    console.log(`Applied ${file}.`);
  }
  console.log("Lingua Quest database migrations completed.");
} catch (error) {
  console.error("Database migration failed:", error);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
