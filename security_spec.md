# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Product Integrity**: A `Product` can only be created, deleted, or modified in catalog/pricing fields by an Admin (`isAdmin()`). Customers during verified checkout may only decrement `sizeStock` and `totalStock` along with `updatedAt`, never inflating stock or altering prices.
2. **Order Ownership & PII Isolation**: Every `Order` must belong to `request.auth.uid` (`userId == request.auth.uid`), have `email_verified == true`, and can only be read (`get`/`list`) by its owner or an Admin.
3. **Terminal Order Locking**: Once an order reaches `delivered` or `cancelled`, non-admins cannot mutate it. Non-admins may only transition their own `confirmed` order to `cancelled` (`affectedKeys().hasOnly(['status', 'updatedAt'])`).
4. **Stock Movement Integrity**: Every `StockMovement` references an existing `/products/{productId}`, matches `actorId == request.auth.uid`, and enforces `createdAt == request.time`. Non-admins may only log `sale_deduct` or `order_cancel_restore`.
5. **Restock Alert Integrity**: Every `RestockAlert` references an existing `/products/{productId}`. Non-admins may only create `pending` alerts (`createdBy == request.auth.uid`); only Admins may approve, auto-fulfill, or dismiss alerts.
6. **Temporal & Path Hardening**: All document IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars) and all timestamps match `request.time`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Product Create**: `{ ..., isVerified: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Unverified Email Order Spoofing**: Authenticated user with `email_verified: false` creating `/orders/ord1` -> Blocked by `isVerifiedUser()`.
3. **Admin Email Spoof**: User token has `email: "phisanuhattavik@gmail.com"` with `email_verified: false` -> Blocked by `request.auth.token.email_verified == true`.
4. **Customer Price Tampering**: Non-admin updates `/products/p1` changing `price` from `1890` to `1` -> Blocked by `affectedKeys().hasOnly(['sizeStock', 'totalStock', 'updatedAt'])`.
5. **Customer Stock Inflation**: Non-admin updates `/products/p1` increasing `totalStock` from `10` to `999` -> Blocked by `incoming().totalStock < existing().totalStock`.
6. **PII Cross-User Read**: Customer B calls `get(/orders/orderOwnedByA)` -> Blocked by `resource.data.userId == request.auth.uid || isAdmin()`.
7. **Blanket Order List Scrape**: Customer calls `list(/orders)` without `where('userId', '==', uid)` -> Blocked by `allow list: if isAdmin() || (isSignedIn() && resource.data.userId == request.auth.uid)`.
8. **ID Poisoning**: Creating `/products/` with a 500-char ID or invalid characters `../admin` -> Blocked by `isValidId()`.
9. **Terminal Order Reopen**: Customer updates `/orders/ord1` from `status: "delivered"` to `status: "confirmed"` -> Blocked by terminal state lock.
10. **Self-Assigned Admin**: Customer writes `/admins/{uid}` with `{ role: "admin" }` -> Blocked because `/admins` write requires existing `isAdmin()`.
11. **Backdated Timestamp**: Creating `/orders/ord1` with `createdAt` in 2020 -> Blocked by `incoming().createdAt == request.time`.
12. **Orphaned Stock Movement**: Creating `/stockMovements/m1` referencing nonexistent `productId: "fake_id"` -> Blocked by `exists(/databases/$(database)/documents/products/$(incoming().productId))`.
