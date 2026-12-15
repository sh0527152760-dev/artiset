// Usage: npm run hash-password -- "your-password"
// Prints a bcrypt hash for ADMIN_PASSWORD_HASH. In .env files escape each $ as \$.
import bcrypt from "bcryptjs";
const pw = process.argv[2];
if (!pw || pw.length < 10) {
  console.error("Usage: npm run hash-password -- \"password of at least 10 characters\"");
  process.exit(1);
}
const hash = await bcrypt.hash(pw, 12);
console.log(hash);
console.log("\nFor .env files:\nADMIN_PASSWORD_HASH=" + hash.replaceAll("$", "\\$"));
