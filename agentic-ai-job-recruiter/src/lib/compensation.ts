import type { Job, Profile } from "./types";
import { jobGeography } from "./geography";
export interface PayRange { min: number; max: number; currency: string; period: string }
export function payPeriod(value: string) {
  if (/hour|\bhr\b/i.test(value)) return "hour";
  if (/month/i.test(value)) return "month";
  if (/week/i.test(value)) return "week";
  if (/year|annual|annum/i.test(value)) return "year";
  return "period not specified";
}
export function formatPay(min: number, max: number, currency = "", period = "period not specified") {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min) return "";
  const code = /^[A-Z]{3}$/.test((currency || "").toUpperCase()) ? currency.toUpperCase() : "Currency not stated";
  const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: period === "hour" ? 2 : 0 });
  return `${code} ${formatter.format(min)}${min === max ? "" : ` – ${formatter.format(max)}`} / ${payPeriod(period)}`;
}
export function parsePayRanges(text: string): PayRange[] {
  if (/^Est\.|^Estimated|^Example/i.test(text)) return [];
  const number = "(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)\\s*([kKmM]?)";
  const code = "(?:USD|CAD|GBP|EUR|AUD|NZD|SGD|INR|MXN)";
  const currency = "(?:USD|CAD|GBP|EUR|AUD|NZD|SGD|INR|MXN|US\\$|CA\\$|C\\$|AU\\$|A\\$|\\$|£|€)";
  const pattern = new RegExp(`(${currency})?\\s*${number}\\s*(${code})?\\s*(?:[-–—]|to|and)\\s*(${currency})?\\s*${number}\\s*(${code})?`, "gi");
  const results: PayRange[] = [];
  for (const match of text.matchAll(pattern)) {
    const near = text.slice(Math.max(0, match.index! - 110), match.index! + match[0].length + 40);
    if (!match[1] && !match[4] && !match[5] && !match[8] && !/salary|compensation|base pay|pay range|\b(?:USD|CAD|GBP|EUR|AUD|NZD|SGD|INR|MXN)\b/i.test(near)) continue;
    const parse = (n: string, scale: string) => Number(n.replace(/,/g, "")) * (/k/i.test(scale) ? 1000 : /m/i.test(scale) ? 1000000 : 1);
    let min = parse(match[2], match[3]); let max = parse(match[6], match[7]);
    if (!match[3] && match[7] && min < 1000) min = parse(match[2], match[7]);
    if (!match[7] && match[3] && max < 1000) max = parse(match[6], match[3]);
    if (min <= 0 || max < min || max > 10000000 || (min >= 1900 && max <= 2100)) continue;
    const symbol = match[1] || match[5] || "";
    const explicit = match[4] || match[8] || (/^[A-Z]{3}$/i.test(symbol) ? symbol : "");
    const nearbyCode = near.match(/\b(USD|CAD|GBP|EUR|AUD|NZD|SGD|INR|MXN)\b/i)?.[1]?.toUpperCase();
    const resolved = explicit.toUpperCase() || ({ "US$": "USD", "CA$": "CAD", "C$": "CAD", "AU$": "AUD", "A$": "AUD", "£": "GBP", "€": "EUR" } as Record<string, string>)[symbol.toUpperCase()] || nearbyCode || "";
    results.push({ min, max, currency: resolved, period: payPeriod(near) });
  }
  return [...new Map(results.map(pay => [`${pay.currency}-${pay.min}-${pay.max}-${pay.period}`, pay])).values()];
}
export function parsePay(text: string, preferredCurrency?: string): PayRange | null {
  const ranges = parsePayRanges(text);
  return (preferredCurrency ? ranges.find(pay => pay.currency === preferredCurrency) : ranges[0]) || null;
}
export function extractSalary(text: string) { return parsePayRanges(text).slice(0, 3).map(pay => formatPay(pay.min, pay.max, pay.currency, pay.period)).join(" · "); }
function family(title: string) {
  if (/design|\bux\b|\bui\b/i.test(title)) return "design";
  if (/engineer|developer/i.test(title)) return "engineering";
  if (/sales|account executive|business development/i.test(title)) return "sales";
  if (/product manager/i.test(title)) return "product management";
  if (/accountant|accounting/i.test(title)) return "accounting";
  return title.toLowerCase().replace(/senior|junior|staff|principal|lead|associate/g, "").trim();
}
function level(title: string) { return /principal|staff|director|head of/i.test(title) ? "staff" : /senior|sr\.|lead/i.test(title) ? "senior" : /junior|associate|intern/i.test(title) ? "junior" : "other"; }
export function salaryComparison(job: Job, peers: Job[], profile: Profile) {
  const countries = jobGeography(job).countries;
  const comparable = peers.filter(p => !p.demo && p.id !== job.id && family(p.title) === family(job.title) && level(p.title) === level(job.title) && jobGeography(p).countries.some(c => countries.includes(c)))
    .map(p => ({ job: p, pay: parsePay(p.salary, profile.salaryCurrency || "USD") })).filter(p => p.pay && p.pay.currency === (profile.salaryCurrency || "USD") && p.pay.period === "year");
  if (comparable.length < 3) return null;
  const median = (values: number[]) => { const sorted = values.sort((a, b) => a - b); const i = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2; };
  return { range: formatPay(median(comparable.map(p => p.pay!.min)), median(comparable.map(p => p.pay!.max)), profile.salaryCurrency || "USD", "year"), count: comparable.length, sources: comparable.slice(0, 3).map(p => ({ company: p.job.company, url: p.job.url })) };
}
