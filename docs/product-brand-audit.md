# Product & brand audit — Arin’s Study Diary → everyday planner

**Audit date:** 2026-11-29 (UTC)  
**Scope:** Local repo inspection only. No production rebrand, domain purchase, deploy, or outbound email.  
**Local app run:** Not completed in this session (credentials present in `.env` / `.env.local`; audit treats **source code + README** as source of truth). Screenshots were not captured.

---

## Executive snapshot

| Decision | Recommendation |
|----------|----------------|
| **Winning public name** | **Twaday** |
| **Domain status** | `twaday.com` — Verisign RDAP **404** (likely unregistered) on 2026-11-29T15:55Z. Confirm at a registrar before paying. |
| **Tagline** | **Plan tonight. Win tomorrow.** |
| **Mascot** | **Pip** (original frog) — guide for first task / start / celebrate; not the brand hero |
| **Initial audience** | BD student or early-career adult who plans on paper tonight and wants one clear “must-do” tomorrow |
| **First feature to build (public path)** | **Self-serve invite + solo mode** (break hard duo lock) so strangers can activate the Tomorrow→Today loop |

**Implementation note (2026-11-29):** High-value everyday features shipped in-repo (quick add, 2-min focus + DND, routines/templates/brain dump, money for all roles, weekly review, streak comeback, habits/goals, CSV + `.ics` export, soft local reminders). WhatsApp nudges and live Google Calendar sync remain later. Deploy backend to expose new API routes.

**Frogstep verdict:** Strong emotional fit with Pip, but **not** the strongest public brand. Exact `frogstep.com` is **registered**; App Store already has **Frog Planner** and **Frog It** in the same “eat the frog” category; “step” also collides with pedometer apps (e.g. Steply). Keep the frog as **Pip**; put a broader name on the door.

---

## 1. Software audit (repo evidence)

### 1.1 What the product is today

| Layer | Evidence |
|-------|----------|
| README positioning | “Private study planner for Arin (HSC → medical / engineering)” — `README.md` |
| Stack | Vercel Next.js → API Gateway → Lambda → MongoDB Atlas + Bedrock + SMTP — `README.md`, `backend/template.yaml` |
| Auth | Invite-only email/password; seeds **exactly two** roles `arin` / `emon` from env — `backend/src/auth.ts`, unique `{ role: 1 }` — `backend/src/mongo.ts` |
| Branding chrome | “Study Diary · Arin & Emon” — `src/app/layout.tsx`; nav/sidebar “Study Diary” |
| Demo | `NEXT_PUBLIC_DEMO_MODE` or missing API URL — `src/lib/mode.ts`; fixtures never write Atlas — `README.md` |

**Audience served well today:** One locked couple (student + partner/admin), Dhaka timezone, Bangla-capable mail tone, BDT money for Emon.

**Strongest repeatable workflow (working, live):**  
**Plan Tomorrow (photo → AI extract → pick Frog → confirm) → Today checklist / focus → points → Rewards claim → (Emon) fulfill.**  
Cited: `TomorrowView.tsx`, `POST /extract`, `POST /plans/confirm`, `TodayView.tsx` / `FrogCard.tsx`, `rewards.ts`, `EmonView.tsx`.

**Friction that kills day-2 return:**
1. **Cannot onboard a stranger** — no invite/pair flow; roles unique; env-seeded users only.
2. **“Study Diary” chrome** while Emon already plans Work/Gym (`EMON_TAGS` in `src/lib/types.ts`; role-aware extract in `backend/src/bedrock/extract.ts`) — cognitive mismatch for “everyday life.”
3. **Silent empty Today** if hydrate fails (mitigated by P0 sync error UI, still a trust risk).
4. **Money is Emon-only** — fine for this couple; wrong default for a solo student product.
5. **Cold start / quota** — ConcurrentExecutions quota approved (2026-11-29); template now requests PC=1 on API + reserved=2 on tick — deploy to activate.

### 1.2 Feature status matrix

