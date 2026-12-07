import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { applications, documents, jobs, workspace } from "@/db/schema";
import { ensureWorkspace } from "@/lib/store";
import { apiError, checkOrigin } from "@/lib/api";
import { documentFilename, stripDocument } from "@/lib/documents";
import { renderDocx, renderPdf } from "@/lib/export-document";
export const runtime = "nodejs";
export const maxDuration = 45;
const input = z.object({
  applicationId: z.string().max(250).optional(), documentId: z.string().max(300).optional(),
  kind: z.enum(["resume", "cover_letter", "outreach", "interview", "notes"]).default("resume"),
  format: z.enum(["pdf", "docx", "txt"]).default("pdf"), paper: z.enum(["LETTER", "A4"]).default("LETTER"),
  content: z.string().min(1).max(50000).optional(),
});
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    if (Number(request.headers.get("content-length") || 0) > 300000) throw new Error("The document is too large.");
    const text = await request.text(); if (text.length > 300000) throw new Error("The document is too large.");
    const contentType = request.headers.get("content-type") || "";
    let payload: unknown;
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const params = new URLSearchParams(text); const jsonPayload = params.get("payload");
      if (!jsonPayload || jsonPayload.length > 200000) throw new Error("The document download request is incomplete or too large.");
      payload = JSON.parse(jsonPayload);
    } else payload = JSON.parse(text);
    const data = input.parse(payload); await ensureWorkspace();
    const [config] = await db.select().from(workspace).where(eq(workspace.id, 1));
    let company = ""; let role = ""; let storedContent = ""; let kind = data.kind;
    let applicationId = data.applicationId;
    if (data.documentId?.startsWith("application-resume:")) { applicationId = data.documentId.slice("application-resume:".length); kind = "resume"; }
    else if (data.documentId?.startsWith("application:")) { applicationId = data.documentId.slice("application:".length); kind = "cover_letter"; }
    if (applicationId) {
      if (!["resume", "cover_letter"].includes(kind)) throw new Error("Use the saved interview document to export interview prep.");
      const [app] = await db.select().from(applications).where(eq(applications.id, applicationId)); if (!app) throw new Error("Application not found.");
      const [job] = await db.select().from(jobs).where(eq(jobs.id, app.jobId)); if (!job) throw new Error("Job not found.");
      company = job.company; role = job.title; storedContent = kind === "resume" ? app.tailoredResume : app.coverLetter;
    } else if (data.documentId) {
      const [doc] = await db.select().from(documents).where(eq(documents.id, data.documentId)); if (!doc) throw new Error("Document not found.");
      kind = input.shape.kind.parse(doc.kind);
      company = doc.context?.jobBrief.company || ""; role = doc.context?.jobBrief.title || doc.name; storedContent = doc.content;
    } else if (!data.content) throw new Error("Choose a document to export.");
    const content = stripDocument(data.content ?? storedContent);
    if (!content.trim()) throw new Error("This document is empty. Prepare it before exporting.");
    const filename = documentFilename(config.profile.name, company, role, kind, data.format);
    const options = { name: config.profile.name, title: [config.profile.name, company, role, kind === "resume" ? "Resume" : kind === "cover_letter" ? "Cover letter" : kind === "interview" ? "Interview prep" : kind === "outreach" ? "Follow-up" : "Notes"].filter(Boolean).join(" — "), kind, content, paper: data.paper };
    const bytes = data.format === "pdf" ? await renderPdf(options) : data.format === "docx" ? await renderDocx(options) : Buffer.from(content, "utf8");
    const mime = data.format === "pdf" ? "application/pdf" : data.format === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain; charset=utf-8";
    return new NextResponse(new Uint8Array(bytes), { headers: { "Content-Type": mime, "Content-Disposition": `attachment; filename="${filename}"`, "Content-Length": String(bytes.length), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return apiError(error); }
}
