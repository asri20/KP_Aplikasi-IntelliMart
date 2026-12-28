import React, { useEffect, useState } from 'react';
import {
  fetchSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getErrorMessage,
} from '../api/masterApi';
import type { Supplier, SupplierInput } from '../api/masterApi';

interface Message {
  type: '' | 'success' | 'error';
  text: string;
}

const emptyForm: SupplierInput = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
};

const inputClass =
  'w-full p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 dark:text-zinc-100';

const labelClass =
  'block text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-1';

export default function SupplierPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pageLoading, setPageLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [message, setMessage] = useState<Message>({ type: '', text: '' });

  const [form, setForm] = useState<SupplierInput>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState<string>('');

  // ---------- Load data ----------
  const loadSuppliers = async () => {
    try {
      const data = await fetchSuppliers();
      setSuppliers(Array.isArray(data) ? data : []);
    } catch (err) {
      setMessage({ type: 'error', text: `Gagal memuat supplier: ${getErrorMessage(err)}` });
    } finally {
      setPageLoading(false);
    }
  };

  useEffect(() => {
    loadSuppliers();
  }, []);

  // ---------- Form ----------
  const handleChange = (field: keyof SupplierInput, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const handleEdit = (s: Supplier) => {
    setEditingId(s.supplier_id);
    setForm({
      name: s.name ?? '',
      contact_person: s.contact_person ?? '',
      phone: s.phone ?? '',
      email: s.email ?? '',
      address: s.address ?? '',
    });
    setMessage({ type: '', text: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    if (!form.name.trim()) {
      setMessage({ type: 'error', text: 'Nama supplier wajib diisi.' });
      return;
    }

    const payload: SupplierInput = {
      name: form.name.trim(),
      contact_person: form.contact_person.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
    };

    setSaving(true);

    try {
      if (editingId !== null) {
        await updateSupplier(editingId, payload);
        setMessage({ type: 'success', text: 'Supplier berhasil diperbarui!' });
      } else {
        await createSupplier(payload);
        setMessage({ type: 'success', text: 'Supplier baru berhasil ditambahkan!' });
      }

      resetForm();
      await loadSuppliers();
    } catch (err) {
      setMessage({ type: 'error', text: `Gagal menyimpan supplier: ${getErrorMessage(err)}` });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: Supplier) => {
    if (!window.confirm(`Hapus supplier "${s.name}"?`)) return;

    setMessage({ type: '', text: '' });

    try {
      await deleteSupplier(s.supplier_id);

      if (editingId === s.supplier_id) resetForm();

      setMessage({ type: 'success', text: 'Supplier berhasil dihapus.' });
      await loadSuppliers();
    } catch (err) {
      setMessage({ type: 'error', text: `Gagal menghapus supplier: ${getErrorMessage(err)}` });
    }
  };

  // ---------- Filter ----------
  const keyword = search.trim().toLowerCase();

  const filteredSuppliers = suppliers.filter((s) => {
    if (!keyword) return true;

    return [s.name, s.contact_person, s.phone, s.email, s.address]
      .map((v) => String(v ?? '').toLowerCase())
      .some((v) => v.includes(keyword));
  });

  // ---------- Render ----------
  if (pageLoading) {
    return (
      <div className="p-8 text-center text-zinc-500 animate-pulse">
        Mengambil data supplier...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          Master Data Supplier
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Kelola data supplier yang dipakai pada Purchase Order.
        </p>
      </div>

      {/* Alert */}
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form */}
        <div className="bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-sm space-y-5 self-start">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 border-b pb-3 border-zinc-200 dark:border-zinc-700">
            {editingId !== null ? 'Ubah Supplier' : 'Tambah Supplier'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={labelClass}>Nama Supplier *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="mis. PT Supplier Maju Bersama"
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Kontak Person</label>
              <input
                type="text"
                value={form.contact_person}
                onChange={(e) => handleChange('contact_person', e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>No. Telepon</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Alamat</label>
              <textarea
                rows={3}
                value={form.address}
                onChange={(e) => handleChange('address', e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm rounded-lg shadow transition disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : editingId !== null ? 'Simpan Perubahan' : 'Tambah Supplier'}
              </button>

              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3 py-2 bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-sm rounded-lg hover:bg-zinc-300 transition"
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Tabel */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Daftar Supplier ({filteredSuppliers.length})
            </h2>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari supplier..."
              className="w-full sm:w-64 p-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm dark:text-zinc-100"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-100 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300 text-xs uppercase tracking-wider">
                <tr>
                  <th className="p-3">Nama</th>
                  <th className="p-3">Kontak</th>
                  <th className="p-3">Telepon / Email</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-700">
                {filteredSuppliers.length > 0 ? (
                  filteredSuppliers.map((s) => (
                    <tr key={s.supplier_id} className="hover:bg-zinc-50 dark:hover:bg-zinc-700/40">
                      <td className="p-3">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">{s.name}</p>
                        {s.address && (
                          <p className="text-xs text-zinc-500 mt-0.5">{s.address}</p>
                        )}
                      </td>
                      <td className="p-3">{s.contact_person || '-'}</td>
                      <td className="p-3 text-xs">
                        <p>{s.phone || '-'}</p>
                        <p className="text-zinc-500">{s.email || '-'}</p>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEdit(s)}
                          className="px-3 py-1 bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded hover:bg-zinc-300 transition mr-2"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(s)}
                          className="px-3 py-1 bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 text-xs font-semibold rounded hover:bg-red-200 transition"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-zinc-500">
                      {suppliers.length === 0
                        ? 'Belum ada data supplier.'
                        : 'Tidak ada supplier yang cocok dengan pencarian.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}