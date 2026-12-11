# The Hive: Study Plan

A guide to learning this project. Everything here was checked against the code, and each section names the file it comes from.

- **Part A**: what the app is and its tech stack
- **Part B**: architecture (layers, folders, data, API)
- **Part C**: workflows (login, create, negotiate, run, end, renew, AI, notifications)
- **Part D**: which pages to study, in order
- **Part E**: 7-day study plan with checks

> Diagrams use **Mermaid**. They render on GitHub and in VS Code with the *Markdown Preview Mermaid Support* extension.

> ⚠️ **`ARCHITECTURE.md` is out of date.** It describes `/login`, `/register`, NextAuth, password reset and a `newcontract` page. None of these exist. Login is **Clerk**, and contracts are created at `create-contract`. Use this file instead.

---

# Part A: What the app is

**The Hive** is a contract platform with two people on every contract:

| Role | Who | In code |
|---|---|---|
| **Owner** | creates the contract | `Contract.ownerId` (Clerk ID) |
| **Party B** | the person it is sent to, identified by email | `Contract.partyB_Email`, and later `partyB_ClerkId` |

Code calls these two the **sides**: `"owner"` and `"partyB"` (`lib/contractLifecycle.ts → sideOf()`).

What a user can do:

1. Create a contract from a template with a 5-step wizard (AI can reword fields)
2. Send it to Party B by email
3. Negotiate **turn by turn**: propose edits, reject them, see diffs between versions, discuss in threads
4. Both approve the same version, and the contract becomes **active**
5. Track payment milestones and deadlines, and record payments
6. **Complete** it (both confirm, all paid) or **terminate** it (both agree)
7. **Renew** it, which creates a new linked contract
8. Separate tools: **AI Contract Analyzer** (upload a PDF), **risk check** per contract, **Hive AI chat** about your contracts

### Tech stack

| Layer | Technology | Where |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript | `app/` |
| Styling | Tailwind CSS 4, `lucide-react` | `app/globals.css` |
| Auth | **Clerk** | `proxy.ts`, `app/layout.tsx` |
| Database | **MongoDB Atlas** + Mongoose (db name `the_hive`) | `db/`, `lib/db.ts` |
| Vector search | Atlas `$vectorSearch` on index `hive_index` | `db/controllers/chatController.ts` |
| AI (Gemini) | embeddings (`gemini-embedding-001`), chat, field rewording | `lib/gemini.ts`, `lib/contract-templates/service-agreement/geminiClient.ts` |
| AI (custom model) | a self-hosted model server used for analysis (`CUSTOM_MODEL_ENDPOINT`) | `app/api/ai/analyze-stream/route.ts`, `lib/customAIClient.ts` |
| PDF | `unpdf` / `pdf-parse` read PDFs; `generate-pdf` builds the PDF | `lib/contractExtraction.ts` |
| Exchange rates | frankfurter.dev | `lib/fx.ts` |

### Environment variables you need (`.env.local`)

`MONGODB_URI`, the Clerk keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`), `GEMINI_API_KEY`, and `CUSTOM_MODEL_ENDPOINT`. The last is optional; without it the code falls back to a default server.

---

# Part B: Architecture

## B1. Layers

```mermaid
flowchart TB
    subgraph Browser
        L["Landing page /"]
        D["Dashboard pages<br/>app/(protected)/dashboard/*"]
        C["Shared UI<br/>components/contract/*"]
    end

    PX["proxy.ts<br/>Clerk middleware<br/>public: / and /api/webhook/clerk"]

    subgraph Server["Next.js server"]
        PL["(protected)/layout.tsx<br/>syncUser() upserts User"]
        API["Route handlers<br/>app/api/**/route.ts"]
        LIB["Business logic<br/>lib/*.ts"]
    end

    subgraph Data
        M[("MongoDB Atlas<br/>db/models/*")]
        VS[("Vector index<br/>hive_index")]
    end

    subgraph External
        CK["Clerk"]
        GM["Google Gemini"]
        CM["Custom model server"]
        FX["frankfurter.dev"]
    end

    L --> PX
    D --> PX
    C --> PX
    PX -- "not signed in" --> CK
    PX --> PL
    PX --> API
    API --> LIB
    LIB --> M
    M --- VS
    LIB --> GM
    API --> CM
    LIB --> FX
    CK -- "webhook user.created" --> API
