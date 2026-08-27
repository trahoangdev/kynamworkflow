# Luma → Loops Gmail Bridge

Google Apps Script implementation of Ky Nam's no-Luma-API workflow:

```text
Luma registration notification
  → Gmail
  → scheduled Apps Script
  → parse registrant
  → preserve opt-out state
  → upsert into a Loops mailing list
```

This project does **not** handle workshop payments or confirm attendance on Luma.

## What this implementation fixes

- Never sends `subscribed: true`, so an existing opt-out is not deliberately re-subscribed.
- Checks the existing Loops contact and skips globally unsubscribed/rejected contacts.
- Adds contacts to a specific Loops mailing list instead of relying only on `userGroup`.
- Stores processed Gmail message IDs across executions.
- Matches the Gmail query window to `LOOKBACK_HOURS`.
- Supports paginated Gmail searches instead of stopping at the first 50 threads.
- Retries Loops requests on rate limits and server errors.
- Uses a script lock to prevent overlapping trigger runs.
- Starts in dry-run mode.
- Optionally writes an audit log to Google Sheets.
- Excludes Luma followers by default because following a calendar is not the same as registering for an event.

## Required setup

### 1. Use the correct Gmail inbox

Deploy the script under the Google account that receives Luma host notifications. Prefer a dedicated sixonefourlabs operations inbox over a personal mailbox.

Confirm with `previewLatestLumaEmails()` that these messages expose the registrant's address in `Reply-To`:

- `New registration for ...`
- `Invitation accepted to ...`
- `Invite accepted to ...`

### 2. Create a Google Apps Script project

Create a standalone Apps Script project and copy the `.gs` files and `appsscript.json` into it. Alternatively, deploy this directory with `clasp` after creating your own `.clasp.json`.

Do not commit `.clasp.json` or API keys to a public repository.

### 3. Add Script Properties

In **Project Settings → Script Properties**, add:

| Property | Required | Recommended value |
|---|---:|---|
| `LOOPS_API_KEY` | Yes | Loops API key |
| `LOOPS_MAILING_LIST_ID` | Yes | ID of the weekly newsletter mailing list |
| `DRY_RUN` | Yes | `true` for initial testing |
| `LOOKBACK_HOURS` | No | `48` |
| `TRIGGER_MINUTES` | No | `15` |
| `PROCESSED_RETENTION_DAYS` | No | `30` |
| `MAX_THREADS_PER_QUERY` | No | `500` |
| `THREAD_BATCH_SIZE` | No | `50` |
| `MAX_API_ATTEMPTS` | No | `3` |
| `INCLUDE_LUMA_FOLLOWERS` | No | `false` |
| `LOOPS_USER_GROUP` | No | Leave empty to avoid overwriting groups |
| `AUDIT_SPREADSHEET_ID` | No | Google Sheet ID for durable sync logs |
| `AUDIT_SHEET_NAME` | No | `Sync log` |

The Loops API key is read from Script Properties. Do not paste it into source code.

### 4. Verify before enabling writes

Run these functions manually in order:

1. `runUnitTests()` — all tests must pass.
2. `previewLatestLumaEmails()` — verify masked emails, names and event names.
3. Keep `DRY_RUN=true`, then run `processLumaRegistrations()`.
4. Review the execution log and optional audit sheet.
5. Set `DRY_RUN=false` and run `processLumaRegistrations()` once.
6. Verify the created/updated contact and mailing-list membership in Loops.
7. Run `setupKynamWorkflow()` to create the recurring trigger.

Dry-run still performs read-only Loops lookups so the script can detect existing opt-outs. It does not create or update Loops contacts, and it does not mark Gmail messages as processed.

`setupKynamWorkflow()` removes only previous triggers whose handler is `processLumaRegistrations`, then creates one using `TRIGGER_MINUTES`.

## Important consent requirement

Before enabling the workflow, confirm that the Luma registration experience clearly covers receiving sixonefourlabs newsletter/marketing communication. Registering for an event is not automatically equivalent to newsletter consent in every context.

The implementation preserves existing global opt-outs, but the organization remains responsible for obtaining appropriate consent for new contacts.

## Operational behavior

- Successfully synced and intentionally skipped opt-out messages are marked processed.
- Failed messages are not marked, so a future execution retries them.
- Dry-run messages are not marked processed.
- Processed IDs are retained for 30 days by default.
- Existing names, source and user group are preserved when already populated in Loops.
- The Gmail notification is the trigger source; this project does not call the Luma API.

## Remaining reliability layer

Email notifications can be delayed, filtered or changed by Luma. For production, add a separate daily CSV reconciliation job:

```text
Luma CSV snapshot
  → compare against sync state
  → upsert any registration missed by the Gmail bridge
```

That reconciliation is intentionally outside this Gmail-bridge project and can be added as a second workflow.
