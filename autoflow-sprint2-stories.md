# AutoFlow — Sprint 2 user stories

Updated: 2026-10-31. Sprint extended to Dec 6 — schedule in `autoflow-november-plan.md`.
Source: the Sprint Backlog database in Notion, plus a read of the current code.

## Summary

| Order | Story | Priority | Type | Estimate |
|---|---|---|---|---|
| 1 | Claim create — thin board + intake form | High | Frontend | 6–10h |
| 2 | Assign unmatched — click version | High | Frontend | 6–10h, written before the backend work was added |
| 3 | Precondition documents — collect & attach to claim | High | Backend | Small, hours not set |
| 4 | Create Receipt — first-time EMCS data entry | High | Backend | 4–7h |
| 5 | Create Claim — upload precondition documents to EMCS | High | Backend | 5–7h |

Wrong-assignment correction moved out of this sprint to Sprint 3.

## Fix before starting

1. Add the missing `await` to the claim, customer, vehicle and insurer routes. Prisma queries don't run until awaited, so these routes currently save nothing.
2. Make the vehicle routes send a response, because they currently hang.
3. Commit the migrations and EMCS job code, which are uncommitted on `main`.
4. Remove `@default(dbgenerated("NULL"))` from `eClaimNo`. It appears to add `SET DEFAULT NULL` to every new migration.

## User stories

### 1. Claim create — thin board + intake form

**As** office staff, **I want** to create a claim and see the open claims, **so that** photos have a real claim to match against.

**Acceptance criteria**

- Staff can submit an intake form that saves the customer, vehicle and claim.
- Staff can see a list of open claims.
- Input is validated before it reaches Prisma.

**Work the code still needs**

- `GET /claim` needs a stage, so it can't list all open claims.
- The plate route can't be reached because it has the same path as the stage route.
- There's no single intake step for customer, vehicle and claim together.
- `zod` isn't installed, and `handleSubmit` in `jobs.tsx` is empty.

### 2. Assign unmatched — click version

**As** office staff, **I want** to click a burst of unmatched photos and assign it to a claim, **so that** photos the bot couldn't match still reach the right claim.

**Acceptance criteria**

- Unmatched bursts appear as cards with visible photos.
- Staff can click a burst, pick a claim and assign it.
- Staff can select part of a burst to split it.

**Work the code still needs**

- An assign endpoint that reuses `matchPhoto` in `photo.service.ts`.
- `GET /photos/unmatched` must return `storageUrl`.
- A way to get a viewable R2 URL.

Drag-and-drop stays in Sprint 3.

### 3. Precondition documents — collect & attach to claim

**As** office staff, **I want** the precondition documents for a claim stored in AutoFlow and linked to that claim, **so that** the Create Claim script has files to upload.

**Acceptance criteria (draft)**

- Each document has a claim, a document type matching the EMCS dropdown, and an upload status.
- Create Claim only uploads documents not yet uploaded.

**Design: documents come through LINE**

1. Staff send the plate.
2. Staff type the document type, such as driver license.
3. Staff send the photo, which gets that type on that claim.

**Still to decide**

- Where the chosen type is stored between the text and the photo. `RoutingSession` is the likely place.
- Whether a type applies to one photo or stays on until changed, for multi-page documents.
- What happens to a photo sent with no active session.
- Whether the same command also sets `PROGRESS` and `COMPLETED`, which `UPLOAD_PHOTOS` needs.

### 4. Create Receipt — first-time EMCS data entry

**As** office staff, **I want** AutoFlow to enter a new case into EMCS the first time from the claim I made at intake, **so that** I don't have to retype the intake data into the portal.

**Acceptance criteria**

- Runs as its own `CREATE_RECEIPT` job, queued alone or chained with Create Claim.
- On success, saves the EMCS case reference in `eClaimNo`.
- On a duplicate case or a field it can't fill unambiguously, stops and marks the job FAILED with a reason. It never creates a guessed case.

**Work the code still needs**

- `routes/vehicleEquipment.ts` isn't mounted and never responds, and this story may need its fuel and equipment data.

**Split**

- You: recon of the Receipt screens, job type wiring, the guard, live debugging.
- Claude: the Puppeteer script, tested against your saved pages.

### 5. Create Claim — upload precondition documents to EMCS

**As** office staff, **I want** AutoFlow to upload a claim's precondition documents to its existing EMCS case, **so that** I don't have to upload each file by hand.

**Acceptance criteria**

- Runs as its own `CREATE_CLAIM` job, independent of Create Receipt.
- Each photo goes into the EMCS box that matches its document type.
- Only uploads documents not yet uploaded.

**Work the code still needs**

- Nothing sets `emcsDocType`, so no photo qualifies for upload and no job is created, though the API still returns 202.
- Enqueueing should check that `eClaimNo` exists first.

**Split**

- You: recon, wiring and live debugging.
- Claude: the Puppeteer script.

## What changed in Sprint 2

| Item | Before | Now |
|---|---|---|
| Assign unmatched | No new backend, reuse `photoRouting` | Backend work added, reuses `matchPhoto` |
| Create Receipt | Saves `emcsCaseRef` | Saves `eClaimNo`, the schema field |
| Precondition documents | Low priority, source of documents undecided | High priority, because Create Claim depends on it. Documents come through LINE; the "Still to decide" items above remain open |
| Create Claim | No document-type design | Uses types set through LINE |
| EMCS buttons | Not defined | No buttons in Sprint 2. Jobs start through `POST /api/v1/emcsJob` |
| Claim detail view (Sprint 3) | Photos, statuses and stage changes | Also holds the Create Receipt, Create Claim and Upload Photos buttons |
| Wrong-assignment correction | Sprint 2 stretch | Moved to Sprint 3 |

## Still open

- **Sprint 1 dependency:** Create Receipt and Create Claim need the EMCS worker, re-login and job end states. There's no worker code yet and `puppeteer` isn't installed. Keep those three tasks or move both EMCS stories to Sprint 3.
- **Staff access:** staff can't start EMCS jobs themselves until the Sprint 3 detail view exists.
- **GitHub issues:** these weren't reviewed, so this file only reflects Notion and the code.
