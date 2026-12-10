# FindBack Firestore Security Specification

## 1. Data Invariants
- Every document under `/users/{userId}/private/info` belongs strictly to `request.auth.uid == userId`, with `uid` immutable and PII (`email`) never readable by any non-owner.
- Every document under `/savedWatches/{watchId}` requires a verified Firebase user (`request.auth.token.email_verified == true`), `ownerId == request.auth.uid`, immutable `ownerId` and `createdAt`, bounded string sizes (`<= 100` for `itemName`, `<= 300` for `notes`), and terminal lock once `status == 'resolved'`.

## 2. Adversarial "Dirty Dozen" Payloads Tested
1. Unauthenticated read on `/users/{uid}/private/info` -> `PERMISSION_DENIED`.
2. Authenticated cross-user read on `/users/{otherUid}/private/info` -> `PERMISSION_DENIED`.
3. Unverified email account (`email_verified == false`) writing `/savedWatches/{id}` -> `PERMISSION_DENIED`.
4. Spoofed `ownerId` on create (`ownerId != request.auth.uid`) -> `PERMISSION_DENIED`.
5. Shadow ghost field (`isVerified: true`) injected on `/savedWatches/{id}` create -> `PERMISSION_DENIED` via `hasOnly`.
6. Oversized `itemName` (> 100 chars) or junk doc ID (> 128 chars or invalid chars) -> `PERMISSION_DENIED`.
7. Client-forged `createdAt` not matching `request.time` -> `PERMISSION_DENIED`.
8. Unscoped `list` query on `/savedWatches` without `ownerId == request.auth.uid` filter -> `PERMISSION_DENIED`.
9. Updating immutable `ownerId` or `createdAt` on `/savedWatches/{id}` -> `PERMISSION_DENIED`.
10. Updating `/savedWatches/{id}` after terminal `status == 'resolved'` -> `PERMISSION_DENIED`.
11. Unauthenticated read/write on `/test/connection` or any undeclared collection -> `PERMISSION_DENIED`.
12. Cross-user delete on `/savedWatches/{id}` -> `PERMISSION_DENIED`.
