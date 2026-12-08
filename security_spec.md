# SignalPost Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Owner Isolation (PII & Inbox Privacy):** Every document in `/users/{userId}` and its subcollections (`digests`, `deadlines`, `chats`) MUST have `ownerId == request.auth.uid`, match the path `{userId} == request.auth.uid`, and require `request.auth.token.email_verified == true`. No user can ever read, list, or mutate another user's profile, digests, deadlines, or chat history.
2. **Master Gate Parent Existence:** Subcollection creates (`digests`, `deadlines`, `chats`) MUST verify that `/users/{userId}` exists (`exists(/databases/$(database)/documents/users/$(userId))`).
3. **Immutable Audit Fields & Server Timestamps:** `ownerId` and `createdAt` are immutable after creation; `createdAt == request.time` on create, and `updatedAt == request.time` on create and update.
4. **No Shadow Fields & Bounded Strings/Arrays:** Every create enforces `hasAll` + `hasOnly`; every update enforces `isValid[Entity](incoming())` + explicit `affectedKeys().hasOnly(...)`; all string fields enforce `.size() <= maxLength`; `sourceEmailIds` enforces `.size() <= 10`.
5. **Path ID Hardening:** Every single-doc `get`, `create`, `update`, `delete` validates document IDs via `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Payloads (All MUST Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/uidA` (`auth == null`).
2. **Cross-tenant PII read** of `/users/uidB` by `uidA`.
3. **Unverified email write** to `/users/uidA` (`email_verified == false`).
4. **Identity spoofing on create:** `uidA` creates `/users/uidA/deadlines/d1` with `ownerId: "uidB"`.
5. **Shadow field injection on create:** `uidA` creates `/users/uidA` with extra ghost key `isAdmin: true`.
6. **Plan privilege escalation on update:** `uidA` updates `/users/uidA` modifying `plan` to `"premium"` without allowed field transition or modifying `ownerId`.
7. **Immutable createdAt tampering:** `uidA` updates `/users/uidA/deadlines/d1` changing `createdAt`.
8. **Client-forged timestamp:** `uidA` creates `/users/uidA/digests/dig1` with `createdAt` != `request.time`.
9. **Path ID poisoning:** `uidA` creates `/users/uidA/deadlines/bad id with spaces!!!`.
10. **Oversized string Denial-of-Wallet:** `uidA` creates `/users/uidA/chats/m1` with `text` > 4000 chars.
11. **Unbounded array poisoning:** `uidA` creates `/users/uidA/chats/m1` with `sourceEmailIds` containing 15 elements or a non-string first element.
12. **Orphaned subcollection write:** `uidA` creates `/users/uidA/deadlines/d1` before `/users/uidA` parent document exists.
