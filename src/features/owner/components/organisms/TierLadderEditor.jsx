import { useMemo, useState } from 'react';

import PropTypes from 'prop-types';

import { formatCurrency } from '@shared/lib/utils/format';

import {
  useCreateTier,
  useDeleteTier,
  useUpdateTier,
} from '../../hooks/useTierPrices';
import { getErrorMessage } from '../../services/productService';
import { NO_UPPER_LIMIT, formatQtyRange } from '../../services/tierPriceService';

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100';

const EMPTY_FORM = { minQty: '', maxQty: '', unlimited: false, unitPrice: '' };

const toForm = (tier) => ({
  minQty: String(tier.minQty),
  maxQty: tier.maxQty >= NO_UPPER_LIMIT ? '' : String(tier.maxQty),
  unlimited: tier.maxQty >= NO_UPPER_LIMIT,
  unitPrice: String(tier.unitPrice),
});

const validate = (form) => {
  const min = Number(form.minQty);
  const max = form.unlimited ? NO_UPPER_LIMIT : Number(form.maxQty);
  const price = Number(form.unitPrice);

  if (form.minQty === '' || !Number.isInteger(min) || min < 1) {
    return 'Qty minimal harus bilangan bulat dan minimal 1.';
  }
  if (!form.unlimited && (form.maxQty === '' || !Number.isInteger(max))) {
    return 'Qty maksimal harus bilangan bulat, atau centang "Tanpa batas".';
  }
  if (max < min) {
    return 'Qty maksimal tidak boleh lebih kecil dari qty minimal.';
  }
  if (form.unitPrice === '' || !Number.isFinite(price) || price < 0) {
    return 'Harga satuan wajib diisi dan tidak boleh negatif.';
  }
  return null;
};

const toPayload = (form) => ({
  minQty: Number(form.minQty),
  maxQty: form.unlimited ? NO_UPPER_LIMIT : Number(form.maxQty),
  unitPrice: Number(form.unitPrice),
});

/** Satu baris form (dipakai untuk tambah maupun ubah tier). */
const TierFormRow = ({ form, onChange, onSubmit, onCancel, busy, submitLabel }) => (
  <tr className="bg-orange-50/40">
    <td className="px-4 py-3 align-top">
      <input
        type="number"
        min="1"
        inputMode="numeric"
        value={form.minQty}
        onChange={(event) => onChange({ ...form, minQty: event.target.value })}
        placeholder="Mis. 10"
        aria-label="Qty minimal"
        className={INPUT_CLASS}
      />
    </td>

    <td className="px-4 py-3 align-top">
      <input
        type="number"
        min="1"
        inputMode="numeric"
        value={form.unlimited ? '' : form.maxQty}
        onChange={(event) => onChange({ ...form, maxQty: event.target.value })}
        placeholder={form.unlimited ? 'Tanpa batas' : 'Mis. 20'}
        disabled={form.unlimited}
        aria-label="Qty maksimal"
        className={`${INPUT_CLASS} disabled:bg-slate-100`}
      />

      <label className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
        <input
          type="checkbox"
          checked={form.unlimited}
          onChange={(event) => onChange({ ...form, unlimited: event.target.checked })}
          className="accent-orange-500"
        />
        Tanpa batas atas
      </label>
    </td>

    <td className="px-4 py-3 align-top">
      <input
        type="number"
        min="0"
        inputMode="decimal"
        value={form.unitPrice}
        onChange={(event) => onChange({ ...form, unitPrice: event.target.value })}
        placeholder="Mis. 3200"
        aria-label="Harga satuan"
        className={INPUT_CLASS}
      />
    </td>

    <td className="px-4 py-3 align-top">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onSubmit}
          disabled={busy}
          className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-orange-600 disabled:opacity-50"
        >
          {busy ? 'Menyimpan...' : submitLabel}
        </button>

        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
        >
          Batal
        </button>
      </div>
    </td>
  </tr>
);

