"use client";
import { useEffect, useId, useRef } from "react";
import { ArrowRight, ArrowUpRight, Bookmark, BriefcaseBusiness, Check, ChevronRight, Compass, FileText, Globe2, MapPin, RefreshCw, ScanLine, Send, ShieldCheck, Sparkles, TriangleAlert, X, type LucideIcon } from "lucide-react";
import type { Activity, AgentName, Job } from "@/lib/types";
import { findContentIssues } from "@/lib/documents";

export const AGENTS: { id: Exclude<AgentName, "orchestrator">; name: string; icon: LucideIcon; color: string; description: string; task: string }[] = [
  { id: "discovery", name: "Discovery Agent", icon: Compass, color: "green", description: "Looks in all the right places, so you don’t have to.", task: "Finds your next opportunity" },
  { id: "matching", name: "Matching Agent", icon: ScanLine, color: "purple", description: "Connects your strengths to roles that really fit.", task: "Finds the fit, not just keywords" },
  { id: "application", name: "Application Agent", icon: FileText, color: "amber", description: "Helps your experience make a great first impression.", task: "Makes every application yours" },
  { id: "outreach", name: "Outreach Agent", icon: Send, color: "blue", description: "Keeps the conversation moving, and you a step ahead.", task: "Helps you keep the momentum" },
];
export function ScoutMark({ className = "" }: { className?: string }) {
  return <svg className={className} width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M15.95 3.2C9.4 3.2 6.4 7 6.4 12.05c0 4.3 3.2 7.1 7.45 7.1L15.95 3.2Z" fill="currentColor"/><path d="M28.8 15.95c0-6.55-3.8-9.55-8.85-9.55-4.3 0-7.1 3.2-7.1 7.45l15.95 2.1Z" fill="currentColor"/><path d="M16.05 28.8c6.55 0 9.55-3.8 9.55-8.85 0-4.3-3.2-7.1-7.45-7.1l-2.1 15.95Z" fill="currentColor"/><path d="M3.2 16.05c0 6.55 3.8 9.55 8.85 9.55 4.3 0 7.1-3.2 7.1-7.45L3.2 16.05Z" fill="currentColor"/><circle cx="16" cy="16" r="3.15" fill="var(--mark-center, white)"/></svg>;
}
export function NvidiaMark() { return <svg viewBox="0 0 24 18" width="23" height="17" fill="none" aria-hidden="true"><path d="M9 3.5C4 4 1 9 1 9s3 5 8 5c4.4 0 7-3 7-5s-2.5-4.1-6-4.1V8c1.8 0 3.1.4 3.1 1.4S11.9 12 9.6 12C7.1 12 5 9.2 5 9.2S6.6 7 9 6.7V3.5Zm2-2v2.1c5.9.1 8.4 5.5 8.4 5.5S16.6 15.9 10 16v1h13V1.5H11Z" fill="currentColor"/></svg>; }
export function CompanyLogo({ company, small = false }: { company: string; small?: boolean }) {
  const name = company.toLowerCase(); let content: React.ReactNode;
  if (name === "linear") content = <svg width="25" height="25" viewBox="0 0 28 28" aria-hidden="true"><defs><clipPath id={small ? "linear-small" : "linear-large"}><circle cx="14" cy="14" r="11"/></clipPath></defs><g clipPath={`url(#${small ? "linear-small" : "linear-large"})`} fill="none" stroke="white" strokeWidth="2.3"><path d="m0 9 19 19M1 3l26 26M7 0l24 24M14-1l17 17M-2 16l15 15"/></g></svg>;
  else if (name === "notion") content = <span className="notion-letter">N</span>;
  else if (name === "figma") content = <svg width="22" height="29" viewBox="0 0 24 36" aria-hidden="true"><path fill="#f24e1e" d="M6 0h6v12H6A6 6 0 0 1 6 0"/><path fill="#ff7262" d="M12 0h6a6 6 0 0 1 0 12h-6"/><path fill="#a259ff" d="M6 12h6v12H6a6 6 0 0 1 0-12"/><circle cx="18" cy="18" r="6" fill="#1abcfe"/><path fill="#0acf83" d="M6 24h6v6a6 6 0 1 1-6-6"/></svg>;
  else if (name === "vercel") content = <svg width="26" height="23" viewBox="0 0 26 23" aria-hidden="true"><path d="M13 2 25 23H1Z" fill="white"/></svg>;
  else if (name === "spotify") content = <svg width="29" height="29" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="14" fill="#1ed760"/><path d="M7 11q9-3 17 2M8 16q7-3 14 1M9 21q6-2 11 0" fill="none" stroke="#14241b" strokeWidth="2.4" strokeLinecap="round"/></svg>;
  else if (name === "stripe") content = <span className="stripe-letter">S</span>;
  else if (name === "airbnb") content = <svg width="28" height="30" viewBox="0 0 28 30" aria-hidden="true"><path d="M14 3C11 3 3 21 3 24c0 7 10 1 15-5 5-7-13-7-8 0 5 6 15 12 15 5 0-3-8-21-11-21Z" fill="none" stroke="white" strokeWidth="1.8"/></svg>;
  else if (name === "ramp") content = <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><path d="M3 20h10c6 0 10-4 11-13M17 7h7v7" fill="none" stroke="#172b1e" strokeWidth="3"/></svg>;
  else content = company.slice(0, 2).toUpperCase();
  return <div className={`company-logo logo-${["linear", "notion", "figma", "stripe", "vercel", "spotify", "airbnb", "ramp"].includes(name) ? name : "generic"} ${small ? "small" : ""}`}>{content}</div>;
}
export function MatchBadge({ score }: { score: number }) { return <span className={`match-badge ${score < 80 ? "moderate" : ""}`}><Sparkles size={11}/>{score}% match</span>; }
export function JobRow({ job, onOpen, onSave, compact = false }: { job: Job; onOpen: () => void; onSave: () => void; compact?: boolean }) {
  return <div className={`job-row ${compact ? "compact" : ""}`} role="button" tabIndex={0} onClick={onOpen} onKeyDown={e => { if (e.key === "Enter" && e.target === e.currentTarget) onOpen(); }}>
    <CompanyLogo company={job.company}/><div className="job-row-main"><h3>{job.title}</h3><div className="job-company-line"><span>{job.company}</span><span className="middot">·</span><MapPin size={12}/><span>{job.location}</span></div><div className="job-tags"><span>{job.salary}</span><i/><span><Globe2 size={11}/>{job.workplace}</span><i/><span>{job.employment}</span></div></div>
    <div className="job-row-end"><div><MatchBadge score={job.score}/><button className={`icon-btn bookmark-btn ${job.saved ? "is-saved" : ""}`} aria-label={job.saved ? `Unsave ${job.title} at ${job.company}` : `Save ${job.title} at ${job.company}`} aria-pressed={job.saved} onClick={e => { e.stopPropagation(); onSave(); }}><Bookmark size={17} fill={job.saved ? "currentColor" : "none"}/></button></div><span className="job-age">{job.demo ? "Example opportunity" : job.source}</span></div>
  </div>;
}
export function AgentIcon({ agent, size = 17 }: { agent: string; size?: number }) {
  const item = AGENTS.find(a => a.id === agent); const Icon = item?.icon || Sparkles;
  return <span className={`agent-icon ${item?.color || "green"}`}><Icon size={size} strokeWidth={1.7}/></span>;
}
export function timeAgo(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "Just now"; if (minutes < 60) return `${minutes}m ago`; if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`; return `${Math.floor(minutes / 1440)}d ago`;
}
export function ActivityFeed({ items, expanded = false }: { items: Activity[]; expanded?: boolean }) {
  if (!items.length) return <EmptyState icon={Sparkles} title="A fresh start" description="Run a job search and your agents’ work will appear here."/>;
  return <div className={`activity-feed ${expanded ? "expanded" : ""}`}>{items.map(a => <div className="activity-item" key={a.id}><AgentIcon agent={a.agent}/><div className="activity-text"><div className="activity-title">{a.title}{a.status === "success" && <Check size={12}/>}</div><p>{a.detail}</p><span className="activity-time">{a.demo ? "Example activity" : timeAgo(a.createdAt)}<span>·</span>{a.agent === "orchestrator" ? "Scout" : `${a.agent.charAt(0).toUpperCase()}${a.agent.slice(1)} Agent`}</span></div>{expanded && <span className={`status-badge ${a.status}`}>{a.demo ? "Example" : a.status}</span>}</div>)}</div>;
}
export function EmptyState({ icon: Icon = BriefcaseBusiness, title, description, children }: { icon?: LucideIcon; title: string; description: string; children?: React.ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={27} strokeWidth={1.5}/></span><h3>{title}</h3><p>{description}</p>{children}</div>;
}
export function Modal({ title, subtitle, children, onClose, wide = false, drawer = false, className = "" }: { title: string; subtitle?: string; children: React.ReactNode; onClose: () => void; wide?: boolean; drawer?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null); const id = useId();
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const old = document.body.style.overflow; document.body.style.overflow = "hidden";
    const timeout = setTimeout(() => {
      const firstField = ref.current?.querySelector<HTMLElement>("input:not([type='checkbox']), textarea, select");
      const fallback = ref.current?.querySelector<HTMLElement>("button, [tabindex='0']");
      (firstField || fallback)?.focus();
    }, 50);
    const handle = (event: KeyboardEvent) => {
      const dialogs = document.querySelectorAll("[data-scout-dialog]"); if (dialogs[dialogs.length - 1] !== ref.current) return;
      if (event.key === "Escape") closeRef.current();
      if (event.key === "Tab") {
        const elements = ref.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex='0']");
        if (!elements?.length) return; const first = elements[0]; const last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", handle);
    return () => { clearTimeout(timeout); document.removeEventListener("keydown", handle); document.body.style.overflow = old; previous?.focus(); };
  }, []);
  return <div className={`dialog-backdrop ${drawer ? "drawer-backdrop" : ""}`} onMouseDown={e => { if (e.target === e.currentTarget) closeRef.current(); }}><div ref={ref} data-scout-dialog role="dialog" aria-modal="true" aria-labelledby={id} className={`dialog ${wide ? "dialog-wide" : ""} ${drawer ? "drawer" : ""} ${className}`}><div className="dialog-header"><div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-btn" aria-label="Close dialog" onClick={onClose}><X size={21}/></button></div>{children}</div></div>;
}
export function HeroArtwork() {
  return <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/><span className="orbit-dot dot-one"/><span className="orbit-dot dot-two"/><span className="orbit-dot dot-three"/><div className="hero-center"><ScoutMark/></div><div className="floating-agent float-discovery"><Compass size={22}/></div><div className="floating-agent float-matching"><ScanLine size={21}/></div><div className="floating-agent float-application"><FileText size={20}/></div><div className="floating-agent float-outreach"><Send size={20}/></div><Sparkles className="hero-sparkle" size={18}/><span className="hero-art-caption"><ShieldCheck size={12}/>Always on your side.</span></div>;
}
export function ArrowLink({ children, onClick }: { children: React.ReactNode; onClick: () => void }) { return <button className="text-link" onClick={onClick}>{children}<ChevronRight size={15}/></button>; }
export function PageHeading({ eyebrow, title, description, children }: { eyebrow?: string; title: React.ReactNode; description: string; children?: React.ReactNode }) { return <div className="page-heading"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1><p>{description}</p></div><div className="page-heading-actions">{children}</div></div>; }
export function ExternalIcon() { return <ArrowUpRight size={15}/>; }
/** Persistent banner naming the exact lines that still hold sample or placeholder content. */
export function SourceDataBanner({ resume, onFix }: { resume: string; onFix: () => void }) {
  const issues = findContentIssues(resume);
  if (!issues.length) return null;
  const shown = issues.slice(0, 4);
  return <div className="source-data-banner" role="alert"><span className="source-banner-icon"><TriangleAlert size={18}/></span><div><strong>{issues[0].kind === "example" ? "Your master resume still contains Scout’s example content" : "Your master resume still contains placeholder details"}</strong><p>Scout will not send this to an employer until these lines are replaced with your real information.</p><ul className="source-issue-list">{shown.map(issue => <li key={`${issue.kind}-${issue.line}`}><span className="source-issue-line">Line {issue.line}</span><code>{issue.text}</code></li>)}</ul>{issues.length > shown.length && <p className="source-issue-more">+{issues.length - shown.length} more line{issues.length - shown.length === 1 ? "" : "s"} to review</p>}</div><button className="btn btn-secondary btn-small" onClick={onFix}>Fix in My profile<ArrowRight size={14}/></button></div>;
}
