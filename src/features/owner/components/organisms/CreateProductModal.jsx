import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';

import { Button } from '@shared/components/atoms';
import { FormField, Modal } from '@shared/components/molecules';
import { formatCurrency } from '@shared/lib/utils/format';

import {
  useCreateMasterItem,
  useCreateProduct,
  useProductOptions,
  useProductVariants,
  useUpdateProduct,
} from '../../hooks';
import { MASTER_LABELS } from '../../services/lookupService';
import { getErrorMessage } from '../../services/productService';
import { isDefaultVariantName } from '../../services/variantDisplay';

const EMPTY = {
  name: '',
  description: '',
  categoryId: '',
  brandId: '',
  unitId: '',
  variantName: '',
  sku: '',
  barcode: '',
  costPrice: '',
  sellPrice: '',
  weight: '',
  minStock: '',
  initialStock: '',
};

const SELECT_CLASS =
  'w-full rounded-lg border-2 border-zinc-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition-colors hover:border-zinc-400 focus:border-orange-400 disabled:opacity-50';

const toNumberString = (value) =>
  value === null || value === undefined ? '' : String(value);

const isBlank = (value) => value === '' || value == null;
const isNegativeOrNaN = (value) => Number.isNaN(Number(value)) || Number(value) < 0;

/** Dropdown master data toko + tambah cepat tanpa keluar dari form. */
const MasterSelect = ({ label, type, name, value, onChange, query, storeId, onCreated }) => {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState('');
  const createItem = useCreateMasterItem(storeId);

  const handleAdd = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setAddError(`Nama ${label.toLowerCase()} wajib diisi.`);
      return;
    }

    setAddError('');
    try {
      const item = await createItem.mutateAsync({ type, name: trimmed });
      if (item?.id != null) onCreated(name, String(item.id));
      setNewName('');
      setAdding(false);
    } catch (error) {
      setAddError(getErrorMessage(error, `Gagal menambah ${label.toLowerCase()}.`));
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={name} className="block text-sm font-medium text-zinc-900">
          {label}
        </label>

        <button
          type="button"
          onClick={() => {
            setAdding((open) => !open);
            setAddError('');
          }}
          className="text-xs font-semibold text-orange-600 hover:underline"
        >
          {adding ? 'Batal' : '+ Tambah'}
        </button>
      </div>

      <select
        id={name}
        name={name}
        value={value}
        onChange={onChange}
        className={SELECT_CLASS}
      >
        <option value="">
          {query.isLoading ? 'Memuat...' : `Pilih ${label.toLowerCase()}`}
        </option>

        {(query.data ?? []).map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>

      {query.isError && (
        <p className="text-xs text-red-600">
          Gagal memuat {label.toLowerCase()}.
        </p>
      )}

      {adding && (
        <div className="rounded-lg border border-orange-100 bg-orange-50/50 p-2">
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder={`Nama ${label.toLowerCase()} baru`}
              className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-orange-400"
            />

            <Button size="sm" onClick={handleAdd} loading={createItem.isPending}>
              Simpan
            </Button>
          </div>

          {addError && <p className="mt-1 text-xs text-red-600">{addError}</p>}
        </div>
      )}
    </div>
  );
};

MasterSelect.propTypes = {
  label: PropTypes.string.isRequired,
  type: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  query: PropTypes.object.isRequired,
  storeId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  onCreated: PropTypes.func.isRequired,
};

const SectionTitle = ({ children }) => (
  <h3 className="border-b border-orange-100 pb-1 text-sm font-bold text-slate-800">
    {children}
  </h3>
);

SectionTitle.propTypes = { children: PropTypes.node.isRequired };

