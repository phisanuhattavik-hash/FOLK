import { Heart, Minus, Plus, Ruler, X } from 'lucide-react';
import { useState } from 'react';
import { SIZES, type Product, type SizeKey } from '../types';
import { GarmentPreview } from './GarmentPreview';

interface ProductDetailModalProps {
  product: Product;
  cartQuantities: Partial<Record<SizeKey, number>>;
  isWishlisted: boolean;
  memberDiscountRate: number;
  onToggleWishlist: (productId: string) => void;
  onClose: () => void;
  onAddToCart: (product: Product, size: SizeKey, quantity: number) => void;
}

const SIZE_GUIDE_ROWS = [
  { size: 'S', chest: '38–40"', waist: '28–30"', length: '26.5"' },
  { size: 'M', chest: '40–42"', waist: '30–32"', length: '27.5"' },
  { size: 'L', chest: '42–44"', waist: '32–34"', length: '28.5"' },
  { size: 'XL', chest: '44–46"', waist: '34–36"', length: '29.5"' },
];

export function ProductDetailModal({
  product,
  cartQuantities,
  isWishlisted,
  memberDiscountRate,
  onToggleWishlist,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const firstAvailableSize =
    SIZES.find((s) => product.sizeStock[s] - (cartQuantities[s] ?? 0) > 0) ?? 'M';
  const [selectedSize, setSelectedSize] = useState<SizeKey>(firstAvailableSize);
  const [qty, setQty] = useState(1);
  const [showSizeGuide, setShowSizeGuide] = useState(false);

  const inBagForSize = cartQuantities[selectedSize] ?? 0;
  const availableForSize = Math.max(0, product.sizeStock[selectedSize] - inBagForSize);
  const maxAdd = Math.max(1, availableForSize);

  const discountedUnitPrice =
    memberDiscountRate > 0 ? Math.round(product.price * (1 - memberDiscountRate)) : product.price;

  const handleSizeSelect = (size: SizeKey) => {
    setSelectedSize(size);
    setQty(1);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 md:p-8"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E5E4DF] rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto grid grid-cols-1 md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Product Media */}
        <div className="bg-[#EEEDE8] relative aspect-[4/3] md:aspect-auto md:min-h-[480px]">
          <GarmentPreview
            imageUrl={product.imageUrl}
            name={product.name}
            silhouette={product.silhouette}
            colorHex={product.colorHex}
            colorName={product.colorName}
            className="w-full h-full"
          />
        </div>

        {/* Right Contiguous Purchase Module */}
        <div className="p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-mono text-[#6B6A65] tracking-wide">
                  {product.sku} · {product.category}
                </p>
                <h2 className="text-2xl font-semibold text-[#141413] leading-snug">
                  {product.name}
                </h2>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label="บันทึกรายการโปรด"
                  className={`p-2 rounded-lg transition-colors cursor-pointer ${
                    isWishlisted
                      ? 'text-[#B91C1C] bg-[#FEF2F2]'
                      : 'text-[#575652] hover:text-[#141413] hover:bg-[#F1F0EC]'
                  }`}
                >
                  <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิดหน้าต่างสินค้า"
                  className="p-2 text-[#575652] hover:text-[#141413] hover:bg-[#F1F0EC] rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex items-baseline justify-between border-b border-[#E5E4DF] pb-4">
              <div className="flex items-baseline gap-2.5">
                <p className="text-2xl font-semibold font-mono tabular-nums text-[#141413]">
                  ฿{discountedUnitPrice.toLocaleString('th-TH')}
                </p>
                {memberDiscountRate > 0 && (
                  <span className="text-sm font-mono tabular-nums text-[#8B8982] line-through">
                    ฿{product.price.toLocaleString('th-TH')}
                  </span>
                )}
              </div>
              <span className="text-xs text-[#575652] tabular-nums">
                สต็อกรวม {product.totalStock} ชิ้น
              </span>
            </div>

            <p className="text-sm text-[#4A4945] leading-relaxed">{product.description}</p>

            {/* Material & Color */}
            <div className="grid grid-cols-2 gap-4 py-3 border-y border-[#E5E4DF] text-xs">
              <div>
                <p className="text-[#6B6A65] mb-1">สี</p>
                <div className="flex items-center gap-2 font-medium text-[#141413]">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: product.colorHex }}
                  />
                  <span>{product.colorName}</span>
                </div>
              </div>
              <div>
                <p className="text-[#6B6A65] mb-1">เนื้อผ้า / วัสดุ</p>
                <p className="font-medium text-[#141413]">{product.fabric}</p>
              </div>
            </div>

            {/* Size Matrix Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <span className="font-medium text-[#141413]">เลือกไซส์</span>
                  <button
                    type="button"
                    onClick={() => setShowSizeGuide((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[#575652] hover:text-[#141413] underline cursor-pointer"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    <span>{showSizeGuide ? 'ซ่อนตารางไซส์' : 'ตารางเทียบไซส์'}</span>
                  </button>
                </div>
                <span className="font-mono tabular-nums text-[#575652]">
                  {availableForSize > 0
                    ? `ไซส์ ${selectedSize} พร้อมส่ง ${availableForSize} ชิ้น`
                    : `ไซส์ ${selectedSize} สินค้าหมด`}
                </span>
              </div>

              {showSizeGuide && (
                <div className="border border-[#E5E4DF] rounded-lg overflow-hidden text-[11px]">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[#F8F8F6] text-[#6B6A65]">
                      <tr>
                        <th className="py-1.5 px-3 font-medium">ไซส์</th>
                        <th className="py-1.5 px-3 font-medium">รอบอก</th>
                        <th className="py-1.5 px-3 font-medium">รอบเอว</th>
                        <th className="py-1.5 px-3 font-medium">ความยาว</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F0EC] font-mono tabular-nums">
                      {SIZE_GUIDE_ROWS.map((r) => (
                        <tr key={r.size}>
                          <td className="py-1.5 px-3 font-semibold">{r.size}</td>
                          <td className="py-1.5 px-3">{r.chest}</td>
                          <td className="py-1.5 px-3">{r.waist}</td>
                          <td className="py-1.5 px-3">{r.length}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-4 gap-2">
                {SIZES.map((size) => {
                  const remain = Math.max(0, product.sizeStock[size] - (cartQuantities[size] ?? 0));
                  const isSelected = selectedSize === size;
                  const out = remain <= 0;
                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={out}
                      onClick={() => handleSizeSelect(size)}
                      className={`py-2.5 px-3 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-[#141413] text-[#F8F8F6] border-[#141413]'
                          : 'bg-white text-[#141413] border-[#E5E4DF] hover:border-[#141413]'
                      }`}
                    >
                      <div className="text-sm font-semibold">{size}</div>
                      <div
                        className={`text-[11px] font-mono tabular-nums ${
                          isSelected ? 'text-[#D8D7D2]' : 'text-[#6B6A65]'
                        }`}
                      >
                        {out ? 'หมด' : `เหลือ ${remain}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quantity & Buy CTA */}
          <div className="flex items-center gap-3 pt-2">
            <div className="flex items-center border border-[#E5E4DF] rounded-lg bg-[#F8F8F6]">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                disabled={qty <= 1 || availableForSize <= 0}
                aria-label="ลดจำนวน"
                className="p-3 text-[#141413] hover:bg-[#EEEDE8] disabled:opacity-40 rounded-l-lg cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center text-sm font-mono tabular-nums font-medium">
                {availableForSize > 0 ? qty : 0}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(maxAdd, q + 1))}
                disabled={qty >= maxAdd || availableForSize <= 0}
                aria-label="เพิ่มจำนวน"
                className="p-3 text-[#141413] hover:bg-[#EEEDE8] disabled:opacity-40 rounded-r-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={availableForSize <= 0}
              onClick={() => {
                onAddToCart(product, selectedSize, qty);
                onClose();
              }}
              className="flex-1 py-3 px-6 bg-[#141413] text-[#F8F8F6] text-sm font-medium rounded-lg hover:bg-[#2C2C2A] disabled:bg-[#9C9A93] disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              {availableForSize > 0
                ? `เพิ่มลงตะกร้า · ฿${(discountedUnitPrice * qty).toLocaleString('th-TH')}`
                : 'ไซส์นี้สินค้าหมด'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
