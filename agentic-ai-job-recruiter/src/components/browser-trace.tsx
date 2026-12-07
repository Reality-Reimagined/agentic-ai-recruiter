"use client";
import { useState } from "react";
import { AlertTriangle, Check, ChevronDown, Clock, Cpu, DollarSign, ExternalLink, Globe, LoaderCircle, MonitorPlay, ShieldCheck, Sparkles, X } from "lucide-react";
import type { Application } from "@/lib/types";
import { useWorkspace, api, downloadText } from "./workspace-context";
import { EmptyState } from "./ui";

const RUNNING = ["created", "started", "running"];
function actionLabel(actions: string[]) {
  if (!actions.length) return "Working…";
  return actions.map(a => { try { const parsed = JSON.parse(a); return parsed?.action ? String(parsed.action).replace(/_/g, " ") : String(a).slice(0, 60); } catch { return String(a).slice(0, 60); } }).join(", ");
}
export function BrowserTracePanel({ application, jobUrl }: { application: Application; jobUrl: string }) {
  const { notify, refresh } = useWorkspace();
  const [expanded, setExpanded] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [live, setLive] = useState(false);
  const trace = application.browserTrace;
  const running = !!application.browserTaskId && RUNNING.includes(application.browserStatus || "");
  async function check() {
    setChecking(true);
    try { await api(`/api/browser?applicationId=${encodeURIComponent(application.id)}`); await refresh(); }
    catch (error) { notify((error as Error).message, "error"); }
    finally { setChecking(false); }
  }
  if (!trace) {
    return <div className="browser-trace-empty"><EmptyState icon={MonitorPlay} title="Watch it work, step by step." description="Once you prepare an application in the cloud browser, you’ll see a live view plus every step, screenshot, and the final report here."><button className="btn btn-secondary" disabled={running} onClick={check}>{running ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}{running ? "Browser is running…" : "Refresh task status"}</button></EmptyState></div>;
  }
  const submitted = trace.submitMode;
  return <div className="browser-trace">
    <div className="trace-header"><div className="trace-title"><span className={`trace-status ${trace.status}`}>{running ? <LoaderCircle className="spin" size={16}/> : trace.isSuccess ? <Check size={16}/> : <AlertTriangle size={16}/>}</span><div><strong>{submitted ? "Application submission" : "Browser preparation"}</strong><span>{trace.status}{trace.isSuccess === true ? " · reported success" : trace.isSuccess === false ? " · not confirmed" : ""}</span></div></div>
      <div className="trace-metrics">{trace.cost && <span><DollarSign size={13}/>{trace.cost} cost</span>}{trace.steps.length > 0 && <span><Cpu size={13}/>{trace.steps.length} steps</span>}{trace.startedAt && <span><Clock size={13}/>{Math.max(1, Math.round((new Date(trace.finishedAt || Date.now()).getTime() - new Date(trace.startedAt).getTime()) / 1000))}s</span>}<button className="text-link" disabled={checking || running} onClick={() => void check()}>{checking ? <LoaderCircle className="spin" size={12}/> : null}Refresh</button></div></div>
    {trace.liveUrl && running && <div className="live-view"><div className="live-view-bar"><span className="live-dot"/><strong>Live view</strong><span>Watch the browser work in real time</span><button className="text-link" onClick={() => setLive(!live)}>{live ? "Hide" : "Open"}<ChevronDown size={12} className={live ? "rotate" : ""}/></button></div>{live && <iframe title="Live browser session" src={trace.liveUrl} allow="fullscreen" className="live-frame"/>}<p className="live-note">The live link is provided by Browser Use and stays available while the session runs. Sessions are billed separately.</p></div>}
    <div className="trace-steps"><h4>What the browser did</h4>{!trace.steps.length ? <p className="trace-empty-note">Steps appear once the task reports progress. Use Refresh to check again.</p> : <ol>{trace.steps.map(step => <li key={step.number} className={expanded === step.number ? "expanded" : ""}><button className="trace-step-summary" onClick={() => setExpanded(expanded === step.number ? null : step.number)}><span className="trace-step-number">{step.number}</span><span className="trace-step-text"><strong>{step.nextGoal || actionLabel(step.actions)}</strong><small>{actionLabel(step.actions)}{step.url ? ` · ${new URL(step.url).hostname}` : ""}</small></span><ChevronDown size={15}/></button>{expanded === step.number && <div className="trace-step-detail">{step.screenshotUrl && <img src={step.screenshotUrl} alt={`Screenshot of browser step ${step.number}`} loading="lazy"/>}<dl>{step.evaluationPreviousGoal && <><dt>Previous step</dt><dd>{step.evaluationPreviousGoal}</dd></>}{step.memory && <><dt>Agent memory</dt><dd>{step.memory}</dd></>}{step.url && <><dt>Page</dt><dd><a href={step.url} target="_blank" rel="noreferrer">{step.url}<ExternalLink size={11}/></a></dd></>}<dt>Duration</dt><dd>{step.duration}s</dd></dl></div>}</li>)}</ol>}</div>
    {trace.output && <div className="trace-output"><h4>Final report</h4><pre>{trace.output}</pre><button className="text-link" onClick={() => downloadText("browser-preparation-report.txt", `Task: ${submitted ? "Submit" : "Prepare"} · ${trace.status}\nCost: ${trace.cost || "n/a"}\nURL: ${trace.steps.at(-1)?.url || jobUrl}\n\n${trace.output}\n\nSTEPS\n${trace.steps.map(s => `${s.number}. ${s.nextGoal || actionLabel(s.actions)} (${s.url})`).join("\n")}`)}>Download report</button></div>}
    <div className="trace-footer"><ShieldCheck size={14}/><p>{submitted ? "The agent was authorized to submit. Always verify the employer’s confirmation — a reported success is not a guarantee." : "The agent was instructed not to submit, accept terms, or answer eligibility questions. Check the report for anything it skipped."}</p></div>
  </div>;
}
