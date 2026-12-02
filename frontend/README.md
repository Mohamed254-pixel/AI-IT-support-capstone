# Resolve — IT support, simplified

An interactive frontend prototype for the **Multi-Agent AI System for IT Support**
capstone. Built with Next.js App Router, React, TypeScript, Tailwind CSS, and Lucide.
The Python backend is independent and unchanged.

## Start locally

Use Node.js 22 LTS or newer (verified with Node 24) and npm:

```sh
cd frontend
npm ci
npm run dev
```

Open <http://127.0.0.1:3000>. No `.env`, database, API key, or FastAPI server is needed.
The development server binds to loopback only. For production locally:

```sh
npm run build
npm start
```

## Pages and interactions

| Route        | Features                                                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`          | Local ticket counts, illustrative weekly chart with period selection, sample AI performance, recent tickets/activity, common issues, JSON ticket export                                            |
| `/chat`      | Suggested topics, typed messages, deterministic replies, typing indicator, troubleshooting cards, source links, workflow previews, resolution feedback, local escalation tickets, new conversation |
| `/tickets`   | Search by ID/title/team, combined status/category filters, details, deep links, validated mock ticket creation                                                                                     |
| `/knowledge` | Search, category filters, six sample articles, detail dialogs, helpful feedback, article deep links                                                                                                |
| `/status`    | Five simulated services, illustrative uptime histories, expandable incident, sample refresh feedback                                                                                               |
| `/settings`  | Local profile, notification indicator, agent-panel preference, compact tables, save and reset confirmation                                                                                         |

Shared navigation includes a desktop sidebar, mobile navigation dialog, desktop
knowledge search, notifications, workspace information, and help resources. Native
modal dialogs support focus handling and Escape. Keyboard focus indicators,
reduced-motion support, accessible control names, and keyboard chat submission are
included. Enter sends; Shift+Enter adds a line. Mobile tables scroll internally.

## What is simulated

- No LLM, LangGraph, RAG search, embeddings, ChromaDB, MCP tool, or backend request runs.
- Chat uses keyword classification and fixed sample guides. Unknown questions receive
  a clarification prompt. Identical messages produce identical replies.
- Agent activity is a timer-based illustration, clearly labeled as simulated.
- Diagnostic previews show sample results without inspecting devices or networks.
- Ten fictional tickets and six sample articles seed the workspace. New tickets and
  escalation requests stay in this browser and never contact an IT team.
- Dashboard ticket counts derive from current local tickets. Trends, AI performance,
  activity notifications, and service health are separately labeled illustrative data.
- Profiles do not authenticate users. The notification preference controls only the
  sample unread indicator and sends no notifications.

Tickets, conversations/feedback, and saved preferences persist in `localStorage`
under `resolve-capstone-demo-v1`. Article feedback and service refresh feedback
last for the current page session. Reset in Settings restores the original data.
If browser storage is unavailable, the app works in memory for the current session.
Do not enter real credentials or company information.

## Structure

```text
frontend/
├── .gitignore
├── .prettierignore
├── AGENTS.md                 # Next.js-generated development guidance
├── README.md
├── docs/api-contracts.md
├── e2e/support.spec.ts
├── eslint.config.mjs
├── next-env.d.ts
├── next.config.ts
├── package.json
├── package-lock.json
├── playwright.config.ts
├── postcss.config.mjs
├── tsconfig.json
├── vitest.config.ts
└── src/
    ├── app/
    │   ├── globals.css
    │   ├── icon.svg
    │   ├── layout.tsx
    │   ├── not-found.tsx
    │   ├── page.tsx
    │   ├── chat/page.tsx
    │   ├── tickets/page.tsx
    │   ├── knowledge/page.tsx
    │   ├── status/page.tsx
    │   └── settings/page.tsx
    ├── components/
    │   ├── agent-panel.tsx
    │   ├── app-shell.tsx
    │   ├── demo-provider.tsx
    │   ├── demo-provider.test.tsx
    │   ├── tickets.tsx
    │   └── ui.tsx
    ├── data/mock-data.ts
    ├── lib/
    │   ├── demo-api.ts
    │   ├── demo-api.test.ts
    │   └── types.ts
    └── test/setup.ts
```

`node_modules/`, `.next/`, screenshots, browser reports, and test results are generated
and ignored. The lockfile supports reproducible installs. Empty `public/` is reserved
for future static assets.

## Checks

```sh
npm run build
npm run typecheck
npm run lint
npm run format:check
npm test
npx playwright install chromium
npm run test:e2e
```

Vitest covers chat classification, references, unknown questions, ticket IDs,
validation/routing, filters, persistence, invalid JSON recovery, and reset.
Playwright starts a dev server when needed or reuses port 3000. It tests desktop
and mobile interactions, runtime exceptions, screenshots, and overflow down to
320px. Screenshots go to ignored `screenshots/`; failures go to `test-results/`.
Run checks sequentially after the build generates route types.

The current Next.js lint preset has transitive plugins that require ESLint 9.
That version emits an installation deprecation warning; ESLint 10 currently causes
peer-dependency conflicts with those plugins. Upgrade the preset and plugins
together when compatible releases are available. This does not affect app runtime.

## Team integration

Keep samples in `src/data/`, reusable UI in `src/components/`, and types and pure
logic in `src/lib/`. `DemoProvider` owns local mutations and persistence. Components
currently use local data and this provider; no environment switch enables live systems.

See [proposed API contracts](docs/api-contracts.md). Agree on them with the backend,
agent, workflow/MCP, and testing owners before adding an HTTP adapter. Authentication,
authorization, real agents, safe tool execution, measured performance, and broader
accessibility/browser audits remain future work.

Work belongs on `feature/frontend`; merging or publishing requires owner approval.
