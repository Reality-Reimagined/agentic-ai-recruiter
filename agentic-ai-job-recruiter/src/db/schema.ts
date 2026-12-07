import { pgTable, text, integer, boolean, jsonb, timestamp } from "drizzle-orm/pg-core";
import type { Profile, Preferences, TailoringReport, DocumentContext, BrowserTrace } from "@/lib/types";
export const workspace = pgTable("scout_workspace", {
  id: integer("id").primaryKey(), profile: jsonb("profile").$type<Profile>().notNull(),
  preferences: jsonb("preferences").$type<Preferences>().notNull(), createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const jobs = pgTable("scout_jobs", {
  id: text("id").primaryKey(), title: text("title").notNull(), company: text("company").notNull(),
  location: text("location").notNull(), workplace: text("workplace").notNull(),
  employment: text("employment").notNull().default("Full-time"), salary: text("salary").notNull(),
  tags: jsonb("tags").$type<string[]>().notNull().default([]), score: integer("score").notNull().default(0),
  reason: text("reason").notNull().default(""), source: text("source").notNull(), url: text("url").notNull(),
  description: text("description").notNull(), saved: boolean("saved").notNull().default(false),
  hidden: boolean("hidden").notNull().default(false), demo: boolean("demo").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const applications = pgTable("scout_applications", {
  id: text("id").primaryKey(), jobId: text("job_id").notNull().unique().references(() => jobs.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("draft"), coverLetter: text("cover_letter").notNull().default(""),
  tailoredResume: text("tailored_resume").notNull().default(""), tailoring: jsonb("tailoring").$type<TailoringReport>(),
  notes: text("notes").notNull().default(""), followUpDate: text("follow_up_date").notNull().default(""),
  browserTaskId: text("browser_task_id"), browserStatus: text("browser_status"),
  browserSessionId: text("browser_session_id"), browserLiveUrl: text("browser_live_url"),
  browserSubmit: boolean("browser_submit").notNull().default(false), browserTrace: jsonb("browser_trace").$type<BrowserTrace>(),
  createdAt: timestamp("created_at").defaultNow().notNull(), updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
export const activities = pgTable("scout_activities", {
  id: text("id").primaryKey(), agent: text("agent").notNull(), title: text("title").notNull(),
  detail: text("detail").notNull().default(""), status: text("status").notNull().default("info"),
  demo: boolean("demo").notNull().default(false), runId: text("run_id"), createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const runs = pgTable("scout_runs", {
  id: text("id").primaryKey(), kind: text("kind").notNull(), status: text("status").notNull().default("running"),
  summary: text("summary").notNull().default("Starting your recruiting team…"), mode: text("mode").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(), updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
export const documents = pgTable("scout_documents", {
  id: text("id").primaryKey(), name: text("name").notNull(), kind: text("kind").notNull(),
  jobId: text("job_id").references(() => jobs.id, { onDelete: "set null" }), context: jsonb("context").$type<DocumentContext>(),
  content: text("content").notNull(), demo: boolean("demo").notNull().default(false), createdAt: timestamp("created_at").defaultNow().notNull(),
});