| Feature | Status | Evidence |
|---------|--------|----------|
| Login / JWT / middleware | **Working** (live); demo bypass | `login/page.tsx`, `backend/src/auth.ts`, `src/middleware.ts` |
| Tomorrow upload + GridFS | **Working** | `POST /upload`, `PhotoUploader` / `TomorrowView.tsx` |
| AI notebook extract | **Working** (live); **demo-only** fixtures | `POST /extract`, `localExtractTasks()` in `TomorrowView.tsx` |
| Confirm plan + single Frog | **Working** | `POST /plans/confirm`; frog normalization |
| Today checklist / toggle | **Working** | `StudyChecklist`, `PATCH /tasks/{id}` |
| Frog card + focus 25/50 | **Working** (local persist + optional API) | `FrogCard.tsx`, `POST /focus` |
| Mood / streak / day complete | **Working** | `MoodCheckIn`, `StreakWeek`, `DayCompleteModal` |
| Rewards wallet / claim / cancel | **Working** | `RewardsView.tsx`, `backend/src/routes/rewards.ts` |
| Fulfill rewards | **Working** (Emon-only) | `handleFulfillReward` |
| Together / notes / memories | **Working** (live); weak/blocked in demo | `TogetherView.tsx`, `MemoriesGallery.tsx` |
| Money ledgers BDT + budgets | **Working** (Emon-only) | `MoneyView.tsx`, `backend/src/routes/money.ts` |
| Money AI SMS/receipt | **Working** | `POST /money/extract` |
| Salary day 25–31 → next month | **Working** | `src/lib/money-month.ts`, remap on summary |
| Admin feature flags | **Working** | `PUT /admin/features`, `nav.ts` filter |
| Email reminders (tick) | **Working** if SMTP; else **partial** (skip) | `DiaryTickFunction`, `mail/reminders.ts` |
| PWA manifest | **Partial** | `public/manifest.webmanifest`, icons |
| Multi-tenant / public signup | **Proposed** (absent) | Role uniqueness + env seeds |
| Generic todos / routines / goals UI | **Proposed** (absent as first-class) | Tasks exist but framed as daily study plan |
| Expense for Arin / solo users | **Proposed** (money hard-gated to Emon) | `requireRole(..., "emon")` |

### 1.3 Expansion coherence (minimal changes — not implemented)

To support “everyday personal planner” **without** a full rebrand in code yet:

1. **Copy only:** Replace chrome “Study Diary” → neutral product name; keep “Study Star” as optional achievement label or rename later to “Day Star.”
2. **Data model:** Keep `DailyPlan` + `StudyTask` (already tag-flexible: Work/Gym/Personal). Avoid a second parallel todo system until needed.
3. **Roles:** Introduce generic `planner` / `partner` (or multi-user) before public launch; today’s `arin`/`emon` are product debt.
4. **Money:** Keep **separate Money section** (not on Today). For public solo users, unlock Money behind the same feature flag for the account owner—not Emon-only.
5. **Rewards:** Treat as optional “accountability add-on,” not core for solo launch.
6. **Do not** rename Mongo DB / package in production until brand is purchased and decided.

---

## 2. Marketing lenses → product decisions

Sources (official / publisher):

