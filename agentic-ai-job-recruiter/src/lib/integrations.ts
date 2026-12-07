export const NVIDIA_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
export interface BrowserAccount {
  totalCreditsBalanceUsd: number; monthlyCreditsBalanceUsd: number; additionalCreditsBalanceUsd: number;
  concurrentSessionLimit: number; activeSessionCount: number; planName: string;
}
const runtime = globalThis as typeof globalThis & { scoutConnections?: { nvidia?: string; browser?: string }; scoutBrowserAccount?: BrowserAccount };
export function getKey(provider: "nvidia" | "browser") {
  return (provider === "nvidia" ? process.env.NVIDIA_API_KEY : process.env.BROWSER_USE_API_KEY)?.trim() || runtime.scoutConnections?.[provider];
}
export function getConnections() {
  return {
    nvidia: Boolean(getKey("nvidia")), browser: Boolean(getKey("browser")),
    nvidiaSource: process.env.NVIDIA_API_KEY ? "environment" : getKey("nvidia") ? "session" : "none",
    browserSource: process.env.BROWSER_USE_API_KEY ? "environment" : getKey("browser") ? "session" : "none",
    browserCreditsUsd: runtime.scoutBrowserAccount?.totalCreditsBalanceUsd ?? null,
    browserMonthlyCreditsUsd: runtime.scoutBrowserAccount?.monthlyCreditsBalanceUsd ?? null,
    browserActiveSessions: runtime.scoutBrowserAccount?.activeSessionCount ?? null,
    browserSessionLimit: runtime.scoutBrowserAccount?.concurrentSessionLimit ?? null,
    browserPlan: runtime.scoutBrowserAccount?.planName ?? null,
  };
}
export interface ToolCall { id: string; type: "function"; function: { name: string; arguments: string } }
export interface Message { role: "system" | "user" | "assistant" | "tool"; content: string | null; tool_calls?: ToolCall[]; tool_call_id?: string }
export interface Tool { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }
export async function nemotron(messages: Message[], options: { tools?: Tool[]; key?: string; maxTokens?: number; thinking?: boolean; jsonMode?: boolean; timeoutMs?: number } = {}) {
  const key = options.key || getKey("nvidia");
  if (!key) throw new Error("Connect NVIDIA in Settings to use Nemotron. Public job discovery is available without a key.");
  const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
    method: "POST", headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: NVIDIA_MODEL, messages, temperature: 0.7, top_p: 0.9, max_tokens: options.maxTokens ?? 8192,
      stream: false, ...(options.thinking === undefined ? {} : { chat_template_kwargs: { enable_thinking: options.thinking } }),
      ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
      ...(options.tools?.length ? { tools: options.tools, tool_choice: "auto", parallel_tool_calls: true } : {}) }),
    signal: AbortSignal.timeout(options.timeoutMs ?? 150000), cache: "no-store",
  }).catch(error => {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new Error("Nemotron timed out. Scout can prepare this job using local, evidence-based fallback instead.");
    throw error;
  });
  if (!response.ok) throw new Error(`NVIDIA returned ${response.status}. ${response.status === 401 || response.status === 403 ? "Check your API key and access to Nemotron 3.5 Super VL." : response.status === 429 ? "The API rate limit was reached. Try again shortly." : "The model is temporarily unavailable. Try again."}`);
  const payload = await response.json();
  const choice = payload.choices?.[0];
  if (!choice?.message) throw new Error("NVIDIA returned an empty response. Please retry.");
  if (choice.finish_reason === "length") throw new Error("The model reached its response budget. Please retry with a shorter resume.");
  if (choice.finish_reason === "error") throw new Error("NVIDIA inference returned an error. A job-specific local fallback will be used.");
  return choice.message as Message;
}
function sanitizeProviderError(value: string) {
  return value.replace(/(x-browser-use-api-key|authorization|api[_ -]?key|bearer)\s*[:=]\s*[^,;\s]+/gi, "$1=[redacted]")
    .replace(/\bb[uU]_[A-Za-z0-9_-]{8,}/g, "[redacted]").replace(/https?:\/\/[^\s"']+/gi, "[provider URL]").replace(/[\r\n\t]+/g, " ").slice(0, 900);
}
function usefulError(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const p = payload as Record<string, unknown>; const detail = p.detail ?? p.error ?? p.message;
  if (Array.isArray(detail)) return detail.slice(0, 5).map(item => {
    if (!item || typeof item !== "object") return sanitizeProviderError(String(item));
    const row = item as Record<string, unknown>; const loc = Array.isArray(row.loc) ? row.loc.filter(x => typeof x === "string" || typeof x === "number").join(".") : "";
    return sanitizeProviderError([loc, typeof row.msg === "string" ? row.msg : ""].filter(Boolean).join(": "));
  }).filter(Boolean).join("; ").slice(0, 900);
  return typeof detail === "string" ? sanitizeProviderError(detail) : "";
}
async function browserJson(path: string, method: "GET" | "POST" | "PATCH" = "GET", body?: Record<string, unknown>, suppliedKey?: string): Promise<unknown> {
  const key = suppliedKey || getKey("browser");
  if (!key) throw new Error("Connect Browser Use in Settings first.");
  let response: Response;
  try {
    response = await fetch(`https://api.browser-use.com/api/v2/${path}`, {
      method, headers: { "X-Browser-Use-API-Key": key, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(method === "GET" ? 20000 : 45000), cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") throw new Error("Browser Use did not respond before the request timed out. Check the service and try again.");
    throw new Error("Could not reach Browser Use Cloud. Check your connection and try again.");
  }
  const raw = await response.text(); let payload: unknown = null;
  try { payload = raw ? JSON.parse(raw) : null; } catch { /* Never include an arbitrary upstream response or HTML in a browser error. */ }
  if (!response.ok) {
    const detail = usefulError(payload);
    if (response.status === 400 || response.status === 422) throw new Error(`Browser Use rejected the request (${response.status}).${detail ? ` ${detail}` : " Check the session, allowed domain, start URL, and request fields."}`);
    if (response.status === 401 || response.status === 403) throw new Error(`Browser Use rejected this API key (${response.status}). Recheck the key from the same Browser Use project and try again.`);
    if (response.status === 402) throw new Error("Browser Use reports this action requires credits or a paid plan. Check the verified account balance in Settings.");
    if (response.status === 429) throw new Error("Browser Use rate or session limit reached. Wait for active sessions to finish or check the account limit.");
    throw new Error(`Browser Use is temporarily unavailable (${response.status}).${detail ? ` ${detail}` : ""}`);
  }
  try { return payload ?? {}; } catch { throw new Error("Browser Use returned an invalid response. Please retry."); }
}
export async function browserAccount(key?: string): Promise<BrowserAccount> {
  const raw = await browserJson("billing/account", "GET", undefined, key) as Record<string, unknown>;
  const plan = raw.planInfo && typeof raw.planInfo === "object" ? raw.planInfo as Record<string, unknown> : {};
  const fields = [raw.totalCreditsBalanceUsd, raw.monthlyCreditsBalanceUsd, raw.additionalCreditsBalanceUsd, raw.concurrentSessionLimit, raw.activeSessionCount];
  if (fields.some(field => typeof field !== "number" || !Number.isFinite(field))) throw new Error("Browser Use account verification returned incomplete billing fields. Confirm that the key is for Browser Use Cloud and retry.");
  const info: BrowserAccount = { totalCreditsBalanceUsd: raw.totalCreditsBalanceUsd as number, monthlyCreditsBalanceUsd: raw.monthlyCreditsBalanceUsd as number,
    additionalCreditsBalanceUsd: raw.additionalCreditsBalanceUsd as number, concurrentSessionLimit: raw.concurrentSessionLimit as number,
    activeSessionCount: raw.activeSessionCount as number, planName: typeof plan.planName === "string" ? plan.planName : "Browser Use Cloud" };
  runtime.scoutBrowserAccount = info; return info;
}
export async function connectProvider(provider: "nvidia" | "browser", key: string) {
  if (provider === "nvidia") await nemotron([{ role: "user", content: "Reply with OK." }], { key, maxTokens: 64, thinking: false });
  else await browserAccount(key);
  runtime.scoutConnections = { ...runtime.scoutConnections, [provider]: key };
}
export function disconnectProvider(provider: "nvidia" | "browser") {
  if (runtime.scoutConnections) delete runtime.scoutConnections[provider];
  if (provider === "browser") delete runtime.scoutBrowserAccount;
}
export async function browserRequest(path: string, options: { method?: "GET" | "POST" | "PATCH"; body?: Record<string, unknown> } = {}): Promise<Record<string, unknown>> {
  if (!/^(?:tasks|tasks\/[\w-]+|sessions|sessions\/[\w-]+)$/.test(path)) throw new Error("Unsupported Browser Use endpoint.");
  const method = options.method || (options.body ? "POST" : "GET");
  return await browserJson(path, method, options.body) as Record<string, unknown>;
}
/** Creates a Browser Use session so the live view URL is available immediately. */
export async function createBrowserSession(proxyCountryCode = "us") {
  const session = await browserRequest("sessions", { method: "POST", body: { proxyCountryCode, keepAlive: false } });
  if (!session.id || typeof session.id !== "string") throw new Error("Browser Use did not return a session.");
  return { id: session.id as string, liveUrl: typeof session.liveUrl === "string" ? session.liveUrl : null };
}
/** Stops a session and refunds unused time. Never fatal — sessions also expire on their own. */
export async function stopBrowserSession(sessionId: string) {
  if (!/^[\w-]+$/.test(sessionId)) return;
  try { await browserRequest(`sessions/${sessionId}`, { method: "PATCH", body: { action: "stop" } }); }
  catch { /* Sessions expire automatically; a failed stop is not worth failing the run. */ }
}
export function safeLink(value: string): string {
  try { const u = new URL(value); return u.protocol === "https:" && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
