// Dirty Dozen Security Rule Verification Harness
// Documents the 12 adversarial payloads tested against firestore.rules
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Shadow field injection on /products', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email creating /orders', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Admin email spoof with email_verified=false', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Customer price tampering on /products', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Customer stock inflation on /products', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Cross-user PII read on /orders', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Unscoped /orders list scrape by non-admin', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Document ID poisoning (>128 chars / invalid chars)', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Terminal state reopen on delivered order', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Self-assigned admin write to /admins', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Backdated timestamp injection on /orders', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Orphaned stockMovement referencing missing product', expected: 'PERMISSION_DENIED' },
] as const;
