# FrogoDay product audit

**Product decision** Keep the friendly frog, paper notebook and gentle colors. Make a single promise easy to fulfill every day. Turn a rough list into one clear priority, start it, and decide what carries forward. Give solo users the full experience without connecting a partner.

**Release decision** Pause wider promotion until the email routing and plan replacement issues below pass regression tests. The code indicates a path to unintended sharing. Delivery has not been established.

## Evidence and limits

I reviewed the public production entry, login and signup flows without submitting credentials. I ran the local Next.js app with demo data for signed-in screens, inspected the implementation and ran axe-core checks in Chrome. Widths were 320, 390 and 1440 CSS pixels for the core layouts, with secondary screens sampled at 390. The demo banner, sample tasks and development badge affect the screenshots. Long-press management and personalized suggestions are live-only and were reviewed in source. Money showed a disabled state. No live private accounts, real transactions, mail delivery, AI answers, physical devices, field performance data or penetration tests were used. Recommendations are product judgments, not user research.

| Screen | Evidence | What to change first |
|---|---|---|
| [Login](login390.jpg) and [signup](signup390.jpg) | Live. Root leads to login. The signup page was 951 px tall at 390 × 844. | Show what a Frog means and bring the form and account switch up. |
| [Today mobile](today390.jpg) and [desktop](today1440.jpg) | Demo with completed Frog. Checklist heading at y=900, after mood, Frog, AI and partner content. | Show next unfinished action immediately after completion. |
| [Plan mobile](tomorrow390.jpg) and [desktop](tomorrow1440.jpg) | Demo with photo and three tasks. Checklist at y=1391, save at y=2182. | Move editing first and show the photo beside it on desktop. |
| [Frog AI](frog390.jpg) | Demo input at y=863, Send at y=909, bottom navigation begins at y=764. | Keep the composer above navigation and keyboard. |
| [Together](together390.jpg), [Review](review390.jpg), [Habits](life390.jpg) | Demo shows invitation and partner controls together, zero review totals alongside wins, and generic goal examples. | Separate empty and connected states. Derive review data from one source. |

No horizontal page overflow appeared on the narrow core pages tested. Preserve the existing focus styles, reduced-motion support, mobile safe-area padding, photo review, manual entry, visible task menu, explicit draft confirmation and one-Frog rule.

## P0 — resolve before onboarding more people

1. **Contain plan email routing.** In backend/src/routes/plans.ts around lines 122–155, every non-Arin planner enters a branch that calls the two configured mailbox helpers with task content. Temporarily suppress these sends for unverified relationships. Resolve the owner by account ID and a partner through an active, mutually accepted link with explicit sharing permission. Solo users must never generate partner mail. Missing consent or unresolved ownership must skip delivery.
2. **Separate rewards administration from private notifications.** backend/src/routes/rewards.ts around lines 154–188 builds a payload including notes, payment number and date details, then calls both fixed mailbox helpers. Inspect the rendered templates and eligibility rules. Send the claimant their own receipt. Send a designated fulfiller only necessary fields through an authenticated view. Mask payment identifiers. Check historical delivery metadata under appropriate authorization before deciding whether anyone was affected.
3. **Test recipient boundaries.** Use a fake mail transport for solo, linked, unlinked, opted-out, admin and two unrelated couples. Assert exact recipients and rendered content for confirmations, reminders, nudges and claims. Recheck links at dispatch. The 8 PM reminder in backend/src/mail/reminders.ts selects two roles. Base eligibility on preferences and ownership for all supported members.
4. **Separate the two dates.** TomorrowView.tsx changes the target without switching the shared tomorrowDraft.tasks buffer. diary-store.tsx can load confirmed tomorrow tasks into that buffer on refresh. Keep independent task lists, photos, dirty flags and server versions per owner and date. Label the active date immediately above the editor. Test with completely different plans for today and tomorrow, then switch tabs, background the app, refresh and save.
5. **Protect edits and completion history.** The general confirmation path matches existing work by title and writes the whole list. Use stable IDs, an expected revision and a conflict screen. Allow a user to review additions, removals and retained completions. Keep the existing draft-only guard. Remove dual-date replacement from the main action or make it a separate reviewed copy flow. A network failure must never report both dates saved.
6. **Stop accidental draft loss.** NextDayDraft.tsx uses component state and unmounts on target change. Preserve unconfirmed changes across navigation and refresh with owner/date scoping, explicit discard and expiration. Never display another account’s cache. Test photo extraction failure, interruption, midnight rollover and signing out. No draft may trigger reminders.

## P1 — rebuild the daily experience

### First visit and account

