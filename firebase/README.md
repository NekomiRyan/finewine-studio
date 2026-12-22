# FineWine compatibility service

Deploy into the existing Firebase project, not a new project. Merge the two collection rules and index into existing rules/configuration; do not replace unrelated collection rules. No deployment has been made from this workspace.

1. In `functions`, run `bun install` and `bun run test`.
2. Register the FineWine macOS app with Firebase App Check. Implement the native token provider in the app; send `X-Firebase-AppCheck` on each upload. Do not embed a shared private key in the app.
3. Set `FINEWINE_APP_ID` in the Firebase functions environment to the registered FineWine app ID. The endpoint fails closed until configured.
4. Deploy from this folder using the Firebase CLI with `--project YOUR_EXISTING_PROJECT_ID`. Deploy functions, the merged Firestore rules and index. Firebase function deployment requires appropriate project permissions and billing.
5. Set `REPORTS_PUBLIC_API_URL` in the site's secrets to the deployed `approvedReports` HTTPS URL. The website fetches it on the server. Republish the site to update production configuration.
6. Grant a trusted admin account the `finewineAdmin: true` Firebase custom claim through the Admin SDK. Admins inspect pending reports in the Firebase console or a privileged admin tool, then POST `{id,status:"approved"}` or `{id,status:"rejected"}` to `moderateReport` with their Firebase ID token. No web submission form or public write access exists.

## App contract

POST JSON to `submitReport`: `schemaVersion:1`, nonempty `fineWineVersion`, `game` (a title string), `macModel`, `cpu`, `gpu`, `ramGB` (1–1024), `avgFps` (0–2000 or `null` when FPS cannot be measured), `graphicsDriver`, `d3dLevel` (9/10/10.0/10.1/11/11.0/11.1/12/12.0/12.1/12.2), `durationSeconds` (1–86400). Labels are bounded to 120 characters; version is bounded to 64. Unknown fields are rejected. Limit: 4096 bytes. The empty strings and RAM 0 in the example are placeholders and are rejected.

The server responds 202 pending, 400 invalid input, 401/403 app verification failure, 413 oversized, 415 wrong type, 429 rate limit, or 503 unavailable. The app should retry 429 after `Retry-After`, and retry temporary failures with bounded backoff, not send repeatedly.

## Privacy and abuse protection

Only the listed performance fields and moderation timestamps are stored. No IP, account identity, device serial, install identifier or free text are recorded by application code. Firebase/Google infrastructure logging is separate: review project logging and retention settings before claiming that the service itself collects no personal data. No payloads or headers are logged by these handlers.

A transactional shared limit of 120 accepted submissions/minute applies across function instances, without user identifiers. This can pause everyone if a valid app floods the endpoint and does not prevent replay of App Check tokens. Confirm this tradeoff before production deployment; consider platform quota limits and App Check replay protection after validating native app support. Do not add IP tracking silently.

The public endpoint exposes only approved records, allowlisted through the schema. It returns the latest 1000 approved reports and a truncation flag. Averages cover that returned sample, equally weighted per report; they do not imply launch success or anti-cheat support. Artwork is not fabricated. Game IDs derive deterministically from the normalized title; renames need future catalog reconciliation.
