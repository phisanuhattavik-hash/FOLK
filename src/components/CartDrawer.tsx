import type { User } from 'firebase/auth';
import { CheckCircle2, Minus, Plus, QrCode, ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { signInWithGoogle } from '../firebase';
import { placeOrderWithAtomicStock, type CheckoutResult } from '../services/inventoryService';
import {
  TIER_DISCOUNT_RATE,
  type CartItem,
  type MemberProfile,
  type PaymentMethod,
  type Product,
  type SizeKey,
  type StoreConfig,
} from '../types';
import { GarmentPreview } from './GarmentPreview';

interface CartDrawerProps {
  isOpen: boolean;
  user: User | null;
  member: MemberProfile | null;
  isAdmin: boolean;
  cart: CartItem[];
  products: Product[];
  storeConfig: Omit<StoreConfig, 'updatedAt'>;
  isCatalogSeeded: boolean;
  onClose: () => void;
  onUpdateQty: (productId: string, size: SizeKey, delta: number) => void;
  onRemoveItem: (productId: string, size: SizeKey) => void;
  onClearCart: () => void;
  onSeedCatalog: () => Promise<void>;
}

export function CartDrawer({
  isOpen,
  user,
  member,
  isAdmin,
  cart,
  products,
  storeConfig,
  isCatalogSeeded,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onSeedCatalog,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('promptpay');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CheckoutResult | null>(null);
  const autofilledUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (member && autofilledUidRef.current !== member.uid) {
      autofilledUidRef.current = member.uid;
      if (member.displayName) setCustomerName(member.displayName);
      if (member.phone) setCustomerPhone(member.phone);
      if (member.defaultAddress) setShippingAddress(member.defaultAddress);
    }
    if (!member) {
      autofilledUidRef.current = null;
    }
  }, [member]);

  if (!isOpen) return null;

  const productMap = new Map(products.map((p) => [p.id, p]));
  const detailedItems = cart
    .map((c) => ({ ...c, product: productMap.get(c.productId) }))
    .filter((c): c is CartItem & { product: Product } => Boolean(c.product));

  const subtotal = detailedItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const discountRate = member ? TIER_DISCOUNT_RATE[member.tier] : 0;
  const memberDiscount = Math.round(subtotal * discountRate);
  const afterDiscount = Math.max(0, subtotal - memberDiscount);
  const shippingFee =
    afterDiscount === 0 || afterDiscount >= storeConfig.freeShippingThreshold
      ? 0
      : storeConfig.flatShippingFee;
  const totalAmount = afterDiscount + shippingFee;
  const estimatedPoints = Math.floor(totalAmount / 100);

  const handleClose = () => {
    setErrorMsg(null);
    if (step === 'success') {
      setStep('cart');
      setReceipt(null);
    }
    onClose();
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user) {
      setErrorMsg('กรุณาเข้าสู่ระบบด้วย Google ก่อนยืนยันคำสั่งซื้อ');
      return;
    }

    if (!isCatalogSeeded) {
      setErrorMsg('กรุณากดซิงค์สินค้าเริ่มต้นลงฐานข้อมูลก่อนทำการสั่งซื้อ');
      return;
    }

    if (
      customerName.trim().length < 2 ||
      customerPhone.trim().length < 8 ||
      shippingAddress.trim().length < 5
    ) {
      setErrorMsg('กรุณากรอกชื่อ เบอร์โทรศัพท์ และที่อยู่จัดส่งให้ครบถ้วน');
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeOrderWithAtomicStock({
        userId: user.uid,
        customerName: customerName.trim(),
        customerEmail: user.email || 'customer@khamatelier.com',
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        paymentMethod,
        items: detailedItems.map((it) => ({
          productId: it.productId,
          sku: it.product.sku,
          name: it.product.name,
          size: it.size,
          quantity: it.quantity,
          unitPrice: it.product.price,
        })),
        storeConfig,
        isAdminUser: isAdmin,
      });

      setReceipt(result);
      onClearCart();
      setStep('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถดำเนินการสั่งซื้อได้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex justify-end" onClick={handleClose}>
      <aside
        className="w-full max-w-md bg-white h-full border-l border-[#E5E4DF] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-[#E5E4DF] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#141413]">
              {step === 'cart' && 'ตะกร้าสินค้า'}
              {step === 'checkout' && 'ยืนยันคำสั่งซื้อและตัดสต็อก'}
              {step === 'success' && 'สั่งซื้อสำเร็จ'}
            </h2>
            <p className="text-xs text-[#6B6A65] font-mono tabular-nums">
              {step === 'cart' && `${detailedItems.reduce((s, i) => s + i.quantity, 0)} ชิ้นในตะกร้า`}
              {step === 'checkout' && 'ตัดสต็อกแบบเรียลไทม์อัตโนมัติ'}
              {step === 'success' && receipt?.orderNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="ปิดตะกร้าสินค้า"
            className="p-2 text-[#575652] hover:text-[#141413] hover:bg-[#F1F0EC] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 'success' && receipt ? (
            <div className="space-y-5 py-4">
              <div className="flex items-start gap-3 p-4 bg-[#F1F5F2] border border-[#D4E2D7] rounded-xl">
                <CheckCircle2 className="w-5 h-5 text-[#2F5238] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#141413]">
                    คำสั่งซื้อ {receipt.orderNumber} ได้รับการยืนยันแล้ว
                  </p>
                  <p className="text-xs text-[#4A4945] leading-relaxed">
                    ระบบได้ตัดสต็อกสินค้าออกจากคลังและบันทึกคะแนนสมาชิก (+{receipt.earnedPoints} แต้ม) เรียบร้อยแล้ว
                  </p>
                </div>
              </div>

              {receipt.triggeredAutoRestocks.length > 0 && (
                <div className="p-4 bg-[#F8F8F6] border border-[#E5E4DF] rounded-xl space-y-2">
                  <p className="text-xs font-semibold text-[#141413]">
                    ระบบเติมสต็อกอัตโนมัติทำงาน ({receipt.triggeredAutoRestocks.length} รายการ)
                  </p>
                  <ul className="space-y-1 text-xs text-[#575652] font-mono tabular-nums">
                    {receipt.triggeredAutoRestocks.map((tr, idx) => (
                      <li key={idx}>
                        • {tr.productId} ({tr.size}) เติมกลับอัตโนมัติ +{tr.addedQty} ชิ้น
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {receipt.pendingAlertCount > 0 && receipt.triggeredAutoRestocks.length === 0 && (
                <div className="p-4 bg-[#FEF9EC] border border-[#F3DEAB] rounded-xl space-y-1">
                  <p className="text-xs font-semibold text-[#92400E]">
                    แจ้งเตือนสต็อกต่ำกว่าเกณฑ์ ({receipt.pendingAlertCount} รายการ)
                  </p>
                  <p className="text-xs text-[#78350F]">
                    ระบบได้ส่งคำเตือนไปยังระบบหลังบ้านเพื่อให้เติมสินค้าแล้ว
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={handleClose}
                className="w-full py-3 px-4 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors cursor-pointer"
              >
                เลือกชมสินค้าต่อ
              </button>
            </div>
          ) : detailedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-3">
              <ShoppingBag className="w-8 h-8 text-[#9C9A93]" />
              <p className="text-sm font-medium text-[#141413]">ตะกร้าสินค้าของคุณยังว่างอยู่</p>
              <p className="text-xs text-[#6B6A65] max-w-xs">
                เลือกเสื้อผ้าและไซส์ที่ต้องการ ระบบจะตรวจสอบจำนวนสต็อกจริงให้อัตโนมัติ
              </p>
            </div>
          ) : step === 'cart' ? (
            <>
              <div className="p-3.5 bg-[#F8F8F6] border border-[#E5E4DF] rounded-lg text-xs text-[#4A4945]">
                {afterDiscount >= storeConfig.freeShippingThreshold ? (
                  <span>
                    ได้รับสิทธิ์จัดส่งฟรีแล้ว (ยอดสั่งซื้อครบ ฿
                    {storeConfig.freeShippingThreshold.toLocaleString('th-TH')})
                  </span>
                ) : (
                  <span className="tabular-nums">
                    สั่งซื้อเพิ่มอีก ฿
                    {(storeConfig.freeShippingThreshold - afterDiscount).toLocaleString('th-TH')}{' '}
                    เพื่อรับสิทธิ์จัดส่งฟรี
                  </span>
                )}
              </div>

              <div className="divide-y divide-[#E5E4DF]">
                {detailedItems.map((item) => {
                  const maxStock = item.product.sizeStock[item.size];
                  return (
                    <div key={`${item.productId}-${item.size}`} className="py-4 flex gap-4">
                      <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 border border-[#E5E4DF]">
                        <GarmentPreview
                          imageUrl={item.product.imageUrl}
                          name={item.product.name}
                          silhouette={item.product.silhouette}
                          colorHex={item.product.colorHex}
                          colorName={item.product.colorName}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-[#141413] truncate">
                            {item.product.name}
                          </p>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId, item.size)}
                            aria-label="ลบสินค้า"
                            className="text-[#8B8982] hover:text-[#B91C1C] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs font-mono text-[#6B6A65]">
                          ไซส์ {item.size} · คงเหลือ {maxStock} ชิ้น
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center border border-[#E5E4DF] rounded-md">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.productId, item.size, -1)}
                              className="p-1.5 hover:bg-[#F1F0EC] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-mono tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= maxStock}
                              onClick={() => onUpdateQty(item.productId, item.size, 1)}
                              className="p-1.5 hover:bg-[#F1F0EC] disabled:opacity-35 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-sm font-mono tabular-nums font-medium text-[#141413]">
                            ฿{(item.product.price * item.quantity).toLocaleString('th-TH')}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
              {!isCatalogSeeded && (
                <div className="p-4 bg-[#FEF9EC] border border-[#F3DEAB] rounded-lg space-y-2">
                  <p className="text-xs text-[#78350F]">
                    ฐานข้อมูลสินค้าใน Firestore ยังไม่ได้เริ่มต้น
                  </p>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => void onSeedCatalog()}
                      className="px-3 py-1.5 bg-[#141413] text-white text-xs rounded-md cursor-pointer"
                    >
                      บันทึกสินค้าเริ่มต้นลงฐานข้อมูลทันที
                    </button>
                  ) : (
                    <p className="text-xs text-[#78350F]">
                      กรุณาให้ผู้ดูแลร้านเข้าสู่ระบบเพื่อซิงค์แคตตาล็อกสินค้าครั้งแรก
                    </p>
                  )}
                </div>
              )}

              {!user && (
                <div className="p-4 bg-[#F8F8F6] border border-[#E5E4DF] rounded-lg space-y-2.5">
                  <p className="text-xs text-[#4A4945]">
                    เข้าสู่ระบบด้วยบัญชี Google เพื่อบันทึกคำสั่งซื้อ สะสมแต้มสมาชิก และตัดสต็อกแบบเรียลไทม์
                  </p>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="w-full py-2.5 px-4 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors cursor-pointer"
                  >
                    เข้าสู่ระบบด้วย Google
                  </button>
                </div>
              )}

              {member && (
                <div className="p-3.5 bg-[#F8F8F6] border border-[#E5E4DF] rounded-lg flex items-center justify-between text-xs">
                  <span>
                    สมาชิก <strong className="font-semibold">{member.tier}</strong> · สะสมได้{' '}
                    <span className="font-mono">+{estimatedPoints}</span> แต้ม
                  </span>
                  {memberDiscount > 0 && (
                    <span className="font-mono text-[#2F5238] font-medium">
                      ลด {Math.round(discountRate * 100)}%
                    </span>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#141413]">ชื่อผู้รับ</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="เช่น ณัฐพล วัฒนกุล"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#141413]">เบอร์โทรศัพท์</label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="08X-XXX-XXXX"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413] font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#141413]">ที่อยู่จัดส่ง</label>
                <textarea
                  required
                  rows={3}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#141413]">วิธีชำระเงิน</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'promptpay' as const, label: 'พร้อมเพย์ QR' },
                    { id: 'cod' as const, label: 'เก็บปลายทาง' },
                    { id: 'card' as const, label: 'บัตรเครดิต' },
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        paymentMethod === pm.id
                          ? 'bg-[#141413] text-[#F8F8F6] border-[#141413]'
                          : 'bg-white text-[#4A4945] border-[#E5E4DF] hover:border-[#141413]'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === 'promptpay' && (
                <div className="p-4 bg-[#F8F8F6] border border-[#E5E4DF] rounded-lg flex items-center gap-4 text-xs">
                  <div className="w-12 h-12 bg-white border border-[#E5E4DF] rounded-lg flex items-center justify-center shrink-0">
                    <QrCode className="w-7 h-7 text-[#141413]" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#141413]">
                      พร้อมเพย์ {storeConfig.storeName}
                    </p>
                    <p className="text-[#575652] font-mono tabular-nums">
                      ยอดชำระ ฿{totalAmount.toLocaleString('th-TH')} · ตรวจสอบสลิปอัตโนมัติ
                    </p>
                  </div>
                </div>
              )}

              {errorMsg && (
                <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                  {errorMsg}
                </p>
              )}
            </form>
          )}
        </div>

        {detailedItems.length > 0 && step !== 'success' && (
          <div className="p-6 border-t border-[#E5E4DF] bg-[#F8F8F6] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#575652]">
                <span>ยอดรวมสินค้า</span>
                <span className="font-mono tabular-nums">฿{subtotal.toLocaleString('th-TH')}</span>
              </div>
              {memberDiscount > 0 && (
                <div className="flex justify-between text-[#2F5238]">
                  <span>ส่วนลดสมาชิก {member?.tier}</span>
                  <span className="font-mono tabular-nums">
                    -฿{memberDiscount.toLocaleString('th-TH')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#575652]">
                <span>ค่าจัดส่ง</span>
                <span className="font-mono tabular-nums">
                  {shippingFee === 0 ? 'ฟรี' : `฿${shippingFee}`}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-[#141413] pt-2 border-t border-[#E5E4DF]">
                <span>ยอดชำระสุทธิ</span>
                <span className="font-mono tabular-nums">฿{totalAmount.toLocaleString('th-TH')}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3 px-4 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors cursor-pointer"
              >
                ดำเนินการสั่งซื้อ
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 text-sm font-medium border border-[#E5E4DF] bg-white rounded-lg hover:bg-[#F1F0EC] cursor-pointer"
                >
                  ย้อนกลับ
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || !user}
                  className="flex-1 py-3 px-4 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] disabled:bg-[#9C9A93] disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {submitting ? 'กำลังตัดสต็อก...' : 'ยืนยันคำสั่งซื้อ'}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
