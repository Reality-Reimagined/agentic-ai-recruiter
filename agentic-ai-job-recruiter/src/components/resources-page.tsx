"use client";
import { useState } from "react";
import { ArrowUpRight, BookOpen, Check, Globe2, Plus, Search, ShieldCheck } from "lucide-react";
import { EMPLOYMENT_RESOURCES, INTERNATIONAL_SOURCES } from "@/lib/resources";
import { useWorkspace } from "./workspace-context";
import { PageHeading } from "./ui";
export default function ResourcesPage() {
  const { data, mutate, navigate, notify } = useWorkspace(); const [category, setCategory] = useState("All"); const [search, setSearch] = useState(""); const [adding, setAdding] = useState<string | null>(null);
  const has = (provider: string, slug: string) => data.preferences.boards.some(b => b.provider === provider && b.slug === slug);
  async function addSources(which: string) {
    setAdding(which);
    const selected = which === "all" ? INTERNATIONAL_SOURCES : INTERNATIONAL_SOURCES.filter(s => s.slug === which);
    const boards = [...new Map([...data.preferences.boards, ...selected.map(({ provider, slug }) => ({ provider, slug }))].map(b => [`${b.provider}:${b.slug}`, b])).values()];
    if (boards.length > 30) notify("You can use up to 30 company feeds. Remove a few in Settings first.", "error");
    else await mutate({ action: "preferences", preferences: { ...data.preferences, boards } }, "Company feeds added. Your next search will use your country preferences.");
    setAdding(null);
  }
  const resources = EMPLOYMENT_RESOURCES.filter(r => (category === "All" || r.category === category) && `${r.name} ${r.detail}`.toLowerCase().includes(search.toLowerCase()));
  return <>
    <PageHeading title="Your next chapter has no single address." description="Canadian opportunities, global employers, and trustworthy places to keep looking."><button className="btn btn-secondary" onClick={() => navigate("profile")}><Globe2 size={15}/>Set my search locations</button></PageHeading>
    <section className="resources-hero"><span className="resources-hero-icon"><Globe2 size={31} strokeWidth={1.3}/></span><div><span className="eyebrow">A WIDER WORLD OF POSSIBILITY</span><h2>Look beyond the usual places.</h2><p>Bring Canadian and international employer feeds into Scout, then explore official job boards and career resources at your own pace.</p></div></section>
    <div className="section-heading resource-section-heading"><div><h2>More companies. More possibilities.</h2><p>Verified public ATS feeds · filtered by your profile’s countries and work style</p></div><button className="btn btn-secondary btn-small" disabled={!!adding || INTERNATIONAL_SOURCES.every(s => has(s.provider, s.slug))} onClick={() => void addSources("all")}><Plus size={13}/>Add Canada & global feeds</button></div>
    <div className="source-resource-grid">{INTERNATIONAL_SOURCES.map(source => <article className="source-resource-card" key={source.slug}><div><span className="source-letter">{source.name.slice(0, 1)}</span><span className="subtle-badge">{source.region}</span></div><h3>{source.name}</h3><p>{source.note}</p><footer><span>{source.provider} feed</span><button className={`text-link ${has(source.provider, source.slug) ? "source-added" : ""}`} disabled={!!adding || has(source.provider, source.slug)} onClick={() => void addSources(source.slug)}>{has(source.provider, source.slug) ? <><Check size={12}/>Added</> : <><Plus size={12}/>Add source</>}</button></footer></article>)}</div>
    <div className="section-heading resource-section-heading"><div><h2>A few more doors to open.</h2><p>External resources—not automatically scraped or submitted to by Scout.</p></div></div>
    <div className="documents-toolbar"><div className="pill-tabs">{["All", "Canada", "Global", "Remote", "TN / USMCA"].map(c => <button className={category === c ? "active" : ""} key={c} onClick={() => setCategory(c)}>{c}</button>)}</div><div className="search-input"><Search size={15}/><input aria-label="Search employment resources" value={search} placeholder="Find a resource…" onChange={e => setSearch(e.target.value)}/></div></div>
    <div className="employment-resources-grid">{resources.map(resource => <a href={resource.url} target="_blank" rel="noreferrer" className="employment-resource-card" key={resource.name}><div><span className={`agent-icon ${resource.category === "TN / USMCA" ? "purple" : "green"}`}>{resource.category === "TN / USMCA" ? <ShieldCheck size={17}/> : <BookOpen size={17}/>}</span><ArrowUpRight size={16}/></div><h3>{resource.name}</h3><p>{resource.detail}</p><span>{resource.category}<i/>{resource.tag}</span></a>)}</div>
    {!resources.length && <div className="empty-state"><h3>No resources match that search.</h3><p>Try a country, government service, or job board name.</p></div>}
    <div className="info-box"><ShieldCheck size={18}/><p>Country availability is not work authorization. Canadian residents are not necessarily Canadian citizens, and a remote U.S. job is not automatically open to someone working from Canada. Confirm employer support and legal requirements before applying.</p></div>
  </>;
}
