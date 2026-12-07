# Scout — your personal recruiting team

A complete single-user recruiting workspace built with Next.js App Router, PostgreSQL, and Drizzle. It includes a dashboard, public job discovery, saved jobs, an application pipeline, candidate profile, editable documents, agent controls, follow-up reminders, activity logs, NVIDIA Nemotron integration, and optional Browser Use Cloud preparation.

## Getting started

1. Set `DATABASE_URL` for PostgreSQL. The sandbox config uses its local `app_db` database.
2. Install dependencies with `npm install`.
3. Apply the schema with `npx drizzle-kit push` (the sandbox runtime must be bootstrapped first).
4. Start development with `npm run dev`, or build with `npm run build`.
5. Replace the example profile in **My profile** and choose sources in **Settings**.
6. Connect NVIDIA in Settings or configure `NVIDIA_API_KEY` on the server.

Example jobs, scores, drafts, and activity are explicitly labeled. They are not verified vacancies or completed external actions. **Settings → Clear example data** removes them without removing live data. Database seeding happens once, transactionally.

## NVIDIA Nemotron 3.5 Super VL

- Official model: https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b
- API: `POST https://integrate.api.nvidia.com/v1/chat/completions`
- Model identifier: `nvidia/nemotron-3.5-super-vl-120b-a12b`
- Authentication: server-side bearer `NVIDIA_API_KEY`.
- Uses the documented OpenAI-compatible message/tool format, parallel tool-call support, and `chat_template_kwargs.enable_thinking`.
- Research reference: https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-BF16

The orchestrator delegates bounded tasks to specialist tools. Discovery starts concurrent per-board workers; Matching checks profile evidence and gaps; Application creates a review-only draft; Outreach creates follow-up and interview documents. The orchestrator enforces the discovery → assessment → optional draft order. Tools cannot submit applications or send messages. Untrusted external text is kept as data, never elevated into system instructions. Reasoning traces are not displayed; only conclusions and actual tool outcomes are logged.

Agent runs are stored in PostgreSQL and execute in Next.js `after()` with a bounded step count, network timeouts, run cancellation checks, and stale-run recovery. The UI polls real run state. This is not a durable external queue: interrupted deployments may leave a run that is marked timed out after 12 minutes. For high-volume production usage, move `executeRun` to a durable queue/worker and add retries and quotas.

Without NVIDIA, job feeds still work with explicitly labeled keyword fit estimates, and writing tasks create obvious editable templates. No AI response is fabricated. A failed configured provider produces a failed run and visible error rather than pretending it succeeded.

## Live sources and public-page extraction

- Greenhouse public Job Board API: https://developers.greenhouse.io/job-board.html
- Endpoint: `https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true`
- Lever public Postings API: https://github.com/lever/postings-api
- Endpoint: `https://api.lever.co/v0/postings/{company}?mode=json`
- Configure up to thirty `greenhouse:company`, `lever:company`, or `ashby:company` sources in Settings.
- Direct Greenhouse and Lever URLs can be imported.
- Public schema.org JobPosting extraction supports a fixed allowlist of career-site hosts. It checks robots.txt conservatively, does not follow redirects, enforces response size/time limits, and does not bypass logins, CAPTCHAs, or anti-bot controls.
- JavaScript-only or unsupported job pages return a helpful error, not an invented listing.
- Compensation uses structured source data first, then conservative parsing of posting text. Currency and pay period are retained. Unverified generic U.S. salary estimates are no longer manufactured; missing pay stays Not disclosed. The application drawer offers comparisons only when at least three actual saved roles match family, seniority band, country, annual period, and selected currency.

No unrestricted arbitrary-URL fetch tool is exposed. Job-source network requests are fixed-host or explicitly allowlisted HTTPS requests.

## Browser Use Cloud

- Optional server-side key: `BROWSER_USE_API_KEY`.
- Key and credit verification: https://docs.browser-use.com/cloud/api-v2/billing/get-account-billing (`GET /api/v2/billing/account`). The verified balance and session quota are shown in Settings.
- Task API: https://docs.browser-use.com/cloud/api-v2/tasks/create-task
- Task status: https://docs.browser-use.com/cloud/api-v2/tasks/get-task
- Endpoint: `https://api.browser-use.com/api/v2/tasks`
- Authentication: `X-Browser-Use-API-Key` header.

Browser preparation requires a **live supported ATS job**, a non-empty candidate email, a real (non-example) master resume, a reviewed **approved** application, and explicit consent to share the profile and cover letter. The task is scoped to the specific ATS host and instructed to prepare known fields only, stop before submission, skip protected/eligibility/legal questions, never accept terms, and stop at CAPTCHAs or authentication. The user can query the real task status and report from the application drawer.

