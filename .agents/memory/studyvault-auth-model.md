---
name: StudyVault auth & trust model
description: How StudyVault authenticates/authorizes — deliberate nickname-based trust, no tokens
---

# StudyVault auth & trust model

StudyVault has **no real authentication/session tokens**. The API trusts the
client-supplied `nickname` (in request bodies or URL params) as the actor.

- Admin actions are gated only by `nickname === "studyvault"` checks in route
  handlers (e.g. material price/delete, user delete, settings, subjects).
- This means admin/other-user actions are spoofable by anyone sending the right
  nickname directly over HTTP. The frontend stores only `sv_session` (the
  nickname) in localStorage; there is no token.

**Why:** This was the app's original localStorage-era design (single admin
account `studyvault/admin123`, plain user accounts). The localStorage→PostgreSQL
migration kept the same trust model intentionally — it was a storage migration,
not an auth overhaul.

**How to apply:** Do NOT assume real authz exists. If a task needs secure
admin/user separation, that is a deliberate architectural change (server-issued
session/JWT + middleware deriving the actor from auth context, not the request
body) and requires explicit user sign-off — don't silently bolt it on.
