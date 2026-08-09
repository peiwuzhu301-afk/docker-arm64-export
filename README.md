# job-apply-tool

Browser-automation helper that fills job-application / campus-recruitment resume
forms on ATS portals (Lenovo `talent.lenovo.com.cn`, Shopee via Mokahr
`app.mokahr.com`, …) from a **local, verified** profile — then **stops before
the final submission**. No invented facts, no premature Submit.

Built on [opencode](https://opencode.ai) + the Playwright MCP browser bridge.

> ⚠️ **Privacy first.** All personal data lives in `profile.yaml` / `resume.md` /
> `resume.pdf`, which are git-ignored. Nothing in this repo (scripts, plans,
> skill docs) contains or commits personal information.

## What it does

- Reads the applicant's facts from `profile.yaml` + `resume.md` (single source of truth).
- Generates per-site, per-section browser scripts (`plans/<site>/*.mjs`).
- Executes them through Playwright on the logged-in page to bulk-fill ordinary
  ATS fields (name, contact, education, internships, projects, skills, self-description…).
- Leaves safety-sensitive decisions (login, MFA, CAPTCHA, legal checkboxes,
  final review, **final submit**) to the human.

## How it works

```
profile.yaml  +  resume.md  +  resume.pdf
        │
        ▼
python scripts/facts.py ──────────► facts.json     (structured facts)
        │
        ▼
python scripts/plan.py ───────────► plans/<site>/*.mjs
                                     (self-contained bulk-fill scripts)
        │
        ▼
opencode + Playwright MCP ─────────► inject.mjs (window.__lh helpers + __F facts)
                                     then section plans fill the live form
```

### Fast-path execution (Lenovo example)

1. `python scripts/facts.py`
2. `python scripts/plan.py`
3. On the logged-in resume page, `browser_evaluate` `plans/lenovo/inject.mjs`
   (injects `window.__lh` helpers + `window.__F` facts once).
4. `browser_evaluate` each section plan
   (`personal | education | internship | project | skills | other`) — each does
   scan → bulk fill → verify and returns compact JSON.
5. Read-only check with `plans/lenovo/scan.mjs`.
6. Upload the PDF via Playwright's `drop`/`upload` tool, then `plans/lenovo/upload.mjs`.

What still needs the LLM: unknown/unmapped fields, open-ended questions
("why this role") built from the 2–3 most relevant facts, and any
safety-sensitive question without an explicit `profile.yaml` value.

## Requirements

- Python 3.10+
- [opencode](https://opencode.ai)
- Playwright MCP server (used via `opencode.json`):
  - `@playwright/mcp` (Node), or the Playwright MCP Python package
- A Chromium-based browser (e.g. Edge/Chrome) logged into the target ATS.

## Setup

```bash
git clone https://github.com/<you>/job-apply-tool
cd job-apply-tool

# Python deps for the facts/plan pipeline
python -m pip install -r requirements.txt

# Provide your data (git-ignored)
cp examples/profile.example.yaml profile.yaml     # fill in your real facts
cp examples/resume.example.md    resume.md        # your markdown resume
# optional: resume.pdf for the upload step

# Configure the Playwright MCP bridge (already shipped in opencode.json)
```

`opencode.json` wires the local Playwright MCP server to the `msedge` browser:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "playwright": {
      "type": "local",
      "command": ["npx", "-y", "@playwright/mcp@latest",
                  "--extension", "--browser", "msedge", "--snapshot-mode", "none"],
      "enabled": true
    }
  }
}
```

## Usage

1. Open the target ATS resume/application page in your browser (logged in).
2. Run opencode in this folder.
3. Trigger the `/apply` command (see `.opencode/commands/apply.md`) or ask the
   assistant to "fill this application".
4. Let it fill the safe fields, upload your PDF, and navigate non-final steps.
5. **You** complete login/CAPTCHA, review every field, and press the final Submit.

## Adding a new ATS site

1. Add a site flow note under `.opencode/skills/job-apply/FLOW-<Site>.md`
   (read it during the fill session).
2. Write a browser-helper module under `scripts/lib/` for the site's DOM
   (mirror `lenovo_helpers.js`).
3. Extend `scripts/plan.py` with a section builder for the new site.
4. Run `facts.py` + `plan.py` and execute the generated plans on the live page.

## Safety rules (hard constraints)

- Never click a control that finalizes the application
  (`Submit`, `Submit Application`, `Apply Now` as the final action, …).
- Never infer answers to sensitive questions (visa/sponsorship, citizenship,
  salary, gender, disability, criminal history, legal attestations, e-signature,
  background-check authorization) unless `profile.yaml` states them explicitly.
- Never accept consent / legal checkboxes without explicit user confirmation.
- Never fabricate facts, metrics, employers, or dates missing from the sources.

## Project layout

```
job-apply-tool/
├── opencode.json                     # Playwright MCP bridge config
├── requirements.txt                  # Python deps
├── examples/
│   ├── profile.example.yaml          # profile template (placeholders)
│   └── resume.example.md             # resume template (placeholders)
├── scripts/
│   ├── facts.py                      # profile/resume → facts.json
│   ├── plan.py                       # facts.json → plans/<site>/*.mjs
│   ├── extract_resume.py             # resume.pdf → plain text (helper)
│   └── lib/
│       └── lenovo_helpers.js         # Lenovo DOM helpers (inlined into inject.mjs)
└── .opencode/
    ├── commands/
    │   └── apply.md                  # the /apply command
    └── skills/job-apply/
        ├── SKILL.md                  # the filling workflow
        └── FLOW-Lenovo.md            # Lenovo site-specific notes
```

## License

[MIT](./LICENSE)
