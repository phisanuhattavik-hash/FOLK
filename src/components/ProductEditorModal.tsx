import { X } from 'lucide-react';
import { useState } from 'react';
import { saveProductCatalogItem } from '../services/inventoryService';
import {
  BLUEPRINT_LIMITS,
  CATEGORIES,
  SIZES,
  type CategoryType,
  type Product,
  type SilhouetteType,
  type SizeStockMap,
} from '../types';

interface ProductEditorModalProps {
  product: Product | null;
  onClose: () => void;
}

const SILHOUETTES: { id: SilhouetteType; label: string }[] = [
  { id: 'shirt', label: 'เสื้อเชิ้ต' },
  { id: 'tee', label: 'เสื้อยืดคอกลม' },
  { id: 'polo', label: 'เสื้อโปโล' },
  { id: 'hoodie', label: 'เสื้อฮู้ดดี้' },
  { id: 'cardigan', label: 'คาร์ดิแกน / นิตแวร์' },
  { id: 'jacket', label: 'แจ็คเก็ต' },
  { id: 'blazer', label: 'เบลเซอร์ / สูท' },
  { id: 'trousers', label: 'กางเกงขายาว' },
  { id: 'shorts', label: 'กางเกงขาสั้น' },
  { id: 'dress', label: 'เดรสยาว' },
  { id: 'skirt', label: 'กระโปรง' },
  { id: 'accessory', label: 'กระเป๋า / แอคเซสซอรี' },
];

