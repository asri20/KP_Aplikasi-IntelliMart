import React, { useState, useEffect } from 'react';
import {
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} from '../api/supplierApi';

// ==========================================
// DEFINISI TIPE (JSDoc)
// ==========================================

/**
 * @typedef {Object} Supplier
 * @property {number} id
 * @property {string} supplier_name
 * @property {string | null} [contact_person]
 * @property {string | null} [phone]
 * @property {string | null} [address]
 */

/**
 * @typedef {Object} SupplierForm
 * @property {string} supplier_name
 * @property {string} contact_person
 * @property {string} phone
 * @property {string} address
 */

/**
 * @typedef {Object} UiMessage
 * @property {string} type
 * @property {string} text
 */

const EMPTY_FORM = {
  supplier_name: '',
  contact_person: '',
  phone: '',
  address: '',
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

export default function SupplierPage() {
  const [suppliers, setSuppliers] = useState(
    /** @type {Supplier[]} */ ([])
  );
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState(
    /** @type {UiMessage} */ ({ type: '', text: '' })
  );

  // Modal tambah / ubah
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(
    /** @type {Supplier | null} */ (null)
  );
  const [form, setForm] = useState(
    /** @type {SupplierForm} */ ({ ...EMPTY_FORM })
  );
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal konfirmasi hapus
  const [deleting, setDeleting] = useState(
    /** @type {Supplier | null} */ (null)
  );
  const [deleteBusy, setDeleteBusy] = useState(false);

  // ==========================================
  // LOAD DATA
  // ==========================================
  const loadSuppliers = async () => {
    try {
      /** @type {Supplier[]} */
      const list = await getSuppliers();

      setSuppliers(list);
    } catch (err) {
      console.error('Gagal mengambil supplier:', err);

      setMessage({
        type: 'error',
        text: `Gagal mengambil data supplier: ${getApiErrorText(err)}`,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSuppliers();
  }, []);

  // ==========================================
  // MODAL TAMBAH / UBAH
  // ==========================================
  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setFormError('');
    setModalOpen(true);
  };

  /** @param {Supplier} supplier */
  const openEdit = (supplier) => {
    setEditing(supplier);
    setForm({
      supplier_name: supplier.supplier_name || '',
      contact_person: supplier.contact_person || '',
      phone: supplier.phone || '',
      address: supplier.address || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  /** @param {keyof SupplierForm} field */
  const bindField = (field) =>
    /** @param {React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>} e */
    (e) => {
      const value = e.target.value;

      setForm((prev) => ({
        ...prev,
        [field]: value,
      }));
    };

  /** @param {React.FormEvent<HTMLFormElement>} e */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!form.supplier_name.trim()) {
      setFormError('Nama supplier wajib diisi.');
      return;
    }

    const payload = {
      supplier_name: form.supplier_name.trim(),
      contact_person: form.contact_person.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
    };

    setSaving(true);

    try {
      if (editing) {
        await updateSupplier(editing.id, payload);
      } else {
        await createSupplier(payload);
      }

      setModalOpen(false);

      setMessage({
        type: 'success',
        text: editing
          ? 'Supplier berhasil diperbarui!'
          : 'Supplier baru berhasil ditambahkan!',
      });

      await loadSuppliers();
    } catch (err) {
      console.error('Gagal menyimpan supplier:', err);
      setFormError(`Gagal menyimpan supplier: ${getApiErrorText(err)}`);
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
      await deleteSupplier(deleting.id);

      setMessage({
        type: 'success',
        text: `Supplier "${deleting.supplier_name}" berhasil dihapus.`,
      });

      setDeleting(null);
      await loadSuppliers();
    } catch (err) {
      console.error('Gagal menghapus supplier:', err);

      setMessage({
        type: 'error',
        text: `Gagal menghapus supplier: ${getApiErrorText(err)}`,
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

  const filteredSuppliers = suppliers.filter((s) => {
    if (!keyword) return true;

    return (
      String(s.supplier_name || '').toLowerCase().includes(keyword) ||
      String(s.contact_person || '').toLowerCase().includes(keyword) ||
      String(s.phone || '').toLowerCase().includes(keyword)
    );
  });

  // ==========================================
  // RENDER
  // ==========================================
  if (loading) {
    return (
      <div className="p-8 text-center text-zinc-500 animate-pulse">
        Mengambil data supplier...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            Manajemen Supplier
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Tambah, ubah, dan hapus data supplier barang.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-lg shadow transition"
        >
          + Tambah Supplier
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
            Daftar Supplier ({filteredSuppliers.length})
          </h2>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, kontak, atau telepon..."
            className="w-full sm:w-72 p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm dark:text-zinc-100"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-100 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300 text-xs uppercase tracking-wider">
              <tr>
                <th className="p-3">Nama Supplier</th>
                <th className="p-3">Contact Person</th>
                <th className="p-3">Telepon</th>
                <th className="p-3">Alamat</th>
                <th className="p-3 text-right">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-700">
              {filteredSuppliers.length > 0 ? (
                filteredSuppliers.map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-zinc-50 dark:hover:bg-zinc-700/40"
                  >
                    <td className="p-3 font-medium text-zinc-900 dark:text-zinc-100">
                      {s.supplier_name}
                    </td>
                    <td className="p-3">{s.contact_person || '-'}</td>
                    <td className="p-3">{s.phone || '-'}</td>
                    <td className="p-3">{s.address || '-'}</td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="px-3 py-1 bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded hover:bg-zinc-300 transition mr-2"
                      >
                        Ubah
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleting(s)}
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
                    colSpan={5}
                    className="p-6 text-center text-zinc-500"
                  >
                    {keyword
                      ? 'Tidak ada supplier yang cocok dengan pencarian.'
                      : 'Belum ada data supplier.'}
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
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center border-b pb-3 border-zinc-200 dark:border-zinc-700">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {editing ? 'Ubah Supplier' : 'Tambah Supplier Baru'}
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
              <div>
                <label className={LABEL_CLASS}>Nama Supplier *</label>
                <input
                  type="text"
                  value={form.supplier_name}
                  onChange={bindField('supplier_name')}
                  className={INPUT_CLASS}
                  maxLength={150}
                  required
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Contact Person</label>
                <input
                  type="text"
                  value={form.contact_person}
                  onChange={bindField('contact_person')}
                  className={INPUT_CLASS}
                  maxLength={100}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>No. Telepon</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={bindField('phone')}
                  className={INPUT_CLASS}
                  maxLength={30}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Alamat</label>
                <textarea
                  value={form.address}
                  onChange={bindField('address')}
                  rows={3}
                  className={INPUT_CLASS}
                />
              </div>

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
                      : 'Simpan Supplier'}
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
              Hapus Supplier?
            </h3>

            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Supplier <strong>{deleting.supplier_name}</strong> akan
              dihapus dari daftar. Riwayat Purchase Order yang sudah
              ada tidak terpengaruh.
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