TierFormRow.propTypes = {
  form: PropTypes.shape({
    minQty: PropTypes.string,
    maxQty: PropTypes.string,
    unlimited: PropTypes.bool,
    unitPrice: PropTypes.string,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  busy: PropTypes.bool,
  submitLabel: PropTypes.string.isRequired,
};

TierFormRow.defaultProps = { busy: false };

/**
 * Editor tangga harga untuk SATU kode harga:
 * tambah, ubah, dan hapus tier (min qty, max qty, harga satuan).
 * Validasi tumpang-tindih dilakukan backend; pesannya ditampilkan apa adanya.
 */
const TierLadderEditor = ({ priceCode, tiers, usedBy }) => {
  const createTier = useCreateTier();
  const updateTier = useUpdateTier();
  const deleteTier = useDeleteTier();

  const [adding, setAdding] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState(null);

  const lastTier = tiers[tiers.length - 1];
  const topIsUnlimited = Boolean(lastTier && lastTier.maxQty >= NO_UPPER_LIMIT);

  const warnings = useMemo(() => {
    const list = [];

    tiers.forEach((tier) => {
      const pricier = usedBy.find(
        (row) => row.basePrice > 0 && tier.unitPrice >= row.basePrice
      );

      if (pricier) {
        list.push(
          `Tier ${formatQtyRange(tier.minQty, tier.maxQty)} (${formatCurrency(
            tier.unitPrice
          )}) tidak lebih murah dari harga dasar ${pricier.productName}${
            pricier.variantName ? ` – ${pricier.variantName}` : ''
          } (${formatCurrency(pricier.basePrice)}).`
        );
      }
    });

    return list;
  }, [tiers, usedBy]);

  const resetAll = () => {
    setAdding(false);
    setAddForm(EMPTY_FORM);
    setEditingId(null);
    setEditForm(EMPTY_FORM);
  };

  const startAdd = () => {
    setMessage(null);
    setEditingId(null);
    setAddForm({
      ...EMPTY_FORM,
      minQty: lastTier ? String(lastTier.maxQty + 1) : '',
    });
    setAdding(true);
  };

  const startEdit = (tier) => {
    setMessage(null);
    setAdding(false);
    setEditingId(tier.id);
    setEditForm(toForm(tier));
  };

  const submitAdd = async () => {
    const problem = validate(addForm);
    if (problem) {
      setMessage({ type: 'error', text: problem });
      return;
    }

    try {
      await createTier.mutateAsync({ priceCodeId: priceCode.id, ...toPayload(addForm) });
      setMessage({ type: 'success', text: 'Tier berhasil ditambahkan.' });
      resetAll();
    } catch (error) {
      setMessage({ type: 'error', text: getErrorMessage(error, 'Tier gagal ditambahkan.') });
    }
  };

  const submitEdit = async () => {
    const problem = validate(editForm);
    if (problem) {
      setMessage({ type: 'error', text: problem });
      return;
    }

    try {
      await updateTier.mutateAsync({ id: editingId, ...toPayload(editForm) });
      setMessage({ type: 'success', text: 'Tier berhasil diperbarui.' });
      resetAll();
    } catch (error) {
      setMessage({ type: 'error', text: getErrorMessage(error, 'Tier gagal diperbarui.') });
    }
  };

  const handleDelete = async (tier) => {
    const confirmed = window.confirm(
      `Hapus tier qty ${formatQtyRange(tier.minQty, tier.maxQty)} (${formatCurrency(
        tier.unitPrice
      )})?`
    );
    if (!confirmed) return;

    try {
      await deleteTier.mutateAsync(tier.id);
      setMessage({ type: 'success', text: 'Tier berhasil dihapus.' });
      if (editingId === tier.id) resetAll();
    } catch (error) {
      setMessage({ type: 'error', text: getErrorMessage(error, 'Tier gagal dihapus.') });
    }
  };

  return (
    <div>
      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`mb-4 rounded-xl border px-4 py-2.5 text-sm ${
            message.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-green-200 bg-green-50 text-green-700'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-100">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-orange-50/50 text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-4 py-3">Qty Min</th>
              <th className="px-4 py-3">Qty Max</th>
              <th className="px-4 py-3">Harga Satuan</th>
              <th className="px-4 py-3">Aksi</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {tiers.length === 0 && !adding && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                  Belum ada tier. Qty berapa pun memakai harga dasar varian.
                </td>
              </tr>
            )}

            {tiers.map((tier) =>
              editingId === tier.id ? (
                <TierFormRow
                  key={tier.id}
                  form={editForm}
                  onChange={setEditForm}
                  onSubmit={submitEdit}
                  onCancel={resetAll}
                  busy={updateTier.isPending}
                  submitLabel="Simpan"
                />
              ) : (
                <tr key={tier.id} className="transition hover:bg-orange-50/30">
                  <td className="px-4 py-3 font-medium text-slate-700">{tier.minQty}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {tier.maxQty >= NO_UPPER_LIMIT ? 'Tanpa batas' : tier.maxQty}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800">
                    {formatCurrency(tier.unitPrice)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-3 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => startEdit(tier)}
                        className="text-orange-600 hover:underline"
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tier)}
                        disabled={deleteTier.isPending}
                        className="text-red-600 hover:underline disabled:opacity-50"
                      >
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              )
            )}

            {adding && (
              <TierFormRow
                form={addForm}
                onChange={setAddForm}
                onSubmit={submitAdd}
                onCancel={resetAll}
                busy={createTier.isPending}
                submitLabel="Tambah"
              />
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Qty di luar semua tier memakai harga dasar varian.
        </p>

        <button
          type="button"
          onClick={startAdd}
          disabled={adding || topIsUnlimited}
          title={topIsUnlimited ? 'Tier terakhir sudah tanpa batas atas' : undefined}
          className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Tambah Tier
        </button>
      </div>

      {tiers.length > 0 && !topIsUnlimited && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          Qty di atas {lastTier.maxQty} kembali ke harga dasar. Centang "Tanpa batas atas"
          pada tier terakhir bila harga grosir harus berlaku untuk semua qty di atasnya.
        </p>
      )}

      {warnings.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          {warnings.map((text) => (
            <li key={text}>⚠️ {text}</li>
          ))}
        </ul>
      )}
    </div>
  );
};

TierLadderEditor.propTypes = {
  priceCode: PropTypes.shape({ id: PropTypes.number.isRequired }).isRequired,
  tiers: PropTypes.arrayOf(PropTypes.object),
  usedBy: PropTypes.arrayOf(PropTypes.object),
};

TierLadderEditor.defaultProps = { tiers: [], usedBy: [] };

export default TierLadderEditor;
