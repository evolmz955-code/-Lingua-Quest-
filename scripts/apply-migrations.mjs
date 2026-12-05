import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to apply Lingua Quest migrations.");
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");
const sql = postgres(databaseUrl, {
  max: 1,
  idle_timeout: 5,
  connect_timeout: 10,
  prepare: false,
});

try {
  for (const migration of [
    "001_core_schema.sql",
    "002_chat_tables.sql",
  ]) {
    const file = path.join(root, "migrations", migration);
    console.log(`Applying ${migration}...`);
    await sql.file(file);
  }
  console.log("Lingua Quest database migrations applied successfully.");
} finally {
  await sql.end({ timeout: 5 });
}
