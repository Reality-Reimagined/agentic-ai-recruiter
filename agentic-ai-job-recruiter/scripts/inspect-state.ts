import "dotenv/config";
import { db, pool } from "@/db";
import { workspace, applications } from "@/db/schema";
import { eq } from "drizzle-orm";
const [w] = await db.select().from(workspace).where(eq(workspace.id, 1));
const r = w.profile.resume || "";
const markers = {
  startsExampleResume: /^\s*EXAMPLE RESUME\b/im.test(r),
  hasExampleStudio: /Example Studio/i.test(r),
  hasReplacePhrase: /replace with your own experience/i.test(r),
  hasSampleName: /Alex Morgan/.test(r),
  placeholderEmail: /example@gmail\.com|@example\.(com|org|test)/i.test(r),
  placeholderUrl: /https:\/\/www\.example\.com/.test(r),
  chars: r.length,
  profileEmail: w.profile.email,
  profileName: w.profile.name,
};
console.log("MASTER_RESUME_MARKERS " + JSON.stringify(markers));
const apps = await db.select().from(applications);
console.log("BROWSER_TASKS " + JSON.stringify(apps.filter(a => a.browserTaskId).map(a => ({
  id: a.id, status: a.status, task: a.browserTaskId ? String(a.browserTaskId).slice(0, 8) : null,
  browserStatus: a.browserStatus, hasTailoring: !!a.tailoring,
  sourceIsExample: a.tailoring ? /EXAMPLE RESUME|Example Studio/i.test(a.tailoring.sourceResume || "") : null,
}))));
await pool.end();
