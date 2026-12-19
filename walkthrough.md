# Security Summary

**Reviewed Files**: 14 (active app auth, Firebase config, security rules, links, CRM, upload, `.gitignore`, `.env.example`, and dependency manifest)
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Verified Token Claim Sync & Error Context | `src/lib/firebase.ts` | 109–215 | Profile creation checked only the client-cached `emailVerified` flag and `user.email`, which could lag behind the signed ID token right after email verification and report read/write denials under a single generic write error. | High | Fixed | Refreshed and verified the signed ID token's `email_verified` and `email` claims before accessing `users/{uid}`, retried once after refreshing on stale-token denials, and separated read vs. create error reporting. |
| Token Claim Type Guards | `firestore.rules` | 33, 399 | Email comparisons against `request.auth.token.email` did not explicitly verify the claim was a string before equality checks. | Medium | Fixed | Added `request.auth.token.email is string` guards inside `isAdmin()` and `/users/{userId}` `allow create`, validated via ESLint, and redeployed rules. |
| Social Profile URL Sanitization | `src/components/SocialLinks.tsx` | 3–27 | User-supplied Instagram and Snapchat handles were placed directly into external profile URLs without restricting characters. | Medium | Fixed | Stripped all characters outside `[a-zA-Z0-9._-]` and URL-encoded the handle before building Instagram and Snapchat links. |
| Phone Link Sanitization | `src/components/admin/AdminCRMTab.tsx` | 110 | Client phone numbers only stripped whitespace before building `tel:` links. | Low | Fixed | Restricted `tel:` link values strictly to digits and `+`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Secrets & GitHub Safety | `.gitignore`, `.env.example` | Environment files (`.env*`) and build outputs (`dist/`, `node_modules/`) are excluded from GitHub; no private server keys, passwords, or access tokens are hardcoded in client code. |
| Authentication & Admin Access | `src/App.tsx`, `src/lib/firebase.ts`, `firestore.rules` | Admin privileges are derived solely from verified Firebase Authentication email claims and the Firestore `/admins/{uid}` registry—never from client-side passcodes or editable profile fields. |
| Database Isolation & Validation | `firestore.rules`, `firebase-blueprint.json` | Default-deny safety net on all unmatched paths; strict key/type/size validation on every entity; PII (`users`, `appointments`, `clients`) restricted to owner or admin; verified reviews enforce author ownership and server timestamps. |
| Safe Rendering | `src/` | Zero uses of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, or dynamic `javascript:` links across the codebase. |
| Auth UX & In-App Browsers | `src/components/auth/AuthScreen.tsx` | Email and password login is shown first with isolated Google popup error handling, clear French Firebase error messages, spam-folder hint, and in-app browser copy-link guidance. |

### Residual Notes
- **Dependency audit (`bun audit`)**: 4 moderate advisories exist only inside build/lint development tools (`glob` and `minimatch` under `vite-plugin-pwa`, `eslint`, and `@firebase/eslint-plugin-security-rules`); none execute in the browser runtime or expose user data.
- **External configuration (Needs Follow-Up)**: Confirm `lya-reservation-site.vercel.app` is listed under Firebase Authentication → Settings → Authorized domains, and push the latest commits to GitHub so Vercel serves the updated login screen and Firebase sync code. Note that Firebase web config values in `firebase-applet-config.json` are public client identifiers by design; data protection is enforced by Firestore rules and Authentication.

## PoC Verification

### Verified-Email Profile Access & Claim Guard

#### Summary
| Field | Value |
|---|---|
| Issue Type | Stale ID Token Claim & Unchecked Email Claim Equality |
| Impact | High |
| Affected File | `src/lib/firebase.ts:109–215`, `firestore.rules:33, 399` |
| Test Scenario | A newly verified email/password user (`emailVerified: true`) logs in with mixed-case email or before Firestore's cached JWT updates, or a forged token omits a string `email` claim. |

#### How It Was Fixed
`getOrCreateUserProfile()` now reads the signed ID token's `email_verified` and `email` claims (forcing a refresh when needed), retries once on a stale-token permission denial, and separates `GET` vs. `CREATE` error reporting. Firestore rules also require `request.auth.token.email is string` before checking equality.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Verified email/password user signs in and enters `hydrateAuthenticatedUser()` | Calls `checkIsAdminUser()` and `getOrCreateUserProfile()` |
| 2 | `getVerifiedTokenEmail()` fetches/refreshes JWT claims in `src/lib/firebase.ts` | Uses exact signed `claims.email` and confirms `claims.email_verified === true` |
| 3 | Firestore evaluates `/users/{userId}` `allow create` in `firestore.rules` | Verifies `isVerifiedUser()`, `request.auth.uid == userId`, `request.auth.token.email is string`, exact email match, and server timestamps |
| 4 | Missing/non-string email claim or mismatched UID is sent | **Rejected Safely** (`Missing or insufficient permissions.`) |

#### Conclusion
**Fix Verified** — Verified users sync their profile cleanly using their signed token claims while forged, unverified, or mismatched payloads remain blocked by Firestore rules.

### Social & Phone Link Injection Sanitization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized External URL Interpolation |
| Impact | Medium |
| Affected File | `src/components/SocialLinks.tsx:3–27`, `src/components/admin/AdminCRMTab.tsx:110` |
| Test Scenario | Attacker enters `../../evil?redirect=https://bad.example` as an Instagram handle or `+33612345678;foo=bar` as a phone number. |

#### How It Was Fixed
Added `sanitizeSocialHandle()` with strict allowlist stripping (`[^a-zA-Z0-9._-]`) plus `encodeURIComponent`, and stripped `tel:` values down to `[^\d+]`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Untrusted handle `../../evil?redirect=https://bad.example` enters `buildInstagramUrl()` | Passes to `sanitizeSocialHandle()` |
| 2 | Regex removes `/`, `?`, `=`, `:` leaving only safe handle characters | Outputs `https://www.instagram.com/..evilredirecthttpsbad.example/` |
| 3 | Untrusted phone `+33612345678;foo=bar` enters `AdminCRMTab.tsx:110` | Outputs `tel:+33612345678` |

#### Conclusion
**Fix Verified** — User-supplied handles and phone numbers cannot inject URL schemes, query parameters, or path separators into rendered links.