**Trace, live view, and optional submission.** Scout creates a Browser Use session first so the live view URL is available immediately, then runs the task in that session. The full trace — every step with its goal, agent memory, page URL, duration, and screenshot, plus the final report, cost, and success flag — is fetched from `GET /api/v2/tasks/{id}` and stored on the application so the CRM shows exactly what the cloud dashboard shows. The application drawer renders the trace as an expandable timeline and offers a report download. While a task runs, the live view can be opened in-app. When the task finishes, Scout stops the session so unused time is refunded.

Submission is **off by default** and is a separate, explicit opt-in per application in the browser dialog. In submit mode the agent may click the final Submit button and accept only the privacy policy required to submit; it still never answers demographic, disability, immigration, legal, eligibility, or work-authorization questions, never opts into marketing, and never invents facts. A new **Move to Applied after a browser submission** setting (also off by default) advances an application to Applied only when the agent reports `isSuccess: true` with status `finished`; otherwise the app logs that the submission was not confirmed and leaves the stage alone. Reported success is not a guarantee — the user is told to verify the employer's confirmation.

Phone and LinkedIn were added to the candidate profile because most application forms require them.

Browser Use credentials are verified against the current official `GET /api/v2/billing/account` endpoint (credit balance and active-session quota), not the retired `/credits` path. Verified balances are shown in Settings. Task-validation responses show sanitized provider field details without echoing API keys. After correcting the outdated route, previously attempted connection keys must be entered again because failed verification intentionally does not store them. Browser Use task instructions are capped before submission. Browser Use Cloud currently uses its own supported `browser-use-2.0` model; it is **not** represented as Nemotron controlling the remote browser directly. Browser Use is a separate paid service. Cloud browser state is separate from the user's personal browser. An external browser model is instructed by prompt; this is not a technical guarantee that every third-party action will be correct. Always review task output. Scout does not expose a final submission API.

## Credentials, privacy, and deployment

**This is a single-user application, not a multi-tenant authenticated SaaS. Keep the deployment private. Add authentication, per-user data scoping, rate limiting, and access control before sharing a public production instance or storing personal information.**

Keys entered in Settings are verified and kept only in server process memory. They are never put in browser storage, returned in workspace responses, or persisted as plaintext in PostgreSQL. A restart or another replica requires reconnection. Environment variables are the recommended persistent configuration. The UI accurately distinguishes environment versus session connections.

Nemotron structured-output tasks use JSON mode and syntax repair. Resume/interview generation has a bounded response window; if the model times out or its output cannot be validated, Scout uses explicitly labeled job-specific local evidence instead of leaving a failed or empty draft. Profile data is sent to NVIDIA when explicitly running AI tasks. Browser preparation requires separate consent. No messages or applications are automatically sent. Marking an application Applied is a manual user record, not independently verified submission. Follow-up reminders are in-app, not email notifications or background scheduled outreach.

PDF/DOCX/plain-text exports submit a native form from a persistent same-origin, off-screen download iframe with `Content-Disposition: attachment`. This preserves unsaved editor contents, avoids a delayed blob-download gesture, and keeps temporary form nodes out of React’s hydration tree. Text and Markdown resume imports are supported, not PDF parsing. Documents can be edited and exported as selectable-text PDF, DOCX, or plain text. Application filenames include candidate, employer, role, and document kind. Full workspace export excludes credentials.

## Validation

```sh
npx next typegen
npm exec tsc -- --noEmit --pretty false
npm run build
```

The platform-managed preview additionally starts the app and verifies `/api/health`.

## Evidence-led resumes and HR-ready exports

- The master resume stays unchanged. Each application owns its tailored resume, letter, and a JSON evidence report.
- Master parsing separates employer/title/date headers and original bullets. Resume roles remain reverse chronological; bullet relevance is reordered within a role rather than moving achievements between employers.
- Add verified outcomes in **My profile → Achievement bank**, one line per result: `Employer / role | action and method | outcome and time period`. No sales, revenue, growth percentages, metrics, or qualitative outcomes should be invented.
- With NVIDIA connected, an Evidence Agent maps requirements to source records, followed by a Resume Writer that rewrites concise, results-oriented and transferable-experience bullets. Generated numeric tokens must exist in the cited evidence for the same role. Unsupported proposals are omitted and shown as review warnings. This is a mechanical source check, not independent fact verification; users must review semantic claims.
- Without NVIDIA, local mode selects and reorders actual evidence, standardizes headings, and creates a factual starter letter. It does not pretend to perform a sophisticated AI rewrite. Unparseable role headers require a clearer master resume rather than guessed employers or dates.
- The **Evidence & results** tab shows original source quotes, connections, gaps, and metric questions. These are never inserted into exports. The original source snapshot can be compared with the tailored version.
- PDF exports embed fonts and preserve selectable text in one column; DOCX uses ordinary Arial paragraphs. Both use standard headings, readable body sizes, margins, and automatic pagination. Letter and A4 paper sizes are available. PDF is the default, but always use the employer's requested format. Neither keywords nor a format can guarantee passing an ATS/AI screen.
- Editing an approved application invalidates approval. Regeneration resets it to In review. Browser preparation rejects a draft if its master-resume or achievement source changed after generation. Submitted/interview/offer versions must be moved to review explicitly before regeneration.

