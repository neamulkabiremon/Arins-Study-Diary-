# FrogoDay implementation and release checklist

This is a local implementation against the [50 audit recommendations](frogoday-audit/README.md). Each row identifies the remaining work in that group. No production migration or release was performed.

| Audit items | Implemented in this workspace | Still open |
| --- | --- | --- |
| 1–3 | Plan and reward receipts go to the owner. Member delivery requires a verified email. Partner nudges check mutual linkage and consent. | Exercise all mail paths with a capture-only transport, including existing unverified members, legacy accounts and revoked links. Explain verification to existing members before rollout. |
| 4–6 | Separate date buffers, stable task IDs, revision checks, explicit confirmation, tab-scoped draft restoration. | Visual merge for conflicting revisions, explicit expiry and comprehensive interrupted upload, sign-out and rollover tests. |
| 7–12 | Interactive sample, compact sign-in and signup, invite flow, member email verification and recovery, Google identity, privacy and account controls. | First-plan walkthrough, reviewed terms and support, live identity and email tests. |
| 13–18 | Progress and checklist higher on Today, smaller completed Frog, optional panels, task actions, temporary undo, penalty preference. | Validate first-use hints and energy-based suggestions with users. |
| 19–25 | Shared editor, reorder and multi-select, time controls, overlap warnings, overnight preview, seven-day timeline and calendar export. | Store structured start, end and zone separately from titles. The night boundary changes display only. Reminders follow Dhaka calendar dates. |
| 26–30 | Device-local exam dates, lessons, chapter status, mistakes, scores, study suggestions, staged photo uploads and dated save feedback. | Cross-device exam sync, retirement of the original account-specific rule, activity-specific scoring, stronger history ranking, extracted photo diff and full reminder recap. |
| 31–36 | More, mobile pinning, desktop navigation, theme, contrast, focus and input improvements. | Complete touch-target and screen-reader checks across all states. |
| 37–40 | Mobile assistant composer, review before committing AI changes, solo state, sharing controls, corrected demo review totals. | Detailed change comparisons, partner previews and reconciliation of every live reporting range. |
| 41–45 | Optional navigation, timed email controls, quiet hours, task mute, Bangla and clock options in the timeline. | Habit-to-goal scheduling, reward ledger redesign, module discovery review, snooze and delivery previews, app-wide language and time-zone support. |
| 46–50 | Completion retry queue, draft restoration, member export and password-confirmed deletion with deferred media cleanup, planner regression script. | Durable offline support, real-device performance, privacy-safe operational metrics, full retention review and repeatable end-to-end coverage. |

## Local evidence

- Frontend and Lambda builds, both TypeScript checks, ESLint on src, git diff --check and npm run verify:logic passed. The logic script includes the new planner tests.
- Local production build with intercepted API calls loaded tasks after login and opened task editing. Reviewing the suggestion produced zero plan writes. Confirming produced one write dated tomorrow.
- Chrome at 390 × 844 in demo mode preserved separate drafts after reload, accepted a 9:30 PM to midnight block and suggested a saved weak chapter. The editable checklist heading appeared at 467 px.
- Automated axe checks reported no violations for the selected WCAG A/AA rules on the settled welcome, login, signup, recovery, Today, Plan, assistant, More and privacy screens. This covers the sampled states only.

## Before production

1. Use an isolated database, test bucket, capture-only mail and disposable solo and paired accounts. Check Google web origins and client IDs, reset link handling, session revocation and email verification. Keep Gmail access separate.
2. Confirm concurrent edits reject stale revisions. Check partner access before and after unlinking and test midnight reminders, private photos and disabled features.
3. Verify transaction support, account export scope, backup retention, media ownership and cleanup retries. Verify a second account's records and objects survive deletion of the fixture. Check that scheduled cleanup has scoped storage permissions.
4. Test on physical Android and iOS devices with a keyboard, screen reader, slow network and expired session. Release only after staging passes and a rollback has been rehearsed.
