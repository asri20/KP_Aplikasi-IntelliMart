import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';

import { Badge, Button } from '@shared/components/atoms';
import { FormField, Modal } from '@shared/components/molecules';
import { formatCurrency, formatNumber } from '@shared/lib/utils/format';

import {
  useCreateVariant,
  useProductVariants,
  useSetVariantActive,
  useUpdateVariant,
} from '../../hooks';
import { getErrorMessage } from '../../services/productService';

const EMPTY_FORM = Object.freeze({
  name: '',
  sku: '',
  barcode: '',
  costPrice: '',
  sellPrice: '',
  weight: '',
  minStock: '',
});

const toStr = (value) => (value === null || value === undefined ? '' : String(value));

const fromVariant = (variant) => ({
  name: variant.name,
  sku: variant.sku,
  barcode: variant.barcode ?? '',
  costPrice: toStr(variant.costPrice),
  sellPrice: toStr(variant.sellPrice),
  weight: toStr(variant.weight),
  minStock: toStr(variant.minStock),
});

const isNegative = (value) => value !== '' && (Number.isNaN(Number(value)) || Number(value) < 0);

function validate(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = 'Nama varian wajib diisi.';
  else if (form.name.trim().length > 100) errors.name = 'Maksimal 100 karakter.';
  if (!form.sku.trim()) errors.sku = 'SKU wajib diisi.';
  else if (form.sku.trim().length > 50) errors.sku = 'Maksimal 50 karakter.';
  if (form.barcode.trim().length > 50) errors.barcode = 'Maksimal 50 karakter.';
  if (isNegative(form.costPrice)) errors.costPrice = 'Harus angka >= 0.';
  if (isNegative(form.sellPrice)) errors.sellPrice = 'Harus angka >= 0.';
  if (isNegative(form.weight)) errors.weight = 'Harus angka >= 0.';
  if (isNegative(form.minStock) || (form.minStock !== '' && !Number.isInteger(Number(form.minStock)))) {
    errors.minStock = 'Harus bilangan bulat >= 0.';
  }
  return errors;
}

/**
 * Kelola varian SATU produk pada SATU toko.
 * - Header selalu menampilkan produk, toko, dan satuan dasar yang sedang dikelola.
 * - Varian = versi produk (ukuran/warna/kemasan). Satuan jual (pcs/dus) bukan varian.
 * - Stok hanya dibaca di sini; perubahan stok lewat Terima Stok / pergerakan stok.
 */