```

**The rule:** pages are client components that call `fetch("/api/...")`. Route handlers check the user with Clerk `auth()`, use `lib/` for the rules, and save with Mongoose. Pages never touch the database directly. The one exception is `syncUser()` in the protected layout.

## B2. Folder map

```
The-Hive/
├── proxy.ts                         Clerk middleware (Next 16's name for middleware.ts)
├── app/
│   ├── layout.tsx                   <ClerkProvider>, font, globals.css
│   ├── error.tsx, not-found.tsx
│   ├── (landing)/                   public page "/"   (_components/, _site/)
│   ├── (protected)/
│   │   ├── layout.tsx               await syncUser()
│   │   └── dashboard/
│   │       ├── layout.tsx           shell: Sidebar + BottomNav + <main id="app-main">
│   │       ├── page.tsx             Overview
│   │       ├── mycontracts/
│   │       │   ├── page.tsx         list of all your contracts
│   │       │   ├── create-contract/ wizard (_context, _components, step-1..5, preview)
│   │       │   ├── draft/[contractname]/        status draft
│   │       │   ├── negotiate/[contractname]/    sent_for_review / in_negotiation / locked
│   │       │   ├── onprogress/[contractname]/   active
│   │       │   └── other/[contractname]/        completed / terminated
│   │       ├── requests/  deadlines/  notifications/  settings/
│   │       ├── other/               AI Contract Analyzer (not "other contracts")
│   │       └── lifecycle/           redirect only, to /dashboard/deadlines
│   └── api/                         backend (see B5)
├── components/
│   ├── Sidebar.tsx, BottomNav.tsx
│   ├── dashboard/                   ContractCard, ContractTable, contractStatus.ts
│   ├── contract/                    ContractDetailsView, DocumentView, DiffView, RiskDetectView,
│   │                                SharedConversation, LifecycleTimeline, RenewDialog, ui.tsx ...
│   └── preferences/PreferencesProvider.tsx
├── lib/                             rules and helpers (see B4)
├── db/
│   ├── index.ts                     connectDB()
│   ├── models/                      Mongoose schemas (see B3)
│   ├── controllers/chatController.ts   Hive AI: vector search + Gemini
│   └── seed.ts                      npm run seed
├── types/                           contract.ts, conversation.ts, notification.ts
└── scripts/                         one-off maintenance (skip)
```

Skip while learning: `tmp/`, `tmp_diagnostic*.js`, `test-db.ts`, `changes.txt`, `seed_error.log`, `scripts/`.

## B3. Data model

```mermaid
erDiagram
    USER ||--o| CLIENT_PROFILE : "has"
    USER ||--o| CONTRACT_PROFILE : "has"
    CONTRACT }o--|| CLIENT_PROFILE : "client"
    CONTRACT }o--|| CONTRACT_PROFILE : "contractor"
    CONTRACT ||--o| FINANCIAL : "payments"
    CONTRACT ||--o| CONVERSATION : "threads"
    CONTRACT ||--o{ CONTRACT : "renewedTo / renewedFrom"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ RISK_REPORT : "uploads"

    USER {
        string clerkId
        string email
        object preferences "currency, locale"
    }
    CONTRACT {
        string ownerId "Clerk ID"
        string contractId
        string contractStatus
        string contractContent "full text"
        string partyB_Email
        string partyB_ClerkId
        string currentTurn "owner or partyB"
        bool ownerAgreed
        bool partyBAgreed
        array versionHistory
        array lifecycle "event log"
        array embeddings "Gemini vector"
    }
    FINANCIAL {
        number totalAmount
        string currency
        array milestones "title, amount, dueDate, isPaid"
        array transactions
        string paymentStatus
    }
    CONVERSATION {
        string contractId
        array threads "subject + messages"
    }
```

The important fields on `db/models/Contract.ts`:

| Field | Meaning |
|---|---|
| `contractStatus` | `draft`, `sent_for_review`, `in_negotiation`, `locked`, `active`, `completed` or `terminated` |
| `currentTurn` | who may propose the next edit |
| `ownerAgreed` / `partyBAgreed` | both true means the contract activates |
| `ownerRequestedCompletion/Termination`, `partyBRequested...` | the two halves of a mutual request |
| `versionHistory[]` | every full text version (`revision`, `action`: created, edited, proposed_edit, reverted, accepted, renewed) |
| `lifecycle[]` | log of every action (`type`, `at`, `by`, `from`, `to`, `note`) and the source of the timeline UI |
| `renewedFrom` / `renewedTo[]` | links in a renewal chain |
| `embeddings` | set automatically by a **pre-save hook** (Gemini) for Hive AI search |

## B4. The `lib/` files that matter

| File | Job |
|---|---|
| ⭐ `contractLifecycle.ts` | The rule table: **which action, from which status, by which side**. Contains `canDo()`, `transition()` (changes the status and writes to the log), `sendForReview()` and `buildTimeline()` |
| ⭐ `contractAuth.ts` | `getContractAndRole(id, clerkId)` finds the contract **only if you are a party** and returns your role |
| `contractVersions.ts` | Versions like git commits, and a Myers line diff with word highlights |
| `mutualRequest.ts` | "Both must ask" logic for completion and termination |
| `renewContract.ts` | Creates the renewal contract and copies its payments |
| `contractNotify.ts` → `notificationService.ts` | Rebuilds both parties' notifications after an action |
| `userContracts.ts` | The contract list for a user (shared by `/api/contracts` and `/api/overview`). Also **links Party B**: sets `partyB_ClerkId` when the email matches |
| `contract-templates/registry.ts`, `logic-registry.ts` | Template list (for the UI) and template generators (for the server) |
| `contract-templates/service-agreement/*` | The only template: structure, placeholders, clauses, rules, `generator.ts` |
| `contractExtraction.ts` | Extracts text from an uploaded PDF or TXT (server action) |
| `currency.ts`, `fx.ts`, `preferences*.ts` | Money formatting and conversion, user display preferences |
| `gemini.ts`, `customAIClient.ts` | AI clients |

## B5. API map (`app/api/`)

The second column says which UI calls the route. Routes marked "not called by UI" exist, but no page uses them.

| Route | Method(s) | Called from | Does |
|---|---|---|---|
| `contract/save` | POST | wizard preview | generates the text from the template and creates a **draft** + profiles + finance |
| `contract/refine-field` | POST | `FormField.tsx` (wizard) | Gemini rewords one field |
| `contract/generate-pdf` | GET/POST | preview, `DocumentView`, `ContractCard` | PDF of a contract |
| `contracts` | GET | My Contracts | your contracts (`lib/userContracts.ts`) |
| `contracts/terminated` | GET/DELETE | My Contracts | terminated list / clean-up |
| `contracts/requests` | GET | Requests | sent and received contracts still in progress |
| `contracts/[id]` | GET | every contract page | contract + role + `timeline` + `canRenew` / `canDelete` |
| `contracts/[id]` | PUT | draft edit, negotiate editor | edit a draft, **or propose** in negotiation |
| `contracts/[id]` | DELETE | draft / other pages | owner deletes a draft or a terminated contract |
| `contracts/[id]/invite` | POST | draft page | **send** to Party B |
| `contracts/[id]/agree` | POST | negotiate editor | **approve** |
| `contracts/[id]/reject` | POST | negotiate editor | **reject** their edit, or take back your approval |
| `contracts/[id]/cancel` | POST | Requests page | owner **withdraws** to draft, or takes back an approval |
| `contracts/[id]/terminate` | POST | negotiate editor | **exit the deal** (during negotiation only) |
| `contracts/[id]/request-completion` | POST | active page | mutual completion |
| `contracts/[id]/request-termination` | POST | active page | mutual termination |
| `contracts/[id]/renew` | POST | `RenewDialog.tsx` | renewal |
| `contracts/[id]/finance/pay` | POST | active page | record that a milestone was paid |
| `contracts/[id]/reembed` | POST | draft edit | recompute the embedding |
| `contracts/[id]/conversation` (+ `threads`, `messages`) | GET/POST/… | `SharedConversation`, `ContractDetailsView` | threads between the parties |
| `contracts/[id]/lock`, `contracts/[id]/sign` | POST | **not called by UI** (legacy) | old lock-then-sign flow |
| `chat` | POST | My Contracts, `ContractDetailsView` | **Hive AI**: vector search + Gemini |
| `ai/analyze-stream` | POST | AI Analyzer, `RiskDetectView` | streams analysis from the custom model |
| `ai/contract-chat`, `upload/analyze` | POST | **not called by UI** | older AI endpoints |
| `overview` | GET | Overview | dashboard numbers |
| `deadlines` | GET | Deadlines | unpaid milestones + deadlines + totals |
| `notifications`, `notifications/mark-all-read` | GET/POST | Notifications | list / mark read |
| `notifications/generate`, `notifications/assign-test` | POST | **not called by UI** | rebuild all / test data |
| `me` | GET | wizard context, `UserContext` | current user + profiles |
| `settings` | GET/PUT | `PreferencesProvider`, Settings | currency and locale |
| `webhook/clerk` | POST | Clerk (public) | creates the `User` on sign-up |

### The pattern every contract action follows

Example: `app/api/contracts/[id]/agree/route.ts`.

```mermaid
sequenceDiagram
    autonumber
    participant UI as Page (client)
    participant R as route.ts
    participant CK as Clerk auth()
    participant A as lib/contractAuth
    participant LC as lib/contractLifecycle
    participant DB as MongoDB
    participant N as lib/contractNotify

    UI->>R: POST /api/contracts/{id}/agree
    R->>CK: who is calling?
    CK-->>R: clerkId (or 401)
    R->>A: getContractAndRole(id, clerkId)
    A->>DB: find contract where you are owner / partyB
    A-->>R: contract + role (or 404)
    R->>LC: canDo(doc, "approve", side)
    LC-->>R: ok, or error + 409/403
    R->>R: change fields (ownerAgreed, ...)
    R->>LC: transition(doc, "approve", clerkId, {to?})
    R->>DB: doc.save()  (pre-save hook refreshes the embedding)
    R->>N: notifyParties(doc)
    R-->>UI: JSON { status, message }
```

Once you understand this one route, `reject`, `cancel`, `terminate`, `invite` and the `request-*` routes read the same way.

---

# Part C: Workflows

## C1. Login and user sync

```mermaid
sequenceDiagram
    participant B as Browser
    participant P as proxy.ts
    participant CK as Clerk
    participant W as /api/webhook/clerk
    participant L as (protected)/layout.tsx
    participant DB as MongoDB

    B->>P: GET /dashboard
    P->>CK: signed in?
    alt not signed in
        P-->>B: redirect to Clerk sign-in
        B->>CK: sign up / sign in
        CK->>W: user.created webhook
        W->>DB: User.create({ clerkId, email })
    end
    B->>L: render protected page
    L->>DB: syncUser(): upsert User, set lastSeen
```

Files: `proxy.ts`, `app/api/webhook/clerk/route.ts`, `lib/syncUser.ts`.

## C2. Contract lifecycle (the core)

Source: `lib/contractLifecycle.ts` (the `RULES` table) plus the routes in B5.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> draft: create (wizard save) or renew
    draft --> sent_for_review: send (owner, needs Party B email)
    sent_for_review --> draft: withdraw (owner, if Party B has not approved)
    in_negotiation --> draft: withdraw (owner, if Party B has not approved)
    sent_for_review --> in_negotiation: propose (side whose turn it is)
    in_negotiation --> in_negotiation: propose / reject / withdraw approval
    sent_for_review --> active: approve, when both agree
    in_negotiation --> active: approve, when both agree
    sent_for_review --> terminated: exit the deal (either)
    in_negotiation --> terminated: exit the deal (either)
    active --> completed: both confirm, all payments paid
    active --> terminated: both ask to end
    completed --> [*]
    terminated --> [*]
```

**Legacy path** (still in the rules, but no page calls it): `in_negotiation` → **lock** (owner, after Party B agreed) → `locked` → **sign** (Party B) → `active`.

### Who may do what (`RULES`)

| Action | Allowed from | Who | Route | Result |
|---|---|---|---|---|
| `edit_draft` | draft | owner | `PUT [id]` | text/fields change, version `edited` |
| `send` | draft | owner | `invite` | → `sent_for_review`; owner counts as agreed; turn → Party B |
| `withdraw` | review, negotiation | owner (only if Party B **hasn't** approved) | `cancel` | → `draft`, approvals cleared |
| `propose` | review, negotiation | **side whose turn it is** | `PUT [id]` | → `in_negotiation`; proposer agreed, other side reset; turn flips |
| `approve` | review, negotiation | either (once per version) | `agree` | both agreed → **`active`** (logged as `activate` by system) |
| `reject` | review, negotiation, locked | either | `reject` | see below |
| `end_negotiation` | review, negotiation, locked | either | `terminate` | → `terminated` ("exit the deal") |
| `request_completion` | active | either | `request-completion` | both asked **and** all milestones paid → `completed` |
| `request_termination` | active | either | `request-termination` | both asked → `terminated` |
| `renew` | active, completed, terminated | **either** | `renew` | new contract; the old one keeps its status |
| `delete` | draft, terminated | owner | `DELETE [id]` | not allowed if the contract is in a renewal chain |
| `lock` / `sign` | negotiation / locked | owner / Party B | `lock` / `sign` | legacy |

`completed` and `terminated` are **closed**: read-only and never reopened.

## C3. The negotiation loop (turns and approvals)

```mermaid
flowchart TD
    S["Owner sends<br/>ownerAgreed = true<br/>turn = partyB"] --> T{"Whose turn?"}
    T -->|"my turn"| CH{"What do I do?"}
    CH -->|"Approve"| AP["myAgreed = true"]
    AP --> BOTH{"Both agreed?"}
    BOTH -->|"yes"| ACT["status = active<br/>version 'accepted'"]
    BOTH -->|"no"| WAIT["wait for the other side"]
    CH -->|"Edit + propose"| PR["new version 'proposed_edit'<br/>I agree, they reset<br/>turn = other side<br/>status = in_negotiation"]
    PR --> T
    CH -->|"Reject their edit"| RJ["text goes back to previous version<br/>version 'reverted'<br/>I agree, turn = other side"]
    RJ --> T
    CH -->|"Exit the deal"| X["status = terminated"]
    WAIT --> T
```

`reject` has two behaviours (`app/api/contracts/[id]/reject/route.ts`):

- **It's my turn and the latest version is their proposal** → the text reverts to the previous version, this counts as my approval, and the turn goes to them.
- **Otherwise** → I only take back my own approval, and the turn comes to me.

The **turn** only limits *proposing*. Either side can approve whenever they haven't already approved this version.

## C4. Creating a contract (wizard)

```mermaid
flowchart LR
    A["create-contract<br/>pick template"] --> S1["step-1<br/>Client, Contractor"]
    S1 --> S2["step-2<br/>Agreement, Timeline"]
    S2 --> S3["step-3<br/>Contract value, Terms"]
    S3 --> S4["step-4<br/>Confidentiality, Liability"]
    S4 --> S5["step-5<br/>Notices, Signatories"]
    S5 --> P["preview"]
    P -->|"POST /api/contract/save"| SV["generate text from template<br/>Contract.create(status draft)<br/>+ profiles + Financial"]
    SV --> MC["/dashboard/mycontracts"]
    S1 -.->|"AI reword a field"| RF["/api/contract/refine-field<br/>(Gemini)"]
```

- Wizard state lives in `create-contract/_context/ContractContext.tsx` and is **saved in localStorage**, so a half-finished draft survives a page reload.
- The text is built on the server by `lib/contract-templates/service-agreement/generator.ts` (via `logic-registry.ts`).
- A draft is then edited at `draft/[id]/edit` and sent from `draft/[id]`.

## C5. Which page opens a contract

`components/dashboard/contractStatus.ts → getContractHref()`

| Status | Opens at | What you do there |
|---|---|---|
| `draft` | `mycontracts/draft/[id]` | review, **edit**, enter Party B's email and **send**, delete |
| `sent_for_review`, `in_negotiation`, `locked` | `mycontracts/negotiate/[id]` | read it; the **`/negotiate`** sub-page is the editor (propose / approve / reject / exit) |
| `active` | `mycontracts/onprogress/[id]` | payments, ask to complete or end, renew |
| `completed`, `terminated`, other | `mycontracts/other/[id]` | read-only record, renew, delete (terminated) |

Every stage also has `/document`, `/conversation` and `/riskdetect` sub-pages. They are thin wrappers around `DocumentView`, `SharedConversation` and `RiskDetectView`.

**How Party B gets access:** the contract is found by `partyB_Email`. The first time Party B loads their contract list, `lib/userContracts.ts` stores their `partyB_ClerkId`. Party B **cannot see drafts** (`GET /api/contracts/[id]` hides `draft` from Party B).

## C6. Active contract: payments, completion, termination, renewal

```mermaid
flowchart TD
    A["active contract"] --> PAY["Contractor records a payment<br/>POST finance/pay<br/>milestone isPaid = true + transaction"]
    A --> RC["One side asks to complete"]
    RC --> CHK{"All milestones paid?"}
    CHK -->|"no"| E1["409: payments still due"]
    CHK -->|"yes"| W1{"Other side already asked?"}
    W1 -->|"no"| WT1["wait (can withdraw the request)"]
    W1 -->|"yes"| DONE["status = completed"]
    A --> RT["One side asks to end"]
    RT --> W2{"Other side already asked?"}
    W2 -->|"no"| WT2["wait (can withdraw the request)"]
    W2 -->|"yes"| END["status = terminated"]
    A --> RN["Renew"]
    DONE --> RN
    END --> RN
    RN --> NEW["NEW contract: draft or sent_for_review<br/>renewedFrom = old, old.renewedTo += new<br/>milestones copied unpaid, dates shifted<br/>old contract status unchanged"]
```

Rules from `lib/renewContract.ts`: only **one open renewal** at a time, and **whoever renews owns** the new contract.

## C7. AI features

| Feature | Page / component | Route | Engine |
|---|---|---|---|
| **Hive AI chat** (ask about your contracts) | My Contracts, `ContractDetailsView` | `/api/chat` → `db/controllers/chatController.ts` | Gemini embedding of the question → Atlas `$vectorSearch` (`hive_index`) over contracts you can access → Gemini answer (RAG) |
| **AI Contract Analyzer** (upload a PDF) | `/dashboard/other` | text via `lib/contractExtraction.ts`, then `/api/ai/analyze-stream` | custom model server, streamed per section (`CHUNK_START` / `CHUNK_END`) |
| **Risk check** (one contract) | `[stage]/[id]/riskdetect` → `RiskDetectView` | `/api/ai/analyze-stream` | same custom model, using the contract's text |
| **Reword a field** | wizard `FormField` | `/api/contract/refine-field` | Gemini |
| **Embeddings** | automatic | `Contract` pre-save hook, `[id]/reembed` | `gemini-embedding-001` |

```mermaid
sequenceDiagram
    participant U as User
    participant API as /api/chat
    participant G as Gemini
    participant DB as Atlas (hive_index)
    U->>API: prompt (+ optional contractId)
    API->>G: embed(prompt)
    G-->>API: vector
    API->>DB: $vectorSearch, limited to your contracts
    DB-->>API: matching contracts
    API->>G: prompt + matched contract text
    G-->>API: answer
    API-->>U: answer
```

## C8. Notifications

- Notifications are **not pushed live**. After every lifecycle action, the route calls `notifyParties(doc)` (`lib/contractNotify.ts`), which runs `generateUserNotifications()` (`lib/notificationService.ts`) for the owner and Party B. That function rebuilds their alerts (requests, payments due, updates).
- The Notifications page reads `/api/notifications` and can mark all as read.
- More detail: `NOTIFICATION_SYSTEM_FLOW.md`.

---

# Part D: Pages to study

The 37 `page.tsx` files come down to about 15 real screens.

## ⭐ Must study, in this order

| # | URL | File (under `app/(protected)/dashboard/` unless shown) | Learn |
|---|---|---|---|
| 1 | `/` | `app/(landing)/page.tsx` | what the product promises |
| 2 | `/dashboard` | `page.tsx` | Overview, `/api/overview` |
| 3 | `/dashboard/mycontracts` | `mycontracts/page.tsx` | list, filters, status → URL, Hive AI |
| 4 | `/dashboard/mycontracts/create-contract` | `mycontracts/create-contract/page.tsx` | template picker, resuming a draft |
| 5 | step-1 … step-5, preview | `mycontracts/create-contract/step-*/`, `preview/` | wizard, `ContractContext`, save |
| 6 | draft | `mycontracts/draft/[contractname]/page.tsx` | send to Party B, delete |
| 7 | draft edit | `mycontracts/draft/[contractname]/edit/page.tsx` + `_components/EditDraftPage.tsx` | editing a draft |
| 8 | negotiate | `mycontracts/negotiate/[contractname]/page.tsx` | read-only view during negotiation |
| 9 | ⭐ negotiate editor | `mycontracts/negotiate/[contractname]/negotiate/page.tsx` + `_components/` | turns, propose / approve / reject / exit, diffs |
| 10 | active | `mycontracts/onprogress/[contractname]/page.tsx` | payments, complete / end, renew |
| 11 | closed | `mycontracts/other/[contractname]/page.tsx` | completed / terminated, renew |
| 12 | `/dashboard/requests` | `requests/page.tsx` | sent vs received, "my turn", withdraw |
| 13 | `/dashboard/deadlines` | `deadlines/page.tsx` | milestones, overdue, reminders |

## 🔹 Read once (shared)

| URL | Component | Note |
|---|---|---|
| `…/[contractname]/document` | `components/contract/DocumentView.tsx` | same component in all 4 stages |
| `…/[contractname]/conversation` | `components/contract/SharedConversation.tsx` | same component in all 4 stages |
| `…/[contractname]/riskdetect` | `components/contract/RiskDetectView.tsx` | same component in all 4 stages |
| `/dashboard/other` | the page itself | AI Contract Analyzer |
| `/dashboard/notifications` | the page itself | |
| `/dashboard/settings` | + `PreferencesProvider.tsx` | currency, locale |

## ⏭️ Skip (redirect only)

`/dashboard/lifecycle` (→ deadlines), and `draft/…/chatbot`, `onprogress/…/chatbot`, `other/…/chatbot` (→ the contract page).

## Shared components to know

| Component | Used for |
|---|---|
| `components/contract/ContractDetailsView.tsx` | the main body of a contract page (details, payments, Hive AI) |
| `components/contract/LifecycleTimeline.tsx` | the history, from `buildTimeline()` |
| `components/contract/DiffView.tsx` | version diffs (`lib/contractVersions.ts`) |
| `components/contract/RenewDialog.tsx` | renewal form |
| `components/contract/ui.tsx` | shared buttons and layout (`PageShell`, `btnInk` …) |
| `components/dashboard/contractStatus.ts` | stages, labels, `getContractHref()`, `formatDate()` |

---

# Part E: 7-day study plan

> Run `npm run dev` and keep the app open. For every page file you read, open that page in the browser.
> For negotiation you need **two accounts** in two browsers (or one normal window and one private window).

### Day 1: Setup, login, shell
- [ ] `README.md`, `package.json`, Part A and B1–B2 of this file
- [ ] `.env.local`, `npm install`, `npm run dev` (optional: `npm run seed`, see `SEEDING.md`)
- [ ] `proxy.ts`, `app/layout.tsx`, `app/(protected)/layout.tsx`, `lib/syncUser.ts`, `app/api/webhook/clerk/route.ts` (C1)
- [ ] `app/(protected)/dashboard/layout.tsx`, `components/Sidebar.tsx`, `components/BottomNav.tsx`
- [ ] Click through every sidebar item

✅ *Check:* Which URLs work without logging in? Where is the Mongo `User` created, and where is it updated?

### Day 2: Data
- [ ] `db/index.ts`, all of `db/models/` (start with `Contract.ts`, then `Finance.ts`, `Conversation.ts`, `User.ts`)
- [ ] `types/*.ts`
- [ ] Look at a real contract document in MongoDB Compass or Atlas: find `lifecycle`, `versionHistory`, `currentTurn`
- [ ] B3

✅ *Check:* Where are payments stored? What fills `embeddings`, and when?

### Day 3: Lists and the overview
- [ ] `lib/userContracts.ts` (including how Party B gets linked), `components/dashboard/contractStatus.ts`
- [ ] Pages: Overview (`/api/overview`), My Contracts (`/api/contracts`), Requests (`/api/contracts/requests`)
- [ ] `ContractCard.tsx`, `ContractTable.tsx`

✅ *Check:* A contract is `locked`. Which URL opens? Why can't Party B see your drafts?

### Day 4: Creating a contract (C4)
- [ ] `lib/contract-templates/registry.ts`, `logic-registry.ts`, `service-agreement/` (`structure`, `placeholders`, `clauses/`, `rules`, `generator`)
- [ ] `create-contract/_context/ContractContext.tsx`, `_components/StepShell.tsx`, `useStepStatus.ts`
- [ ] Pages: create-contract → step-1…5 → preview; `app/api/contract/save/route.ts`, `refine-field`, `generate-pdf`
- [ ] Do it: create a full draft. Then open the draft and edit it (`EditDraftPage.tsx`)

✅ *Check:* How do the form values become `contractContent`? Where is the wizard state kept before saving?

### Day 5: Lifecycle and negotiation ⭐ (C2, C3)
- [ ] Read **all** of `lib/contractLifecycle.ts`, then redraw C2 from memory
- [ ] `lib/contractAuth.ts`, `lib/contractParty.ts`, `lib/contractVersions.ts`, `components/contract/DiffView.tsx`
- [ ] Routes: `invite`, `PUT [id]`, `agree`, `reject`, `cancel`, `terminate`
- [ ] Pages: draft → negotiate → **negotiate editor** (+ `NegotiationControls.tsx`, `NegotiationDocument.tsx`)
- [ ] Do it with two accounts: send, propose an edit, reject it, propose again, approve on both sides

✅ *Check:* Party B approves, then the owner proposes a change. What happens to `partyBAgreed` and `currentTurn`? Why can't the owner withdraw after Party B approved?

### Day 6: Active contracts (C6)
- [ ] Page `onprogress/[contractname]`, `ContractDetailsView.tsx`, `LifecycleTimeline.tsx`
- [ ] `finance/pay` route, `lib/mutualRequest.ts`, `request-completion`, `request-termination`
- [ ] `lib/renewContract.ts`, `RenewDialog.tsx`, `renew` route
- [ ] Pages: Deadlines (`/api/deadlines`), `other/[contractname]`
- [ ] `lib/currency.ts`, `lib/fx.ts`, Settings page, `PreferencesProvider.tsx`

✅ *Check:* Why does "complete" fail with payments still due, while "end" does not? What happens to the old contract when you renew it?

### Day 7: AI, conversation, notifications (C7, C8)
- [ ] `lib/gemini.ts`, `db/controllers/chatController.ts`, `/api/chat`
- [ ] `/api/ai/analyze-stream`, `lib/contractExtraction.ts`, page `/dashboard/other`, `RiskDetectView.tsx`
- [ ] `SharedConversation.tsx` + the `conversation/threads/messages` routes, `DocumentView.tsx`
- [ ] `lib/contractNotify.ts`, `lib/notificationService.ts`, Notifications page, `NOTIFICATION_SYSTEM_FLOW.md`

✅ *Check:* How does Hive AI make sure you only get answers from your own contracts? Which AI features use Gemini, and which use the custom model?

---

## If you only have 2 hours

1. `lib/contractLifecycle.ts`: the rules of the whole app
2. `db/models/Contract.ts`: the main data
3. `app/api/contracts/[id]/agree/route.ts`: the standard route pattern
4. `app/api/contracts/[id]/route.ts` (PUT): how proposals work
5. `components/dashboard/contractStatus.ts`: status → page
6. `app/(protected)/dashboard/mycontracts/negotiate/[contractname]/negotiate/page.tsx`: the richest page
7. `lib/contractVersions.ts`: versions and diffs

## Progress tracker

| Area | Read code | Used in browser | Can explain |
|---|---|---|---|
| Login + user sync | ☐ | ☐ | ☐ |
| Data models | ☐ | ☐ | ☐ |
| Lists / overview / requests | ☐ | ☐ | ☐ |
| Create contract | ☐ | ☐ | ☐ |
| Lifecycle + negotiation | ☐ | ☐ | ☐ |
| Payments / complete / end / renew | ☐ | ☐ | ☐ |
| AI features | ☐ | ☐ | ☐ |
| Conversation + notifications | ☐ | ☐ | ☐ |
