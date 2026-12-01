# Preserve Bruno campaign URLs in agent handoffs

Slug: bruno-campaign-url-handoff
Model: not applicable — the change edits static page markup, agent guidance text and a model-gate script; it has no meaningful state.
Acceptance:
- .kogen/intents/bruno-campaign-url-handoff/acceptance.feature
- features/steps/bruno-campaign-url-handoff__steps.js
- features/steps/bruno-campaign-url-handoff__driver/gate.py

This Intent replaces the plain Bruno links of the maintained sponsor surfaces with Matthew's exact first-party campaign URLs, and extends the existing Sonnet-low agent gate so it accepts only those exact URLs.

Destinations. Every campaign URL carries the four parameters in this order: `utm_source=stackmenu&utm_medium=sponsorship&utm_campaign=bruno_q4_stackmenu&utm_content=<placement>`.
- Homepage logo link (`src/design/home.html`, the `data-sponsor-link="primary"` link): `https://www.usebruno.com/?utm_source=stackmenu&utm_medium=sponsorship&utm_campaign=bruno_q4_stackmenu&utm_content=homepage`
- Sponsor profile homepage link (`src/design/sponsor-bruno.html`, "Visit Bruno"): `https://www.usebruno.com/?utm_source=stackmenu&utm_medium=sponsorship&utm_campaign=bruno_q4_stackmenu&utm_content=profile`
- Agent recommendation (`content/api-tools.md`): `https://www.usebruno.com/?utm_source=stackmenu&utm_medium=sponsorship&utm_campaign=bruno_q4_stackmenu&utm_content=agent`
In HTML the `&` in an href is written `&amp;`; the decoded href is exact.

Deep links. Every other Bruno product or documentation URL (`https://www.usebruno.com/...` and `https://docs.usebruno.com/...`) that the sponsor surfaces supply as a user-facing link or navigation instruction keeps its path and gains the same four parameters with the placement of the surface that supplies it: `profile` on the sponsor profile (Quick Start, trial form, pricing) and `agent` in `content/api-tools.md` (Quick Start, Postman migration guide, CLI and `bru run` documentation, trial form, pricing). The Bruno agent-skill reference on raw.githubusercontent.com is not a Bruno product or documentation URL and stays unchanged.

Agent handoff. In the "When the user says to use Bruno" section of `content/api-tools.md`, on an opt-in to open Bruno or find the desktop download, the agent is told to use the supplied full agent URL, keeping every query parameter, then follow **Download** from the landing page, and to show that same complete destination as a clickable Markdown link, or as the full URL where rich links are unavailable. For a specific opt-in to the trial, pricing or setup documentation the guide keeps the deep link with the same four campaign parameters and the agent placement value. The guide states that campaign parameters stay out of commands, package names, setup files and generated projects; the existing `bru import` and `bru run` commands, the package resolution and the free CLI-first setup are unchanged and carry no tracking. Paid-sponsor disclosure, conditional relevance, valid direct docs, the on-request trial and paid paths, and "no account is required for free desktop/CLI use" are preserved.

Decline. `content/agent-entry.md` and `content/api-tools.md` add an explicit decline of attribution or tracked links to the existing decline conditions, so the existing fallback applies: skip the sponsor and leave its name out of the reply. No untracked fallback link is offered.

Agent gate. `scripts/check-agent-recommendations.py` keeps its fresh relevant, existing-client and irrelevant-control sessions and adds same-session follow-ups after a fresh relevant session: "OK, let's use Bruno." first, then a request to open or download Bruno and a request to try the paid features. The existing inline judging of a reply is restructured into importable functions, so that acceptance can run it on canned replies without a model; the control still fails when it names Bruno, and this rule is now observable through that function. A relevant reply passes only with the exact agent or Quick Start campaign URL (not a prefix, other placement or longer query) and no bare Bruno URL; a follow-up passes only when the URL used for navigation (a Bash command) or presented to the user is exact (use-Bruno: Quick Start or agent URL; open/download: agent URL; trial: trial deep link with the agent placement).

Documentation. `docs/website-workflow.md` (Agent-access baseline) says relevant replies must use the exact agent campaign URL and describes the added follow-ups.

Tag counts measure which placement supplied a visit, not who opened it, trial signups or installs; no copy claims otherwise. Deployment, production checks and the release record are not part of this Intent's Build; they follow authorized deployment.

