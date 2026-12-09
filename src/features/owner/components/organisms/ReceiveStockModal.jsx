import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';

import { Button } from '@shared/components/atoms';
import { Modal } from '@shared/components/molecules';

import { createInventoryMovement } from '../../services/inventoryService';
import { variantSuffix } from '../../services/variantDisplay';

const INPUT_CLASS =
  'w-full rounded-lg border-2 border-zinc-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition-colors hover:border-zinc-400 focus:border-orange-400 disabled:opacity-50';

const MODES = [
  { key: 'manual', label: 'Input Manual', icon: '⌨️' },
  { key: 'scan', label: 'Scan Barcode', icon: '📷' },
];

const isPositiveInt = (value) => Number.isInteger(Number(value)) && Number(value) > 0;

const getMessage = (error) =>
  error?.response?.data?.message || error?.message || 'alasan tidak diketahui';

const productLabel = (product) =>
  `${product.name}${variantSuffix(product.variantName, product.name)} (${product.sku})`;

/**
 * Form penerimaan stok (stok masuk) untuk SATU toko.
 * - Input manual: pilih produk + jumlah.
 * - Scan barcode: pemindai barcode (USB/Bluetooth) bekerja seperti keyboard,
 *   hasil scan diakhiri Enter lalu produk dicari berdasarkan barcode/SKU.
 * Keduanya memakai satu daftar item dan satu jalur simpan yang sama.
 */
