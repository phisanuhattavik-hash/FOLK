import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { SEED_PRODUCTS } from '../data/seedCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_STORE_CONFIG,
  TIER_DISCOUNT_RATE,
  type MemberProfile,
  type MemberRole,
  type MemberTier,
  type Order,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type Product,
  type RestockAlert,
  type SizeKey,
  type SizeStockMap,
  type StoreConfig,
} from '../types';

function computeTotalStock(sizeStock: SizeStockMap): number {
  return sizeStock.S + sizeStock.M + sizeStock.L + sizeStock.XL;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).substring(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function computeTierForSpend(
  totalSpent: number,
  config: Omit<StoreConfig, 'updatedAt'>
): MemberTier {
  if (totalSpent >= config.goldThreshold) return 'Gold';
  if (totalSpent >= config.silverThreshold) return 'Silver';
  return 'Classic';
}

export async function ensureMemberProfile(user: User): Promise<void> {
  const memberRef = doc(db, 'members', user.uid);
  try {
    const snap = await getDoc(memberRef);
    if (!snap.exists()) {
      await setDoc(memberRef, {
        uid: user.uid,
        email: (user.email || 'member@khamatelier.com').slice(0, BLUEPRINT_LIMITS.CUSTOMER_EMAIL_MAX),
        displayName: (user.displayName || user.email?.split('@')[0] || 'สมาชิกใหม่').slice(
          0,
          BLUEPRINT_LIMITS.CUSTOMER_NAME_MAX
        ),
        phone: '',
        defaultAddress: '',
        preferredSize: 'M',
        role: 'member',
        tier: 'Classic',
        points: 0,
        totalSpent: 0,
        ordersCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `members/${user.uid}`);
  }
}

export async function updateOwnMemberProfile(
  uid: string,
  payload: {
    displayName: string;
    phone: string;
    defaultAddress: string;
    preferredSize: SizeKey;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'members', uid), {
      displayName: payload.displayName.trim().slice(0, BLUEPRINT_LIMITS.CUSTOMER_NAME_MAX) || 'สมาชิก',
      phone: payload.phone.trim().slice(0, BLUEPRINT_LIMITS.CUSTOMER_PHONE_MAX),
      defaultAddress: payload.defaultAddress.trim().slice(0, BLUEPRINT_LIMITS.ADDRESS_MAX),
      preferredSize: payload.preferredSize,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `members/${uid}`);
  }
}

export async function adminUpdateMemberAccount(
  member: MemberProfile,
  updates: {
    tier?: MemberTier;
    points?: number;
    role?: MemberRole;
  }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const nextRole = updates.role ?? member.role;
    batch.update(doc(db, 'members', member.uid), {
      tier: updates.tier ?? member.tier,
      points: Math.max(0, Math.floor(updates.points ?? member.points)),
      role: nextRole,
      updatedAt: serverTimestamp(),
    });

    const adminDocRef = doc(db, 'admins', member.uid);
    if (nextRole === 'admin') {
      batch.set(adminDocRef, {
        email: member.email,
        role: 'admin',
        createdAt: serverTimestamp(),
      });
    } else if (member.email !== BLUEPRINT_LIMITS.ADMIN_EMAIL) {
      batch.delete(adminDocRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `members/${member.uid}`);
  }
}

export async function saveStoreConfigToFirestore(
  config: Omit<StoreConfig, 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'storeConfig', 'default'), {
      storeName: config.storeName.trim().slice(0, 80) || DEFAULT_STORE_CONFIG.storeName,
      freeShippingThreshold: Math.max(0, Math.round(config.freeShippingThreshold)),
      flatShippingFee: Math.max(0, Math.round(config.flatShippingFee)),
      silverThreshold: Math.max(0, Math.round(config.silverThreshold)),
      goldThreshold: Math.max(0, Math.round(config.goldThreshold)),
      autoRestockGlobal: Boolean(config.autoRestockGlobal),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storeConfig/default');
  }
}

export async function seedInitialProductsToFirestore(): Promise<void> {
  const batch = writeBatch(db);
  for (const item of SEED_PRODUCTS) {
    const ref = doc(db, 'products', item.id);
    batch.set(ref, {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'storeConfig', 'default'), {
    ...DEFAULT_STORE_CONFIG,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function syncMissingSeedProductsToFirestore(existingIds: string[]): Promise<number> {
  const existingSet = new Set(existingIds);
  const missing = SEED_PRODUCTS.filter((item) => !existingSet.has(item.id));
  if (missing.length === 0) return 0;

  const batch = writeBatch(db);
  for (const item of missing) {
    batch.set(doc(db, 'products', item.id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export interface CheckoutInput {
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  storeConfig: Omit<StoreConfig, 'updatedAt'>;
  isAdminUser: boolean;
}

export interface CheckoutResult {
  orderId: string;
  orderNumber: string;
  earnedPoints: number;
  discountApplied: number;
  triggeredAutoRestocks: { productId: string; size: SizeKey; addedQty: number }[];
  pendingAlertCount: number;
}

export async function placeOrderWithAtomicStock(
  input: CheckoutInput
): Promise<CheckoutResult> {
  const orderId = generateId('ord');
  const orderNumber = `ORD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const itemsByProduct = new Map<string, OrderItem[]>();
  for (const item of input.items) {
    const existing = itemsByProduct.get(item.productId) ?? [];
    existing.push(item);
    itemsByProduct.set(item.productId, existing);
  }

  const productIds = Array.from(itemsByProduct.keys());
  const pendingAutoRestocks: {
    alertId: string;
    productId: string;
    size: SizeKey;
    recommendedQty: number;
  }[] = [];
  let pendingAlertCount = 0;
  let earnedPoints = 0;
  let discountApplied = 0;

  try {
    await runTransaction(db, async (tx) => {
      // 1. Read all product docs & member doc first
      const productSnaps = await Promise.all(
        productIds.map((pid) => tx.get(doc(db, 'products', pid)))
      );
      const memberRef = doc(db, 'members', input.userId);
      const memberSnap = await tx.get(memberRef);

      const updates: {
        pid: string;
        product: Product;
        newSizeStock: SizeStockMap;
        movements: {
          size: SizeKey;
          delta: number;
          before: number;
          after: number;
        }[];
        alerts: {
          alertId: string;
          size: SizeKey;
          after: number;
          reorderPoint: number;
          recommendedQty: number;
          autoRestock: boolean;
        }[];
      }[] = [];

      let computedSubtotal = 0;

      for (let i = 0; i < productIds.length; i++) {
        const pid = productIds[i];
        const snap = productSnaps[i];
        if (!snap.exists()) {
          throw new Error(`ไม่พบสินค้า ${pid} ในระบบ`);
        }

        const productData = snap.data() as Product;
        const sizeStock: SizeStockMap = { ...productData.sizeStock };
        const orderedList = itemsByProduct.get(pid) ?? [];
        const movements: { size: SizeKey; delta: number; before: number; after: number }[] = [];
        const alerts: {
          alertId: string;
          size: SizeKey;
          after: number;
          reorderPoint: number;
          recommendedQty: number;
          autoRestock: boolean;
        }[] = [];

        for (const orderItem of orderedList) {
          const before = sizeStock[orderItem.size];
          if (before < orderItem.quantity) {
            throw new Error(
              `สินค้า "${productData.name}" ไซส์ ${orderItem.size} คงเหลือเพียง ${before} ตัว (ไม่เพียงพอ)`
            );
          }
          const after = before - orderItem.quantity;
          sizeStock[orderItem.size] = after;
          computedSubtotal += productData.price * orderItem.quantity;

          movements.push({
            size: orderItem.size,
            delta: -orderItem.quantity,
            before,
            after,
          });

          if (after <= productData.reorderPoint) {
            const alertId = generateId('alt');
            alerts.push({
              alertId,
              size: orderItem.size,
              after,
              reorderPoint: productData.reorderPoint,
              recommendedQty: productData.reorderQty,
              autoRestock: productData.autoRestock && input.storeConfig.autoRestockGlobal,
            });
          }
        }

        updates.push({
          pid,
          product: productData,
          newSizeStock: sizeStock,
          movements,
          alerts,
        });
      }

      const cleanSubtotal = Math.round(computedSubtotal);
      const memberData = memberSnap.exists() ? (memberSnap.data() as MemberProfile) : null;
      const discountRate = memberData ? TIER_DISCOUNT_RATE[memberData.tier] : 0;
      discountApplied = Math.round(cleanSubtotal * discountRate);
      const afterDiscount = Math.max(0, cleanSubtotal - discountApplied);
      const shippingFee =
        afterDiscount >= input.storeConfig.freeShippingThreshold
          ? 0
          : input.storeConfig.flatShippingFee;
      const totalAmount = afterDiscount + shippingFee;
      earnedPoints = Math.min(5000, Math.floor(totalAmount / 100));

      // 2. Write order document
      const orderRef = doc(db, 'orders', orderId);
      tx.set(orderRef, {
        orderNumber,
        userId: input.userId,
        customerName: input.customerName.trim().slice(0, BLUEPRINT_LIMITS.CUSTOMER_NAME_MAX),
        customerEmail: input.customerEmail.trim().slice(0, BLUEPRINT_LIMITS.CUSTOMER_EMAIL_MAX),
        customerPhone: input.customerPhone.trim().slice(0, BLUEPRINT_LIMITS.CUSTOMER_PHONE_MAX),
        shippingAddress: input.shippingAddress.trim().slice(0, BLUEPRINT_LIMITS.ADDRESS_MAX),
        paymentMethod: input.paymentMethod,
        items: input.items.slice(0, 20),
        subtotal: cleanSubtotal,
        shippingFee,
        totalAmount,
        status: 'confirmed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 3. Update Member Loyalty Points & Tier atomically
      if (memberData) {
        const nextTotalSpent = memberData.totalSpent + totalAmount;
        const nextTier = computeTierForSpend(nextTotalSpent, input.storeConfig);
        tx.update(memberRef, {
          points: memberData.points + earnedPoints,
          totalSpent: nextTotalSpent,
          ordersCount: memberData.ordersCount + 1,
          tier: nextTier,
          updatedAt: serverTimestamp(),
        });
      }

      // 4. Write product deductions, stock movements, and low-stock alerts
      for (const u of updates) {
        tx.update(doc(db, 'products', u.pid), {
          sizeStock: u.newSizeStock,
          totalStock: computeTotalStock(u.newSizeStock),
          updatedAt: serverTimestamp(),
        });

        for (const mv of u.movements) {
          const mvRef = doc(collection(db, 'stockMovements'), generateId('mv'));
          tx.set(mvRef, {
            productId: u.pid,
            sku: u.product.sku,
            productName: u.product.name.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
            size: mv.size,
            type: 'sale_deduct',
            delta: mv.delta,
            stockBefore: mv.before,
            stockAfter: mv.after,
            referenceId: orderNumber,
            note: `ตัดสต็อกอัตโนมัติจากคำสั่งซื้อ ${orderNumber} (${mv.size})`.slice(
              0,
              BLUEPRINT_LIMITS.NOTE_MAX
            ),
            actorId: input.userId,
            createdAt: serverTimestamp(),
          });
        }

        for (const al of u.alerts) {
          tx.set(doc(db, 'restockAlerts', al.alertId), {
            productId: u.pid,
            sku: u.product.sku,
            productName: u.product.name.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
            size: al.size,
            currentStock: al.after,
            reorderPoint: al.reorderPoint,
            recommendedQty: al.recommendedQty,
            status: 'pending',
            triggeredByOrderId: orderNumber,
            createdBy: input.userId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          pendingAlertCount += 1;
          if (al.autoRestock) {
            pendingAutoRestocks.push({
              alertId: al.alertId,
              productId: u.pid,
              size: al.size,
              recommendedQty: al.recommendedQty,
            });
          }
        }
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('ไม่พบสินค้า')) {
      throw error;
    }
    if (error instanceof Error && error.message.includes('คงเหลือเพียง')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }

  const triggeredAutoRestocks: { productId: string; size: SizeKey; addedQty: number }[] = [];
  if (input.isAdminUser && pendingAutoRestocks.length > 0) {
    for (const item of pendingAutoRestocks) {
      await fulfillSingleRestockAlert(item.alertId, input.userId, true);
      triggeredAutoRestocks.push({
        productId: item.productId,
        size: item.size,
        addedQty: item.recommendedQty,
      });
    }
  }

  return {
    orderId,
    orderNumber,
    earnedPoints,
    discountApplied,
    triggeredAutoRestocks,
    pendingAlertCount,
  };
}

export async function fulfillSingleRestockAlert(
  alertId: string,
  actorId: string,
  isAutomatic: boolean
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const alertRef = doc(db, 'restockAlerts', alertId);
      const alertSnap = await tx.get(alertRef);
      if (!alertSnap.exists()) return;
      const alert = alertSnap.data() as RestockAlert;
      if (alert.status !== 'pending') return;

      const productRef = doc(db, 'products', alert.productId);
      const productSnap = await tx.get(productRef);
      if (!productSnap.exists()) return;
      const product = productSnap.data() as Product;

      const before = product.sizeStock[alert.size];
      const added = Math.max(1, alert.recommendedQty);
      const after = before + added;
      const nextSizeStock: SizeStockMap = {
        ...product.sizeStock,
        [alert.size]: after,
      };

      tx.update(productRef, {
        sizeStock: nextSizeStock,
        totalStock: computeTotalStock(nextSizeStock),
        updatedAt: serverTimestamp(),
      });

      tx.update(alertRef, {
        status: isAutomatic ? 'auto_fulfilled' : 'approved',
        currentStock: after,
        updatedAt: serverTimestamp(),
      });

      const poRef = `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      tx.set(doc(db, 'stockMovements', generateId('mv')), {
        productId: alert.productId,
        sku: product.sku,
        productName: product.name.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
        size: alert.size,
        type: 'auto_restock',
        delta: added,
        stockBefore: before,
        stockAfter: after,
        referenceId: poRef,
        note: isAutomatic
          ? `ระบบเติมสต็อกอัตโนมัติ (ต่ำกว่าจุดสั่งซื้อ ${alert.reorderPoint} ตัว)`
          : `อนุมัติเติมสต็อกตามคำแนะนำ (${alert.size})`,
        actorId,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restockAlerts/${alertId}`);
  }
}

export async function dismissRestockAlert(alertId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'restockAlerts', alertId), {
      status: 'dismissed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restockAlerts/${alertId}`);
  }
}

export async function adjustProductStock(
  product: Product,
  size: SizeKey,
  delta: number,
  note: string,
  actorId: string
): Promise<void> {
  if (delta === 0) return;
  try {
    await runTransaction(db, async (tx) => {
      const productRef = doc(db, 'products', product.id);
      const snap = await tx.get(productRef);
      if (!snap.exists()) throw new Error('ไม่พบสินค้า');
      const current = snap.data() as Product;
      const before = current.sizeStock[size];
      const after = Math.max(0, before + delta);
      const actualDelta = after - before;
      if (actualDelta === 0) return;

      const nextSizeStock: SizeStockMap = {
        ...current.sizeStock,
        [size]: after,
      };

      tx.update(productRef, {
        sizeStock: nextSizeStock,
        totalStock: computeTotalStock(nextSizeStock),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'stockMovements', generateId('mv')), {
        productId: product.id,
        sku: current.sku,
        productName: current.name.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
        size,
        type: 'manual_adjust',
        delta: actualDelta,
        stockBefore: before,
        stockAfter: after,
        referenceId: 'ADJ-MANUAL',
        note: (note.trim() || `ปรับสต็อกไซส์ ${size}`).slice(0, BLUEPRINT_LIMITS.NOTE_MAX),
        actorId,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function saveProductCatalogItem(
  payload: Omit<Product, 'id' | 'totalStock' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  const id = existingId || payload.sku.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const totalStock = computeTotalStock(payload.sizeStock);

  try {
    if (existingId) {
      await updateDoc(doc(db, 'products', existingId), {
        sku: payload.sku.trim().toUpperCase().slice(0, BLUEPRINT_LIMITS.SKU_MAX),
        name: payload.name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX),
        category: payload.category,
        description: payload.description.trim().slice(0, BLUEPRINT_LIMITS.DESC_MAX),
        price: Math.max(0, Math.round(payload.price)),
        costPrice: Math.max(0, Math.round(payload.costPrice)),
        imageUrl: payload.imageUrl.trim().slice(0, 500),
        silhouette: payload.silhouette,
        colorName: payload.colorName.trim().slice(0, BLUEPRINT_LIMITS.COLOR_NAME_MAX),
        colorHex: BLUEPRINT_LIMITS.COLOR_HEX_REGEX.test(payload.colorHex)
          ? payload.colorHex
          : '#2B2C2E',
        fabric: payload.fabric.trim().slice(0, BLUEPRINT_LIMITS.FABRIC_MAX),
        sizeStock: payload.sizeStock,
        totalStock,
        reorderPoint: Math.max(0, Math.round(payload.reorderPoint)),
        reorderQty: Math.max(1, Math.round(payload.reorderQty)),
        autoRestock: Boolean(payload.autoRestock),
        isActive: Boolean(payload.isActive),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'products', id), {
        sku: payload.sku.trim().toUpperCase().slice(0, BLUEPRINT_LIMITS.SKU_MAX),
        name: payload.name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX),
        category: payload.category,
        description: payload.description.trim().slice(0, BLUEPRINT_LIMITS.DESC_MAX),
        price: Math.max(0, Math.round(payload.price)),
        costPrice: Math.max(0, Math.round(payload.costPrice)),
        imageUrl: payload.imageUrl.trim().slice(0, 500),
        silhouette: payload.silhouette,
        colorName: payload.colorName.trim().slice(0, BLUEPRINT_LIMITS.COLOR_NAME_MAX),
        colorHex: BLUEPRINT_LIMITS.COLOR_HEX_REGEX.test(payload.colorHex)
          ? payload.colorHex
          : '#2B2C2E',
        fabric: payload.fabric.trim().slice(0, BLUEPRINT_LIMITS.FABRIC_MAX),
        sizeStock: payload.sizeStock,
        totalStock,
        reorderPoint: Math.max(0, Math.round(payload.reorderPoint)),
        reorderQty: Math.max(1, Math.round(payload.reorderQty)),
        autoRestock: Boolean(payload.autoRestock),
        isActive: Boolean(payload.isActive),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
  }
}

export async function toggleProductAutoRestock(product: Product): Promise<void> {
  try {
    await updateDoc(doc(db, 'products', product.id), {
      autoRestock: !product.autoRestock,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function deleteProductCatalogItem(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function updateOrderStatusAdmin(
  order: Order,
  nextStatus: OrderStatus,
  actorId: string
): Promise<void> {
  try {
    if (nextStatus === 'cancelled' && order.status !== 'cancelled') {
      await runTransaction(db, async (tx) => {
        const itemsByPid = new Map<string, OrderItem[]>();
        for (const item of order.items) {
          const list = itemsByPid.get(item.productId) ?? [];
          list.push(item);
          itemsByPid.set(item.productId, list);
        }

        const pids = Array.from(itemsByPid.keys());
        const snaps = await Promise.all(pids.map((pid) => tx.get(doc(db, 'products', pid))));

        tx.update(doc(db, 'orders', order.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });

        for (let i = 0; i < pids.length; i++) {
          const snap = snaps[i];
          if (!snap.exists()) continue;
          const product = snap.data() as Product;
          const nextSizeStock: SizeStockMap = { ...product.sizeStock };
          const items = itemsByPid.get(pids[i]) ?? [];

          for (const it of items) {
            const before = nextSizeStock[it.size];
            const after = before + it.quantity;
            nextSizeStock[it.size] = after;

            tx.set(doc(db, 'stockMovements', generateId('mv')), {
              productId: pids[i],
              sku: product.sku,
              productName: product.name.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
              size: it.size,
              type: 'order_cancel_restore',
              delta: it.quantity,
              stockBefore: before,
              stockAfter: after,
              referenceId: order.orderNumber,
              note: `คืนสต็อกอัตโนมัติจากการยกเลิก ${order.orderNumber}`,
              actorId,
              createdAt: serverTimestamp(),
            });
          }

          tx.update(doc(db, 'products', pids[i]), {
            sizeStock: nextSizeStock,
            totalStock: computeTotalStock(nextSizeStock),
            updatedAt: serverTimestamp(),
          });
        }
      });
    } else {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function cancelCustomerOrder(orderId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}
