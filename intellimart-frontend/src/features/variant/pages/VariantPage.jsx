import React, { useState, useEffect } from 'react';
import {
  getVariants,
  getMasterProducts,
  createVariant,
  updateVariant,
  deleteVariant,
} from '../api/variantApi';

const STORE_ID = 1;

// ==========================================
// DEFINISI TIPE (JSDoc)
// ==========================================

/**
 * @typedef {Object} Variant
 * @property {number} id
 * @property {number} product_id
 * @property {string} product_name
 * @property {string} variant_name
 * @property {string} sku
 * @property {string | null} [barcode]
 * @property {number | string} cost_price
 * @property {number | string} selling_price
 * @property {number | string} stock
 * @property {number | string} min_stock
 */

/**
 * @typedef {Object} MasterProduct
 * @property {number} id
 * @property {string} product_name
 */

/**
 * @typedef {Object} VariantForm
 * @property {'existing' | 'new'} mode
 * @property {string} product_id
 * @property {string} product_name
 * @property {string} variant_name
 * @property {string} sku
 * @property {string} barcode
 * @property {string} cost_price
 * @property {string} selling_price
 * @property {string} min_stock
 */

/**
 * @typedef {Object} UiMessage
 * @property {string} type
 * @property {string} text
 */

/** @type {VariantForm} */
const EMPTY_FORM = {
  mode: 'existing',
  product_id: '',
  product_name: '',
  variant_name: '',
  sku: '',
  barcode: '',
  cost_price: '',
  selling_price: '',
  min_stock: '0',
};

const LABEL_CLASS =
  'block text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-1';

const INPUT_CLASS =
  'w-full p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 dark:text-zinc-100';

/**
 * @param {unknown} err
 * @returns {string}
 */
const getApiErrorText = (err) => {
  const e = /** @type {any} */ (err);

  return (
    e?.response?.data?.message ||
    e?.response?.data?.error ||
    e?.message ||
    'Terjadi kesalahan.'
  );
};

/** @param {number | string | null | undefined} value */
const formatRupiah = (value) =>
  Number(value || 0).toLocaleString('id-ID');