7. Use a short public welcome with a working example and a direct Sign in action. A returning signed-in user goes straight to Today. Suggested headline — “Pick the one task that matters most.” Show a sample notebook becoming three tasks with one highlighted priority.
8. Explain “Frog” once as “your most important task today.” Reduce the stacked mascot frame, whitespace and repeated brand copy. Keep the mascot as a small guide.
9. Add password recovery, verification status, resend, clear inline validation and a visible path back to sign-in. Keep entered email on recoverable errors.
10. Preserve invite and destination through login, signup and retries. Login currently links to plain /signup and attempts invite acceptance before setSession. Establish the session first, show the inviter, ask consent, then show joined, expired or retry states.
11. Offer a one-minute first plan. Enter one real task, choose it as Frog, start a two-minute timer. Ask for optional reminders or a partner after the first win.
12. Provide plain-language privacy, terms, support and account deletion links before signup. Explain photo storage, AI handling, email recipients and retention at the relevant action.

### Today

13. Put date, completed count and a compact progress indicator in one row. Follow with one active Frog, time, tiny first step and a primary Start action. Show the next two tasks and Quick add before secondary cards.
14. When the Frog is finished, collapse it to a completed row with Undo and promote the next unfinished task. When everything is done, offer a short review and tomorrow’s draft. Avoid a large crossed-out focal point.
15. Make energy optional. Give each choice a visible effect such as a shorter first step, fewer suggested tasks or a longer focus block. Keep the original plan intact.
16. Preserve hold and the visible menu. Add a short first-use hint, keyboard navigation, undo for deletion, and an explicit choice of successor when removing the Frog.
17. Replace the leading loss warning with an optional score detail. The demo says “−50 pts” despite two of three tasks completed. Explain the 50-point Frog weighting and let people choose gentle mode, rest days or exam mode. Avoid rewarding added filler tasks.
18. Collapse the notebook, quotes and partner notes into optional panels. Keep useful navigation reachable without making the user scroll past the same photo every day.

### Plan and exam routine

19. Rename the shared destination Plan everywhere. Show Today and Tomorrow with exact weekday and date. Keep tomorrow suggestions on Plan Today as requested, with a compact jump link near the date selector pointing to the section below the checklist.
20. Make the task list the main editor. Group Photo, Paste, Routine and Templates in an Add from menu. On desktop pin a zoomable notebook beside the editable rows. On mobile use a collapsible thumbnail and quick comparison drawer.
21. Display time, title, Frog and overflow in each collapsed row. Reveal tags, first step, notes and uncertainty only when expanded. Keep a dated confirmation action visible above bottom navigation, including with the keyboard open.
22. Unify draft and manual editing. NextDayDraft and TaskDraftEditor currently expose different controls. Allow editing tags, first steps, order and time consistently. Keep one shared validation contract for blank, duplicate and overlength titles and the 30-task limit.
23. Store local date, start, end, time zone and overnight offset separately from the title. Import legacy time strings into editable suggestions. A task crossing midnight must show its end date and fire once.
24. Offer a study-day boundary for night schedules. For Arin, preview 9 PM wake-up, 9:30 PM Physics and 12:20 AM Chemistry in that order with real calendar dates. Explain which morning the 9 AM lesson belongs to. Keep calendar-day mode available.
25. Replace exact-string conflict detection in NextDayDraft.tsx with interval overlap checks. Adding a 3–4 PM lesson conflicts with 2–9 PM sleep even if either label changes. Present alternatives, show the resulting rest time and require a choice. Never shorten sleep silently.
26. Make the exam window configurable per user. Replace the fixed email and dates in backend/src/routes/draft.ts with an owned routine, start/end dates, exceptions and a preview of what follows. Support moving a lesson for one day or all remaining days.
27. Distinguish study, lessons, meals, breaks and sleep. Let non-study blocks reserve time without scoring as missed work or sending unwanted emails. Show planned focus time separately from total scheduled hours.
28. Improve history suggestions. Current repeated-title matching can favor exam tasks for days after the cutoff or miss a subject when its time changes. Tag template origin, downweight expired routines, use weekday and completion history, and offer “Don’t suggest again.” Show a short reason for each suggestion.
29. Keep edits safe during photo retries. Show extracted differences, flag uncertain handwriting, allow selective merge and retain the original until the revised plan is confirmed. Test Bangla, English, mixed handwriting, HEIC, rotated and low-light images.
30. After confirmation, show the exact date, Frog, count, next reminder and recipients. Provide Edit saved plan and Open Today. Avoid implying email delivery succeeded when only the plan write succeeded.

### Navigation, UI and accessibility

