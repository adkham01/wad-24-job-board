/** Creates the first administrator, since registration cannot. */
import { password, email, text } from "../api/validation.js";
import { loadConfig } from "../config.js";
import { initDatabase } from "../db/database.js";
import { createAccount } from "../services/accounts.js";

const db = initDatabase(loadConfig().dbPath);

try {
  const user = await createAccount(db, {
    email: email(process.env.ADMIN_EMAIL),
    name: text(process.env.ADMIN_NAME ?? "Administrator", "ADMIN_NAME", 100),
    password: password(process.env.ADMIN_PASSWORD),
    role: "admin",
  });
  console.info(`Created administrator ${user.email}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (8 to 128 characters).");
  process.exitCode = 1;
} finally {
  db.close();
}