export default function VariantPage() {
  const [variants, setVariants] = useState(
    /** @type {Variant[]} */ ([])
  );
  const [products, setProducts] = useState(
    /** @type {MasterProduct[]} */ ([])
  );
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState(
    /** @type {UiMessage} */ ({ type: '', text: '' })
  );

  // Modal tambah / ubah
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(
    /** @type {Variant | null} */ (null)
  );
  const [form, setForm] = useState(
    /** @type {VariantForm} */ ({ ...EMPTY_FORM })
  );
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal konfirmasi hapus
  const [deleting, setDeleting] = useState(
    /** @type {Variant | null} */ (null)
  );
  const [deleteBusy, setDeleteBusy] = useState(false);

  // ==========================================
  // LOAD DATA
  // ==========================================
  const loadAll = async () => {
    try {
      const [variantList, productList] = await Promise.all([
        getVariants(STORE_ID),
        getMasterProducts(STORE_ID),
      ]);

      setVariants(/** @type {Variant[]} */ (variantList));
      setProducts(/** @type {MasterProduct[]} */ (productList));
    } catch (err) {
      console.error('Gagal mengambil data varian:', err);

      setMessage({
        type: 'error',
        text: `Gagal mengambil data varian: ${getApiErrorText(err)}`,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // ==========================================
  // MODAL TAMBAH / UBAH
  // ==========================================
  const openCreate = () => {
    setEditing(null);

    setForm({
      ...EMPTY_FORM,
      mode: products.length > 0 ? 'existing' : 'new',
      product_id: products[0] ? String(products[0].id) : '',
    });

    setFormError('');
    setModalOpen(true);
  };

  /** @param {Variant} variant */
  const openEdit = (variant) => {
    setEditing(variant);

    setForm({
      mode: 'existing',
      product_id: String(variant.product_id),
      product_name: '',
      variant_name: variant.variant_name || '',
      sku: variant.sku || '',
      barcode: variant.barcode || '',
      cost_price: String(variant.cost_price ?? ''),
      selling_price: String(variant.selling_price ?? ''),
      min_stock: String(variant.min_stock ?? '0'),
    });

    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  /** @param {keyof VariantForm} field */
  const bindField = (field) =>
    /** @param {React.ChangeEvent<HTMLInputElement | HTMLSelectElement>} e */
    (e) => {
      const value = e.target.value;

      setForm((prev) => ({
        ...prev,
        [field]: value,
      }));
    };

  /** @param {'existing' | 'new'} mode */
  const handleModeChange = (mode) => {
    setForm((prev) => ({ ...prev, mode }));
  };

  /** @param {React.FormEvent<HTMLFormElement>} e */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!editing) {
      if (form.mode === 'existing' && !form.product_id) {
        setFormError('Pilih produk terlebih dahulu.');
        return;
      }

      if (form.mode === 'new' && !form.product_name.trim()) {
        setFormError('Nama produk baru wajib diisi.');
        return;
      }
    }

    if (!form.variant_name.trim()) {
      setFormError('Nama varian wajib diisi.');
      return;
    }

    if (!form.sku.trim()) {
      setFormError('SKU wajib diisi.');
      return;
    }

    const cost = Number(form.cost_price);
    const sell = Number(form.selling_price);
    const minStock = Number(form.min_stock || 0);

    if (form.cost_price === '' || !Number.isFinite(cost) || cost < 0) {
      setFormError('Harga modal harus berupa angka dan tidak negatif.');
      return;
    }

    if (form.selling_price === '' || !Number.isFinite(sell) || sell < 0) {
      setFormError('Harga jual harus berupa angka dan tidak negatif.');
      return;
    }

    if (!Number.isFinite(minStock) || minStock < 0) {
      setFormError('Stok minimum tidak valid.');
      return;
    }

    const basePayload = {
      store_id: STORE_ID,
      variant_name: form.variant_name.trim(),
      sku: form.sku.trim(),
      barcode: form.barcode.trim(),
      cost_price: cost,
      selling_price: sell,
      min_stock: minStock,
    };

    setSaving(true);

    try {
      if (editing) {
        await updateVariant(editing.id, basePayload);
      } else {
        await createVariant({
          ...basePayload,
          ...(form.mode === 'existing'
            ? { product_id: Number(form.product_id) }
            : { product_name: form.product_name.trim() }),
        });
      }

      setModalOpen(false);

      setMessage({
        type: 'success',
        text: editing
          ? 'Varian berhasil diperbarui!'
          : 'Varian baru berhasil ditambahkan!',
      });

      await loadAll();
    } catch (err) {
      console.error('Gagal menyimpan varian:', err);
      setFormError(`Gagal menyimpan varian: ${getApiErrorText(err)}`);
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // HAPUS
  // ==========================================
  const handleConfirmDelete = async () => {
    if (!deleting) return;

    setDeleteBusy(true);

    try {
      await deleteVariant(deleting.id);

      setMessage({
        type: 'success',
        text: `Varian "${deleting.product_name} - ${deleting.variant_name}" berhasil dihapus.`,
      });

      setDeleting(null);
      await loadAll();
    } catch (err) {
      console.error('Gagal menghapus varian:', err);

      setMessage({
        type: 'error',
        text: `Gagal menghapus varian: ${getApiErrorText(err)}`,
      });

      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  // ==========================================
  // FILTER PENCARIAN
  // ==========================================
  const keyword = search.trim().toLowerCase();

  const filteredVariants = variants.filter((v) => {
    if (!keyword) return true;

    return (
      String(v.product_name || '').toLowerCase().includes(keyword) ||
      String(v.variant_name || '').toLowerCase().includes(keyword) ||
      String(v.sku || '').toLowerCase().includes(keyword) ||
      String(v.barcode || '').toLowerCase().includes(keyword)
    );
  });

  // ==========================================
  // RENDER
  // ==========================================
  if (loading) {
    return (
      <div className="p-8 text-center text-zinc-500 animate-pulse">
        Mengambil data varian produk...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            Manajemen Varian Produk
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Tambah, ubah, dan hapus varian produk beserta harga dan
            stok minimumnya.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-lg shadow transition"
        >
          + Tambah Varian
        </button>
      </div>

      {/* ALERT */}
      {message.text && (
        <div
          className={`p-4 rounded-lg border text-sm font-medium ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-300'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* TABEL */}
      <div className="bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Daftar Varian ({filteredVariants.length})
          </h2>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari produk, varian, SKU, atau barcode..."
            className="w-full sm:w-80 p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm dark:text-zinc-100"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-100 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300 text-xs uppercase tracking-wider">
              <tr>
                <th className="p-3">Produk</th>
                <th className="p-3">Varian</th>
                <th className="p-3">SKU</th>
                <th className="p-3">Barcode</th>
                <th className="p-3 text-right">Harga Modal</th>
                <th className="p-3 text-right">Harga Jual</th>
                <th className="p-3 text-right">Stok</th>
                <th className="p-3 text-right">Min. Stok</th>
                <th className="p-3 text-right">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-700">
              {filteredVariants.length > 0 ? (
                filteredVariants.map((v) => (
                  <tr
                    key={v.id}
                    className="hover:bg-zinc-50 dark:hover:bg-zinc-700/40"
                  >
                    <td className="p-3 font-medium text-zinc-900 dark:text-zinc-100">
                      {v.product_name}
                    </td>
                    <td className="p-3">{v.variant_name}</td>
                    <td className="p-3 font-mono text-xs">{v.sku}</td>
                    <td className="p-3 font-mono text-xs">
                      {v.barcode || '-'}
                    </td>
                    <td className="p-3 text-right">
                      Rp {formatRupiah(v.cost_price)}
                    </td>
                    <td className="p-3 text-right">
                      Rp {formatRupiah(v.selling_price)}
                    </td>
                    <td className="p-3 text-right">{Number(v.stock || 0)}</td>
                    <td className="p-3 text-right">
                      {Number(v.min_stock || 0)}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(v)}
                        className="px-3 py-1 bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded hover:bg-zinc-300 transition mr-2"
                      >
                        Ubah
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleting(v)}
                        className="px-3 py-1 bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 text-xs font-semibold rounded hover:bg-red-200 transition"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={9}
                    className="p-6 text-center text-zinc-500"
                  >
                    {keyword
                      ? 'Tidak ada varian yang cocok dengan pencarian.'
                      : 'Belum ada data varian produk.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL TAMBAH / UBAH */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center border-b pb-3 border-zinc-200 dark:border-zinc-700">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {editing ? 'Ubah Varian Produk' : 'Tambah Varian Produk Baru'}
              </h3>

              <button
                type="button"
                onClick={closeModal}
                className="text-zinc-400 hover:text-zinc-600 text-sm font-bold"
                title="Tutup"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg border text-sm bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {editing ? (
                <div>
                  <label className={LABEL_CLASS}>Produk</label>
                  <p className="p-2.5 bg-zinc-100 dark:bg-zinc-900 rounded-lg text-sm text-zinc-700 dark:text-zinc-300">
                    {editing.product_name}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleModeChange('existing')}
                      disabled={products.length === 0}
                      className={`px-3 py-1.5 rounded-full font-medium transition disabled:opacity-40 ${
                        form.mode === 'existing'
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      Produk yang sudah ada
                    </button>

                    <button
                      type="button"
                      onClick={() => handleModeChange('new')}
                      className={`px-3 py-1.5 rounded-full font-medium transition ${
                        form.mode === 'new'
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      Produk baru
                    </button>
                  </div>

                  {form.mode === 'existing' ? (
                    <div>
                      <label className={LABEL_CLASS}>Produk *</label>
                      <select
                        value={form.product_id}
                        onChange={bindField('product_id')}
                        className={INPUT_CLASS}
                        required
                      >
                        <option value="">-- Pilih Produk --</option>

                        {products.map((p) => (
                          <option key={p.id} value={String(p.id)}>
                            {p.product_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className={LABEL_CLASS}>
                        Nama Produk Baru *
                      </label>
                      <input
                        type="text"
                        value={form.product_name}
                        onChange={bindField('product_name')}
                        className={INPUT_CLASS}
                        maxLength={150}
                        required
                      />
                    </div>
                  )}
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={LABEL_CLASS}>Nama Varian *</label>
                  <input
                    type="text"
                    value={form.variant_name}
                    onChange={bindField('variant_name')}
                    placeholder="mis. 500 ml / Merah"
                    className={INPUT_CLASS}
                    maxLength={100}
                    required
                  />
                </div>

                <div>
                  <label className={LABEL_CLASS}>SKU *</label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={bindField('sku')}
                    className={INPUT_CLASS}
                    maxLength={50}
                    required
                  />
                </div>
              </div>

              <div>
                <label className={LABEL_CLASS}>Barcode (opsional)</label>
                <input
                  type="text"
                  value={form.barcode}
                  onChange={bindField('barcode')}
                  className={INPUT_CLASS}
                  maxLength={50}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={LABEL_CLASS}>Harga Modal (Rp) *</label>
                  <input
                    type="number"
                    min="0"
                    value={form.cost_price}
                    onChange={bindField('cost_price')}
                    className={INPUT_CLASS}
                    required
                  />
                </div>

                <div>
                  <label className={LABEL_CLASS}>Harga Jual (Rp) *</label>
                  <input
                    type="number"
                    min="0"
                    value={form.selling_price}
                    onChange={bindField('selling_price')}
                    className={INPUT_CLASS}
                    required
                  />
                </div>

                <div>
                  <label className={LABEL_CLASS}>Stok Minimum</label>
                  <input
                    type="number"
                    min="0"
                    value={form.min_stock}
                    onChange={bindField('min_stock')}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {!editing && (
                <p className="text-[11px] text-zinc-400">
                  Stok awal varian baru adalah 0 dan akan bertambah
                  setelah penerimaan barang dari Purchase Order.
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm rounded-lg shadow transition disabled:opacity-50"
                >
                  {saving
                    ? 'Menyimpan...'
                    : editing
                      ? 'Simpan Perubahan'
                      : 'Simpan Varian'}
                </button>

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="px-4 py-2.5 bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-sm rounded-lg hover:bg-zinc-300 transition disabled:opacity-50"
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS */}
      {deleting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !deleteBusy && setDeleting(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Hapus Varian?
            </h3>

            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Varian{' '}
              <strong>
                {deleting.product_name} - {deleting.variant_name}
              </strong>{' '}
              akan dihapus dari daftar. Riwayat PO dan transaksi yang
              sudah ada tidak terpengaruh.
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleteBusy}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold text-sm rounded-lg shadow transition disabled:opacity-50"
              >
                {deleteBusy ? 'Menghapus...' : 'Ya, Hapus'}
              </button>

              <button
                type="button"
                onClick={() => setDeleting(null)}
                disabled={deleteBusy}
                className="px-4 py-2.5 bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-sm rounded-lg hover:bg-zinc-300 transition disabled:opacity-50"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}