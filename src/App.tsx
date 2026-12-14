import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { Heart, Search, ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CartDrawer } from './components/CartDrawer';
import { GarmentPreview } from './components/GarmentPreview';
import { InventoryConsole } from './components/InventoryConsole';
import { MemberPortalView } from './components/MemberPortalView';
import { OrdersView } from './components/OrdersView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { HERO_EDITORIAL_IMAGE, SEED_PRODUCTS } from './data/seedCatalog';
import { auth, db, handleFirestoreError, OperationType, testConnection } from './firebase';
import {
  ensureMemberProfile,
  seedInitialProductsToFirestore,
  syncMissingSeedProductsToFirestore,
} from './services/inventoryService';
import {
  BLUEPRINT_LIMITS,
  CATEGORIES,
  DEFAULT_STORE_CONFIG,
  SIZES,
  TIER_DISCOUNT_RATE,
  type CartItem,
  type CategoryType,
  type MemberProfile,
  type Order,
  type Product,
  type RestockAlert,
  type SizeKey,
  type StockMovement,
  type StoreConfig,
} from './types';

type ActiveView = 'store' | 'member' | 'orders' | 'inventory';
type SortOption = 'sku' | 'price_asc' | 'price_desc' | 'stock_desc';

export default function App() {
  const [view, setView] = useState<ActiveView>('store');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [storeConfig, setStoreConfig] =
    useState<Omit<StoreConfig, 'updatedAt'>>(DEFAULT_STORE_CONFIG);
  const [memberProfile, setMemberProfile] = useState<MemberProfile | null>(null);
  const [allMembers, setAllMembers] = useState<MemberProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [alerts, setAlerts] = useState<RestockAlert[]>([]);

  const [selectedCategory, setSelectedCategory] = useState<
    'ทั้งหมด' | 'รายการโปรด' | CategoryType
  >('ทั้งหมด');
  const [selectedSizeFilter, setSelectedSizeFilter] = useState<'all' | SizeKey>('all');
  const [sortOption, setSortOption] = useState<SortOption>('sku');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickSizes, setQuickSizes] = useState<Record<string, SizeKey>>({});
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('kham_cart_v1');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('kham_wishlist_v1');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const autoSeededRef = useRef(false);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (user.email === BLUEPRINT_LIMITS.ADMIN_EMAIL || memberProfile?.role === 'admin')
  );

  const memberDiscountRate = memberProfile ? TIER_DISCOUNT_RATE[memberProfile.tier] : 0;

  useEffect(() => {
    try {
      localStorage.setItem('kham_cart_v1', JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem('kham_wishlist_v1', JSON.stringify(wishlistIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        void ensureMemberProfile(currentUser);
      } else {
        setMemberProfile(null);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'storeConfig', 'default'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as StoreConfig;
          setStoreConfig({
            storeName: data.storeName,
            freeShippingThreshold: data.freeShippingThreshold,
            flatShippingFee: data.flatShippingFee,
            silverThreshold: data.silverThreshold,
            goldThreshold: data.goldThreshold,
            autoRestockGlobal: data.autoRestockGlobal,
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'storeConfig/default');
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'products'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Product[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        list.sort((a, b) => a.sku.localeCompare(b.sku));
        setFirestoreProducts(list);
        setProductsLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'products');
      }
    );
    return () => unsub();
  }, []);

  // Automatically seed or top-up missing categories when Admin is signed in
  useEffect(() => {
    if (!authReady || !isAdmin || !productsLoaded || autoSeededRef.current) return;
    autoSeededRef.current = true;
    if (firestoreProducts.length === 0) {
      void seedInitialProductsToFirestore();
    } else {
      void syncMissingSeedProductsToFirestore(firestoreProducts.map((p) => p.id));
    }
  }, [authReady, isAdmin, productsLoaded, firestoreProducts]);

  useEffect(() => {
    if (!authReady || !user) {
      setMemberProfile(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'members', user.uid),
      (snap) => {
        if (snap.exists()) {
          setMemberProfile(snap.data() as MemberProfile);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `members/${user.uid}`);
      }
    );
    return () => unsub();
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user) {
      setOrders([]);
      setMovements([]);
      setAlerts([]);
      setAllMembers([]);
      return;
    }

    setOrdersLoading(true);

    const ordersQuery = isAdmin
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, 'orders'), where('userId', '==', user.uid));

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const list: Order[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setOrders(list);
        setOrdersLoading(false);
      },
      (error) => {
        setOrdersLoading(false);
        handleFirestoreError(error, OperationType.GET, 'orders');
      }
    );

    const movementsQuery = isAdmin
      ? query(collection(db, 'stockMovements'), orderBy('createdAt', 'desc'), limit(120))
      : query(collection(db, 'stockMovements'), where('actorId', '==', user.uid));

    const unsubMovements = onSnapshot(
      movementsQuery,
      (snap) => {
        const list: StockMovement[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StockMovement, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setMovements(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'stockMovements');
      }
    );

    const alertsQuery = isAdmin
      ? query(collection(db, 'restockAlerts'), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, 'restockAlerts'), where('createdBy', '==', user.uid));

    const unsubAlerts = onSnapshot(
      alertsQuery,
      (snap) => {
        const list: RestockAlert[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RestockAlert, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setAlerts(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'restockAlerts');
      }
    );

    const membersQuery = isAdmin
      ? query(collection(db, 'members'), limit(200))
      : query(collection(db, 'members'), where('uid', '==', user.uid));

    const unsubMembers = onSnapshot(
      membersQuery,
      (snap) => {
        const list: MemberProfile[] = snap.docs.map((d) => d.data() as MemberProfile);
        list.sort((a, b) => b.totalSpent - a.totalSpent);
        setAllMembers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'members');
      }
    );

    return () => {
      unsubOrders();
      unsubMovements();
      unsubAlerts();
      unsubMembers();
    };
  }, [authReady, user, isAdmin]);

  const isCatalogSeeded = firestoreProducts.length > 0;

  const displayProducts: Product[] = useMemo(() => {
    if (firestoreProducts.length > 0) return firestoreProducts;
    return SEED_PRODUCTS.map((p) => ({ ...p }));
  }, [firestoreProducts]);

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);

  const activeStoreProducts = useMemo(() => {
    const filtered = displayProducts.filter((p) => {
      if (!p.isActive) return false;
      if (selectedCategory === 'รายการโปรด') {
        if (!wishlistSet.has(p.id)) return false;
      } else if (selectedCategory !== 'ทั้งหมด' && p.category !== selectedCategory) {
        return false;
      }
      if (onlyInStock && p.totalStock <= 0) return false;
      if (selectedSizeFilter !== 'all' && p.sizeStock[selectedSizeFilter] <= 0) return false;
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.fabric.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortOption === 'price_asc') return a.price - b.price;
      if (sortOption === 'price_desc') return b.price - a.price;
      if (sortOption === 'stock_desc') return b.totalStock - a.totalStock;
      return a.sku.localeCompare(b.sku);
    });
  }, [
    displayProducts,
    selectedCategory,
    selectedSizeFilter,
    onlyInStock,
    searchQuery,
    sortOption,
    wishlistSet,
  ]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const toggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      showToast(exists ? 'นำออกจากรายการโปรดแล้ว' : 'บันทึกลงรายการโปรดแล้ว');
      return next;
    });
  };

  const getCartQuantitiesForProduct = (productId: string): Partial<Record<SizeKey, number>> => {
    const map: Partial<Record<SizeKey, number>> = {};
    for (const item of cart) {
      if (item.productId === productId) {
        map[item.size] = item.quantity;
      }
    }
    return map;
  };

  const handleAddToCart = (product: Product, size: SizeKey, quantity: number) => {
    const existing = cart.find((c) => c.productId === product.id && c.size === size);
    const currentQty = existing?.quantity ?? 0;
    const maxAvail = product.sizeStock[size];
    const nextQty = Math.min(maxAvail, currentQty + quantity);

    if (nextQty <= currentQty) {
      showToast(`ไซส์ ${size} มีสินค้าในตะกร้าครบจำนวนคงเหลือแล้ว`);
      return;
    }

    setCart((prev) => {
      if (existing) {
        return prev.map((c) =>
          c.productId === product.id && c.size === size ? { ...c, quantity: nextQty } : c
        );
      }
      return [...prev, { productId: product.id, size, quantity: nextQty }];
    });
    showToast(`เพิ่ม ${product.name} (${size}) ลงตะกร้าแล้ว`);
  };

  const handleUpdateCartQty = (productId: string, size: SizeKey, delta: number) => {
    const product = displayProducts.find((p) => p.id === productId);
    const maxStock = product ? product.sizeStock[size] : 99;
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.productId === productId && c.size === size) {
            const next = Math.min(maxStock, c.quantity + delta);
            return next > 0 ? { ...c, quantity: next } : null;
          }
          return c;
        })
        .filter((c): c is CartItem => c !== null)
    );
  };

  const handleRemoveCartItem = (productId: string, size: SizeKey) => {
    setCart((prev) => prev.filter((c) => !(c.productId === productId && c.size === size)));
  };

  const totalCartItems = cart.reduce((sum, c) => sum + c.quantity, 0);
  const totalCatalogStock = displayProducts.reduce((sum, p) => sum + p.totalStock, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F6] text-[#141413]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#F8F8F6]/95 backdrop-blur-sm border-b border-[#E5E4DF]">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setView('store')}
            className="font-display text-lg font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {storeConfig.storeName}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#575652]">
            <button
              type="button"
              onClick={() => setView('store')}
              className={`hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'store' ? 'text-[#141413] underline underline-offset-4' : ''
              }`}
            >
              คอลเลกชัน
            </button>
            <button
              type="button"
              onClick={() => setView('member')}
              className={`hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'member' ? 'text-[#141413] underline underline-offset-4' : ''
              }`}
            >
              สมาชิก
            </button>
            <button
              type="button"
              onClick={() => setView('orders')}
              className={`hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'orders' ? 'text-[#141413] underline underline-offset-4' : ''
              }`}
            >
              คำสั่งซื้อ
            </button>
            <button
              type="button"
              onClick={() => setView('inventory')}
              className={`hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'inventory' ? 'text-[#141413] underline underline-offset-4' : ''
              }`}
            >
              ระบบหลังบ้าน
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer tabular-nums"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>ตะกร้า ({totalCartItems})</span>
            </button>
          </div>
        </div>

        <div className="md:hidden border-t border-[#E5E4DF] px-6 py-2 flex items-center gap-5 overflow-x-auto text-xs font-medium text-[#575652]">
          <button
            type="button"
            onClick={() => setView('store')}
            className={`whitespace-nowrap shrink-0 ${view === 'store' ? 'text-[#141413] font-semibold' : ''}`}
          >
            คอลเลกชัน
          </button>
          <button
            type="button"
            onClick={() => setView('member')}
            className={`whitespace-nowrap shrink-0 ${view === 'member' ? 'text-[#141413] font-semibold' : ''}`}
          >
            สมาชิก
          </button>
          <button
            type="button"
            onClick={() => setView('orders')}
            className={`whitespace-nowrap shrink-0 ${view === 'orders' ? 'text-[#141413] font-semibold' : ''}`}
          >
            คำสั่งซื้อ
          </button>
          <button
            type="button"
            onClick={() => setView('inventory')}
            className={`whitespace-nowrap shrink-0 ${view === 'inventory' ? 'text-[#141413] font-semibold' : ''}`}
          >
            ระบบหลังบ้าน
          </button>
        </div>
      </header>

      <main className="flex-1">
        {view === 'store' && (
          <>
            {/* Section 1: Storefront Hero Split */}
            <section className="max-w-[1360px] mx-auto px-6 pt-8 pb-10 space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-5 bg-white border border-[#E5E4DF] rounded-xl p-8 md:p-10 flex flex-col justify-between gap-8">
                  <div className="space-y-4">
                    <p className="text-xs font-mono text-[#6B6A65] tracking-wider">
                      คอลเลกชันประจำฤดูกาล · {CATEGORIES.length} หมวดหมู่
                    </p>
                    <h1 className="text-[clamp(2rem,3.6vw,3.15rem)] font-semibold text-[#141413] leading-[1.12] [text-wrap:balance]">
                      เสื้อผ้าหลากหลายหมวดหมู่ พร้อมระบบสมาชิกและสต็อกอัตโนมัติ
                    </h1>
                    <p className="text-sm md:text-base text-[#575652] leading-relaxed max-w-[46ch]">
                      ครบทั้งเสื้อเชิ้ต เสื้อยืด ฮู้ดดี้ นิตแวร์ แจ็คเก็ต เบลเซอร์ กางเกง เดรส และแอคเซสซอรี เชื่อมต่อคลังสินค้าจริง ตัดสต็อกและสะสมแต้มสมาชิกทันทีที่สั่งซื้อ
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href="#collection"
                      className="px-5 py-3 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors whitespace-nowrap shrink-0"
                    >
                      เลือกชมสินค้าทั้งหมด
                    </a>
                    <button
                      type="button"
                      onClick={() => setView('member')}
                      className="px-5 py-3 bg-[#F8F8F6] text-[#141413] border border-[#E5E4DF] text-sm font-medium rounded-lg hover:border-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {memberProfile
                        ? `สมาชิก ${memberProfile.tier} (${memberProfile.points} แต้ม)`
                        : 'สมัคร / เข้าสู่ระบบสมาชิก'}
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-xl overflow-hidden border border-[#E5E4DF] bg-[#EEEDE8] aspect-[16/9] lg:aspect-auto lg:min-h-[420px]">
                  <img
                    src={HERO_EDITORIAL_IMAGE}
                    alt="KHAM ATELIER คอลเลกชันเสื้อผ้าหลากหมวดหมู่"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* 4-column studio metrics strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E5E4DF] rounded-xl px-5 py-4">
                  <p className="text-xs text-[#6B6A65]">หมวดหมู่เสื้อผ้าทั้งหมด</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#141413] mt-1">
                    {CATEGORIES.length} หมวดหมู่ · {displayProducts.length} รุ่น
                  </p>
                </div>
                <div className="bg-white border border-[#E5E4DF] rounded-xl px-5 py-4">
                  <p className="text-xs text-[#6B6A65]">สต็อกพร้อมส่งทุกไซส์</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#141413] mt-1">
                    {totalCatalogStock.toLocaleString('th-TH')} ชิ้น
                  </p>
                </div>
                <div className="bg-white border border-[#E5E4DF] rounded-xl px-5 py-4">
                  <p className="text-xs text-[#6B6A65]">สิทธิพิเศษสมาชิก</p>
                  <p className="text-xl font-semibold text-[#141413] mt-1">ส่วนลดสูงสุด 10%</p>
                </div>
                <div className="bg-white border border-[#E5E4DF] rounded-xl px-5 py-4">
                  <p className="text-xs text-[#6B6A65]">สิทธิ์จัดส่งฟรี</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#141413] mt-1">
                    ครบ ฿{storeConfig.freeShippingThreshold.toLocaleString('th-TH')}
                  </p>
                </div>
              </div>
            </section>

            {/* Section 2: Featured Clothing Collection */}
            <section id="collection" className="max-w-[1360px] mx-auto px-6 py-10 space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E4DF] pb-5">
                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#6B6A65]">แคตตาล็อกสินค้า</p>
                  <h2 className="text-2xl font-semibold text-[#141413]">
                    เสื้อผ้าและเครื่องแต่งกายพร้อมส่ง
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#6B6A65] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ค้นหาชื่อ รุ่น หรือเนื้อผ้า..."
                      className="pl-9 pr-3.5 py-2 text-xs bg-white border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413] w-52"
                    />
                  </div>
                  <select
                    value={selectedSizeFilter}
                    onChange={(e) => setSelectedSizeFilter(e.target.value as 'all' | SizeKey)}
                    aria-label="กรองตามไซส์"
                    className="px-3 py-2 text-xs bg-white border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413] cursor-pointer"
                  >
                    <option value="all">ทุกไซส์ (S–XL)</option>
                    {SIZES.map((s) => (
                      <option key={s} value={s}>
                        ไซส์ {s} พร้อมส่ง
                      </option>
                    ))}
                  </select>
                  <select
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value as SortOption)}
                    aria-label="เรียงลำดับสินค้า"
                    className="px-3 py-2 text-xs bg-white border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413] cursor-pointer"
                  >
                    <option value="sku">เรียงตามรหัสสินค้า</option>
                    <option value="price_asc">ราคา: ต่ำไปสูง</option>
                    <option value="price_desc">ราคา: สูงไปต่ำ</option>
                    <option value="stock_desc">สต็อกคงเหลือมากสุด</option>
                  </select>
                  <label className="flex items-center gap-1.5 px-3 py-2 text-xs bg-white border border-[#E5E4DF] rounded-lg cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={onlyInStock}
                      onChange={(e) => setOnlyInStock(e.target.checked)}
                    />
                    <span>มีสินค้าเท่านั้น</span>
                  </label>
                </div>
              </div>

              {/* 10 Category Filter Tabs + Wishlist */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5">
                {(['ทั้งหมด', ...CATEGORIES, 'รายการโปรด'] as const).map((cat) => {
                  const count =
                    cat === 'ทั้งหมด'
                      ? displayProducts.filter((p) => p.isActive).length
                      : cat === 'รายการโปรด'
                      ? wishlistIds.length
                      : displayProducts.filter((p) => p.isActive && p.category === cat).length;

                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                        selectedCategory === cat
                          ? 'bg-[#141413] text-[#F8F8F6]'
                          : 'bg-[#EEEDE8] text-[#4A4945] hover:text-[#141413]'
                      }`}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>

              {activeStoreProducts.length === 0 ? (
                <div className="bg-white border border-[#E5E4DF] rounded-xl p-12 text-center space-y-3">
                  <p className="text-sm font-medium text-[#141413]">
                    ไม่พบสินค้าที่ตรงกับเงื่อนไขที่เลือก
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('ทั้งหมด');
                      setSelectedSizeFilter('all');
                      setOnlyInStock(false);
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 text-xs border border-[#E5E4DF] rounded-lg hover:border-[#141413] cursor-pointer"
                  >
                    แสดงสินค้าทั้งหมด
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                  {activeStoreProducts.map((product) => {
                    const cartMap = getCartQuantitiesForProduct(product.id);
                    const preferred = memberProfile?.preferredSize;
                    const defaultSize =
                      preferred && product.sizeStock[preferred] - (cartMap[preferred] ?? 0) > 0
                        ? preferred
                        : SIZES.find((s) => product.sizeStock[s] - (cartMap[s] ?? 0) > 0) ?? 'M';
                    const activeSize = quickSizes[product.id] ?? defaultSize;
                    const remainForSize = Math.max(
                      0,
                      product.sizeStock[activeSize] - (cartMap[activeSize] ?? 0)
                    );
                    const isWishlisted = wishlistSet.has(product.id);
                    const displayPrice =
                      memberDiscountRate > 0
                        ? Math.round(product.price * (1 - memberDiscountRate))
                        : product.price;

                    return (
                      <article
                        key={product.id}
                        className="group bg-white border border-[#E5E4DF] rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                      >
                        <div>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setDetailProduct(product)}
                              className="w-full block text-left cursor-pointer"
                            >
                              <div className="aspect-[4/3] w-full overflow-hidden border-b border-[#E5E4DF]">
                                <GarmentPreview
                                  imageUrl={product.imageUrl}
                                  name={product.name}
                                  silhouette={product.silhouette}
                                  colorHex={product.colorHex}
                                  colorName={product.colorName}
                                  className="w-full h-full"
                                />
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleWishlist(product.id)}
                              aria-label="บันทึกรายการโปรด"
                              className={`absolute top-3 right-3 p-2 rounded-full border border-[#E5E4DF] bg-white/90 backdrop-blur-sm transition-colors cursor-pointer ${
                                isWishlisted ? 'text-[#B91C1C]' : 'text-[#575652] hover:text-[#141413]'
                              }`}
                            >
                              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                            </button>
                          </div>

                          <div className="p-5 space-y-2.5">
                            <div className="flex items-center gap-2 text-xs text-[#6B6A65] font-mono">
                              <span>{product.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>{product.sku}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {product.totalStock > 0
                                  ? `คงเหลือ ${product.totalStock}`
                                  : 'หมดสต็อก'}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setDetailProduct(product)}
                              className="text-left block w-full cursor-pointer"
                            >
                              <h3 className="text-base font-semibold text-[#141413] group-hover:underline underline-offset-4 line-clamp-1">
                                {product.name}
                              </h3>
                            </button>

                            <div className="flex items-center justify-between pt-1">
                              <div className="flex items-baseline gap-2">
                                <p className="text-[15px] font-mono font-semibold tabular-nums text-[#141413]">
                                  ฿{displayPrice.toLocaleString('th-TH')}
                                </p>
                                {memberDiscountRate > 0 && (
                                  <span className="text-xs font-mono tabular-nums text-[#8B8982] line-through">
                                    ฿{product.price.toLocaleString('th-TH')}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-xs text-[#575652]">
                                <span
                                  className="w-3 h-3 rounded-full border border-black/15"
                                  style={{ backgroundColor: product.colorHex }}
                                />
                                <span className="truncate max-w-[110px]">{product.colorName}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="px-5 pb-5 pt-2 space-y-3 border-t border-[#F1F0EC]">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              {SIZES.map((s) => {
                                const avail = Math.max(
                                  0,
                                  product.sizeStock[s] - (cartMap[s] ?? 0)
                                );
                                const selected = activeSize === s;
                                return (
                                  <button
                                    key={s}
                                    type="button"
                                    disabled={avail <= 0}
                                    onClick={() =>
                                      setQuickSizes((prev) => ({ ...prev, [product.id]: s }))
                                    }
                                    className={`w-8 h-7 text-[11px] font-mono font-medium rounded border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                                      selected
                                        ? 'bg-[#141413] text-[#F8F8F6] border-[#141413]'
                                        : 'bg-[#F8F8F6] text-[#141413] border-[#E5E4DF] hover:border-[#141413]'
                                    }`}
                                  >
                                    {s}
                                  </button>
                                );
                              })}
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-[#6B6A65]">
                              {remainForSize > 0 ? `เหลือ ${remainForSize}` : 'หมด'}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={remainForSize <= 0}
                            onClick={() => handleAddToCart(product, activeSize, 1)}
                            className="w-full py-2.5 px-4 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] disabled:bg-[#B5B3AC] disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            {remainForSize > 0
                              ? `เพิ่มลงตะกร้า (ไซส์ ${activeSize})`
                              : 'ไซส์นี้สินค้าหมด'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 3: Architecture Pillars */}
            <section className="max-w-[1360px] mx-auto px-6 py-12 border-t border-[#E5E4DF]">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#6B6A65]">01. ระบบสมาชิกและสะสมแต้ม</p>
                  <h3 className="text-base font-semibold text-[#141413]">
                    บันทึกระดับสมาชิกและส่วนลดอัตโนมัติ
                  </h3>
                  <p className="text-sm text-[#575652] leading-relaxed">
                    ทุกคำสั่งซื้อสะสมแต้มและเลื่อนระดับเป็น Silver (ลด 5%) และ Gold (ลด 10%) พร้อมบันทึกที่อยู่จัดส่งและไซส์ประจำตัวในบัญชีสมาชิก
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#6B6A65]">02. ตัดและเติมสต็อกอัตโนมัติ</p>
                  <h3 className="text-base font-semibold text-[#141413]">
                    ซิงค์คลังสินค้าแยกไซส์แบบเรียลไทม์
                  </h3>
                  <p className="text-sm text-[#575652] leading-relaxed">
                    ตัดสต็อกทันทีที่ยืนยันคำสั่งซื้อด้วย Transaction ป้องกันสินค้าหมดซ้อนทับ และเติมสต็อกกลับเข้าคลังอัตโนมัติเมื่อต่ำกว่าจุดสั่งซื้อ
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#6B6A65]">03. ฐานข้อมูลและหลังบ้านเฉพาะตัว</p>
                  <h3 className="text-base font-semibold text-[#141413]">
                    จัดการคลัง บิล สมาชิก และส่งออก CSV
                  </h3>
                  <p className="text-sm text-[#575652] leading-relaxed">
                    จัดเก็บข้อมูลถาวรบน Cloud Firestore ส่วนตัวของร้าน พร้อมคอนโซลหลังบ้านสำหรับปรับสต็อก อนุมัติการจัดส่ง และส่งออกรายงานได้ทันที
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        {view === 'member' && (
          <MemberPortalView
            user={user}
            member={memberProfile}
            storeConfig={storeConfig}
            onGoToOrders={() => setView('orders')}
            onGoToStore={() => setView('store')}
          />
        )}

        {view === 'orders' && (
          <OrdersView
            user={user}
            orders={orders}
            loading={ordersLoading}
            onGoToStore={() => setView('store')}
          />
        )}

        {view === 'inventory' && (
          <InventoryConsole
            user={user}
            isAdmin={isAdmin}
            products={displayProducts}
            isCatalogSeeded={isCatalogSeeded}
            orders={orders}
            movements={movements}
            alerts={alerts}
            members={allMembers}
            storeConfig={storeConfig}
            onSeedCatalog={seedInitialProductsToFirestore}
          />
        )}
      </main>

      <footer className="border-t border-[#E5E4DF] bg-white">
        <div className="max-w-[1360px] mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6B6A65]">
          <p>
            © {new Date().getFullYear()} {storeConfig.storeName}. ร้านค้าเสื้อผ้าออนไลน์พร้อมระบบสมาชิกและหลังบ้าน
          </p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setView('store')}
              className="hover:text-[#141413] cursor-pointer"
            >
              หน้าร้าน
            </button>
            <button
              type="button"
              onClick={() => setView('member')}
              className="hover:text-[#141413] cursor-pointer"
            >
              ระบบสมาชิก
            </button>
            <button
              type="button"
              onClick={() => setView('orders')}
              className="hover:text-[#141413] cursor-pointer"
            >
              คำสั่งซื้อ
            </button>
            <button
              type="button"
              onClick={() => setView('inventory')}
              className="hover:text-[#141413] cursor-pointer"
            >
              ระบบหลังบ้าน
            </button>
          </div>
        </div>
      </footer>

      {detailProduct && (
        <ProductDetailModal
          product={detailProduct}
          cartQuantities={getCartQuantitiesForProduct(detailProduct.id)}
          isWishlisted={wishlistSet.has(detailProduct.id)}
          memberDiscountRate={memberDiscountRate}
          onToggleWishlist={toggleWishlist}
          onClose={() => setDetailProduct(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      <CartDrawer
        isOpen={cartOpen}
        user={user}
        member={memberProfile}
        isAdmin={isAdmin}
        cart={cart}
        products={displayProducts}
        storeConfig={storeConfig}
        isCatalogSeeded={isCatalogSeeded}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => setCart([])}
        onSeedCatalog={seedInitialProductsToFirestore}
      />

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#141413] text-[#F8F8F6] text-xs font-medium px-4 py-3 rounded-lg shadow-lg border border-white/10">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
