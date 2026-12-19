/**
 * Firestore Security Rules Verification Suite (Dirty Dozen Adversarial Matrix)
 * Verifies identity, integrity, PII isolation, atomicity, and state locking invariants.
 */

export const dirtyDozenPayloads = [
  {
    id: 'DD-01-unauthenticated-create',
    path: 'appointments/apt_unauth',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02-unverified-admin-email-spoof',
    path: 'services/svc_spoof',
    auth: { uid: 'attacker', email: 'bssngillyana@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03-identity-spoofing',
    path: 'appointments/apt_spoof',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { userId: 'uid_B', status: 'confirmed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04-shadow-ghost-field',
    path: 'appointments/apt_shadow',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { userId: 'uid_A', isVipFree: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05-orphaned-appointment',
    path: 'appointments/apt_orphan',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    batchedWithAvailability: false,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06-orphaned-availability',
    path: 'availability/apt_orphan_slot',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    batchedWithAppointment: false,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07-cross-user-pii-read',
    path: 'appointments/apt_user_B',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08-client-price-tampering',
    path: 'appointments/apt_user_A',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    operation: 'update',
    payload: { totalPrice: 1, status: 'completed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09-terminal-state-reopen',
    path: 'appointments/apt_cancelled_A',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    operation: 'update',
    payload: { status: 'confirmed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10-path-id-poisoning',
    path: 'services/bad$id!',
    auth: { uid: 'admin', email: 'bssngillyana@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11-client-timestamp-tampering',
    path: 'appointments/apt_time_spoof',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12-non-admin-crm-read',
    path: 'clients/client_1',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-13-review-identity-spoof',
    path: 'reviews/rev_spoof',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { authorUid: 'uid_B', verified: false, visible: false, studioReply: 'Fake reply' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-14-review-moderation-bypass',
    path: 'reviews/rev_1',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    operation: 'update',
    payload: { visible: false, studioReply: 'Injected' },
    expected: 'PERMISSION_DENIED',
  },
];
