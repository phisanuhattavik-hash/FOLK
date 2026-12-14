import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowDownUp,
  Check,
  Database,
  Download,
  Layers,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { SEED_PRODUCTS } from '../data/seedCatalog';
import { signInWithGoogle, signOutUser } from '../firebase';
import {
  adjustProductStock,
  adminUpdateMemberAccount,
  deleteProductCatalogItem,
  dismissRestockAlert,
  fulfillSingleRestockAlert,
  saveStoreConfigToFirestore,
  syncMissingSeedProductsToFirestore,
  toggleProductAutoRestock,
  updateOrderStatusAdmin,
} from '../services/inventoryService';
import {
  CATEGORIES,
  SIZES,
  type CategoryType,
  type MemberProfile,
  type MemberRole,
  type MemberTier,
  type MovementType,
  type Order,
  type OrderStatus,
  type Product,
  type RestockAlert,
  type SizeKey,
  type StockMovement,
  type StoreConfig,
} from '../types';
import { ProductEditorModal } from './ProductEditorModal';

interface InventoryConsoleProps {
  user: User | null;
  isAdmin: boolean;
  products: Product[];
  isCatalogSeeded: boolean;
  orders: Order[];
  movements: StockMovement[];
  alerts: RestockAlert[];
  members: MemberProfile[];
  storeConfig: Omit<StoreConfig, 'updatedAt'>;
  onSeedCatalog: () => Promise<void>;
}

type AdminSection = 'overview' | 'matrix' | 'ledger' | 'orders' | 'members' | 'database';

const MOVEMENT_LABEL: Record<MovementType, { text: string; tone: string }> = {
  sale_deduct: { text: 'ตัดสต็อกขาย', tone: 'text-[#B91C1C]' },
  auto_restock: { text: 'เติมสต็อกอัตโนมัติ', tone: 'text-[#2F5238]' },
  manual_adjust: { text: 'ปรับสต็อกด้วยตนเอง', tone: 'text-[#1D4ED8]' },
  order_cancel_restore: { text: 'คืนสต็อก (ยกเลิกบิล)', tone: 'text-[#B45309]' },
};