- **$100M Offers** — [Acquisition.com shop](https://shop.acquisition.com/products/100m-offers-hardcover); Grand Slam Offer framing also summarized in Acquisition Offers workshop copy ([acquisition.com/workshop-offers-v1](https://www.acquisition.com/workshop-offers-v1)): differentiated outcome, value vs price, category-of-one.
- **$100M Leads** — [Acquisition.com books](https://www.acquisition.com/books); Core Four + lead magnets described in book materials / Acquisition product pages.
- **$100M Money Models** — listed in Acquisition.com $100M series ([acquisition.com/books](https://www.acquisition.com/books)); apply free→paid attraction carefully (inference labeled below).
- **Gym Launch Secrets** — Hormozi, gym client acquisition / retention (Google Books / Amazon listings). **Inference:** apply “fast time-to-first-win” and high-touch early onboarding to a software waitlist—not gym memberships.
- **Obviously Awesome** — [aprildunford.com/books](https://www.aprildunford.com/books): competitive alternatives → unique capabilities → value → best-fit customer → category.
- **Building a StoryBrand** — [storybrand.com](https://storybrand.com/building-a-storybrand-book-new/): customer is hero; brand is guide with a plan and clear CTA ([StoryBrand workbook PDF](https://storybrand.com/downloads/StoryBrand-Online-Marketing-Course-Workbook.pdf)).

### 2.1 Desired outcome, effort, first win ($100M Offers)

| Lens | Decision tied to audit |
|------|-------------------------|
| **Desired outcome** | Wake up with a clear day and finish the one hard thing first (Frog already encodes this). |
| **Effort** | Tonight: photo or typed list → confirm (~5–10 min). Tomorrow: check boxes + optional focus timer. |
| **Fastest credible first win** | **Confirm tomorrow with one Frog selected** — already the product’s spine (`TomorrowView` → confirm). Public activation = that event within 24h of signup. |

**Starter offer (Grand Slam–lite, not yet priced):**  
“Tonight’s plan → tomorrow’s Frog → done streak” as a **category of one** vs paper (no AI extract), Notion/Todoist (no Frog ritual + partner fulfill), Duolingo (language, not life plan).

### 2.2 Leads ($100M Leads)

**Lead magnet (narrow complete solution):**  
“**7-day Frog Plan for HSC / job seekers (Bangla + English PDF)** — tonight’s template + how to pick one Frog.”  
Reveals next problem: “I need this every day without rewriting” → app signup.

**Two ways to first 50 users (Core Four — warm + content):**
1. **Warm outreach:** Personal DMs to 50 BD students / juniors Emon & Arin already know (WhatsApp). Rule of volume > polish.
2. **Posting content:** Daily 30–60s “eat the Frog” clips (handwritten plan → checked box) on TikTok/Reels/Facebook — BD student groups.

**Activation metric:** % of signups who **confirm a tomorrow plan with a Frog within 24 hours**.  
Secondary: open Today next calendar day and complete ≥1 task.

### 2.3 Money model ($100M Money Models — inference)

| Stage | Model | Evidence needed before charging |
|-------|--------|----------------------------------|
| Now | Free for closed beta (duo / invite) | Activation + 7-day return |
| Test (after ~50 activated users) | Free: 1 plan extract/day; Paid: unlimited extract + reminders + Money | Willingness: ≥10% of activated users hit extract/reminder limit or ask for Money |
| Later | Couple add-on (partner fulfill / Together) | Partner invite acceptance rate |

**What users pay for (hypothesis):** Bedrock extract + reliable reminders + BDT money — not “another todo list.”  
**When:** After activation metric is stable ≥40% for two weeks.  
**Inference:** Money Models “attraction offer → upsell” mapped to free plan ritual → paid AI/reminders; not a claim that Hormozi prescribed this exact SaaS packaging.

### 2.4 Gym Launch / Lost Chapters — verified vs inference

| Idea | Status |
|------|--------|
| Get to first win fast (capacity / first session energy) | **Inference** from Gym Launch’s “fill gym fast” theme applied to onboarding speed |
| High-touch early customers | **Inference** — use WhatsApp support for first 50 like early gym owners hand-held clients |
| Lost Chapters | **Not independently verified** in this audit from an official Acquisition.com primary text; skipped specific claims |

### 2.5 Positioning (Obviously Awesome + StoryBrand)

**Competitive alternatives (what they do today):** Paper notebook, Google Keep/WhatsApp notes, Todoist/TickTick, Notion, spreadsheets for money, “eat the frog” apps (Frog Planner / Frog It).

**Unique capabilities already in repo:** Handwriting→tasks, mandatory Frog, Dhaka day, duo rewards/fulfill, BDT money + late salary month rule, soft mail nudges.

**Best-fit customer (launch):**  
Bangladeshi student or young professional who already writes a plan on paper and loses the day to chaos by noon.

**Positioning statement:**  
For BD students and early-career adults who plan on paper but don’t finish, **Twaday** is the everyday planner that turns tonight’s list into tomorrow’s one Frog—unlike generic todo apps, it forces the hard thing first and (optionally) lets someone you trust celebrate the win.

**StoryBrand:** Hero = user; Guide = Pip + product plan (Upload → Pick Frog → Check off); CTA = “Plan tomorrow tonight.”

### 2.6 Locked deliverables (post-positioning)

| Deliverable | Copy |
|-------------|------|
| **Target user** | BD student / young professional, paper-planner, needs one hard task done daily |
| **Positioning** | See statement above |
| **Landing headline** | **Tonight’s list. Tomorrow’s Frog. Done.** |
| **Starter offer** | Free 7-day Frog Plan PDF → invite to confirm your first live tomorrow plan |
| **Activation metric** | Confirm tomorrow + Frog within 24h of signup |

---

## 3. Feature roadmap (everyday life)

Ranked by **user value × fit with existing app ÷ effort**. Cap six.

| Phase | Feature | User problem | Why here | Smallest useful version |
|-------|---------|--------------|----------|-------------------------|
| **Launch** | **1. Public account + solo mode** | Strangers can’t use the app | Unlocks market; audit #1 blocker | Email signup; one user; same Tomorrow/Today loop; hide Together/Rewards or soft-gate |
| **Launch** | **2. Neutral product chrome** | “Study Diary / Arin” blocks everyday framing | Coherence for non-HSC users | Rename UI strings; keep data model; Pip unchanged |
| **Next** | **3. Quick capture todos on Today** | Not everything is a photographed plan | Everyday life | “Add task” on Today without photo; still optional Frog |
| **Next** | **4. Recurring routines** | Gym/prayer/reading repeat | Fits tags + plans | 3–5 saved routines that inject into tomorrow draft |
| **Next** | **5. Money for account owner** | Expenses aren’t only Emon’s | Expansion goal | Same Money section; remove Emon-only gate; keep **off Today** |
| **Later** | **6. Goals + weekly review** | No reflection loop beyond streak | Retention | Sunday prompt: 3 wins / 1 miss / next Frog theme |

### Expenses placement

- **Separate Money section** (already correct in `nav.ts` / `MoneyView.tsx`).  
- Today stays cognitive: tasks + Frog. Mixing Tk entry into Today increases clutter and kills the ritual.  
- Privacy: private by default; export CSV later (not built). No social sharing of ledgers.

### Deferred (not in top six)

Calendar sync, WhatsApp bot, multi-currency, service worker offline shell — valuable later, not launch-critical vs solo onboarding.

---

## 4. Brand & domain

### 4.1 Twelve name candidates

| # | Name | Frog in name? | Notes |
|---|------|---------------|-------|
| 1 | **Frogstep** | Yes | Current favorite to test |
| 2 | **Twaday** | No | two + day |
| 3 | **Pairgly** | No | soft invented |
| 4 | **Pairfrog** | Yes | duo + mascot |
| 5 | **Hopdly** | No | hop + daily |
| 6 | **Steply** | No | **Avoid** — App Store pedometer *Steply* |
| 7 | **Leaply** | No | **Avoid** — live USPTO/UK/EU marks (Momentumix) for productivity/wellness SaaS |
| 8 | **Hopday** | No | **Avoid** — App Store travel app *Hopday* |
| 9 | **Pipday** | No (mascot) | `.com` registered (RDAP 200) |
| 10 | **Dayply** | No | `.com` registered |
| 11 | **Routly** | No | `.com` registered |
| 12 | **Firstply** | No | `.com` registered |

### 4.2 Top-five scorecard (/100)

Weights: Fit 30 · Say/spell (EN+BN) 25 · Distinctiveness 20 · Domain/email 15 · Mascot/logo 10.

| Name | Fit | Say | Distinct | Domain | Mascot | **Total** | Notes |
|------|-----|-----|----------|--------|--------|-----------|-------|
| **Twaday** | 27 | 23 | 18 | 14 | 8 | **90** | Broad everyday; Pip still fits; `.com` likely free |
| **Pairgly** | 24 | 20 | 17 | 14 | 7 | **82** | Soft; less “daily” signal |
| **Pairfrog** | 22 | 21 | 14 | 14 | 10 | **81** | Mascot-max; narrower than Twaday |
| **Hopdly** | 23 | 18 | 16 | 14 | 8 | **79** | Spelling risk; `.com` likely free |
| **Frogstep** | 20 | 22 | 10 | 4 | 10 | **66** | Exact `.com` **taken**; frog-app crowding |

### 4.3 Collision / trademark preliminary screen

| Name | Apps / web | Trademark DBs (preliminary) |
|------------------|------------------------------|
| Frogstep | **Frog Planner**, **Frog It** already in App Store productivity | No specific Frogstep hit in quick web scan; **USPTO interactive search not fully queried in-session** — mark **incomplete**. Use [tmsearch.uspto.gov](https://tmsearch.uspto.gov/) + [WIPO Brand DB](https://branddb.wipo.int/branddb) before filing. |
| Twaday | No major productivity app hit in this pass | No obvious live mark in quick search — **incomplete clearance** |
| Pairgly | No major hit | **Incomplete clearance** |
| Leaply | — | **Live** USPTO / UK / EU (Momentumix) — **do not use** |
| Steply / Hopday | Existing App Store apps | Avoid |

**Disclaimer:** This is knock-out screening only, not legal clearance.

### 4.4 Domain checks (RDAP)

| Domain | Source | Checked (UTC) | HTTP | Status |
|--------|--------|---------------|------|--------|
| frogstep.com | `rdap.verisign.com/com/v1` | 2026-11-29T15:55Z | 200 | **Registered** |
| getfrogstep.com | same | 2026-11-29T15:55Z | 404 | Likely unregistered |
| twaday.com | same | 2026-11-29T15:55Z | 404 | Likely unregistered |
| pairgly.com | same | 2026-11-29T15:55Z | 404 | Likely unregistered |
| pairfrog.com | same | 2026-11-29T15:55Z | 404 | Likely unregistered |
| hopdly.com | same | 2026-11-29 | 404 | Likely unregistered |
| leaply.com / steply.com / hopday.com | same | 2026-11-29 | 200 | Registered |
| frogstep.app / twaday.app | `rdap.nic.google` | 2026-11-29 | 000 | **Unverified** (RDAP failed) |

**Pricing (list, not a purchase):** Porkbun public API `POST /api/json/v3/pricing/get` on 2026-11-29:

- **.com** — registration **$11.81**, renewal **$11.81**, transfer **$11.81** (coupon `AWESOMENESS` −$1 first year noted in API).  
- **.app** — registration **$8.75**, renewal **$14.93**.

A missing website ≠ available. Registrar checkout is authoritative.

### 4.5 Winner & runner-up

| | Winner | Runner-up |
|--|--------|-----------|
| **Name** | **Twaday** | **Pairgly** |
| **Primary domain (proposed)** | **twaday.com** | pairgly.com |
| **Backup domain (proposed)** | **pairfrog.com** (mascot campaign / redirect) or getfrogstep.com if you insist on frog SEO | twaday.com if Pairgly wins |
| **Tagline** | Plan tonight. Win tomorrow. | Plan together. Finish soft. |
| **Pronunciation** | TWAH-day | PAIR-glee |
| **Sender identities (proposed, not configured)** | `hello@twaday.com`, `reminders@twaday.com`, `support@twaday.com` | Same pattern on pairgly.com |

**Email voice:** Account/support = professional product voice. Pip reminders = warm, no guilt (aligns with existing mail personalize “never shame” intent in `backend/src/mail/personalize.ts`).

---

## 5. Pip’s role & logo directions

### 5.1 Character role

| Moment | Pip does | Pip does not |
|--------|----------|--------------|
| Pick Frog | Highlight the one hard task | Shame unfinished work |
| Start focus | Cheer “first 5 minutes” | Spam |
| Celebrate | Soft Study/Day Star moment | Replace human partner fulfill |
| Account email | — | Appear as legal/billing sender |

Silhouette: round body, big eyes, lily/leaf accent — already in `src/components/illustrations/Frog.tsx` (green `#7cb86a` / leaf `#6a8f5a`). Keep original; name the character **Pip** in copy only when ready.

### 5.2 Logo concept A — “Word + hop mark”

- **Wordmark:** Geometric sans “twaday”, lowercase, wide tracking; soft lavender underline.  
- **App icon:** Rounded square ivory field; Pip face only (eyes + smile), no text.  
- **Favicon:** Pip eyes + smile monochrome ink on transparent / single green.

### 5.3 Logo concept B — “Badge seal”

- **Wordmark:** “Twaday” with small Pip sitting on the crossbar of **t**.  
- **App icon:** Circular seal — Pip on a lily pad, tiny star (Day Star).  
- **Favicon:** Lily pad circle + Pip silhouette, monochrome.

*(Visual mockups not committed to `public/` — audit only.)*

---

## 6. Missing evidence / next verification steps

- [ ] Run app locally and capture Today / Tomorrow / Rewards / Money screenshots.  
- [ ] Registrar live availability + cart price for `twaday.com` / `pairgly.com` / `pairfrog.com`.  
- [ ] Full USPTO + WIPO + BD trademark knock-out with counsel before filing.  
- [ ] `.app` RDAP (failed this session — retry via registrar).  
- [ ] Confirm whether production Vercel still titles “Study Diary · Arin & Emon” (expected yes until rebrand).

---

## 7. Recommended sequence (no production branding changes yet)

1. Live the product 2 weeks; track Frog-confirm activation for yourselves.  
2. Buy **twaday.com** when ready (human decision — not done here).  
3. Build **solo signup** + neutral chrome before public marketing.  
4. Lead magnet PDF → 50 WhatsApp invites → measure 24h Frog confirm.  
5. Only then test paid AI/reminders.

---

*End of audit. Source of truth: repository paths cited above.*