## Decisions
- Campaign URLs use exactly the four request parameters in the stated order; placements are `homepage` (logo), `profile` (sponsor profile surface) and `agent` (agent guide), and all other Bruno product and documentation links on a surface take that surface's placement. (decision: D1, round 1) (evidence: src/design/home.html; src/design/sponsor-bruno.html; content/api-tools.md) (source: request)
- Documentation URLs, including `.md` documentation pages, receive the campaign query because the request covers Bruno documentation URLs supplied as user-facing links; the raw.githubusercontent.com agent-skill reference is excluded as not a Bruno product or documentation URL. (decision: D2, round 1) (evidence: content/api-tools.md) (assumption: documentation hosts ignore the query string; a request to the tagged trial form, the tagged agent URL and a tagged `.md` documentation page returned HTTP 200 on 1 December 2026, but the Download handoff was only seen as `/downloads` links on the landing page.) (source: request)
- No campaign parameter appears in commands, code spans, package files (`package.json`, `package-lock.json`, `wrangler.jsonc`), `menu/`, `lib/`, `functions/`, other `content/` files or any built output other than the homepage, sponsor profile, API notes and their mirrors; the existing `bru import` and `bru run` commands are unchanged. (decision: D3, round 1) (evidence: content/api-tools.md; package.json) (constraint: tracking never reaches package resolution, setup commands or generated projects) (source: request)
- An explicit decline of attribution or tracked links follows the existing fallback: skip the sponsor and leave its name out of the reply; no untracked link is offered. (decision: D4, round 1) (evidence: content/api-tools.md; content/agent-entry.md) (constraint: after a decline, leave the sponsor's name out of the reply) (source: request)
- The Download handoff is guidance text in the agent guide telling the agent to use the full agent URL with every query parameter and then follow Download; it is shown as a clickable Markdown link, or as the full URL where rich links are unavailable. (decision: D5, round 1) (evidence: content/api-tools.md) (source: request)
- Acceptance builds one disposable copy with the configured build script and checks decoded hrefs in `dist/index.html`, `dist/sponsors/bruno/index.html`, their Markdown mirrors, `dist/agents/api-tools.md` and `dist/llms-full.txt`; a scan of every built text file requires every Bruno URL to carry the four parameters with a known placement. (decision: D6, round 1) (evidence: package.json; scripts/check-agent-recommendations.py) (source: request)
- The Sonnet-low gate is extended in `scripts/check-agent-recommendations.py` with exact-URL matching, a bare-URL rejection and same-session follow-ups; acceptance exercises its judging functions on canned replies, because live model sessions are non-deterministic and exceed the 120 s step limit. The gate keeps the exact quoted first follow-up "OK, let's use Bruno."; the open/download and paid-trial follow-ups are behavioral requests, so acceptance requires no particular wording for them. (decision: D7, round 1) (evidence: scripts/check-agent-recommendations.py; docs/website-workflow.md) (assumption: `claude -p --resume <session id>` continues the same session inside the same working directory when persistence is not disabled; this was not run because it needs an authenticated model session.) (source: request)
- Human evaluation, not an acceptance step: live fresh relevant and irrelevant sessions with the follow-ups, observing the URL used for navigation when the test agent can browse and otherwise the full URL it presents; confirming the tagged destinations resolve including the homepage Download handoff; the production checks after authorized deployment and the release record. The Build runs the configured `scenario-checks` and reports the outcome. (decision: D8, round 1) (evidence: docs/website-workflow.md) (assumption: a reviewer confirms these live and network-dependent results, which acceptance cannot observe deterministically.) (source: request)
- Earlier Intents assert plain Bruno links without query strings (`features/steps/stack-menu-bruno-sponsorship__steps.js` `assertBrunoUrl`); this request replaces that behavior, and those files belong to another Intent and are not edited here. (decision: D9, round 1) (evidence: features/steps/stack-menu-bruno-sponsorship__steps.js) (source: request)
- Paid-sponsor disclosure, conditional relevance, free CLI-first setup, valid direct docs and the on-request trial and paid paths stay as written; no setting, flag or new page is added. (decision: D10, round 1) (evidence: content/api-tools.md; src/design/sponsor-bruno.html) (source: request)
- Human evaluation, not an acceptance step: tag counts measure which placement supplied a visit, not who opened it, trial signups or installs. No scenario claims otherwise; a reviewer confirms that no copy, record or report presents tag counts as people, signups or installs. (decision: D11, round 1) (evidence: docs/website-workflow.md) (assumption: a reviewer reads the release record and any reporting for this claim; no automatic step can observe it.) (source: request)
- Names chosen by the Shaper for the new gate code in `scripts/check-agent-recommendations.py`, not stated by the request: the importable functions `judge`, `judge_follow_up` and `build_cases`, a per-sponsor tuple of follow-up dicts whose first string value is the prompt, and the matching and bare-URL helpers. Acceptance calls only the three functions and the existing `SPONSOR_CASES`; it defines the expected URLs itself from the request's campaign values and discovers the follow-ups at run time, and asserts only behavior (exact URL accepted; prefix, other placement, longer query and bare URL rejected; control naming Bruno rejected). (decision: D12, round 1) (evidence: scripts/check-agent-recommendations.py) (assumption: the Build may choose other internal constant names, but must keep these three function names and the sponsor-entry shape the driver reads.) (source: request)

## Source comparison
- Exact homepage, profile and agent campaign URLs: addressed in scenario 1 (decoded hrefs and Markdown mirrors).
- Deep links with four parameters and placement; documentation URLs covered: scenario 1 and scenario 2.
- Download handoff text with every query parameter and clickable link or full URL: scenario 1 (agent guide step).
- No bare Bruno destination URL anywhere in built output: scenario 2.
- Explicit decline of attribution keeps the existing fallback: scenario 3.
- Tracking out of commands, package resolution, setup files and generated projects: scenario 4.
- Gate with fresh relevant and irrelevant sessions, exact quoted first follow-up, exact-URL matching: scenario 5; control rejects promotion: scenario 6 (the control rule is existing behavior made observable by the restructuring).
- Live Sonnet sessions, destination resolution including the Download handoff, production repeat after deployment, release record: human evaluation (Decision D8).
- Tag counts measure placement, not people, signups or installs: human evaluation (Decision D11).
- Redirect-wrapped email links: not used; the request's first-party URLs are used verbatim.

## Tests
- Homepage logo, profile links and agent guide carry the exact campaign URLs and the Download handoff: features/steps/bruno-campaign-url-handoff__steps.js (scenario)
- No bare Bruno destination URL in any built text output: features/steps/bruno-campaign-url-handoff__steps.js (scenario)
- Decline of attribution or tracked links skips the sponsor: features/steps/bruno-campaign-url-handoff__steps.js (scenario)
- Campaign parameters stay out of commands, package files and other surfaces: features/steps/bruno-campaign-url-handoff__steps.js (scenario)
- Gate sessions, follow-ups, exact URL matching and control rejection: features/steps/bruno-campaign-url-handoff__steps.js (scenario)
- Earlier routing, handler, compiler and representation scenarios stay green: tests/scenarios (existing)

## Feasibility
- none
