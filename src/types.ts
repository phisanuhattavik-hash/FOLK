import type { Timestamp } from 'firebase/firestore';

export type SizeKey = 'S' | 'M' | 'L' | 'XL';
export const SIZES: readonly SizeKey[] = ['S', 'M', 'L', 'XL'] as const;

export type CategoryType =
  | 'เสื้อเชิ้ต'
  | 'เสื้อยืด'
  | 'ฮู้ดดี้'
  | 'นิตแวร์'
  | 'แจ็คเก็ต'
  | 'เบลเซอร์และสูท'
  | 'กางเกง'
  | 'กระโปรงและเดรส'
  | 'ชุดกีฬาและลำลอง'
  | 'แอคเซสซอรี';

export const CATEGORIES: readonly CategoryType[] = [
  'เสื้อเชิ้ต',
  'เสื้อยืด',
  'ฮู้ดดี้',
  'นิตแวร์',
  'แจ็คเก็ต',
  'เบลเซอร์และสูท',
  'กางเกง',
  'กระโปรงและเดรส',
  'ชุดกีฬาและลำลอง',
  'แอคเซสซอรี',
] as const;

export type SilhouetteType =
  | 'shirt'
  | 'hoodie'
  | 'trousers'
  | 'jacket'
  | 'cardigan'
  | 'tee'
  | 'blazer'
  | 'dress'
  | 'skirt'
  | 'shorts'
  | 'polo'
  | 'accessory';

export type PaymentMethod = 'promptpay' | 'cod' | 'card';
export type OrderStatus = 'confirmed' | 'packing' | 'shipped' | 'delivered' | 'cancelled';
export type MovementType = 'sale_deduct' | 'auto_restock' | 'manual_adjust' | 'order_cancel_restore';
export type RestockAlertStatus = 'pending' | 'auto_fulfilled' | 'approved' | 'dismissed';

export type MemberTier = 'Classic' | 'Silver' | 'Gold';
export type MemberRole = 'member' | 'staff' | 'admin';

export const TIER_DISCOUNT_RATE: Record<MemberTier, number> = {
  Classic: 0,
  Silver: 0.05,
  Gold: 0.1,
};

export type SizeStockMap = Record<SizeKey, number>;

export const BLUEPRINT_LIMITS = {
  SKU_REGEX: /^[A-Z0-9-]+$/,
  SKU_MIN: 3,
  SKU_MAX: 32,
  NAME_MIN: 2,
  NAME_MAX: 120,
  DESC_MAX: 1000,
  COLOR_HEX_REGEX: /^#[0-9A-Fa-f]{6}$/,
  COLOR_NAME_MAX: 40,
  FABRIC_MAX: 120,
  CUSTOMER_NAME_MAX: 100,
  CUSTOMER_EMAIL_MAX: 120,
  CUSTOMER_PHONE_MAX: 30,
  ADDRESS_MAX: 300,
  NOTE_MAX: 200,
  ADMIN_EMAIL: 'phisanuhattavik@gmail.com',
} as const;

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: CategoryType;
  description: string;
  price: number;
  costPrice: number;
  imageUrl: string;
  silhouette: SilhouetteType;
  colorName: string;
  colorHex: string;
  fabric: string;
  sizeStock: SizeStockMap;
  totalStock: number;
  reorderPoint: number;
  reorderQty: number;
  autoRestock: boolean;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  defaultAddress: string;
  preferredSize: SizeKey;
  role: MemberRole;
  tier: MemberTier;
  points: number;
  totalSpent: number;
  ordersCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StoreConfig {
  storeName: string;
  freeShippingThreshold: number;
  flatShippingFee: number;
  silverThreshold: number;
  goldThreshold: number;
  autoRestockGlobal: boolean;
  updatedAt?: Timestamp;
}

export const DEFAULT_STORE_CONFIG: Omit<StoreConfig, 'updatedAt'> = {
  storeName: 'KHAM ATELIER',
  freeShippingThreshold: 2500,
  flatShippingFee: 60,
  silverThreshold: 5000,
  goldThreshold: 15000,
  autoRestockGlobal: true,
};

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  size: SizeKey;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  totalAmount: number;
  status: OrderStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StockMovement {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  size: SizeKey;
  type: MovementType;
  delta: number;
  stockBefore: number;
  stockAfter: number;
  referenceId: string;
  note: string;
  actorId: string;
  createdAt?: Timestamp;
}

export interface RestockAlert {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  size: SizeKey;
  currentStock: number;
  reorderPoint: number;
  recommendedQty: number;
  status: RestockAlertStatus;
  triggeredByOrderId: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CartItem {
  productId: string;
  size: SizeKey;
  quantity: number;
}