31. Use Today, Plan, Assistant, Together and More on mobile. Keep Review, Rewards, Habits, Money, Date, Plugins and writing tools grouped in More. Allow solo users to pin Review or Rewards instead of Together. Match desktop names and active states.
32. Reserve the display serif for headings. Use a clean sans serif for inputs, labels, task lists and numbers, with a tested Bengali fallback. Start at 16 px for inputs and 14–16 px for supporting text. Limit uppercase tracking to short labels.
33. Keep the warm ivory, lavender and green palette. Use one dominant filled button per section. Replace nested cards and repeated shadows with spacing and dividers. Standardize spacing, rounded corners, icon weight and pressed, loading and disabled states.
34. Fix measured contrast. Settled live sign-in and signup buttons measured 4.31:1 in axe. Sample green tags measured 3.04:1 in demo. Target at least 4.5:1 for normal text. Test hover, focus, selected and error states after animations settle.
35. Label the visually hidden photo input flagged by axe. Give each reorder, remove and Frog action a unique accessible name. Announce extraction, save, errors and undo in a live region. Test focus return from dialogs and keyboard-only completion.
36. Aim for 44 × 44 px touch targets on the small reorder, tag, overflow and password controls. Check 320 px width, 200% zoom, landscape, screen readers and mobile keyboards. Keep the last editable row and primary action clear of the bottom bar.

## P2 — deepen features after the daily flow works

37. **Assistant** Pin the input above mobile navigation, shrink the welcome graphic, move model selection into settings and offer contextual prompts such as “Fit these chapters around ICT.” Make the current conversation and temporary history behavior explicit.
38. **AI actions** Show proposed changes as a dated diff with Accept, Edit and Cancel. Keep photo, chat and manual saves subject to the same validation. Explain what context is sent and support a manual fallback when unavailable.
39. **Together** Separate solo, pending and linked views. Preview exactly what a partner can see. Give independent controls for titles, progress, photos, nudges and notes. Make revocation immediate and easy to find.
40. **Review** Use a single date range and task source for totals, wins and exports. Show one actionable insight and one proposed adjustment. Keep sample data internally consistent. Provide a clear zero-data state.
41. **Habits and goals** Link a habit to a goal and the next scheduled task. Offer flexible weekly frequency, skip and pause. Replace generic work examples with relevant examples chosen during onboarding.
42. **Rewards** Explain earned, pending and spent points in a ledger. Show eligibility before redemption, a confirmation receipt and fulfillment status. Keep payment information out of shared views.
43. **Optional tools** Hide disabled modules from discovery. Replace “turn on in Admin” with a clear explanation and safe return route. Keep money, integrations and relationship planning opt-in.
44. **Reminders** Add quiet hours, per-task channels, snooze, preview and time-zone controls. Cancel obsolete reminders when a task moves or is deleted. Deduplicate sends and distinguish scheduled, attempted and delivered states.
45. **Localization** Support English and বাংলা, 12/24-hour clocks and a configurable start of week. Test long Bengali titles, mixed numerals and daylight transitions for people outside Dhaka.
46. **Offline and reliability** Show Pending, Synced and Retry per write. Queue changes safely per account, resolve concurrent changes and preserve edits when sessions expire. Offer a read-only cached day with a last-updated timestamp.
47. **Performance** Measure real mobile page load, interaction latency, visual stability and cold API time separately. Lazy-load image crop tools and AI panels, use thumbnails, and inspect repeated focus refreshes before spending on provisioned concurrency.
48. **Data lifecycle** Review session expiry, sign-out cleanup, shared-device caches, linked account permissions and export/delete behavior. Include notebook media, generated content and disconnected integrations in retention controls.
49. **Operations** Use privacy-safe diagnostics for failed saves, conflicting edits, duplicate reminders and extraction errors. Do not log task titles, photos, tokens or payment details. Add rollback checks for both API and frontend deployments.
50. **Quality gates** Maintain seeded solo, paired, disabled-feature and overnight exam fixtures. Automate signup, invite acceptance, draft isolation, edit, delete, Frog change, photo retry, confirmation, reminder targeting and recovery across devices.

## How to judge the redesign

These are proposed targets. There is no measured user baseline yet.

| Test | Proposed release criterion |
|---|---|
| First session | At least 4 of 5 new testers create a meaningful Frog within 60 seconds without coaching. |
| Daily use | At 390 × 844, the primary task and next action are visible on entry, and the composer is usable without scrolling. |
| Planning | At least 4 of 5 testers adjust an ICT lesson, resolve a conflict and confirm the correct day in under two minutes. |
| Safety | Zero wrong-recipient emails, cross-account drafts, silently replaced dates or duplicate reminders across automated fixtures. |
| Accessibility | No unresolved contrast or label failures on core flows, plus successful keyboard and screen-reader walkthroughs. |
| Retention | Establish first-plan confirmation, next-day return, first Frog started, seven-day return and draft abandonment. Compare before and after without collecting task content. |

**Delivery order** Fix recipient routing and data isolation first. Then redesign Today, Plan and the editor together. Follow with onboarding, account recovery, accessible components and AI layout. Expand optional modules only after observing real students complete the daily loop.