const CreateProductModal = ({
  isOpen,
  onClose,
  storeId,
  storeName,
  product,
  onSaved,
  onManageVariants,
}) => {
  const isEdit = Boolean(product);

  const [form, setForm] = useState({ ...EMPTY });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');

  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const { categories, brands, units } = useProductOptions(storeId, isOpen);

  const variantsQuery = useProductVariants(storeId, product?.id, isOpen && isEdit);
  const activeVariants = useMemo(
    () => (variantsQuery.data ?? []).filter((variant) => variant.isActive),
    [variantsQuery.data]
  );
  const primaryVariant = useMemo(
    () => activeVariants[0] ?? (variantsQuery.data ?? [])[0] ?? null,
    [activeVariants, variantsQuery.data]
  );

  // Produk dengan >1 varian: harga/SKU/stok minimum diatur per varian (bukan di form ini).
  const hasManyVariants =
    isEdit &&
    (activeVariants.length > 1 ||
      (variantsQuery.isError && (product?.variantCount ?? 0) > 1));
  const editsVariant = !isEdit || !hasManyVariants;

  const variantsLoading = isEdit && variantsQuery.isLoading;
  const isSaving = createProduct.isPending || updateProduct.isPending;

  // Isi form saat modal dibuka (dan saat data varian utama sudah tersedia).
  useEffect(() => {
    if (!isOpen) return;

    if (!isEdit) {
      setForm({ ...EMPTY });
    } else {
      setForm({
        ...EMPTY,
        name: product.name ?? '',
        description: product.description ?? '',
        categoryId: toNumberString(product.categoryId),
        brandId: toNumberString(product.brandId),
        unitId: toNumberString(product.unitId),
        variantName: primaryVariant?.name ?? product.variantName ?? '',
        sku: primaryVariant?.sku ?? product.sku ?? '',
        barcode: primaryVariant?.barcode ?? product.barcode ?? '',
        costPrice: toNumberString(primaryVariant?.costPrice ?? product.costPrice),
        sellPrice: toNumberString(primaryVariant?.sellPrice ?? product.sellPrice),
        weight: toNumberString(primaryVariant?.weight ?? product.weight),
        minStock: toNumberString(primaryVariant?.minStock ?? 0),
      });
    }

    setErrors({});
    setFormError('');
  }, [isOpen, isEdit, product, primaryVariant]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleMasterCreated = (field, id) => {
    setForm((prev) => ({ ...prev, [field]: id }));
  };

  const validate = () => {
    const next = {};

    if (!form.name.trim()) next.name = 'Nama produk wajib diisi.';
    else if (form.name.trim().length > 150) next.name = 'Maksimal 150 karakter.';

    if (isEdit && editsVariant) {
      if (!form.variantName.trim()) next.variantName = 'Nama varian wajib diisi.';
      else if (form.variantName.trim().length > 100) next.variantName = 'Maksimal 100 karakter.';
      if (!form.sku.trim()) next.sku = 'SKU wajib diisi.';
    }
    if (editsVariant) {
      if (form.sku.trim().length > 50) next.sku = 'Maksimal 50 karakter.';
      if (form.barcode.trim().length > 50) next.barcode = 'Maksimal 50 karakter.';
    }

    if (editsVariant) {
      if (!isBlank(form.costPrice) && isNegativeOrNaN(form.costPrice)) {
        next.costPrice = 'Harus angka 0 atau lebih.';
      }
      if (!isBlank(form.sellPrice) && isNegativeOrNaN(form.sellPrice)) {
        next.sellPrice = 'Harus angka 0 atau lebih.';
      }
      if (!isBlank(form.weight) && isNegativeOrNaN(form.weight)) {
        next.weight = 'Harus angka 0 atau lebih.';
      }
      if (
        !isBlank(form.minStock) &&
        (isNegativeOrNaN(form.minStock) || !Number.isInteger(Number(form.minStock)))
      ) {
        next.minStock = 'Harus bilangan bulat 0 atau lebih.';
      }
    }
    if (
      !isEdit &&
      !isBlank(form.initialStock) &&
      (isNegativeOrNaN(form.initialStock) || !Number.isInteger(Number(form.initialStock)))
    ) {
      next.initialStock = 'Harus bilangan bulat 0 atau lebih.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!validate()) return;

    try {
      if (isEdit) {
        await updateProduct.mutateAsync({
          product,
          // null = hanya data produk yang disimpan (produk bervarian banyak)
          variantId: hasManyVariants ? null : (primaryVariant?.id ?? product.primaryVariantId),
          form,
        });
        onSaved?.({ type: 'success', message: `Produk "${form.name.trim()}" berhasil diperbarui.` });
      } else {
        const { stockError } = await createProduct.mutateAsync({ storeId, form });

        if (stockError) {
          onSaved?.({
            type: 'warning',
            message: `Produk "${form.name.trim()}" tersimpan, tetapi stok awal gagal dicatat: ${stockError}`,
          });
        } else {
          onSaved?.({ type: 'success', message: `Produk "${form.name.trim()}" berhasil ditambahkan.` });
        }
      }

      onClose();
    } catch (error) {
      const status = error?.response?.status;
      const message = getErrorMessage(error, 'Gagal menyimpan produk.');

      if (status === 409) {
        setErrors((prev) => ({ ...prev, sku: 'SKU atau barcode sudah dipakai produk lain di toko ini.' }));
      }
      setFormError(message);
    }
  };

  const sellBelowCost =
    !isBlank(form.costPrice) &&
    !isBlank(form.sellPrice) &&
    Number(form.sellPrice) < Number(form.costPrice);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={isEdit ? 'Edit Produk' : 'Tambah Produk'}
      description={
        !isEdit
          ? `Produk akan ditambahkan ke toko ${storeName || 'ini'}.`
          : hasManyVariants
            ? 'Ubah informasi umum produk. Data tiap varian diatur lewat Kelola Varian.'
            : 'Ubah informasi produk beserta harga dan SKU-nya.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {formError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {formError}
          </p>
        )}

        {variantsLoading && (
          <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-700">
            Memuat data varian...
          </p>
        )}

        {isEdit && variantsQuery.isError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            Gagal memuat data varian. Tutup lalu buka kembali form ini.
          </p>
        )}

        <fieldset disabled={variantsLoading || isSaving} className="space-y-5">
          <div className="space-y-3">
            <SectionTitle>Informasi Produk</SectionTitle>

            <FormField
              label="Nama Produk"
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Indomie Goreng"
              error={errors.name}
              required
              fullWidth
            />

            <FormField
              label="Deskripsi (opsional)"
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Keterangan singkat produk"
              fullWidth
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <MasterSelect
                label={MASTER_LABELS.categories}
                type="categories"
                name="categoryId"
                value={form.categoryId}
                onChange={handleChange}
                query={categories}
                storeId={storeId}
                onCreated={handleMasterCreated}
              />

              <MasterSelect
                label={MASTER_LABELS.brands}
                type="brands"
                name="brandId"
                value={form.brandId}
                onChange={handleChange}
                query={brands}
                storeId={storeId}
                onCreated={handleMasterCreated}
              />

              <MasterSelect
                label={MASTER_LABELS.units}
                type="units"
                name="unitId"
                value={form.unitId}
                onChange={handleChange}
                query={units}
                storeId={storeId}
                onCreated={handleMasterCreated}
              />
            </div>
          </div>

          {isEdit && hasManyVariants && !variantsLoading && (
            <div className="space-y-3">
              <SectionTitle>Varian Produk</SectionTitle>

              <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-3">
                <p className="text-sm text-slate-700">
                  Produk ini punya <strong>{activeVariants.length} varian</strong>. Nama varian,
                  SKU, barcode, harga, dan stok minimum diatur <strong>per varian</strong>,
                  bukan di form ini.
                </p>

                <ul className="mt-3 divide-y divide-orange-100 rounded-lg bg-white text-sm ring-1 ring-orange-100">
                  {activeVariants.map((variant) => (
                    <li
                      key={variant.id}
                      className="flex items-center justify-between gap-3 px-3 py-2"
                    >
                      <span className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-600">
                        {variant.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        {variant.sku} · {formatCurrency(variant.sellPrice)}
                      </span>
                    </li>
                  ))}
                </ul>

                {onManageVariants && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onManageVariants(product);
                    }}
                    className="mt-3 rounded-full border border-orange-300 bg-white px-4 py-1.5 text-sm font-semibold text-orange-600 transition hover:bg-orange-50"
                  >
                    Kelola Varian →
                  </button>
                )}
              </div>
            </div>
          )}

          {(!isEdit || (!hasManyVariants && !variantsLoading)) && (
          <div className="space-y-3">
            <SectionTitle>{isEdit ? 'Harga, SKU & Stok Minimum' : 'Varian Default'}</SectionTitle>

            {isEdit ? (
              <>
                <FormField
                  label="Nama Varian"
                  name="variantName"
                  value={form.variantName}
                  onChange={handleChange}
                  placeholder="Default"
                  error={errors.variantName}
                  helperText={
                    isDefaultVariantName(form.variantName)
                      ? 'Biarkan "Default" bila produk ini tidak punya varian (mis. ukuran atau rasa).'
                      : undefined
                  }
                  required
                  fullWidth
                />

                {onManageVariants && (
                  <p className="text-xs text-slate-500">
                    Perlu varian lain (mis. 1 Liter / 3 Liter)?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onManageVariants(product);
                      }}
                      className="font-semibold text-orange-600 hover:underline"
                    >
                      Tambah lewat Kelola Varian
                    </button>
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Produk baru otomatis memiliki satu varian bernama &quot;Default&quot;.
                Varian lain (ukuran, rasa, warna) bisa ditambahkan lewat Kelola Varian
                setelah produk dibuat.
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                label={isEdit ? 'SKU' : 'SKU (kosongkan untuk otomatis)'}
                name="sku"
                value={form.sku}
                onChange={handleChange}
                placeholder="IND-GRG-85"
                error={errors.sku}
                required={isEdit}
                fullWidth
              />

              <FormField
                label="Barcode (opsional)"
                name="barcode"
                value={form.barcode}
                onChange={handleChange}
                placeholder="8991234567890"
                error={errors.barcode}
                fullWidth
              />

              <FormField
                label="Harga Beli (per satuan dasar)"
                name="costPrice"
                type="number"
                min="0"
                inputMode="decimal"
                value={form.costPrice}
                onChange={handleChange}
                placeholder="0"
                error={errors.costPrice}
                fullWidth
              />

              <FormField
                label="Harga Jual (ecer)"
                name="sellPrice"
                type="number"
                min="0"
                inputMode="decimal"
                value={form.sellPrice}
                onChange={handleChange}
                placeholder="0"
                error={errors.sellPrice}
                helperText={sellBelowCost ? 'Perhatian: harga jual lebih rendah dari harga beli.' : undefined}
                fullWidth
              />

              <FormField
                label="Berat (opsional)"
                name="weight"
                type="number"
                min="0"
                inputMode="decimal"
                value={form.weight}
                onChange={handleChange}
                placeholder="0"
                error={errors.weight}
                fullWidth
              />

              <FormField
                label="Stok Minimum"
                name="minStock"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={form.minStock}
                onChange={handleChange}
                placeholder="0"
                error={errors.minStock}
                helperText="0 = tanpa notifikasi stok minimum."
                fullWidth
              />

              {!isEdit && (
                <FormField
                  label="Stok Awal (opsional)"
                  name="initialStock"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={form.initialStock}
                  onChange={handleChange}
                  placeholder="0"
                  error={errors.initialStock}
                  helperText="Dicatat sebagai pergerakan stok masuk (stok awal)."
                  fullWidth
                />
              )}
            </div>
          </div>
          )}
        </fieldset>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose} disabled={isSaving}>
            Batal
          </Button>

          <Button type="submit" loading={isSaving} disabled={variantsLoading}>
            {isEdit ? 'Simpan Perubahan' : 'Simpan Produk'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

CreateProductModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  storeId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  storeName: PropTypes.string,
  product: PropTypes.object,
  onSaved: PropTypes.func,
  onManageVariants: PropTypes.func,
};

CreateProductModal.defaultProps = {
  storeName: '',
  product: null,
  onSaved: undefined,
  onManageVariants: undefined,
};

export default CreateProductModal;