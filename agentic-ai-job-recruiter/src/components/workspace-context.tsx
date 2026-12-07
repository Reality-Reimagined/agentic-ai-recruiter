"use client";
import { createContext, useContext } from "react";
import type { Workspace, Page, Document } from "@/lib/types";
export interface WorkspaceContextValue {
  data: Workspace; page: Page; busy: string | null;
  navigate: (page: Page) => void;
  notify: (message: string, type?: "success" | "error" | "info") => void;
  refresh: () => Promise<void>;
  mutate: (body: Record<string, unknown>, message?: string) => Promise<boolean>;
  startRun: (kind: string, jobId?: string) => Promise<boolean>;
  openRun: () => void; openPreferences: () => void; openSearch: () => void;
  openJob: (id: string, tab?: "overview" | "match" | "application" | "interview") => void;
  openDocument: (document?: Document) => void;
  openConnection: (provider: "nvidia" | "browser") => void;
  openBrowser: (applicationId: string) => void;
}
export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
export function useWorkspace() { const ctx = useContext(WorkspaceContext); if (!ctx) throw new Error("Workspace context is missing"); return ctx; }
export async function api<T = { ok: boolean }>(path: string, body?: unknown, method?: string): Promise<T> {
  const response = await fetch(path, { method: method || (body ? "POST" : "GET"), ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}), cache: "no-store" });
  const result = await response.json(); if (!response.ok) throw new Error(result.error || "That didn’t work. Please try again."); return result;
}
export function downloadText(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
