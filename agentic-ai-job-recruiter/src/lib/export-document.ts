import PDFDocument from "pdfkit";
import { Document, Packer, Paragraph, TextRun } from "docx";
import path from "node:path";
import { SECTION_NAMES, stripDocument } from "./documents";

interface ExportOptions { name: string; title: string; kind: string; content: string; paper: "LETTER" | "A4" }
function cleanContent(content: string) {
  return stripDocument(content).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\t/g, " ").replace(/^\s*[*•●▪]\s+/gm, "- ").trim();
}
function paragraphs(content: string, kind: string) {
  return cleanContent(content).split("\n").map((text, index) => ({ text: text.trim(), name: index === 0 && (kind === "resume" || kind === "interview"), heading: kind === "resume" && SECTION_NAMES.test(text.trim()) || kind === "interview" && /^(ROLE PRIORITIES FROM THE POSTING|JOB-SPECIFIC PRACTICE QUESTIONS|QUESTIONS TO ASK .+|YOUR PRACTICE PLAN|\d+\. (?:EXPERIENCE & EVIDENCE|ROLE-SPECIFIC SCENARIO|APPROACH & TRADE-OFFS))$/.test(text.trim()), role: kind === "resume" && !/^[-•]/.test(text) && text.length < 170 && /(?:19|20)\d{2}.*(?:[-–—]|present)|(?:[-–—]).*(?:19|20)\d{2}/i.test(text) }));
}
export async function renderPdf(options: ExportOptions): Promise<Buffer> {
  const regular = path.join(process.cwd(), "public/fonts/dm-sans-400.ttf");
  const bold = path.join(process.cwd(), "public/fonts/dm-sans-700.ttf");
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: options.paper, margins: { top: 50, bottom: 50, left: 52, right: 52 }, font: regular, bufferPages: true, compress: true,
      info: { Title: options.title, Author: options.name, Subject: options.kind === "resume" ? "Professional resume" : "Application document", Creator: "Scout document export" } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk)); doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.registerFont("Body", regular); doc.registerFont("Strong", bold);
    const lines = paragraphs(options.content, options.kind);
    const width = doc.page.width - 104;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.text) { doc.y += 5; continue; }
      const size = line.name ? 20 : line.heading ? 11.2 : 10.7;
      const font = line.name || line.heading || line.role ? "Strong" : "Body";
      doc.font(font).fontSize(size).fillColor("#17221b");
      const topSpace = line.heading ? 8 : 0;
      const height = doc.heightOfString(line.text, { width, lineGap: 2.3 });
      const following = line.heading || line.role ? 32 : 0;
      if (doc.y + topSpace + height + following > doc.page.height - 50 && height < doc.page.height - 120) doc.addPage();
      doc.y += topSpace;
      doc.text(line.text, 52, doc.y, { width, lineGap: 2.3, paragraphGap: 0, align: "left" });
      doc.y += line.name ? 6 : line.heading ? 5 : line.role ? 4 : 3;
    }
    if (doc.bufferedPageRange().count > 14) { doc.end(); reject(new Error("This document is too long to export. Shorten it to a focused application document.")); return; }
    doc.end();
  });
}
export async function renderDocx(options: ExportOptions): Promise<Buffer> {
  const blocks = paragraphs(options.content, options.kind);
  const doc = new Document({ creator: options.name, title: options.title, description: "Single-column application document", styles: { default: { document: { run: { font: "Arial", size: 22, color: "17221B" }, paragraph: { spacing: { after: 90, line: 270 } } } } },
    sections: [{ properties: { page: { size: options.paper === "A4" ? { width: 11906, height: 16838 } : { width: 12240, height: 15840 }, margin: { top: 1000, bottom: 1000, left: 1040, right: 1040 } } }, children: blocks.map(block => new Paragraph({
      children: [new TextRun({ text: block.text, bold: block.name || block.heading || block.role, size: block.name ? 40 : block.heading ? 23 : 22, font: "Arial" })],
      keepNext: block.heading || block.role, widowControl: true,
      spacing: { before: block.heading ? 160 : 0, after: !block.text ? 30 : block.name ? 130 : block.heading ? 110 : 70, line: 270 },
    })) }],
  });
  return Packer.toBuffer(doc);
}
