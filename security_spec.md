# Firestore Security Specification — After Hours

## 1. Data Invariants
1. **Strict Owner Isolation**: Every document under `/users/{userId}` and its subcollections (`characters`, `campaigns`, `messages`) is readable and writable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate Parent Existence**: A `CharacterCard` or `Campaign` cannot be created unless its parent `/users/{userId}` document exists. A `DialogueMessage` cannot be created unless its parent `/users/{userId}/campaigns/{campaignId}` document exists, belongs to `request.auth.uid`, and is not `'archived'`.
3. **Immutable Ownership & Creation Timestamps**: `userId`, `ownerId`, `id`, `campaignId`, and `createdAt` can never be mutated after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Terminal Campaign Locking**: Once a campaign's `status` transitions to `'archived'`, no further updates or new messages are allowed on that campaign.
5. **Bounded Payloads & Anti-Shadow-Field Enforcement**: Every string has an explicit `.size()` bound matching `firebase-blueprint.json`; every array (`tags` <= 8, `journal` <= 40) is size-bounded and element-checked; no unallowlisted ("ghost") keys are permitted on create or update.
6. **Zero Blanket List Queries**: Root `/users` listing is denied (`allow list: if false`). Subcollection `list` rules explicitly assert `resource.data.ownerId == request.auth.uid` without `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get` on `/users/userA`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/userA`.
3. **Shadow Field Injection**: User A creates `/users/userA` with extra ghost field `isAdmin: true`.
4. **Identity Spoofing on Character**: User A creates `/users/userA/characters/c1` with `ownerId: "userB"`.
5. **ID Poisoning**: User A attempts to create `/users/userA/characters/bad$id..with spaces`.
6. **Client Timestamp Forgery**: User A creates a campaign with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()`.
7. **Orphaned Campaign Write**: User A creates `/users/userA/campaigns/camp1` before `/users/userA` exists.
8. **Out-of-Range Gauge Poisoning**: User A updates a campaign with `trust: 999` or `tension: -5`.
9. **Terminal State Bypass**: User A attempts to update `sceneTitle` on an already `'archived'` campaign.
10. **Immutable Field Mutation**: User A attempts to change `createdAt` or `ownerId` during a campaign update.
11. **Array Overflow Poisoning**: User A creates a character card with 12 tags (`> 8`) or a non-string tag `[123]`.
12. **Message Mutation Attack**: User A attempts to `update` an existing immutable message in `/users/userA/campaigns/camp1/messages/m1`.