## Canada and international employment

Country of residence, optional self-declared citizenship, search countries, cities, U.S.-only exclusion, unknown-location inclusion, and salary currency are saved in the profile. Canadian residence does not imply citizenship. Country restrictions are applied before each source's result limit, and again during matching and automatic draft selection. `Remote` is not treated as worldwide; explicit U.S.-only rules take priority.

The **Employment resources** page offers verified public feeds for 1Password, Cohere, Hootsuite, GitLab, Canonical, Zapier, and Linear, plus external Job Bank, GC Jobs, WorkBC, Eluta, Indeed Canada, LinkedIn, Wellfound, EURES, UK, Australian, and remote-work resources. External directories are links, not claimed automated integrations. Existing source selections are never silently replaced. Ashby secondary locations and country addresses are retained.

### TN / USMCA review—not an eligibility decision

Canadian or Mexican citizens can opt into possible U.S. TN-role discovery. These are conservative title/duties signals or explicit TN mentions, never an approval or guarantee. Generic sales, management, and product roles are not automatically mapped to TN professions. Citizenship, actual duties, listed profession, required degree/licence or permitted alternative credentials, employer documentation, and a prearranged U.S. position all need independent verification. Employer restrictions are surfaced. Canadian permanent residence alone is insufficient. Working physically from Canada is a separate employment/payroll matter, not TN admission.

Official references: https://www.uscis.gov/working-in-the-united-states/temporary-workers/tn-usmca-professionals and https://www.ecfr.gov/current/title-8/chapter-I/subchapter-B/part-214/section-214.6 . This is informational assistance, not legal advice. Confirm with the employer and a qualified immigration professional.

## Regression tests

`npx playwright test tests/source-guard.spec.ts tests/download-form.spec.ts tests/integrations.spec.ts tests/international-ui.spec.ts tests/job-specific.spec.ts tests/scout.spec.ts tests/tailoring.spec.ts --workers=1`

The tests cover native browser downloads, Browser Use trace capture and session handling, the submit/auto-advance gating in both directions, real application-board/Overview sync, persistence, live public sources, Canada/U.S. filtering, TN caveats, salary currencies, metric validation with a mocked NVIDIA transport, master preservation, and PDF/DOCX signatures and filenames. AI transport tests use fixtures; they do not claim live model validation without a configured key. Browser tests restore their fixtures. PDF extraction can additionally be checked with `pdftotext` to verify reading order and text accessibility.

Overview metrics, per-stage dashboard counts, and the Kanban board are computed from the same saved application records. The dashboard refreshes more frequently while visible and on tab focus; moving or saving a stage updates both views. Closed/rejected applications have their own board column.

## One job brief for resumes, letters, and interview prep

Scout extracts a shared brief from the selected job's actual responsibilities and qualifications, not benefits or generic company text. Resume ranking, cover-letter evidence selection, the Nemotron prompts, and interview questions all use this same brief. The source title, company, URL, requirement excerpts, and posting fingerprint are stored with newly generated documents. A changed posting is flagged for review; no old document is relabeled as job-specific.

The **Interview prep** tab on a job generates a dedicated guide for that role (no application is required first). Each practice question cites a requirement and includes job-specific follow-ups, answer structure, and a relevant original resume/achievement example where supported. Employer questions also refer to the posting. Local mode produces real posting-based questions rather than the former six generic questions. With NVIDIA connected, structured questions are checked against requirement IDs and topic overlap; ungrounded prompts or unsupported numerical targets are replaced with grounded prompts and the guide is labeled accordingly. This mechanical check is not a claim of semantic perfection; review the questions and source excerpts.

Guides are linked to their specific job, named with both company and role, versioned by creation, editable in Documents, and downloadable as PDF, Word, or text. Edits are preserved; generating another guide creates a new version. A limited posting yields a smaller, explicitly limited guide; a posting with no usable duties or qualifications is rejected instead of generating generic or invented advice. Prep questions are for practice and are not predictions of an employer's actual interview.

Additional regression tests in `tests/job-specific.spec.ts` verify that the same candidate receives different resumes, letters, and questions for different job descriptions, that all questions have source links, and that generic model responses are not passed through as job-specific output. The browser test also checks job-linked guide generation, mobile rendering, and role-specific PDF filenames.