const VariantManagerModal = ({ isOpen, onClose, product, storeId, storeName }) => {
  const effectiveStoreId = storeId ?? product?.storeId;
  const variantsQuery = useProductVariants(effectiveStoreId, product?.id, isOpen && Boolean(product));
  const createMutation = useCreateVariant();
  const updateMutation = useUpdateVariant();
  const statusMutation = useSetVariantActive();

  const [editing, setEditing] = useState(null); // null = tidak ada form, 'new' = tambah, objek = edit
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null); // { type: 'success' | 'error', text }

  useEffect(() => {
    if (!isOpen) {
      setEditing(null);
      setForm(EMPTY_FORM);
      setErrors({});
      setMessage(null);
    }
  }, [isOpen]);

  if (!product) return null;

  const variants = variantsQuery.data ?? [];
  const activeCount = variants.filter((v) => v.isActive).length;
  const isSaving = createMutation.isPending || updateMutation.isPending;
  const baseUnit = variants[0]?.baseUnit ?? product.unit;

  const openCreate = () => {
    setMessage(null);
    setErrors({});
    setForm(EMPTY_FORM);
    setEditing('new');
  };

  const openEdit = (variant) => {
    setMessage(null);
    setErrors({});
    setForm(fromVariant(variant));
    setEditing(variant);
  };

  const closeForm = () => {
    setEditing(null);
    setErrors({});
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      if (editing === 'new') {
        await createMutation.mutateAsync({ productId: product.id, form });
        setMessage({ type: 'success', text: `Varian "${form.name.trim()}" berhasil ditambahkan.` });
      } else {
        await updateMutation.mutateAsync({ variantId: editing.id, form });
        setMessage({ type: 'success', text: `Varian "${form.name.trim()}" berhasil diperbarui.` });
      }
      closeForm();
    } catch (error) {
      setMessage({ type: 'error', text: getErrorMessage(error, 'Gagal menyimpan varian.') });
    }
  };

  const handleToggle = async (variant) => {
    const nextActive = !variant.isActive;
    if (!nextActive) {
      const note = variant.hasHistory
        ? 'Varian ini sudah punya riwayat stok. Riwayat dan stok tetap tersimpan, tetapi varian tidak bisa dijual atau menerima stok masuk.'
        : 'Varian tidak akan bisa dijual atau menerima stok masuk.';
      if (!window.confirm(`Nonaktifkan varian "${variant.name}"?\n\n${note}`)) return;
    }

    setMessage(null);
    try {
      await statusMutation.mutateAsync({ variantId: variant.id, isActive: nextActive });
      setMessage({
        type: 'success',
        text: `Varian "${variant.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`,
      });
    } catch (error) {
      setMessage({ type: 'error', text: getErrorMessage(error, 'Gagal mengubah status varian.') });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Kelola Varian"
      description={`${product.name} · Toko ${storeName ?? product.storeName ?? '-'}`}
    >
      <div className="space-y-4 text-sm">
        <div className="rounded-xl bg-orange-50/60 px-4 py-3 text-xs text-slate-600">
          <p>
            <span className="font-semibold text-slate-800">Varian</span> = versi berbeda dari produk
            (mis. 1 Liter / 2 Liter, atau Hitam-M / Putih-L). Satuan jual seperti dus atau karton
            bukan varian; semua stok dihitung dalam satuan dasar
            {baseUnit ? <> (<span className="font-semibold">{baseUnit}</span>)</> : ''}.
          </p>
        </div>

        {message && (
          <p
            role="status"
            className={`rounded-lg px-3 py-2 text-xs ${
              message.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {message.text}
          </p>
        )}

        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">
            Daftar Varian ({variants.length}) · {activeCount} aktif
          </h3>
          {editing === null && product.isActive && (
            <Button size="sm" onClick={openCreate}>
              + Tambah Varian
            </Button>
          )}
        </div>

        {variantsQuery.isLoading && <p className="text-slate-400">Memuat varian...</p>}
        {variantsQuery.isError && (
          <p className="text-red-600">{getErrorMessage(variantsQuery.error, 'Gagal memuat varian.')}</p>
        )}

        {!variantsQuery.isLoading && variants.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full text-left text-xs">
              <thead className="bg-orange-50/50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Varian</th>
                  <th className="px-3 py-2">SKU / Barcode</th>
                  <th className="px-3 py-2">Harga Beli</th>
                  <th className="px-3 py-2">Harga Jual</th>
                  <th className="px-3 py-2">Stok</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {variants.map((variant) => (
                  <tr key={variant.id} className={variant.isActive ? '' : 'bg-slate-50/70 text-slate-400'}>
                    <td className="whitespace-nowrap px-3 py-2 font-medium">{variant.name}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {variant.sku}
                      {variant.barcode && <span className="block text-slate-400">{variant.barcode}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">{formatCurrency(variant.costPrice)}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-semibold">{formatCurrency(variant.sellPrice)}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {formatNumber(variant.stock)}
                      {variant.minStock > 0 && variant.stock <= variant.minStock && (
                        <span className="ml-1 text-red-500" title="Di bawah stok minimum">!</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={variant.isActive ? 'success' : 'default'}>
                        {variant.isActive ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEdit(variant)}
                          disabled={isSaving || statusMutation.isPending}
                          className="cursor-pointer font-semibold text-orange-600 hover:underline disabled:opacity-40"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(variant)}
                          disabled={isSaving || statusMutation.isPending || !product.isActive}
                          className="cursor-pointer font-semibold text-slate-600 hover:underline disabled:opacity-40"
                        >
                          {variant.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {editing !== null && (
          <form onSubmit={handleSubmit} noValidate className="space-y-3 rounded-xl border border-orange-100 p-4">
            <h4 className="text-sm font-bold text-slate-800">
              {editing === 'new' ? 'Tambah Varian Baru' : `Edit Varian: ${editing.name}`}
            </h4>

            <fieldset disabled={isSaving} className="space-y-3">
              <FormField
                label="Nama Varian"
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="mis. 2 Liter / Hitam M"
                error={errors.name}
                required
                fullWidth
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  label="SKU"
                  name="sku"
                  value={form.sku}
                  onChange={handleChange}
                  placeholder="MYK-TRP-2L"
                  helperText="Unik di dalam toko ini."
                  error={errors.sku}
                  required
                  fullWidth
                />
                <FormField
                  label="Barcode (opsional)"
                  name="barcode"
                  value={form.barcode}
                  onChange={handleChange}
                  helperText="Unik di dalam toko ini."
                  error={errors.barcode}
                  fullWidth
                />
                <FormField
                  label="Harga Beli (per satuan dasar)"
                  name="costPrice"
                  type="number"
                  min="0"
                  value={form.costPrice}
                  onChange={handleChange}
                  error={errors.costPrice}
                  fullWidth
                />
                <FormField
                  label="Harga Jual Ecer (per satuan dasar)"
                  name="sellPrice"
                  type="number"
                  min="0"
                  value={form.sellPrice}
                  onChange={handleChange}
                  error={errors.sellPrice}
                  fullWidth
                />
                <FormField
                  label="Berat (opsional)"
                  name="weight"
                  type="number"
                  min="0"
                  value={form.weight}
                  onChange={handleChange}
                  error={errors.weight}
                  fullWidth
                />
                <FormField
                  label="Stok Minimum"
                  name="minStock"
                  type="number"
                  min="0"
                  value={form.minStock}
                  onChange={handleChange}
                  helperText="0 = tanpa notifikasi."
                  error={errors.minStock}
                  fullWidth
                />
              </div>

              {editing === 'new' && (
                <p className="text-xs text-slate-500">
                  Stok varian baru dimulai dari 0. Isi stok lewat menu Terima Stok di Inventaris.
                </p>
              )}
            </fieldset>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={closeForm} disabled={isSaving}>
                Batal
              </Button>
              <Button type="submit" loading={isSaving}>
                {editing === 'new' ? 'Simpan Varian' : 'Simpan Perubahan'}
              </Button>
            </div>
          </form>
        )}

        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Modal>
  );
};

VariantManagerModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  product: PropTypes.object,
  storeId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  storeName: PropTypes.string,
};

VariantManagerModal.defaultProps = { product: null, storeId: undefined, storeName: undefined };

export default VariantManagerModal;
