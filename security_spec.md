# Thakur Travels — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` and `/bookings/{bookingId}` contain customer PII (`email`, `phone`, `passengerName`). Only the authenticated owner (`request.auth.uid`) or a verified admin may `get` or `list` these documents.
2. **No Blanket Lists**: Every `allow list` rule evaluates `resource.data.ownerId == request.auth.uid` (or `isAdmin()`), never delegating filtering to client queries.
3. **Atomicity Guarantee**: Creating a booking in `/bookings/{bookingId}` MUST co-occur atomically with `/schedules/{scheduleId}` via `existsAfter(...)`.
4. **Immutable Ownership & Timestamps**: `ownerId`, `uid`, and `createdAt` cannot change after creation; `createdAt` and `updatedAt` MUST equal `request.time`.
5. **Terminal State Locking**: Once a booking reaches `status == 'cancelled'` or a trip plan reaches `status == 'settled'`, non-admin updates are permanently rejected.
6. **Bounded Payloads & Path Hardening**: Every single-document ID passes `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), every string has explicit `.size()` bounds, and every array has strict maximum length and element-type guards.
7. **Verified Email Requirement**: All standard user writes require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Identity Spoofing on Booking Create**: User A attempts to create `/bookings/bk_1` with `ownerId: "user_B"`.
2. **Shadow Field Injection**: User A creates `/bookings/bk_2` with valid fields plus ghost key `isFreeOverride: true`.
3. **Unverified Admin Email Spoof**: Caller with `email: "arpankr2802@gmail.com"` and `email_verified: false` tries to list all bookings.
4. **Cross-User PII Read**: Authenticated User B attempts `get` on `/users/user_A` or `/bookings/bk_owned_by_A`.
5. **Blanket List Scraping**: Authenticated User B queries `/bookings` without `where('ownerId', '==', 'user_B')`.
6. **ID Poisoning**: Caller attempts to create `/bookings/../../../etc/passwd` or a 200-char junk document ID.
7. **Orphan Booking Write**: User A creates `/bookings/bk_3` pointing to a `scheduleId` that does not exist in `/schedules` even after the batch.
8. **Terminal State Mutation**: User A tries to revert a `'cancelled'` booking back to `'confirmed'`.
9. **Client Timestamp Forgery**: User A creates `/tripPlans/tp_1` with backdated `createdAt` not equal to `request.time`.
10. **Value Poisoning on Allowed Update Field**: User A updates `/bookings/bk_1` setting `status: 12345` or a 500-char string.
11. **Array Flood / Denial of Wallet**: User A writes 100 seat codes into `/schedules/tt-101_2026-12-15` `bookedSeats` (limit 40) or 20 seats in a single booking (limit 6).
12. **Self-Assigned Admin Escalation**: User A tries to write `/admins/user_A` to grant themselves admin access.
