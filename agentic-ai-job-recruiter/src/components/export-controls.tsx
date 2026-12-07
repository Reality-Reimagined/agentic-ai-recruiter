"use client";
import { useEffect, useState } from "react";
import { Download, FileText, LoaderCircle } from "lucide-react";
import { useWorkspace } from "./workspace-context";
export interface ExportRequest { applicationId?: string; documentId?: string; kind: string; content?: string; format?: "pdf" | "docx" | "txt"; paper?: "LETTER" | "A4" }
export function exportDocument(body: ExportRequest) {
  // Submit a native form synchronously in the click gesture. Browsers treat the
  // server's Content-Disposition attachment as a real download, unlike a fetch
  // followed by a delayed synthetic anchor click (blocked by some browsers).
  const frame = document.getElementById("scout-document-download-frame") as HTMLIFrameElement | null;
  if (!frame) throw new Error("The secure download frame is not available. Reload the page and retry.");
  const frameBody = frame.contentDocument?.body;
  if (!frameBody) throw new Error("The secure download frame is still loading. Wait a moment and try again.");
  const form = document.createElement("form");
  form.method = "POST"; form.action = "/api/documents/export"; form.target = frame.name;
  form.enctype = "application/x-www-form-urlencoded";
  const input = document.createElement("input"); input.type = "hidden"; input.name = "payload";
  input.value = JSON.stringify({ ...body, format: body.format || "pdf" }); form.appendChild(input);
  frameBody.appendChild(form); form.submit(); window.setTimeout(() => form.remove(), 30000);
  const stem = [body.documentId ? "Document" : "Application", body.kind === "resume" ? "Resume" : body.kind === "cover_letter" ? "Cover Letter" : body.kind === "interview" ? "Interview Prep" : "Document"].join(" ");
  return `${stem}.${body.format || "pdf"}`;
}
export function ExportControls({ applicationId, documentId, kind, content, compact = false }: ExportRequest & { compact?: boolean }) {
  const { notify } = useWorkspace(); const [busy, setBusy] = useState<string | null>(null); const [frameReady, setFrameReady] = useState(false); const [paper, setPaper] = useState<"LETTER" | "A4">("LETTER");
  useEffect(() => {
    const frame = document.getElementById("scout-document-download-frame") as HTMLIFrameElement | null;
    const check = () => setFrameReady(!!frame?.contentDocument?.body);
    check(); const interval = window.setInterval(check, 150);
    frame?.addEventListener("load", check); window.addEventListener("scout-download-frame-ready", check);
    return () => { window.clearInterval(interval); frame?.removeEventListener("load", check); window.removeEventListener("scout-download-frame-ready", check); };
  }, []);
  function download(format: "pdf" | "docx" | "txt") {
    if (busy || (content !== undefined && !content.trim())) return;
    setBusy(format);
    try {
      const file = exportDocument({ applicationId, documentId, kind, content, format, paper });
      notify(`Your ${file} download should start now. If it does not appear, check your browser’s download permissions or download list.`);
      window.setTimeout(() => setBusy(null), 1200);
    } catch (error) { notify((error as Error).message, "error"); setBusy(null); }
  }
  return <div className={`document-export ${compact ? "compact" : ""}`}>
    {!compact && <div className="export-description"><FileText size={18}/><div><strong>Ready for a human. Readable by software.</strong><p>Single column · embedded PDF fonts · selectable text · no tables or graphics</p></div></div>}
    <div className="export-action-row"><button type="button" className="btn btn-primary" disabled={!!busy || !frameReady || (content !== undefined && !content.trim())} onClick={() => download("pdf")}>{busy === "pdf" ? <LoaderCircle className="spin" size={14}/> : <Download size={14}/>}Download PDF</button><button type="button" className="btn btn-secondary" disabled={!!busy || (content !== undefined && !content.trim())} onClick={() => download("docx")}>{busy === "docx" ? <LoaderCircle className="spin" size={13}/> : <FileText size={13}/>}Word (.docx)</button><button type="button" className="text-link export-text-button" disabled={!!busy || (content !== undefined && !content.trim())} onClick={() => download("txt")}>Plain text</button><select aria-label="Document paper size" value={paper} onChange={e => setPaper(e.target.value as "LETTER" | "A4")}><option value="LETTER">US / Canada Letter</option><option value="A4">International A4</option></select></div>
    {!compact && <p className="export-format-note">{kind === "interview" ? "Save your role-specific practice guide as a readable PDF or Word document. Practice questions are based on the posting, not predictions of the actual interview." : "Use the employer’s requested file type. A text-based PDF preserves layout; Word is available when required. No format guarantees ATS or AI-screening success."}</p>}
  </div>;
}
