# AutoFlow — Sprint 2 extended: Nov 3 → Dec 6 (5 weeks) + LeetCode

Updated: 2026-11-03. Replaces the "Sprint ends Nov 7" date in `autoflow-sprint2-stories.md`.
Synced with Notion: **Homework & Assignment Hub → Homeworks - Assignments** (Tag `Autoflow` / `personal`, by Schedule Date). If you move a row in Notion, update it here too.

## Weekly load (built around your exam calendar)

| Week | Dates | Other deadlines | AutoFlow | LeetCode |
|---|---|---|---|---|
| W1 | Nov 3–8 | Embedd skill test (Wed 4), SE design doc part (Sat 7) | ~11h | 4 × 45m |
| W2 | Nov 9–15 | CN1 socket (Mon 9), SW Arch presentation (Tue 10/Wed 11), SE doc due Nov 16 | ~5h | 2 × 30m |
| W3 | Nov 16–22 | SE doc + CN1 lab exam (Mon 16), SE demo (Tue 17), Embedd check (Thu 19), SW Arch final (Sun 22) | ~4.5h | 2 × 30m |
| W4 | Nov 23–29 | CN1 final (Mon 23), CEM2 final (Tue 24), SE final (Fri 27) | ~6.5h | 3 |
| W5 | Nov 30–Dec 6 | DSS final (Mon 30), Embedd project to Dec 3 (present Dec 8) | ~11.5h (1.5h Stretch) | 3 |

**Total:** ~38h AutoFlow (all 5 stories, as you chose) and 14 LeetCode sessions.
**Rules for exam weeks:** only tasks of 2h or less, nothing on an exam day or the day before one, and review tasks (Claude writes the script, you read it) go there.

## Already done (checked 2026-11-03)

- `await` fixes in the routes; vehicle routes respond (uncommitted).
- EMCS worker + Puppeteer photo upload (`server/src/worker/`, uncommitted); `puppeteer` installed.
- LINE "type text, then send photo" assigns the photo to its claim (commit d0d6446). Nothing sets `emcsDocType` yet.

## Schedule

| Date | AutoFlow task | Story | Time | 🧑‍💻/🤖 |
|---|---|---|---|---|
| **W1** | | | | |
| Tue Nov 3 | Remove `dbgenerated("NULL")` from `eClaimNo`, migrate | Fix | 15m | You |
| Tue Nov 3 | Commit route fixes, worker, migrations | Fix | 15m | You |
| Thu Nov 5 | Open-claims list on `GET /claim` | 1 | 30m | You |
| Thu Nov 5 | Fix plate vs stage route collision | 1 | 15m | You |
| Thu 5–Fri 6 | Recon: Receipt screens, save fixtures (**timebox 3h**) | 4 | 3h | You |
| Fri Nov 6 | Install zod (server) + intake schema | 1 | 30m | You |
| Fri Nov 6 | Mount + fix vehicle-equipment routes | 4 | 30m | You |
| Sat Nov 7 | `POST /intake` in one transaction | 1 | 3h | You |
| Sun Nov 8 | Intake form UI (`handleSubmit` in `jobs.tsx`) | 1 | 3h | You |
| — | Create Receipt Puppeteer script, from your fixtures | 4 | — | 🤖 |
| **W2** | | | | |
| Thu Nov 12 | Doc type: decide the 4 open questions | 3 | 30m | You |
| Thu Nov 12 | Doc type on `RoutingSession` → set `emcsDocType` | 3 | 1.5h | You |
| Fri Nov 13 | Doc type: test LINE flow | 3 | 1h | You |
| Fri Nov 13 | Review Create Receipt script | 4 | 30m | You |
| Sat Nov 14 | `CREATE_RECEIPT` job + chaining | 4 | 1.5h | You |
| **W3** | | | | |
| Wed Nov 18 | Duplicate / ambiguity guard | 4 | 1h | You |
| Wed Nov 18 | Viewable R2 URLs (signed GET) | 2 | 1.5h | You |
| Fri Nov 20 | Recon: EMCS document-upload pages, save fixtures | 5 | 2h | You |
| — | Create Claim Puppeteer script, from your fixtures | 5 | — | 🤖 |
| **W4** | | | | |
| Wed Nov 25 | Create Claim enqueue guard (409 / 400) | 5 | 1.5h | You |
| Thu Nov 26 | Review Create Claim script | 5 | 30m | You |
| Sat Nov 28 | Create Receipt live debug → `eClaimNo` saved | 4 | 2h | You |
| Sun Nov 29 | `GET /photos/unmatched` returns bursts | 2 | 1h | You |
| Sun Nov 29 | Open-claims list view | 1 | 1.5h | You |
| **W5** | | | | |
| Tue Dec 1 | Wire `CREATE_CLAIM` job type | 5 | 2h | You |
| Wed Dec 2 | Assign endpoint → `matchPhoto` | 2 | 1.5h | You |
| Thu Dec 3 | Create Claim live check | 5 | 2h | You |
| Fri Dec 4 | Inbox UI + claim picker | 2 | 3.5h | You |
| Sat Dec 5 | Burst split (subset select) — **Stretch** | 2 | 1.5h | You |
| Sun Dec 6 | Sprint 2 review | — | 1h | You |

## ✅ Done when (per story)

- **Fix:** `git status` clean of worker/route/migration files; new migration has no `SET DEFAULT NULL`.
- **1 Claim create:** valid intake → 201 + one row each in customer/vehicle/claim; missing plate → 400 and no rows; new claim shows in the list.
- **3 Doc type:** plate → "ใบขับขี่" → photo gives `emcsDocType = DRIVER_LICENSE` on the right claim; a photo with no session follows the rule you decide.
- **4 Create Receipt:** live job saves `eClaimNo`; queuing it twice → second job FAILED "duplicate", no second case in EMCS.
- **5 Create Claim:** no `eClaimNo` → 409; live job puts each photo in its type's box; rerun uploads nothing new.
- **2 Assign unmatched:** bursts show real photos; assign moves a burst to the claim and it leaves the unmatched list.

## If behind, cut in this order

1. Burst split (Stretch) → Sprint 3.
2. Create Receipt live debug slips → add `PATCH /claim/:id` to set `eClaimNo` by hand so Create Claim still works; Receipt moves to Sprint 3.
3. Inbox UI → Sprint 3 (backend stays done).

Never cut the "Done when" tests.

## LeetCode (Notion rows tagged `personal`)

**Rhythm:** stuck at 25 min → read one hint. At 40 min → read the solution, then re-solve it from scratch 2 days later. Log name, pattern and the one-line key idea.

| Week | Topic | Sessions |
|---|---|---|
| W1 | Arrays & hashing (3 easy, 1 medium) | Nov 3, 5, 6, 8 |
| W2 | Re-solve 2 from W1 (30m) | Nov 12, 14 |
| W3 | Two pointers (30m) | Nov 18, 20 |
| W4 | Sliding window | Nov 25, 28, 29 |
| W5 | Stack, binary search | Dec 1, 3, 6 |

On days with both, do LeetCode first: it's shorter and keeps the streak going.