export function ProductEditorModal({ product, onClose }: ProductEditorModalProps) {
  const [sku, setSku] = useState(product?.sku ?? 'KHM-NW-014');
  const [name, setName] = useState(product?.name ?? '');
  const [category, setCategory] = useState<CategoryType>(product?.category ?? 'เสื้อเชิ้ต');
  const [description, setDescription] = useState(product?.description ?? '');
  const [price, setPrice] = useState(product?.price ?? 1590);
  const [costPrice, setCostPrice] = useState(product?.costPrice ?? 650);
  const [silhouette, setSilhouette] = useState<SilhouetteType>(product?.silhouette ?? 'shirt');
  const [colorName, setColorName] = useState(product?.colorName ?? 'สีหินทรายธรรมชาติ');
  const [colorHex, setColorHex] = useState(product?.colorHex ?? '#D2C8B8');
  const [fabric, setFabric] = useState(product?.fabric ?? 'ฝ้ายออร์แกนิก 100%');
  const [sizeStock, setSizeStock] = useState<SizeStockMap>(
    product?.sizeStock ?? { S: 10, M: 15, L: 15, XL: 8 }
  );
  const [reorderPoint, setReorderPoint] = useState(product?.reorderPoint ?? 5);
  const [reorderQty, setReorderQty] = useState(product?.reorderQty ?? 15);
  const [autoRestock, setAutoRestock] = useState(product?.autoRestock ?? true);
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedSku = sku.trim().toUpperCase();
    if (!BLUEPRINT_LIMITS.SKU_REGEX.test(normalizedSku) || normalizedSku.length < 3) {
      setError('รหัสสินค้าต้องเป็นตัวอักษรภาษาอังกฤษพิมพ์ใหญ่ ตัวเลข หรือขีดกลาง (-) อย่างน้อย 3 ตัวอักษร');
      return;
    }

    if (name.trim().length < 2) {
      setError('กรุณาระบุชื่อสินค้า');
      return;
    }

    setSaving(true);
    try {
      await saveProductCatalogItem(
        {
          sku: normalizedSku,
          name: name.trim(),
          category,
          description: description.trim() || 'เสื้อผ้าคุณภาพตัดเย็บประณีต',
          price: Number(price),
          costPrice: Number(costPrice),
          imageUrl: product?.imageUrl ?? '',
          silhouette,
          colorName: colorName.trim() || 'สีธรรมชาติ',
          colorHex: BLUEPRINT_LIMITS.COLOR_HEX_REGEX.test(colorHex) ? colorHex : '#2B2C2E',
          fabric: fabric.trim() || 'คอตตอนผสม',
          sizeStock,
          reorderPoint: Number(reorderPoint),
          reorderQty: Math.max(1, Number(reorderQty)),
          autoRestock,
          isActive,
        },
        product?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลสินค้าได้');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white border border-[#E5E4DF] rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E5E4DF] pb-4">
          <h2 className="text-lg font-semibold text-[#141413]">
            {product ? `แก้ไขข้อมูลสินค้า ${product.sku}` : 'เพิ่มสินค้าใหม่เข้าคลัง'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-[#575652] hover:text-[#141413] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">รหัสสินค้า (SKU)</label>
              <input
                type="text"
                required
                disabled={Boolean(product)}
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg font-mono disabled:bg-[#F8F8F6]"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="text-xs font-medium text-[#141413]">ชื่อสินค้า</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="เช่น เสื้อเชิ้ตคอจีนผ้าฝ้ายญี่ปุ่น"
                className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">หมวดหมู่</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryType)}
                className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">แบบทรงเสื้อผ้า</label>
              <select
                value={silhouette}
                onChange={(e) => setSilhouette(e.target.value as SilhouetteType)}
                className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg bg-white"
              >
                {SILHOUETTES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">ชนิดผ้า / วัสดุ</label>
              <input
                type="text"
                required
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">ราคาขาย (฿)</label>
              <input
                type="number"
                min={0}
                required
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">ราคาทุน (฿)</label>
              <input
                type="number"
                min={0}
                required
                value={costPrice}
                onChange={(e) => setCostPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">ชื่อสี</label>
              <input
                type="text"
                required
                value={colorName}
                onChange={(e) => setColorName(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">รหัสสี</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                  className="w-9 h-9 rounded border border-[#E5E4DF] cursor-pointer"
                />
                <input
                  type="text"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[#E5E4DF] rounded-lg font-mono text-xs"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#141413]">คำอธิบายและทรงของสินค้า</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E4DF] rounded-lg"
            />
          </div>

          <div className="p-4 bg-[#F8F8F6] border border-[#E5E4DF] rounded-xl space-y-3">
            <p className="text-xs font-semibold text-[#141413]">จำนวนสต็อกแยกตามไซส์ (ตัว / ชิ้น)</p>
            <div className="grid grid-cols-4 gap-3">
              {SIZES.map((s) => (
                <div key={s} className="space-y-1">
                  <label className="text-xs font-mono text-[#575652]">ไซส์ {s}</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={sizeStock[s]}
                    onChange={(e) =>
                      setSizeStock((prev) => ({
                        ...prev,
                        [s]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full px-3 py-2 bg-white border border-[#E5E4DF] rounded-lg font-mono tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 bg-[#F8F8F6] border border-[#E5E4DF] rounded-xl space-y-3">
            <p className="text-xs font-semibold text-[#141413]">กฎระบบจัดการสต็อกอัตโนมัติ</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs text-[#575652]">จุดสั่งซื้ออัตโนมัติ (ต่ำกว่าหรือเท่ากับกี่ชิ้น)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={reorderPoint}
                  onChange={(e) => setReorderPoint(Math.max(0, Math.floor(Number(e.target.value))))}
                  className="w-full px-3 py-2 bg-white border border-[#E5E4DF] rounded-lg font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#575652]">จำนวนที่เติมอัตโนมัติต่อรอบ (ชิ้น/ไซส์)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={reorderQty}
                  onChange={(e) => setReorderQty(Math.max(1, Math.floor(Number(e.target.value))))}
                  className="w-full px-3 py-2 bg-white border border-[#E5E4DF] rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRestock}
                  onChange={(e) => setAutoRestock(e.target.checked)}
                />
                <span className="font-medium text-[#141413]">เปิดใช้งานเติมสต็อกอัตโนมัติ</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span className="font-medium text-[#141413]">แสดงขายบนหน้าร้าน</span>
              </label>
            </div>
          </div>

          {error && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm border border-[#E5E4DF] rounded-lg hover:bg-[#F1F0EC] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium bg-[#141413] text-[#F8F8F6] rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลสินค้า'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
