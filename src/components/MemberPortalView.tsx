import type { User } from 'firebase/auth';
import { Award, CheckCircle2, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { signInWithGoogle, signOutUser } from '../firebase';
import { updateOwnMemberProfile } from '../services/inventoryService';
import {
  SIZES,
  TIER_DISCOUNT_RATE,
  type MemberProfile,
  type SizeKey,
  type StoreConfig,
} from '../types';

interface MemberPortalViewProps {
  user: User | null;
  member: MemberProfile | null;
  storeConfig: Omit<StoreConfig, 'updatedAt'>;
  onGoToOrders: () => void;
  onGoToStore: () => void;
}

export function MemberPortalView({
  user,
  member,
  storeConfig,
  onGoToOrders,
  onGoToStore,
}: MemberPortalViewProps) {
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [preferredSize, setPreferredSize] = useState<SizeKey>('M');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (member) {
      setDisplayName(member.displayName);
      setPhone(member.phone);
      setDefaultAddress(member.defaultAddress);
      setPreferredSize(member.preferredSize);
    }
  }, [member]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateOwnMemberProfile(user.uid, {
        displayName,
        phone,
        defaultAddress,
        preferredSize,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-6 py-14 space-y-10">
        <div className="bg-white border border-[#E5E4DF] rounded-xl p-10 max-w-2xl mx-auto space-y-6">
          <div className="space-y-2 text-center">
            <UserCheck className="w-8 h-8 text-[#141413] mx-auto" />
            <p className="text-xs font-mono text-[#6B6A65] tracking-wider">
              สิทธิประโยชน์สมาชิก
            </p>
            <h1 className="text-3xl font-semibold text-[#141413]">
              ระบบสมาชิก {storeConfig.storeName}
            </h1>
            <p className="text-sm text-[#575652] leading-relaxed">
              สมัครและเข้าสู่ระบบด้วยบัญชี Google เพื่อบันทึกข้อมูลจัดส่ง ไซส์ประจำตัว สะสมคะแนนทุกคำสั่งซื้อ และรับส่วนลดระดับสมาชิกอัตโนมัติ
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-[#E5E4DF] py-5 text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-[#141413]">สมาชิกระดับ Classic</p>
              <p className="text-[#575652]">เริ่มต้นทันทีเมื่อเข้าสู่ระบบ สะสม 1 แต้ม / ฿100</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-[#141413]">สมาชิกระดับ Silver</p>
              <p className="text-[#575652] font-mono tabular-nums">
                ยอดสะสม ≥ ฿{storeConfig.silverThreshold.toLocaleString('th-TH')} · ลด 5%
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-[#141413]">สมาชิกระดับ Gold</p>
              <p className="text-[#575652] font-mono tabular-nums">
                ยอดสะสม ≥ ฿{storeConfig.goldThreshold.toLocaleString('th-TH')} · ลด 10%
              </p>
            </div>
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-6 py-3 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] transition-colors cursor-pointer"
            >
              เข้าสู่ระบบ / สมัครสมาชิกด้วย Google
            </button>
          </div>
        </div>
      </section>
    );
  }

  const tier = member?.tier ?? 'Classic';
  const totalSpent = member?.totalSpent ?? 0;
  const discountPct = Math.round(TIER_DISCOUNT_RATE[tier] * 100);
  const nextGoal =
    tier === 'Classic'
      ? storeConfig.silverThreshold
      : tier === 'Silver'
      ? storeConfig.goldThreshold
      : storeConfig.goldThreshold;
  const progressPct =
    tier === 'Gold' ? 100 : Math.min(100, Math.round((totalSpent / Math.max(1, nextGoal)) * 100));

  return (
    <section className="max-w-[1200px] mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E4DF] pb-6">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#6B6A65] tracking-wider">
            บัญชีสมาชิก
          </p>
          <h1 className="text-3xl font-semibold text-[#141413]">ข้อมูลสมาชิกและสิทธิประโยชน์</h1>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={onGoToOrders}
            className="px-3.5 py-2 border border-[#E5E4DF] bg-white rounded-lg hover:border-[#141413] text-[#141413] cursor-pointer"
          >
            ดูประวัติคำสั่งซื้อ
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="px-3.5 py-2 border border-[#E5E4DF] bg-white rounded-lg hover:border-[#141413] text-[#575652] cursor-pointer"
          >
            ออกจากระบบ
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Digital Member Card & Tier Stats */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#141413] text-[#F8F8F6] rounded-xl p-7 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-mono text-[#A8A69E] uppercase tracking-wider">
                  {storeConfig.storeName} Member
                </p>
                <h2 className="text-xl font-semibold">{member?.displayName || user.displayName}</h2>
                <p className="text-xs text-[#C7C5BE]">{user.email}</p>
              </div>
              <Award className="w-6 h-6 text-[#E2DFD6] shrink-0" />
            </div>

            <div className="grid grid-cols-3 gap-4 border-y border-white/15 py-4">
              <div>
                <p className="text-[11px] text-[#A8A69E]">ระดับสมาชิก</p>
                <p className="text-base font-semibold mt-0.5">{tier}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#A8A69E]">คะแนนสะสม</p>
                <p className="text-base font-mono tabular-nums font-semibold mt-0.5">
                  {(member?.points ?? 0).toLocaleString('th-TH')}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#A8A69E]">ส่วนลดอัตโนมัติ</p>
                <p className="text-base font-mono tabular-nums font-semibold mt-0.5">
                  {discountPct}%
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#C7C5BE]">
                <span>ยอดซื้อสะสม</span>
                <span className="font-mono tabular-nums text-white">
                  ฿{totalSpent.toLocaleString('th-TH')}
                  {tier !== 'Gold' && ` / ฿${nextGoal.toLocaleString('th-TH')}`}
                </span>
              </div>
              <div className="h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#F8F8F6] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-[#A8A69E]">
                {tier === 'Gold'
                  ? 'คุณได้รับสิทธิ์สมาชิกระดับสูงสุด (ส่วนลด 10% ทุกคำสั่งซื้อ)'
                  : `สะสมเพิ่มอีก ฿${Math.max(0, nextGoal - totalSpent).toLocaleString('th-TH')} เพื่อเลื่อนระดับถัดไป`}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E5E4DF] rounded-xl p-5 grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-[#6B6A65]">จำนวนคำสั่งซื้อ</p>
              <p className="text-lg font-mono font-semibold tabular-nums text-[#141413] mt-0.5">
                {member?.ordersCount ?? 0} บิล
              </p>
            </div>
            <div>
              <p className="text-[#6B6A65]">ไซส์ประจำตัว</p>
              <p className="text-lg font-mono font-semibold text-[#141413] mt-0.5">
                {member?.preferredSize ?? 'M'}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Saved Profile & Delivery Settings */}
        <div className="lg:col-span-7 bg-white border border-[#E5E4DF] rounded-xl p-7 space-y-6">
          <div className="border-b border-[#E5E4DF] pb-4 space-y-1">
            <h2 className="text-lg font-semibold text-[#141413]">
              ข้อมูลส่วนตัวและที่อยู่จัดส่งเริ่มต้น
            </h2>
            <p className="text-xs text-[#575652]">
              ข้อมูลที่บันทึกไว้จะถูกกรอกให้อัตโนมัติเมื่อคุณชำระเงินในตะกร้าสินค้า
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#141413]">
                  ชื่อ-นามสกุลผู้รับ
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#141413]">เบอร์โทรศัพท์</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08X-XXX-XXXX"
                  className="w-full px-3.5 py-2.5 border border-[#E5E4DF] rounded-lg font-mono focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">
                ที่อยู่จัดส่งเริ่มต้น
              </label>
              <textarea
                rows={3}
                value={defaultAddress}
                onChange={(e) => setDefaultAddress(e.target.value)}
                placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์"
                className="w-full px-3.5 py-2.5 border border-[#E5E4DF] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#141413]">
                ไซส์เสื้อผ้าที่ใส่ประจำ
              </label>
              <div className="flex items-center gap-2">
                {SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setPreferredSize(s)}
                    className={`px-4 py-2 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                      preferredSize === s
                        ? 'bg-[#141413] text-[#F8F8F6] border-[#141413]'
                        : 'bg-[#F8F8F6] text-[#141413] border-[#E5E4DF] hover:border-[#141413]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3">
              {savedNotice ? (
                <span className="flex items-center gap-1.5 text-xs font-medium text-[#2F5238]">
                  <CheckCircle2 className="w-4 h-4" />
                  บันทึกข้อมูลสมาชิกในฐานข้อมูลเรียบร้อยแล้ว
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onGoToStore}
                  className="text-xs text-[#575652] hover:text-[#141413] underline cursor-pointer"
                >
                  กลับไปเลือกซื้อเสื้อผ้า
                </button>
              )}

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-[#141413] text-[#F8F8F6] text-xs font-medium rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึกโปรไฟล์สมาชิก'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
