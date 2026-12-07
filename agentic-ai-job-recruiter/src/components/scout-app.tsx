"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Bell, BookOpen, BriefcaseBusiness, Check, CheckCheck, ChevronDown, ChevronRight, CircleHelp, CircleX, Command, Compass, FileText, LayoutDashboard, ListChecks, LoaderCircle, LockKeyhole, Menu, Search, Settings2, ShieldCheck, Sparkles, Square, UserRound, Workflow, X, type LucideIcon } from "lucide-react";
import type { Workspace, Page, Document } from "@/lib/types";
import { WorkspaceContext, api, type WorkspaceContextValue } from "./workspace-context";
import { ActivityFeed, EmptyState, Modal, NvidiaMark, ScoutMark } from "./ui";
import Dashboard from "./dashboard";
import ResourcesPage from "./resources-page";
import { ActivityPage, AgentsPage, ApplicationsPage, DocumentsPage, JobsPage, ProfilePage, SettingsPage } from "./workspace-pages";
import { BrowserDialog, ConnectionDialog, DocumentDialog, JobDrawer, PreferencesDialog, RunDialog, SearchDialog } from "./dialogs";

type DialogState = { type: "search" | "preferences" | "run" | "help" } | { type: "document"; document?: Document } | { type: "connection"; provider: "nvidia" | "browser" } | { type: "browser"; applicationId: string } | null;
const NAV: { page: Page; name: string; icon: LucideIcon }[] = [
  { page: "overview", name: "Overview", icon: LayoutDashboard }, { page: "jobs", name: "Discover jobs", icon: Search },
  { page: "applications", name: "Applications", icon: BriefcaseBusiness }, { page: "agents", name: "Agent workspace", icon: Workflow },
  { page: "documents", name: "Documents", icon: FileText }, { page: "profile", name: "My profile", icon: UserRound },
  { page: "resources", name: "Employment resources", icon: BookOpen },
  { page: "activity", name: "Activity log", icon: ListChecks }, { page: "settings", name: "Settings", icon: Settings2 },
];
export default function ScoutApp({ initialData, initialPage = "overview" }: { initialData: Workspace; initialPage?: Page }) {
  const [data, setData] = useState(initialData); const [page, setPage] = useState<Page>(initialPage); const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null); const [job, setJob] = useState<{ id: string; tab: "overview" | "match" | "application" | "interview" } | null>(null);
  const [mobile, setMobile] = useState(false); const [notifications, setNotifications] = useState(false); const [workspaceMenu, setWorkspaceMenu] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info"; stamp: number } | null>(null);
  const watchedRuns = useRef(new Set<string>()); const mounted = useRef(true);
  const notify = useCallback((message: string, type: "success" | "error" | "info" = "success") => setToast({ message, type, stamp: Date.now() }), []);
  const refresh = useCallback(async () => { const next = await api<Workspace>("/api/workspace"); if (mounted.current) setData(next); }, []);
  const navigate = useCallback((next: Page) => { setPage(next); setMobile(false); setNotifications(false); setWorkspaceMenu(false); window.history.pushState({}, "", next === "overview" ? "/" : `/?view=${next}`); window.scrollTo({ top: 0, behavior: "smooth" }); }, []);
  const closeDialog = useCallback(() => setDialog(null), []); const closeJob = useCallback(() => setJob(null), []);
  const mutate = useCallback(async (body: Record<string, unknown>, message?: string) => {
    setBusy(String(body.action));
    try { await api("/api/workspace", body, "PATCH"); await refresh(); if (message) notify(message); return true; }
    catch (error) { notify((error as Error).message, "error"); return false; }
    finally { setBusy(null); }
  }, [refresh, notify]);
  const startRun = useCallback(async (kind: string, jobId?: string) => {
    setBusy("run");
    try { const result = await api<{ id: string }>("/api/agents", { kind, jobId }); watchedRuns.current.add(result.id); await refresh(); notify(kind === "search" ? "Your team is on it. New possibilities are on the way." : "Your specialist is on it. You can keep exploring.", "info"); return true; }
    catch (error) { notify((error as Error).message, "error"); return false; }
    finally { setBusy(null); }
  }, [refresh, notify]);
  const activeRun = data.runs.find(r => r.status === "running");
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let busy = false;
    const sync = () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true; void refresh().catch(() => { /* Keep the last good snapshot on a temporary network failure. */ }).finally(() => { busy = false; });
    };
    const interval = window.setInterval(sync, activeRun ? 1800 : document.visibilityState === "hidden" ? 30000 : 5000);
    window.addEventListener("focus", sync); window.addEventListener("pageshow", sync); document.addEventListener("visibilitychange", sync);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", sync); window.removeEventListener("pageshow", sync); document.removeEventListener("visibilitychange", sync); };
  }, [refresh, activeRun?.id]);
  useEffect(() => { for (const run of data.runs) { if (watchedRuns.current.has(run.id) && run.status !== "running") { watchedRuns.current.delete(run.id); notify(run.summary, run.status === "failed" ? "error" : run.status === "cancelled" ? "info" : "success"); } } }, [data.runs, notify]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(null), 7500); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setDialog(d => d?.type === "search" ? null : { type: "search" }); } if (e.key === "Escape") { setMobile(false); setNotifications(false); setWorkspaceMenu(false); } };
    const pop = () => { const value = new URL(window.location.href).searchParams.get("view") as Page; setPage(NAV.some(n => n.page === value) ? value : "overview"); };
    document.addEventListener("keydown", key); window.addEventListener("popstate", pop); return () => { document.removeEventListener("keydown", key); window.removeEventListener("popstate", pop); };
  }, []);
  const context: WorkspaceContextValue = { data, page, busy, navigate, notify, refresh, mutate, startRun,
    openRun: () => activeRun ? navigate("agents") : setDialog({ type: "run" }), openPreferences: () => setDialog({ type: "preferences" }), openSearch: () => setDialog({ type: "search" }),
    openJob: (id, tab = "overview") => setJob({ id, tab }), openDocument: document => { setJob(null); setDialog({ type: "document", document }); },
    openConnection: provider => setDialog({ type: "connection", provider }), openBrowser: applicationId => setDialog({ type: "browser", applicationId }),
  };
  const activeName = NAV.find(n => n.page === page)?.name || "Overview";
  const reviewCount = data.applications.filter(a => a.status === "review").length;
  const due = data.applications.filter(a => a.followUpDate && a.followUpDate <= new Date().toISOString().slice(0, 10) && !["rejected", "offer"].includes(a.status));
  const initials = data.profile.name.split(" ").map(n => n[0]).slice(0, 2).join("");
  const demoOnly = data.jobs.length > 0 && data.jobs.every(j => j.demo);
  function navLink(item: typeof NAV[number]) {
    const count = item.page === "jobs" ? data.jobs.filter(j => !j.hidden).length : item.page === "applications" ? reviewCount : 0;
    return <a href={item.page === "overview" ? "/" : `/?view=${item.page}`} key={item.page} className={`nav-item ${page === item.page ? "active" : ""}`} aria-current={page === item.page ? "page" : undefined} title={item.name} onClick={e => { e.preventDefault(); navigate(item.page); }}><item.icon size={18} strokeWidth={1.65}/><span className="nav-label">{item.name}</span>{count > 0 && <span className={`nav-count ${item.page === "applications" ? "review-count" : ""}`}>{count}</span>}{item.page === "agents" && activeRun && <span className="nav-running pulse"/>}</a>;
  }
  return <WorkspaceContext.Provider value={context}><div className="app-shell">
    <iframe id="scout-document-download-frame" name="scout-document-download-frame" srcDoc="<!doctype html><html><body></body></html>" title="Document downloads" aria-hidden="true" tabIndex={-1} onLoad={() => { window.dispatchEvent(new Event("scout-download-frame-ready")); }} className="scout-document-download-frame"/>
    {mobile && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMobile(false)}/>}
    <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}><a className="brand" href="/" onClick={e => { e.preventDefault(); navigate("overview"); }} aria-label="Scout home"><ScoutMark/><span>scout<span className="brand-period">.</span></span><span className="brand-beta">BETA</span></a>
      <div className="workspace-switcher-wrap"><button className="workspace-switcher" onClick={() => setWorkspaceMenu(v => !v)} aria-expanded={workspaceMenu}><span className="workspace-icon"><BriefcaseBusiness size={15}/></span><span><strong>Personal workspace</strong><small>A little space for your next move</small></span><ChevronDown size={13}/></button>{workspaceMenu && <div className="workspace-menu"><div><Check size={14}/>Personal workspace</div><button onClick={() => navigate("settings")}><Settings2 size={14}/>Workspace settings<ArrowUpRight size={12}/></button><button onClick={() => { setWorkspaceMenu(false); setDialog({ type: "help" }); }}><BookOpen size={14}/>Getting started<ArrowUpRight size={12}/></button></div>}</div>
      <nav className="primary-navigation" aria-label="Main navigation"><span className="nav-group-label">YOUR NEXT CHAPTER</span>{NAV.slice(0, 6).map(navLink)}</nav><nav className="secondary-navigation" aria-label="Workspace navigation"><span className="nav-group-label">WORKSPACE</span>{NAV.slice(6).map(navLink)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-note"><Sparkles size={21} strokeWidth={1.4}/><span className="sidebar-note-orbit"/><h3>Big dreams. A little backup.</h3><p>Your next great opportunity<br/>deserves a team behind it.</p><button onClick={() => navigate("agents")}>Meet your agents<ArrowUpRight size={13}/></button></div><button className="sidebar-model" onClick={() => navigate("settings")} title="NVIDIA connection settings"><NvidiaMark/><span><strong>Nemotron 3.5 Super</strong><small>{data.connections.nvidia ? "Your AI recruiting engine" : "Connect your AI recruiting engine"}</small></span><i className={data.connections.nvidia ? "connected" : ""}/></button><button className="sidebar-user" onClick={() => navigate("profile")} title="Edit your profile"><span className="avatar">{initials}</span><span><strong>{data.profile.name}</strong><small>Your personal workspace</small></span><ChevronDown size={13}/></button></div>
    </aside>
    <div className="app-main"><header className="topbar"><div className="topbar-left"><button className="icon-btn mobile-menu-button" aria-label="Open navigation" onClick={() => setMobile(true)}><Menu size={21}/></button><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={12}/><strong>{activeName}</strong></div>{demoOnly && <button className="demo-badge" onClick={() => navigate("settings")} title="Example data is included. Clear it in Settings.">Demo workspace</button>}</div><div className="topbar-right"><button className="global-search" onClick={() => setDialog({ type: "search" })} aria-label="Search workspace"><Search size={15}/><span>Search anything…</span><kbd>⌘ K</kbd></button><span className="topbar-divider"/><button className="icon-btn help-button" aria-label="Help and getting started" onClick={() => setDialog({ type: "help" })}><CircleHelp size={18}/></button><div className="notification-wrap"><button className={`icon-btn notification-button ${notifications ? "selected" : ""}`} aria-label="Notifications" aria-expanded={notifications} onClick={() => setNotifications(v => !v)}><Bell size={18}/>{(reviewCount > 0 || due.length > 0) && <i/>}</button>{notifications && <><button className="popover-dismiss" aria-label="Close notifications" onClick={() => setNotifications(false)}/><div className="notification-popover"><div className="notification-popover-heading"><h3>Your next little steps</h3><button className="icon-btn" aria-label="Close notifications" onClick={() => setNotifications(false)}><X size={15}/></button></div>{reviewCount > 0 && <button className="notification-item" onClick={() => navigate("applications")}><span className="agent-icon amber"><FileText size={16}/></span><span><strong>{reviewCount} drafts ready for your review</strong><small>A little head start for your next move.{demoOnly ? " Example drafts." : ""}</small></span><ChevronRight size={14}/></button>}{due.map(a => <button className="notification-item" key={a.id} onClick={() => { setNotifications(false); setJob({ id: a.jobId, tab: "application" }); }}><span className="agent-icon blue"><Bell size={16}/></span><span><strong>Time for a thoughtful follow-up</strong><small>{data.jobs.find(j => j.id === a.jobId)?.company} · Reminder {a.followUpDate}</small></span><ChevronRight size={14}/></button>)}{!reviewCount && !due.length && <EmptyState icon={CheckCheck} title="All caught up." description="We’ll keep your next steps right here."/>}<button className="panel-footer-link" onClick={() => navigate("activity")}>See your team’s activity<ArrowRight size={14}/></button></div></>}</div><button className="topbar-avatar avatar" onClick={() => navigate("profile")} aria-label="Open my profile">{initials}</button></div></header>
      <main className="main-content" id="main-content">{activeRun && <div className="active-run-banner"><span><LoaderCircle className="spin" size={18}/></span><div><strong>Your team is moving things forward.</strong><p>{activeRun.summary}</p></div><button className="text-link" onClick={() => navigate("agents")}>View run<ArrowRight size={14}/></button><button className="icon-btn" aria-label="Stop active run" onClick={() => void mutate({ action: "cancelRun", id: activeRun.id }, "Your run has been stopped")}><Square size={13}/></button></div>}<div className="page-content" key={page}>{page === "overview" ? <Dashboard/> : page === "jobs" ? <JobsPage/> : page === "applications" ? <ApplicationsPage/> : page === "agents" ? <AgentsPage/> : page === "documents" ? <DocumentsPage/> : page === "profile" ? <ProfilePage/> : page === "activity" ? <ActivityPage/> : page === "resources" ? <ResourcesPage/> : <SettingsPage/>}</div></main>
    </div>
    {job && <JobDrawer key={`${job.id}-${job.tab}`} id={job.id} initialTab={job.tab} onClose={closeJob}/>}
    {dialog?.type === "search" && <SearchDialog onClose={closeDialog}/>}{dialog?.type === "preferences" && <PreferencesDialog onClose={closeDialog}/>}{dialog?.type === "run" && <RunDialog onClose={closeDialog}/>}{dialog?.type === "document" && <DocumentDialog document={dialog.document} onClose={closeDialog}/>}{dialog?.type === "connection" && <ConnectionDialog provider={dialog.provider} onClose={closeDialog}/>}{dialog?.type === "browser" && <BrowserDialog applicationId={dialog.applicationId} onClose={closeDialog}/>}
    {dialog?.type === "help" && <Modal title="A little help with your next chapter." subtitle="Scout brings a thoughtful recruiting team to your job search." onClose={closeDialog}><div className="dialog-body help-body"><div className="help-step"><span>01</span><div><h3>Start with your story</h3><p>Add your real profile, target roles, and resume. The starting workspace contains clearly labeled examples.</p><button className="text-link" onClick={() => { closeDialog(); navigate("profile"); }}>Make your profile yours<ArrowRight size={13}/></button></div></div><div className="help-step"><span>02</span><div><h3>Give your team a little intelligence</h3><p>Connect NVIDIA for Nemotron reasoning and tailored writing. Public job feeds work without a key.</p><button className="text-link" onClick={() => setDialog({ type: "connection", provider: "nvidia" })}>Connect NVIDIA<ArrowRight size={13}/></button></div></div><div className="help-step"><span>03</span><div><h3>Discover, then decide</h3><p>Choose public company boards and run a search. Save roles, review fit explanations, and prepare a draft.</p><button className="text-link" onClick={() => setDialog({ type: "run" })}>Start a job search<ArrowRight size={13}/></button></div></div><div className="help-step"><span>04</span><div><h3>Make the next move yours</h3><p>Review every application. Optionally prepare known fields with Browser Use, then complete submission yourself. Track interviews and set follow-up reminders in your pipeline.</p></div></div><div className="info-box"><LockKeyhole size={17}/><p>Scout is a single-user workspace. Keep this deployment private and add access control before putting personal information on a publicly shared instance.</p></div></div></Modal>}
    {toast && <div className={`toast ${toast.type}`} role="status" aria-live="polite"><span>{toast.type === "error" ? <CircleX size={19}/> : toast.type === "info" ? <Sparkles size={19}/> : <CircleCheckIcon/>}</span><p>{toast.message}</p><button className="icon-btn" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15}/></button></div>}
  </div></WorkspaceContext.Provider>;
}
function CircleCheckIcon() { return <span className="toast-check"><Check size={13}/></span>; }
