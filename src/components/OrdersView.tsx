import type { User } from 'firebase/auth';
import { Package, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { signInWithGoogle, signOutUser } from '../firebase';
import { cancelCustomerOrder } from '../services/inventoryService';
import type { Order, OrderStatus } from '../types';

interface OrdersViewProps {
  user: User | null;
  orders: Order[];
  loading: boolean;
  onGoToStore: () => void;
}

const STATUS_LABELS: Record<OrderStatus, { text: string; tone: string }> = {
  confirmed: { text: 'ยืนยันคำสั่งซื้อแล้ว', tone: 'text-[#1D4ED8]' },
  packing: { text: 'กำลังแพ็คสินค้า', tone: 'text-[#B45309]' },
  shipped: { text: 'จัดส่งแล้ว', tone: 'text-[#2F5238]' },
  delivered: { text: 'ส่งสำเร็จ', tone: 'text-[#2F5238]' },
  cancelled: { text: 'ยกเลิกแล้ว', tone: 'text-[#B91C1C]' },
};

export function OrdersView({ user, orders, loading, onGoToStore }: OrdersViewProps) {
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const handleCancel = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      await cancelCustomerOrder(orderId);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E4DF] pb-6">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#6B6A65] tracking-wider">
            ติดตามสถานะสินค้า
          </p>
          <h1 className="text-3xl font-semibold text-[#141413]">ประวัติคำสั่งซื้อของคุณ</h1>
        </div>

        {user && (
          <div className="flex items-center gap-4 text-xs text-[#575652]">
            <span>{user.email}</span>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="px-3 py-1.5 border border-[#E5E4DF] bg-white rounded-lg hover:border-[#141413] text-[#141413] cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        )}
      </div>

      {!user ? (
        <div className="bg-white border border-[#E5E4DF] rounded-xl p-10 text-center max-w-lg mx-auto space-y-4">
          <Package className="w-8 h-8 text-[#6B6A65] mx-auto" />
          <h2 className="text-lg font-semibold text-[#141413]">
            เข้าสู่ระบบเพื่อดูคำสั่งซื้อและสถานะการจัดส่ง
          </h2>
          <p className="text-sm text-[#575652]">
            ข้อมูลคำสั่งซื้อและที่อยู่จัดส่งถูกปกป้องและแสดงเฉพาะบัญชีเจ้าของคำสั่งซื้อเท่านั้น
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-5 py-2.5 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors cursor-pointer"
          >
            เข้าสู่ระบบด้วย Google
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 bg-white border border-[#E5E4DF] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E5E4DF] rounded-xl p-12 text-center space-y-4">
          <p className="text-base font-medium text-[#141413]">ยังไม่มีประวัติคำสั่งซื้อ</p>
          <p className="text-sm text-[#6B6A65]">
            เลือกชมเสื้อผ้าในคอลเลกชันและสั่งซื้อเพื่อทดสอบระบบตัดสต็อกแบบเรียลไทม์
          </p>
          <button
            type="button"
            onClick={onGoToStore}
            className="px-5 py-2.5 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] cursor-pointer"
          >
            ไปที่หน้าร้านค้า
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const st = STATUS_LABELS[order.status];
            const dateStr = order.createdAt
              ? order.createdAt.toDate().toLocaleString('th-TH', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })
              : 'เมื่อสักครู่';
            return (
              <article
                key={order.id}
                className="bg-white border border-[#E5E4DF] rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E4DF] pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3 text-sm">
                      <span className="font-mono font-semibold text-[#141413]">
                        {order.orderNumber}
                      </span>
                      <span className="text-[#C7C5BE]">·</span>
                      <span className={`font-medium ${st.tone}`}>{st.text}</span>
                    </div>
                    <p className="text-xs text-[#6B6A65] font-mono tabular-nums">{dateStr}</p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-xs text-[#6B6A65]">ยอดรวมสุทธิ</p>
                      <p className="text-lg font-mono font-semibold tabular-nums text-[#141413]">
                        ฿{order.totalAmount.toLocaleString('th-TH')}
                      </p>
                    </div>
                    {order.status === 'confirmed' && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => void handleCancel(order.id)}
                        className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#FECACA] bg-[#FEF2F2] rounded-lg hover:bg-[#FEE2E2] cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {cancellingId === order.id && <RefreshCw className="w-3 h-3 animate-spin" />}
                        ยกเลิกคำสั่งซื้อ
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                  <div className="md:col-span-2 space-y-2">
                    <p className="text-xs font-medium text-[#6B6A65]">รายการสินค้า</p>
                    <div className="divide-y divide-[#F1F0EC]">
                      {order.items.map((item, i) => (
                        <div
                          key={`${item.productId}-${item.size}-${i}`}
                          className="py-2 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[#6B6A65]">{item.sku}</span>
                            <span className="font-medium text-[#141413] truncate">{item.name}</span>
                            <span className="text-[#6B6A65]">· ไซส์ {item.size}</span>
                          </div>
                          <div className="font-mono tabular-nums text-[#141413] shrink-0">
                            {item.quantity} × ฿{item.unitPrice.toLocaleString('th-TH')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5 text-xs text-[#575652] border-t md:border-t-0 md:border-l border-[#E5E4DF] pt-4 md:pt-0 md:pl-6">
                    <p className="font-medium text-[#141413]">ข้อมูลจัดส่ง</p>
                    <p>{order.customerName}</p>
                    <p className="font-mono">{order.customerPhone}</p>
                    <p className="leading-relaxed">{order.shippingAddress}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
