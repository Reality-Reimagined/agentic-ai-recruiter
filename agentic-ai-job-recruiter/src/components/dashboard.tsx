"use client";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, Bookmark, BriefcaseBusiness, Check, ChevronRight, CircleCheck, FileCheck2, Info, SlidersHorizontal, Sparkles, Sun, UsersRound } from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { matchesSearchLocation } from "@/lib/geography";
import { applicationStats } from "@/lib/application-stats";
import { isUsableResume } from "@/lib/documents";
import { AGENTS, ActivityFeed, AgentIcon, ArrowLink, EmptyState, HeroArtwork, JobRow, NvidiaMark, PageHeading, SourceDataBanner } from "./ui";

export default function Dashboard() {
  const { data, navigate, openRun, openPreferences, openJob, mutate } = useWorkspace();
  const [tab, setTab] = useState("Top matches"); const [location, setLocation] = useState("all");
  const visible = data.jobs.filter(j => !j.hidden && matchesSearchLocation(j, data.profile)); const hasLive = visible.some(j => !j.demo);
  const pool = hasLive ? visible.filter(j => !j.demo) : visible;
  const list = pool.filter(j => (tab !== "Saved" || j.saved) && (location === "all" || j.workplace.toLowerCase() === location)).sort((a, b) => tab === "Recently added" ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() : b.score - a.score).slice(0, 3);
  const pipeline = applicationStats(data.applications);
  const review = pipeline.inReview;
  const interviews = pipeline.interviews;
  const activeRun = data.runs.find(r => r.status === "running");
  const complete = Math.round([data.profile.name, data.profile.email, data.profile.headline, data.profile.location, data.profile.skills, data.profile.portfolio, data.profile.targetRoles, isUsableResume(data.profile.resume) ? data.profile.resume : ""].filter(Boolean).length / 8 * 100);
  const metrics = [
    { title: "Job matches", value: pool.length, icon: BriefcaseBusiness, className: "green", note: `${pool.filter(j => j.score >= 90).length} looking like a great fit`, noteIcon: Sparkles },
    { title: "Applications", value: pipeline.total, icon: FileCheck2, className: "blue", note: `${review} to review · ${pipeline.conversations} conversations`, noteIcon: CircleCheck },
    { title: "Interviews", value: interviews, icon: UsersRound, className: "purple", note: interviews ? "A step closer to your next chapter" : "Good things are ahead", noteIcon: ArrowUpRight },
    { title: "Saved opportunities", value: visible.filter(j => j.saved).length, icon: Bookmark, className: "amber", note: "A shortlist with your name on it", noteIcon: Bookmark },
  ];
  return <>
    <SourceDataBanner resume={data.profile.resume} onFix={() => navigate("profile")}/>
    <PageHeading title={<>Good morning, {data.profile.name.split(" ")[0]} <Sun className="greeting-sun" size={27} strokeWidth={1.5}/></>} description="Let’s find a role that feels like you.">
      <button className="btn btn-secondary" onClick={openPreferences}><SlidersHorizontal size={15}/>Preferences</button>
      <button className="btn btn-primary" onClick={openRun} disabled={!!activeRun}><Sparkles size={16}/>{activeRun ? "Agents are working…" : "Run job search"}</button>
    </PageHeading>
    <section className="welcome-banner"><div className="welcome-copy"><span className="eyebrow">YOUR AMBITION. A WHOLE TEAM BEHIND IT.</span><h2>Your next chapter starts here.</h2><p>A team of AI agents working together to find your kind of opportunity.</p><button onClick={() => navigate("agents")}>Meet your recruiting team<ArrowUpRight size={16}/></button></div><HeroArtwork/><div className="powered-badge"><NvidiaMark/><span>Powered by <strong>NVIDIA Nemotron</strong></span></div></section>
    <div className="metrics-grid">{metrics.map((metric, i) => <div className="metric-card" key={metric.title}><div className="metric-top"><span>{metric.title}</span><metric.icon size={17} strokeWidth={1.7}/></div><div className="metric-number-line"><strong>{metric.value.toString().padStart(2, "0")}</strong><div className={`mini-bars bars-${i}`} aria-hidden="true">{[35, 48, 39, 63, 53, 77, 69, 93].map((h, k) => <i key={k} style={{ height: `${h}%` }}/>)}</div></div><div className={`metric-note ${metric.className}`}><metric.noteIcon size={12}/>{metric.note}</div></div>)}</div>
    <section className="dashboard-pipeline-strip" aria-label="Application pipeline status summary" aria-live="polite"><div><span>{pipeline.total}</span><strong>applications</strong></div><i/><div><span>{pipeline.inReview}</span><strong>to review</strong></div><i/><div><span>{pipeline.ready}</span><strong>ready</strong></div><i/><div><span>{pipeline.applied}</span><strong>applied</strong></div><i/><div><span>{pipeline.conversations}</span><strong>in conversation</strong></div><i/><div><span>{pipeline.closed}</span><strong>closed</strong></div><button className="text-link" onClick={() => navigate("applications")}>Open board<ArrowRight size={13}/></button></section>
    <section className="team-section"><div className="section-heading"><div className="section-title-group"><h2>Your agent team</h2><span className="section-subtitle">A little teamwork. A lot of possibility.</span></div><div className="team-heading-right"><span className="ready-label"><i className={activeRun ? "pulse" : ""}/>{activeRun ? "On the job" : "Ready when you are"}</span><ArrowLink onClick={() => navigate("agents")}>Manage agents</ArrowLink></div></div>
      <div className="agents-grid">{AGENTS.map(agent => <button key={agent.id} className="agent-card" onClick={() => navigate("agents")}><div className="agent-card-top"><AgentIcon agent={agent.id} size={19}/><span className={`agent-state ${!data.preferences.enabledAgents[agent.id] ? "paused" : activeRun ? "running" : ""}`}><i/>{!data.preferences.enabledAgents[agent.id] ? "Paused" : activeRun ? "Working" : "Ready"}</span></div><h3>{agent.name}</h3><p>{agent.description}</p><ArrowUpRight className="agent-card-arrow" size={15}/></button>)}</div>
    </section>
    <div className="dashboard-bottom"><section className="panel opportunities-panel"><div className="panel-heading"><div><div className="panel-title"><h2>Picked for you</h2><span className="count-badge">{pool.length}</span></div><p>Great roles. A little less guesswork.</p></div><ArrowLink onClick={() => navigate("jobs")}>View all jobs</ArrowLink></div>
      <div className="panel-filter-row"><div className="tabs">{["Top matches", "Recently added", "Saved"].map(t => <button className={tab === t ? "active" : ""} key={t} onClick={() => setTab(t)}>{t}{t === "Saved" && <Bookmark size={12}/>}</button>)}</div><select className="quiet-select" aria-label="Filter recommended jobs by location" value={location} onChange={e => setLocation(e.target.value)}><option value="all">All locations</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option></select></div>
      <div className="dashboard-job-list">{list.map(job => <JobRow key={job.id} job={job} onOpen={() => openJob(job.id)} onSave={() => void mutate({ action: "job", id: job.id, saved: !job.saved }, job.saved ? "Removed from your shortlist" : "Saved to your shortlist")}/>)}{!list.length && <EmptyState title={tab === "Saved" ? "Make a little shortlist" : "Your possibilities start here"} description={tab === "Saved" ? "Save the opportunities that catch your eye." : "Run a search or try another location filter."}/>}</div>
      <div className="panel-footnote"><Info size={12}/>{hasLive ? "Fit scores are a starting point. You decide what feels right." : "Example opportunities. Run a search to discover live jobs."}<button onClick={openRun}><ArrowRight size={14}/><span className="sr-only">Run a live job search</span></button></div>
    </section>
    <div className="dashboard-right"><section className="panel activity-panel"><div className="panel-heading"><h2>Agent activity</h2><span className="live-label"><i className={activeRun ? "pulse" : ""}/>{activeRun ? "Live" : "Latest"}</span></div><ActivityFeed items={data.activities.slice(0, 4)}/><button className="panel-footer-link" onClick={() => navigate("activity")}>View activity log<ArrowRight size={14}/></button></section>
      <button className="profile-nudge" onClick={() => navigate("profile")}><div className="completion-ring" style={{ background: `conic-gradient(var(--green) ${complete}%, #e0e8e2 0)` }}><span>{complete}<small>%</small></span></div><div><h3>A stronger profile. Better matches.</h3><p>Give your agents a little more to go on.</p><span>Complete your profile<ChevronRight size={12}/></span></div></button>
    </div></div>
    <div className="dashboard-reassurance"><ShieldNote/><span>Your next move is always yours. Nothing gets submitted without you.</span><span className="reassurance-right">Made for your next chapter<Check size={12}/></span></div>
  </>;
}
function ShieldNote() { return <span className="reassurance-icon"><Check size={11}/></span>; }
