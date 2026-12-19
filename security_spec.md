# Security Specification — Art by Lya

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every undefined collection path is denied by `match /{document=**} { allow read, write: if false; }`.
2. **PII Isolation**: `/appointments/{appointmentId}` and `/clients/{clientId}` hold PII (`clientEmail`, `clientPhone`, `clientName`). Only the owning user (`resource.data.userId == request.auth.uid`) or verified Salon Admin (`isAdmin()`) may read `/appointments`. Only `isAdmin()` may read or write `/clients`.
3. **Atomic Slot Synchronization**: Creating an `/appointments/{appointmentId}` document requires atomically creating `/availability/{appointmentId}` (`existsAfter`), and vice-versa. Updating an `/availability/{slotId}` status requires matching the synced `/appointments/{slotId}` (`getAfter`).
4. **Identity Integrity & Email Spoofing Protection**: Admin privilege via email (`bssngillyana@gmail.com`) strictly requires `request.auth.token.email_verified == true`. Client writes require `request.auth.token.email_verified == true` and `incoming().userId == request.auth.uid`.
5. **Terminal State Locking**: Once an appointment reaches `'completed'`, `'cancelled'`, or `'no_show'`, non-admin clients cannot mutate it again.
6. **Strict Schema & Bounded Arrays**: All writes pass `isValid[Entity](incoming())`, enforce `hasAll` and `hasOnly` on creates, `affectedKeys().hasOnly(...)` on updates, bounded string `.size()`, regex-checked IDs/dates/times, and `request.time` server timestamps.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Appointment Create**: Missing `request.auth` creating `/appointments/apt_1`.
2. **Unverified Admin Email Spoof**: User with `email == 'bssngillyana@gmail.com'` and `email_verified: false` attempting admin write to `/services/svc_1`.
3. **Identity Spoofing on Booking**: User `uid_A` creating `/appointments/apt_2` with `userId: 'uid_B'`.
4. **Shadow Ghost Field Injection**: User creating `/appointments/apt_3` with an extra field `isVipFree: true`.
5. **Orphaned Appointment Without Availability**: Creating `/appointments/apt_4` alone without batched `/availability/apt_4`.
6. **Orphaned Availability Without Appointment**: Creating `/availability/apt_5` alone without batched `/appointments/apt_5`.
7. **Cross-User PII Read / List Scraping**: User `uid_A` listing `/appointments` without `where('userId', '==', 'uid_A')` or reading `uid_B`'s appointment.
8. **Client Privilege Escalation on Update**: Non-admin user updating `/appointments/apt_6` status to `'completed'` or changing `totalPrice` to `1`.
9. **Terminal State Bypass**: Non-admin user trying to re-open a `'cancelled'` appointment back to `'confirmed'`.
10. **Path ID Poisoning**: Attempting to write `/services/invalid$id!with_huge_length` (rejected by `isValidId`).
11. **Client Timestamp Tampering**: Submitting `createdAt` or `updatedAt` != `request.time`.
12. **Client CRM Access by Non-Admin**: Signed-in non-admin user attempting to read or list `/clients`.
13. **Review Identity/Verification Spoofing**: Non-admin user creating `/reviews/rev_1` with another user's `authorUid`, `verified: false`, `visible: false`, or injecting `studioReply`.
14. **Review Moderation Bypass**: Non-admin user toggling `visible` or editing `studioReply` on an existing review.