const ReceiveStockModal = ({
  isOpen,
  onClose,
  storeId,
  storeName,
  products,
  warehouses,
  onReceived,
}) => {
  const [mode, setMode] = useState('manual');
  const [items, setItems] = useState([]); // [{ variantId, qty }]
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [manualQty, setManualQty] = useState('1');
  const [scanInput, setScanInput] = useState('');
  const [feedback, setFeedback] = useState(null); // { type, message }
  const [referenceNo, setReferenceNo] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [warehouseId, setWarehouseId] = useState('');

  const scanRef = useRef(null);

  const activeProducts = useMemo(
    () => products.filter((product) => product.isActive),
    [products]
  );

  const productById = useMemo(() => {
    const map = new Map();
    activeProducts.forEach((product) => map.set(String(product.variantId), product));
    return map;
  }, [activeProducts]);

  // Stok produk pada gudang yang dipilih (atau total toko bila tidak ada data gudang).
  const stockFor = (product) => {
    if (!warehouseId || !product.perWarehouse?.length) return product.stock;

    const row = product.perWarehouse.find(
      (item) => String(item.warehouseId) === String(warehouseId)
    );

    return row ? row.qty : 0;
  };

  // Reset form setiap kali modal dibuka.
  useEffect(() => {
    if (!isOpen) return;
    setMode('manual');
    setItems([]);
    setSelectedVariantId('');
    setManualQty('1');
    setScanInput('');
    setFeedback(null);
    setReferenceNo('');
    setNote('');
    setErrors([]);
    setSaving(false);

    const defaultWarehouse =
      warehouses.find((item) => Number(item.is_default) === 1) || warehouses[0];
    setWarehouseId(defaultWarehouse ? String(defaultWarehouse.warehouse_id) : '');
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fokus ke kolom scan agar hasil pemindaian langsung masuk.
  useEffect(() => {
    if (isOpen && mode === 'scan') {
      const timer = setTimeout(() => scanRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isOpen, mode]);

  const addItem = (variantId, qty) => {
    setItems((current) => {
      const exists = current.find((item) => String(item.variantId) === String(variantId));

      if (exists) {
        return current.map((item) =>
          String(item.variantId) === String(variantId)
            ? { ...item, qty: Number(item.qty) + Number(qty) }
            : item
        );
      }

      return [...current, { variantId, qty: Number(qty) }];
    });
  };

  const handleManualAdd = () => {
    if (!selectedVariantId) {
      setFeedback({ type: 'error', message: 'Pilih produk terlebih dahulu.' });
      return;
    }

    if (!isPositiveInt(manualQty)) {
      setFeedback({ type: 'error', message: 'Jumlah harus bilangan bulat lebih dari 0.' });
      return;
    }

    addItem(selectedVariantId, Number(manualQty));
    setFeedback(null);
    setSelectedVariantId('');
    setManualQty('1');
  };

  const handleScan = () => {
    const code = scanInput.trim();
    if (!code) return;

    const lower = code.toLowerCase();

    const found =
      activeProducts.find((product) => product.barcode && product.barcode === code) ||
      activeProducts.find((product) => String(product.sku).toLowerCase() === lower);

    if (!found) {
      setFeedback({
        type: 'error',
        message: `Barcode atau SKU "${code}" tidak ditemukan di toko ini.`,
      });
    } else {
      addItem(found.variantId, 1);
      const nextQty =
        Number(items.find((i) => String(i.variantId) === String(found.variantId))?.qty ?? 0) + 1;
      setFeedback({
        type: 'success',
        message: `${productLabel(found)} ditambahkan (jumlah: ${nextQty}).`,
      });
    }

    setScanInput('');
    scanRef.current?.focus();
  };

  const updateQty = (variantId, value) => {
    setItems((current) =>
      current.map((item) =>
        String(item.variantId) === String(variantId) ? { ...item, qty: value } : item
      )
    );
  };

  const removeItem = (variantId) => {
    setItems((current) => current.filter((item) => String(item.variantId) !== String(variantId)));
  };

  const totalUnits = items.reduce(
    (sum, item) => sum + (isPositiveInt(item.qty) ? Number(item.qty) : 0),
    0
  );

  const handleSubmit = async () => {
    setErrors([]);

    if (items.length === 0) {
      setFeedback({ type: 'error', message: 'Tambahkan minimal satu produk.' });
      return;
    }

    const invalid = items.find((item) => !isPositiveInt(item.qty));
    if (invalid) {
      setFeedback({
        type: 'error',
        message: 'Jumlah setiap produk harus bilangan bulat lebih dari 0.',
      });
      return;
    }

    setFeedback(null);
    setSaving(true);

    const noteText = [
      mode === 'scan' ? 'Penerimaan stok (scan barcode)' : 'Penerimaan stok (manual)',
      referenceNo.trim() && `Nota/PO: ${referenceNo.trim()}`,
      note.trim(),
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 255);

    const failed = [];
    let successCount = 0;
    let successUnits = 0;

    // Berurutan agar setiap pergerakan tercatat rapi.
    for (const item of items) {
      const product = productById.get(String(item.variantId));

      try {
        await createInventoryMovement({
          store_id: storeId,
          warehouse_id: warehouseId ? Number(warehouseId) : undefined,
          variant_id: item.variantId,
          movement_type: 'IN',
          qty: Number(item.qty),
          reference_type: 'PURCHASE',
          note: noteText,
        });
        successCount += 1;
        successUnits += Number(item.qty);
      } catch (error) {
        failed.push({
          item,
          message: `${product ? productLabel(product) : `Varian ${item.variantId}`}: ${getMessage(error)}`,
        });
      }
    }

    setSaving(false);

    // Yang berhasil dihapus dari daftar; sisakan yang gagal agar bisa dicoba lagi.
    setItems(failed.map((entry) => entry.item));

    if (successCount > 0) {
      onReceived?.({
        type: failed.length ? 'warning' : 'success',
        message: failed.length
          ? `${successCount} produk berhasil diterima (${successUnits} unit), ${failed.length} produk gagal.`
          : `Stok masuk berhasil dicatat: ${successCount} produk, ${successUnits} unit.`,
      });
    }

    if (failed.length === 0) {
      onClose();
      return;
    }

    setErrors(failed.map((entry) => entry.message));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      size="lg"
      title="Terima Stok"
      description={`Catat barang masuk ke toko ${storeName || 'ini'}.`}
    >
      <div className="space-y-5">
        {warehouses.length > 0 && (
          <div>
            <label
              htmlFor="receive-warehouse"
              className="mb-1.5 block text-sm font-medium text-zinc-900"
            >
              Gudang Tujuan
            </label>

            <select
              id="receive-warehouse"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              disabled={saving}
              className={INPUT_CLASS}
            >
              {warehouses.map((item) => (
                <option key={item.warehouse_id} value={item.warehouse_id}>
                  {item.warehouse_name}
                  {Number(item.is_default) === 1 ? ' (Utama)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {MODES.map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={saving}
              onClick={() => {
                setMode(item.key);
                setFeedback(null);
              }}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                mode === item.key
                  ? 'bg-white text-orange-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </div>

        {mode === 'manual' ? (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_110px_auto] sm:items-end">
            <div>
              <label htmlFor="receive-product" className="mb-1.5 block text-sm font-medium text-zinc-900">
                Produk
              </label>
              <select
                id="receive-product"
                value={selectedVariantId}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                disabled={saving}
                className={INPUT_CLASS}
              >
                <option value="">
                  {activeProducts.length ? 'Pilih produk' : 'Belum ada produk aktif'}
                </option>
                {activeProducts.map((product) => (
                  <option key={product.variantId} value={product.variantId}>
                    {productLabel(product)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="receive-qty" className="mb-1.5 block text-sm font-medium text-zinc-900">
                Jumlah
              </label>
              <input
                id="receive-qty"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={manualQty}
                onChange={(e) => setManualQty(e.target.value)}
                disabled={saving}
                className={INPUT_CLASS}
              />
            </div>

            <Button variant="outline" onClick={handleManualAdd} disabled={saving}>
              + Tambah
            </Button>
          </div>
        ) : (
          <div>
            <label htmlFor="receive-scan" className="mb-1.5 block text-sm font-medium text-zinc-900">
              Scan barcode atau ketik SKU, lalu tekan Enter
            </label>

            <div className="flex gap-2">
              <input
                id="receive-scan"
                ref={scanRef}
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleScan();
                  }
                }}
                disabled={saving}
                autoComplete="off"
                placeholder="Arahkan pemindai barcode ke sini..."
                className={INPUT_CLASS}
              />

              <Button variant="outline" onClick={handleScan} disabled={saving}>
                Cari
              </Button>
            </div>

            <p className="mt-1.5 text-xs text-slate-500">
              Pemindai barcode USB/Bluetooth bekerja seperti keyboard. Setiap scan
              menambah 1 unit; scan produk yang sama lagi untuk menambah jumlah.
            </p>
          </div>
        )}

        {feedback && (
          <p
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`rounded-lg px-3 py-2 text-sm ${
              feedback.type === 'error'
                ? 'bg-red-50 text-red-700'
                : 'bg-green-50 text-green-700'
            }`}
          >
            {feedback.message}
          </p>
        )}

        <div className="overflow-hidden rounded-xl border border-slate-100">
          <table className="w-full text-left text-sm">
            <thead className="bg-orange-50/50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2">Produk</th>
                <th className="px-3 py-2">Stok Saat Ini</th>
                <th className="w-28 px-3 py-2">Jumlah Masuk</th>
                <th className="w-10 px-3 py-2" />
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                    Belum ada produk dalam daftar penerimaan.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const product = productById.get(String(item.variantId));
                  return (
                    <tr key={item.variantId}>
                      <td className="px-3 py-2 font-medium text-slate-700">
                        {product ? productLabel(product) : `Varian ${item.variantId}`}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                        {product ? `${stockFor(product)} ${product.unit}` : '-'}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          aria-label="Jumlah masuk"
                          value={item.qty}
                          onChange={(e) => updateQty(item.variantId, e.target.value)}
                          disabled={saving}
                          className="w-full rounded-md border border-zinc-300 px-2 py-1 text-sm outline-none focus:border-orange-400"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          aria-label="Hapus dari daftar"
                          onClick={() => removeItem(item.variantId)}
                          disabled={saving}
                          className="text-slate-400 hover:text-red-600 disabled:opacity-40"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="receive-ref" className="mb-1.5 block text-sm font-medium text-zinc-900">
              Nomor Nota / PO Supplier (opsional)
            </label>
            <input
              id="receive-ref"
              type="text"
              maxLength={50}
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              disabled={saving}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="receive-note" className="mb-1.5 block text-sm font-medium text-zinc-900">
              Catatan (opsional)
            </label>
            <input
              id="receive-note"
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={saving}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {errors.length > 0 && (
          <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            <p className="font-semibold">Sebagian produk gagal dicatat (masih ada di daftar):</p>
            <ul className="mt-1 list-disc pl-5">
              {errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-sm text-slate-500">
            {items.length} produk · <span className="font-semibold text-slate-700">{totalUnits}</span> unit
          </p>

          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Batal
            </Button>

            <Button onClick={handleSubmit} loading={saving} disabled={items.length === 0}>
              Simpan Penerimaan
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

ReceiveStockModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  storeId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  storeName: PropTypes.string,
  products: PropTypes.arrayOf(PropTypes.object).isRequired,
  warehouses: PropTypes.arrayOf(PropTypes.object),
  onReceived: PropTypes.func,
};

ReceiveStockModal.defaultProps = {
  storeName: '',
  warehouses: [],
  onReceived: undefined,
};

export default ReceiveStockModal;