const ORDER_STATUS_TH: Record<OrderStatus, string> = {
  confirmed: 'ยืนยันคำสั่งซื้อ',
  packing: 'กำลังแพ็คสินค้า',
  shipped: 'จัดส่งแล้ว',
  delivered: 'ส่งสำเร็จ',
  cancelled: 'ยกเลิกแล้ว',
};

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n'
  );
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function InventoryConsole({
  user,
  isAdmin,
  products,
  isCatalogSeeded,
  orders,
  movements,
  alerts,
  members,
  storeConfig,
  onSeedCatalog,
}: InventoryConsoleProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ทั้งหมด' | CategoryType>('ทั้งหมด');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | MovementType>('all');
  const [memberSearch, setMemberSearch] = useState('');
  const [editingProduct, setEditingProduct] = useState<Product | null | undefined>(undefined);
  const [autoEngineEnabled, setAutoEngineEnabled] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [configDraft, setConfigDraft] = useState<Omit<StoreConfig, 'updatedAt'>>(storeConfig);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSaved, setConfigSaved] = useState(false);

  useEffect(() => {
    setConfigDraft(storeConfig);
  }, [storeConfig]);

  const pendingAlerts = alerts.filter((a) => a.status === 'pending');

  useEffect(() => {
    if (!isAdmin || !user || !autoEngineEnabled || pendingAlerts.length === 0) return;
    if (!storeConfig.autoRestockGlobal) return;

    const productById = new Map(products.map((p) => [p.id, p]));
    const autoEligible = pendingAlerts.filter((al) => productById.get(al.productId)?.autoRestock);
    if (autoEligible.length === 0) return;

    const timer = window.setTimeout(async () => {
      for (const al of autoEligible) {
        await fulfillSingleRestockAlert(al.id, user.uid, true);
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [isAdmin, user, autoEngineEnabled, pendingAlerts, products, storeConfig.autoRestockGlobal]);

  const totalUnits = products.reduce((sum, p) => sum + p.totalStock, 0);
  const totalRetailValue = products.reduce((sum, p) => sum + p.price * p.totalStock, 0);
  const totalSalesRevenue = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const lowStockSizeCount = products.reduce(
    (cnt, p) => cnt + SIZES.filter((s) => p.sizeStock[s] <= p.reorderPoint).length,
    0
  );

  const existingIds = new Set(products.map((p) => p.id));
  const missingSeedCount = SEED_PRODUCTS.filter((s) => !existingIds.has(s.id)).length;

  const categoryBreakdown = CATEGORIES.map((cat) => {
    const items = products.filter((p) => p.category === cat);
    return {
      category: cat,
      skuCount: items.length,
      unitCount: items.reduce((s, p) => s + p.totalStock, 0),
      value: items.reduce((s, p) => s + p.price * p.totalStock, 0),
    };
  });

  const filteredProducts = products.filter((p) => {
    if (categoryFilter !== 'ทั้งหมด' && p.category !== categoryFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (stockFilter === 'low') {
      return SIZES.some((s) => p.sizeStock[s] > 0 && p.sizeStock[s] <= p.reorderPoint);
    }
    if (stockFilter === 'out') {
      return SIZES.some((s) => p.sizeStock[s] === 0);
    }
    return true;
  });

  const filteredMovements = movements.filter(
    (m) => ledgerFilter === 'all' || m.type === ledgerFilter
  );

  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    return (
      !q ||
      m.displayName.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.tier.toLowerCase().includes(q)
    );
  });

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedCatalog();
    } finally {
      setSeeding(false);
    }
  };

  const handleSyncMissing = async () => {
    setSeeding(true);
    try {
      await syncMissingSeedProductsToFirestore(products.map((p) => p.id));
    } finally {
      setSeeding(false);
    }
  };

  const handleQuickAdjust = async (product: Product, size: SizeKey, delta: number) => {
    if (!user || !isAdmin) return;
    const key = `${product.id}-${size}`;
    setBusyKey(key);
    try {
      await adjustProductStock(
        product,
        size,
        delta,
        delta > 0 ? `เติมสต็อกด่วน (+${delta})` : `หักสต็อกด่วน (${delta})`,
        user.uid
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunAllAutoRestock = async () => {
    if (!user || !isAdmin) return;
    setBusyKey('batch-restock');
    try {
      for (const al of pendingAlerts) {
        await fulfillSingleRestockAlert(al.id, user.uid, true);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingConfig(true);
    setConfigSaved(false);
    try {
      await saveStoreConfigToFirestore(configDraft);
      setConfigSaved(true);
      window.setTimeout(() => setConfigSaved(false), 3000);
    } finally {
      setSavingConfig(false);
    }
  };

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-6 py-16">
        <div className="bg-white border border-[#E5E4DF] rounded-xl p-10 max-w-lg mx-auto text-center space-y-4">
          <Database className="w-8 h-8 text-[#6B6A65] mx-auto" />
          <h1 className="text-2xl font-semibold text-[#141413]">
            ระบบหลังบ้านและจัดการสต็อกสินค้า
          </h1>
          <p className="text-sm text-[#575652] leading-relaxed">
            เข้าสู่ระบบด้วยบัญชีผู้ดูแลเพื่อจัดการคลังสินค้า ระบบเติมสต็อกอัตโนมัติ สมาชิก และฐานข้อมูลร้านค้า
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-5 py-2.5 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors cursor-pointer"
          >
            เข้าสู่ระบบด้วย Google
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-[1360px] mx-auto px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        <aside className="lg:w-[248px] shrink-0 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-mono text-[#6B6A65]">การจัดการร้านค้า</p>
            <h1 className="text-xl font-semibold text-[#141413]">ระบบหลังบ้าน</h1>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            {[
              { id: 'overview' as const, label: 'ภาพรวมและระบบสต็อก', icon: RefreshCw },
              { id: 'matrix' as const, label: 'คลังสินค้าและไซส์', icon: Layers },
              { id: 'ledger' as const, label: 'ประวัติความเคลื่อนไหว', icon: ArrowDownUp },
              { id: 'orders' as const, label: 'จัดการคำสั่งซื้อ', icon: ShoppingBag },
              { id: 'members' as const, label: 'จัดการสมาชิก (CRM)', icon: Users },
              { id: 'database' as const, label: 'ตั้งค่าและฐานข้อมูล', icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#141413] text-[#F8F8F6]'
                      : 'text-[#4A4945] hover:bg-[#EEEDE8] hover:text-[#141413]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 bg-white border border-[#E5E4DF] rounded-xl space-y-2.5 text-xs">
            <p className="text-[#6B6A65]">บัญชีผู้ใช้งาน</p>
            <p className="font-medium text-[#141413] truncate">{user.email}</p>
            <p className="text-[#575652]">
              สิทธิ์: {isAdmin ? 'ผู้ดูแลระบบ (Admin)' : 'สมาชิกทั่วไป'}
            </p>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full py-1.5 px-3 border border-[#E5E4DF] rounded-lg hover:border-[#141413] text-[#141413] cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </aside>

        <div className="flex-1 min-w-0 space-y-6">
          {!isCatalogSeeded && (
            <div className="p-5 bg-white border border-[#E5E4DF] rounded-xl flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#141413]">
                  ยังไม่มีข้อมูลสินค้าในฐานข้อมูล Firestore
                </p>
                <p className="text-xs text-[#575652]">
                  {isAdmin
                    ? 'คลิกเพื่อนำเข้าสินค้าเสื้อผ้า 14 รุ่น 10 หมวดหมู่ลงฐานข้อมูลจริง'
                    : 'กรุณาให้ผู้ดูแลระบบเข้าสู่ระบบเพื่อบันทึกสินค้าเริ่มต้นลงฐานข้อมูล'}
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeed()}
                  className="px-4 py-2 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] cursor-pointer disabled:opacity-50"
                >
                  {seeding ? 'กำลังนำเข้า...' : 'นำเข้าสินค้าเริ่มต้น (14 รุ่น)'}
                </button>
              )}
            </div>
          )}

          {isCatalogSeeded && isAdmin && missingSeedCount > 0 && (
            <div className="p-4 bg-[#F8F8F6] border border-[#E5E4DF] rounded-xl flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-[#4A4945]">
                มีสินค้าหมวดหมู่ใหม่เพิ่มเติมอีก {missingSeedCount} รุ่นที่ยังไม่ได้เพิ่มลงฐานข้อมูล
              </p>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSyncMissing()}
                className="px-3.5 py-1.5 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] cursor-pointer disabled:opacity-50"
              >
                {seeding ? 'กำลังเพิ่ม...' : `เพิ่มสินค้าใหม่ ${missingSeedCount} รุ่นลงฐานข้อมูล`}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E4DF] pb-4">
            <div className="text-xs font-mono text-[#6B6A65]">
              {storeConfig.storeName} / หลังบ้าน /{' '}
              <span className="text-[#141413] font-medium">
                {section === 'overview' && 'ภาพรวมและระบบสต็อก'}
                {section === 'matrix' && 'คลังสินค้าและไซส์'}
                {section === 'ledger' && 'ประวัติความเคลื่อนไหว'}
                {section === 'orders' && 'จัดการคำสั่งซื้อ'}
                {section === 'members' && 'จัดการสมาชิก (CRM)'}
                {section === 'database' && 'ตั้งค่าและฐานข้อมูล'}
              </span>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มสินค้าใหม่</span>
              </button>
            )}
          </div>

          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E5E4DF] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#6B6A65]">ยอดขายรวม (ไม่รวมบิลยกเลิก)</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums text-[#141413]">
                    ฿{totalSalesRevenue.toLocaleString('th-TH')}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E4DF] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#6B6A65]">มูลค่าสต็อกคงเหลือ</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums text-[#141413]">
                    ฿{totalRetailValue.toLocaleString('th-TH')}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E4DF] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#6B6A65]">จำนวนสินค้าพร้อมส่ง</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums text-[#141413]">
                    {totalUnits.toLocaleString('th-TH')} ชิ้น
                  </p>
                </div>
                <div className="bg-white border border-[#E5E4DF] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#6B6A65]">ไซส์ที่ต่ำกว่าจุดสั่งซื้อ</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums text-[#B45309]">
                    {lowStockSizeCount} ไซส์
                  </p>
                </div>
              </div>

              {/* Category Stock Summary */}
              <div className="bg-white border border-[#E5E4DF] rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E5E4DF] pb-3">
                  <h2 className="text-sm font-semibold text-[#141413]">
                    สรุปสต็อกแยกตามหมวดหมู่ ({CATEGORIES.length} หมวดหมู่)
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('matrix')}
                    className="text-xs text-[#575652] hover:text-[#141413] underline cursor-pointer"
                  >
                    จัดการตารางสต็อก
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                  {categoryBreakdown.map((item) => (
                    <div
                      key={item.category}
                      className="p-3.5 bg-[#F8F8F6] border border-[#E5E4DF] rounded-lg space-y-1"
                    >
                      <p className="font-medium text-[#141413] truncate">{item.category}</p>
                      <p className="font-mono tabular-nums text-[#575652]">
                        {item.skuCount} รุ่น · {item.unitCount} ชิ้น
                      </p>
                      <p className="font-mono tabular-nums font-semibold text-[#141413]">
                        ฿{item.value.toLocaleString('th-TH')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Automated Restock Engine */}
              <div className="bg-white border border-[#E5E4DF] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E4DF] pb-4">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-[#141413]">
                      ระบบเติมสต็อกอัตโนมัติ (Automated Replenishment)
                    </h2>
                    <p className="text-xs text-[#575652]">
                      ตรวจสอบคำเตือนสต็อกต่ำกว่าเกณฑ์และเติมสต็อกกลับเข้าคลังแบบอะตอมมิก
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {isAdmin && (
                      <>
                        <label className="flex items-center gap-2 text-xs font-medium text-[#141413] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoEngineEnabled}
                            onChange={(e) => setAutoEngineEnabled(e.target.checked)}
                          />
                          <span>ทำงานอัตโนมัติทันที</span>
                        </label>
                        {pendingAlerts.length > 0 && (
                          <button
                            type="button"
                            disabled={busyKey === 'batch-restock'}
                            onClick={() => void handleRunAllAutoRestock()}
                            className="px-4 py-2 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] cursor-pointer disabled:opacity-50"
                          >
                            เติมทั้งหมด ({pendingAlerts.length})
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {pendingAlerts.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#6B6A65]">
                    ไม่มีรายการแจ้งเตือนค้างดำเนินการ สต็อกทุกรุ่นอยู่ในเกณฑ์พร้อมขาย
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E4DF]">
                    {pendingAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className="py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 text-[#B45309]" />
                            <span className="font-mono font-semibold text-[#141413]">
                              {alert.sku}
                            </span>
                            <span className="font-medium text-[#141413]">{alert.productName}</span>
                            <span className="text-[#6B6A65]">· ไซส์ {alert.size}</span>
                          </div>
                          <p className="text-[#575652] font-mono tabular-nums pl-5">
                            คงเหลือ {alert.currentStock} ชิ้น (เกณฑ์ขั้นต่ำ {alert.reorderPoint}) ·
                            แนะนำเติม +{alert.recommendedQty} ชิ้น
                          </p>
                        </div>

                        {isAdmin && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void fulfillSingleRestockAlert(alert.id, user.uid, false)
                              }
                              className="px-3 py-1.5 bg-[#141413] text-[#F8F8F6] rounded-lg hover:bg-[#2C2C2A] cursor-pointer flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>เติม +{alert.recommendedQty}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void dismissRestockAlert(alert.id)}
                              className="px-3 py-1.5 border border-[#E5E4DF] rounded-lg hover:bg-[#F1F0EC] cursor-pointer"
                            >
                              ข้าม
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E5E4DF] rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#141413]">
                    ความเคลื่อนไหวสต็อกล่าสุด
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSection('ledger')}
                    className="text-xs text-[#575652] hover:text-[#141413] underline cursor-pointer"
                  >
                    ดูประวัติทั้งหมด
                  </button>
                </div>
                {movements.length === 0 ? (
                  <p className="text-xs text-[#6B6A65] py-4">ยังไม่มีประวัติความเคลื่อนไหวสต็อก</p>
                ) : (
                  <div className="divide-y divide-[#F1F0EC]">
                    {movements.slice(0, 6).map((mv) => {
                      const lbl = MOVEMENT_LABEL[mv.type];
                      return (
                        <div
                          key={mv.id}
                          className="py-2.5 flex items-center justify-between gap-4 text-xs"
                        >
                          <div className="min-w-0">
                            <span className={`font-medium ${lbl.tone}`}>{lbl.text}</span>
                            <span className="text-[#C7C5BE] mx-2">·</span>
                            <span className="font-mono text-[#141413]">{mv.sku}</span>
                            <span className="text-[#575652] ml-2">
                              ({mv.size}) — {mv.note}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums font-semibold shrink-0">
                            {mv.delta > 0 ? `+${mv.delta}` : mv.delta} ({mv.stockBefore} →{' '}
                            {mv.stockAfter})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'matrix' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-4 h-4 text-[#6B6A65] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ค้นหารหัส SKU หรือชื่อสินค้า..."
                      className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as 'ทั้งหมด' | CategoryType)
                    }
                    className="px-3 py-2 text-xs bg-white border border-[#E5E4DF] rounded-lg cursor-pointer"
                  >
                    <option value="ทั้งหมด">ทุกหมวดหมู่</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#EEEDE8] rounded-lg text-xs">
                  {[
                    { id: 'all' as const, label: 'ทั้งหมด' },
                    { id: 'low' as const, label: 'ใกล้หมด' },
                    { id: 'out' as const, label: 'มีไซส์หมด' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStockFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                        stockFilter === tab.id
                          ? 'bg-white text-[#141413] shadow-sm'
                          : 'text-[#575652] hover:text-[#141413]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#E5E4DF] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E4DF] bg-[#F8F8F6] text-[#6B6A65]">
                      <th className="py-3 px-4 font-medium">รหัส / สินค้า</th>
                      <th className="py-3 px-3 font-medium">หมวดหมู่</th>
                      <th className="py-3 px-3 font-medium text-right">ราคาขาย</th>
                      <th className="py-3 px-3 font-medium text-center">S</th>
                      <th className="py-3 px-3 font-medium text-center">M</th>
                      <th className="py-3 px-3 font-medium text-center">L</th>
                      <th className="py-3 px-3 font-medium text-center">XL</th>
                      <th className="py-3 px-3 font-medium text-right">รวม</th>
                      <th className="py-3 px-3 font-medium">เติมอัตโนมัติ</th>
                      {isAdmin && <th className="py-3 px-4 font-medium text-right">จัดการ</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E4DF]">
                    {filteredProducts.map((product) => {
                      const hasOut = SIZES.some((s) => product.sizeStock[s] === 0);
                      const hasLow = SIZES.some(
                        (s) => product.sizeStock[s] > 0 && product.sizeStock[s] <= product.reorderPoint
                      );

                      return (
                        <tr key={product.id} className="hover:bg-[#F8F8F6]/70">
                          <td className="py-3 px-4">
                            <div className="font-mono text-[11px] text-[#6B6A65]">{product.sku}</div>
                            <div className="font-medium text-[#141413] max-w-[200px] truncate">
                              {product.name}
                            </div>
                            <div className="text-[11px] mt-0.5">
                              {hasOut ? (
                                <span className="text-[#B91C1C]">มีไซส์หมดสต็อก</span>
                              ) : hasLow ? (
                                <span className="text-[#B45309]">สต็อกใกล้ถึงจุดสั่งซื้อ</span>
                              ) : (
                                <span className="text-[#2F5238]">พร้อมจำหน่าย</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[#575652] whitespace-nowrap">
                            {product.category}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            ฿{product.price.toLocaleString('th-TH')}
                          </td>
                          {SIZES.map((s) => {
                            const count = product.sizeStock[s];
                            const low = count <= product.reorderPoint;
                            const key = `${product.id}-${s}`;
                            return (
                              <td key={s} className="py-3 px-2 text-center">
                                <div className="inline-flex items-center gap-1 border border-[#E5E4DF] rounded-md px-1.5 py-1 bg-white">
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      disabled={count <= 0 || busyKey === key}
                                      onClick={() => void handleQuickAdjust(product, s, -1)}
                                      className="p-0.5 text-[#6B6A65] hover:text-[#141413] disabled:opacity-30 cursor-pointer"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                  )}
                                  <span
                                    className={`w-6 text-center font-mono tabular-nums font-semibold ${
                                      count === 0
                                        ? 'text-[#B91C1C]'
                                        : low
                                        ? 'text-[#B45309]'
                                        : 'text-[#141413]'
                                    }`}
                                  >
                                    {count}
                                  </span>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      disabled={busyKey === key}
                                      onClick={() => void handleQuickAdjust(product, s, 1)}
                                      className="p-0.5 text-[#6B6A65] hover:text-[#141413] disabled:opacity-30 cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#141413]">
                            {product.totalStock}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-col gap-1">
                              {isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => void toggleProductAutoRestock(product)}
                                  className={`text-left font-medium cursor-pointer ${
                                    product.autoRestock ? 'text-[#2F5238]' : 'text-[#6B6A65]'
                                  }`}
                                >
                                  {product.autoRestock ? 'เปิดอัตโนมัติ' : 'ปิดอัตโนมัติ'}
                                </button>
                              ) : (
                                <span>{product.autoRestock ? 'เปิดอัตโนมัติ' : 'ปิด'}</span>
                              )}
                              <span className="text-[11px] font-mono tabular-nums text-[#6B6A65]">
                                ≤{product.reorderPoint} เติม +{product.reorderQty}
                              </span>
                            </div>
                          </td>
                          {isAdmin && (
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingProduct(product)}
                                  className="p-1.5 text-[#575652] hover:text-[#141413] hover:bg-[#F1F0EC] rounded-md cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteProductCatalogItem(product.id)}
                                  className="p-1.5 text-[#575652] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'ledger' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EEEDE8] rounded-lg w-fit text-xs">
                {[
                  { id: 'all' as const, label: 'ทั้งหมด' },
                  { id: 'sale_deduct' as const, label: 'ตัดสต็อกขาย' },
                  { id: 'auto_restock' as const, label: 'เติมอัตโนมัติ' },
                  { id: 'manual_adjust' as const, label: 'ปรับเอง' },
                  { id: 'order_cancel_restore' as const, label: 'คืนสต็อก' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLedgerFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                      ledgerFilter === tab.id
                        ? 'bg-white text-[#141413] shadow-sm'
                        : 'text-[#575652] hover:text-[#141413]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="bg-white border border-[#E5E4DF] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E4DF] bg-[#F8F8F6] text-[#6B6A65]">
                      <th className="py-3 px-4 font-medium">เวลา</th>
                      <th className="py-3 px-3 font-medium">ประเภท</th>
                      <th className="py-3 px-3 font-medium">สินค้า / ไซส์</th>
                      <th className="py-3 px-3 font-medium text-right">เปลี่ยนแปลง</th>
                      <th className="py-3 px-3 font-medium text-right">ก่อน → หลัง</th>
                      <th className="py-3 px-4 font-medium">อ้างอิง / หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E4DF]">
                    {filteredMovements.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#6B6A65]">
                          ไม่พบรายการเคลื่อนไหวสต็อก
                        </td>
                      </tr>
                    ) : (
                      filteredMovements.map((mv) => {
                        const lbl = MOVEMENT_LABEL[mv.type];
                        const ts = mv.createdAt
                          ? mv.createdAt.toDate().toLocaleString('th-TH', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })
                          : '-';
                        return (
                          <tr key={mv.id} className="hover:bg-[#F8F8F6]/70">
                            <td className="py-3 px-4 font-mono tabular-nums text-[#6B6A65] whitespace-nowrap">
                              {ts}
                            </td>
                            <td className={`py-3 px-3 font-medium whitespace-nowrap ${lbl.tone}`}>
                              {lbl.text}
                            </td>
                            <td className="py-3 px-3">
                              <span className="font-mono text-[#6B6A65] mr-1.5">{mv.sku}</span>
                              <span className="text-[#141413] font-medium">{mv.productName}</span>
                              <span className="text-[#6B6A65] ml-1.5">({mv.size})</span>
                            </td>
                            <td
                              className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                                mv.delta > 0 ? 'text-[#2F5238]' : 'text-[#B91C1C]'
                              }`}
                            >
                              {mv.delta > 0 ? `+${mv.delta}` : mv.delta}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4A4945]">
                              {mv.stockBefore} → {mv.stockAfter}
                            </td>
                            <td className="py-3 px-4 text-[#575652]">
                              <span className="font-mono text-[#141413] mr-2">
                                {mv.referenceId}
                              </span>
                              <span>{mv.note}</span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'orders' && (
            <div className="bg-white border border-[#E5E4DF] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E4DF] bg-[#F8F8F6] text-[#6B6A65]">
                    <th className="py-3 px-4 font-medium">เลขที่บิล</th>
                    <th className="py-3 px-3 font-medium">ลูกค้า</th>
                    <th className="py-3 px-3 font-medium">รายการ</th>
                    <th className="py-3 px-3 font-medium text-right">ยอดรวม</th>
                    <th className="py-3 px-4 font-medium">สถานะการจัดส่ง</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E4DF]">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#6B6A65]">
                        ยังไม่มีคำสั่งซื้อในระบบ
                      </td>
                    </tr>
                  ) : (
                    orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-[#F8F8F6]/70">
                        <td className="py-3 px-4 font-mono font-semibold text-[#141413] whitespace-nowrap">
                          {ord.orderNumber}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-[#141413]">{ord.customerName}</div>
                          <div className="text-[#6B6A65] font-mono">{ord.customerPhone}</div>
                        </td>
                        <td className="py-3 px-3 text-[#4A4945]">
                          {ord.items.map((it) => `${it.sku} (${it.size})×${it.quantity}`).join(', ')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                          ฿{ord.totalAmount.toLocaleString('th-TH')}
                        </td>
                        <td className="py-3 px-4">
                          {isAdmin ? (
                            <select
                              value={ord.status}
                              onChange={(e) =>
                                void updateOrderStatusAdmin(
                                  ord,
                                  e.target.value as OrderStatus,
                                  user.uid
                                )
                              }
                              className="px-2.5 py-1.5 border border-[#E5E4DF] rounded-lg bg-white text-xs cursor-pointer"
                            >
                              {Object.entries(ORDER_STATUS_TH).map(([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span>{ORDER_STATUS_TH[ord.status]}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {section === 'members' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-4 h-4 text-[#6B6A65] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="ค้นหาชื่อสมาชิก อีเมล หรือระดับ..."
                    className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <span className="text-xs font-mono tabular-nums text-[#6B6A65]">
                  สมาชิกทั้งหมด {members.length} บัญชี
                </span>
              </div>

              <div className="bg-white border border-[#E5E4DF] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E4DF] bg-[#F8F8F6] text-[#6B6A65]">
                      <th className="py-3 px-4 font-medium">สมาชิก</th>
                      <th className="py-3 px-3 font-medium">ระดับสมาชิก</th>
                      <th className="py-3 px-3 font-medium text-right">คะแนนสะสม</th>
                      <th className="py-3 px-3 font-medium text-right">ยอดซื้อสะสม</th>
                      <th className="py-3 px-3 font-medium text-right">จำนวนบิล</th>
                      <th className="py-3 px-4 font-medium">สิทธิ์การใช้งาน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E4DF]">
                    {filteredMembers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#6B6A65]">
                          ยังไม่มีข้อมูลสมาชิกในระบบ
                        </td>
                      </tr>
                    ) : (
                      filteredMembers.map((m) => (
                        <tr key={m.uid} className="hover:bg-[#F8F8F6]/70">
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#141413]">{m.displayName}</div>
                            <div className="text-[#6B6A65] font-mono text-[11px]">{m.email}</div>
                            {m.phone && (
                              <div className="text-[#6B6A65] font-mono text-[11px]">{m.phone}</div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {isAdmin ? (
                              <select
                                value={m.tier}
                                onChange={(e) =>
                                  void adminUpdateMemberAccount(m, {
                                    tier: e.target.value as MemberTier,
                                  })
                                }
                                className="px-2 py-1 border border-[#E5E4DF] rounded bg-white text-xs cursor-pointer"
                              >
                                <option value="Classic">Classic</option>
                                <option value="Silver">Silver (ลด 5%)</option>
                                <option value="Gold">Gold (ลด 10%)</option>
                              </select>
                            ) : (
                              <span>{m.tier}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            <div className="inline-flex items-center gap-1.5">
                              <span>{m.points.toLocaleString('th-TH')}</span>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void adminUpdateMemberAccount(m, { points: m.points + 50 })
                                  }
                                  className="px-1.5 py-0.5 border border-[#E5E4DF] rounded hover:border-[#141413] text-[10px] cursor-pointer"
                                  title="เพิ่มโบนัส +50 แต้ม"
                                >
                                  +50
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            ฿{m.totalSpent.toLocaleString('th-TH')}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {m.ordersCount}
                          </td>
                          <td className="py-3 px-4">
                            {isAdmin ? (
                              <select
                                value={m.role}
                                onChange={(e) =>
                                  void adminUpdateMemberAccount(m, {
                                    role: e.target.value as MemberRole,
                                  })
                                }
                                className="px-2 py-1 border border-[#E5E4DF] rounded bg-white text-xs cursor-pointer"
                              >
                                <option value="member">สมาชิก (Member)</option>
                                <option value="staff">พนักงาน (Staff)</option>
                                <option value="admin">ผู้ดูแล (Admin)</option>
                              </select>
                            ) : (
                              <span>{m.role}</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'database' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E5E4DF] rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E4DF] pb-4">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-[#141413]">
                      ฐานข้อมูล Cloud Firestore ส่วนตัวของร้านค้า
                    </h2>
                    <p className="text-xs text-[#575652]">
                      ข้อมูลสินค้า สมาชิก คำสั่งซื้อ และความเคลื่อนไหวสต็อกทั้งหมดจัดเก็บถาวรในฐานข้อมูลเฉพาะของแอปนี้
                    </p>
                  </div>
                  <div className="text-right text-xs font-mono text-[#6B6A65]">
                    <div>Project: {firebaseConfig.projectId}</div>
                    <div>Database: {firebaseConfig.firestoreDatabaseId}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                  {[
                    { name: 'products', label: 'สินค้า (SKUs)', count: products.length },
                    { name: 'members', label: 'สมาชิก (Members)', count: members.length },
                    { name: 'orders', label: 'คำสั่งซื้อ (Orders)', count: orders.length },
                    { name: 'stockMovements', label: 'ประวัติสต็อก', count: movements.length },
                    { name: 'restockAlerts', label: 'แจ้งเตือนเติมสต็อก', count: alerts.length },
                  ].map((col) => (
                    <div
                      key={col.name}
                      className="p-4 bg-[#F8F8F6] border border-[#E5E4DF] rounded-lg space-y-1"
                    >
                      <p className="font-mono text-[11px] text-[#6B6A65]">/{col.name}</p>
                      <p className="font-medium text-[#141413]">{col.label}</p>
                      <p className="text-lg font-mono font-semibold tabular-nums text-[#141413]">
                        {col.count} รายการ
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'kham_products_inventory.csv',
                        ['SKU', 'Name', 'Category', 'Price', 'Cost', 'S', 'M', 'L', 'XL', 'Total', 'ReorderPoint', 'AutoRestock'],
                        products.map((p) => [
                          p.sku,
                          p.name,
                          p.category,
                          p.price,
                          p.costPrice,
                          p.sizeStock.S,
                          p.sizeStock.M,
                          p.sizeStock.L,
                          p.sizeStock.XL,
                          p.totalStock,
                          p.reorderPoint,
                          p.autoRestock ? 'YES' : 'NO',
                        ])
                      )
                    }
                    className="px-3.5 py-2 border border-[#E5E4DF] rounded-lg text-xs font-medium hover:border-[#141413] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ส่งออก CSV สต็อกสินค้า</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'kham_orders.csv',
                        ['OrderNumber', 'Customer', 'Phone', 'TotalAmount', 'Status'],
                        orders.map((o) => [
                          o.orderNumber,
                          o.customerName,
                          o.customerPhone,
                          o.totalAmount,
                          o.status,
                        ])
                      )
                    }
                    className="px-3.5 py-2 border border-[#E5E4DF] rounded-lg text-xs font-medium hover:border-[#141413] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ส่งออก CSV คำสั่งซื้อ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'kham_stock_movements.csv',
                        ['SKU', 'Size', 'Type', 'Delta', 'Before', 'After', 'Reference', 'Note'],
                        movements.map((m) => [
                          m.sku,
                          m.size,
                          m.type,
                          m.delta,
                          m.stockBefore,
                          m.stockAfter,
                          m.referenceId,
                          m.note,
                        ])
                      )
                    }
                    className="px-3.5 py-2 border border-[#E5E4DF] rounded-lg text-xs font-medium hover:border-[#141413] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ส่งออก CSV ประวัติสต็อก</span>
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleSaveConfig}
                className="bg-white border border-[#E5E4DF] rounded-xl p-6 space-y-5 text-sm"
              >
                <div className="border-b border-[#E5E4DF] pb-4 space-y-1">
                  <h2 className="text-base font-semibold text-[#141413]">
                    ตั้งค่าร้านค้า การจัดส่ง และเงื่อนไขระดับสมาชิก
                  </h2>
                  <p className="text-xs text-[#575652]">
                    บันทึกค่าตั้งค่าร้านลงคอลเลกชัน /storeConfig/default ในฐานข้อมูลทันที
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#141413]">ชื่อแบรนด์ / ร้านค้า</label>
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={configDraft.storeName}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({ ...prev, storeName: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg disabled:bg-[#F8F8F6]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#141413]">ยอดสั่งซื้อส่งฟรี (฿)</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!isAdmin}
                      value={configDraft.freeShippingThreshold}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          freeShippingThreshold: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg font-mono tabular-nums disabled:bg-[#F8F8F6]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#141413]">ค่าจัดส่งมาตรฐาน (฿)</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!isAdmin}
                      value={configDraft.flatShippingFee}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          flatShippingFee: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg font-mono tabular-nums disabled:bg-[#F8F8F6]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#141413]">
                      เกณฑ์สมาชิก Silver (฿)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!isAdmin}
                      value={configDraft.silverThreshold}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          silverThreshold: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg font-mono tabular-nums disabled:bg-[#F8F8F6]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#141413]">
                      เกณฑ์สมาชิก Gold (฿)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!isAdmin}
                      value={configDraft.goldThreshold}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          goldThreshold: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg font-mono tabular-nums disabled:bg-[#F8F8F6]"
                    />
                  </div>
                  <label className="flex items-center gap-2 py-2.5 text-xs font-medium text-[#141413] cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={configDraft.autoRestockGlobal}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          autoRestockGlobal: e.target.checked,
                        }))
                      }
                    />
                    <span>เปิดระบบเติมสต็อกอัตโนมัติทั้งร้าน</span>
                  </label>
                </div>

                {isAdmin && (
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs text-[#2F5238] font-medium">
                      {configSaved ? 'บันทึกการตั้งค่าลงฐานข้อมูลสำเร็จ' : ''}
                    </span>
                    <button
                      type="submit"
                      disabled={savingConfig}
                      className="px-5 py-2.5 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50 cursor-pointer"
                    >
                      {savingConfig ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}
        </div>
      </div>

      {editingProduct !== undefined && (
        <ProductEditorModal
          product={editingProduct}
          onClose={() => setEditingProduct(undefined)}
        />
      )}
    </section>
  );
}
