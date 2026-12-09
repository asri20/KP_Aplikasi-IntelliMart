import { Fragment, useState } from 'react';

import PropTypes from 'prop-types';

import {
  VARIANT_FILTER_NONE,
  isDefaultVariantName,
  matchesVariantFilter,
} from '@features/owner/services/variantDisplay';
import { Badge } from '@shared/components/atoms';
import { formatCurrency, formatNumber } from '@shared/lib/utils/format';

/** Nomor halaman yang ditampilkan (maksimal 5, di sekitar halaman aktif). */
const getPageWindow = (page, totalPages) => {
  const size = Math.min(5, totalPages);
  let start = Math.max(1, page - Math.floor(size / 2));
  const end = Math.min(totalPages, start + size - 1);
  start = Math.max(1, end - size + 1);

  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
};

/** Rentang harga: "Rp 34.000 – Rp 52.500", atau satu harga bila semuanya sama. */
const formatRange = (values) => {
  const nums = values.filter((v) => v != null);
  if (nums.length === 0) return '-';
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return min === max ? formatCurrency(min) : `${formatCurrency(min)} – ${formatCurrency(max)}`;
};

/** Baris varian di bawah nama produk. "Default" tunggal = produk tanpa varian. */
const VariantLine = ({ product }) => {
  const extra = Math.max(0, (product.variantCount ?? 0) - 1);

  if (isDefaultVariantName(product.variantName) && extra === 0) {
    return <p className="whitespace-nowrap text-xs text-slate-400">Tanpa varian</p>;
  }

  return (
    <p className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-xs">
      <span className="rounded-full bg-orange-50 px-2 py-0.5 font-medium text-orange-600">
        {product.variantName ?? '-'}
      </span>
      {extra > 0 && <span className="text-slate-400">+{extra} varian lain</span>}
    </p>
  );
};

VariantLine.propTypes = { product: PropTypes.object.isRequired };

const ProductTable = ({
  products,
  mode,
  total,
  page,
  totalPages,
  onPageChange,
  onView,
  onEdit,
  onDeactivate,
  onReactivate,
  onManageVariants,
  onOpenStore,
  busyId,
  variantsByProduct,
  highlightKey,
}) => {
  // true/false per produk bila pengguna membuka/menutup sendiri; kosong = ikut default
  const [expanded, setExpanded] = useState({});
  const autoExpand = Boolean(highlightKey) && highlightKey !== VARIANT_FILTER_NONE;
  const isOverview = mode === 'overview';
  const columnCount = isOverview ? 10 : 9;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-orange-50/50 text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-5 py-3">No</th>
              <th className="px-5 py-3">Nama Produk</th>
              {isOverview && <th className="px-5 py-3">Toko</th>}
              <th className="px-5 py-3">SKU</th>
              <th className="px-5 py-3">Kategori</th>
              <th className="px-5 py-3">Harga Beli</th>
              <th className="px-5 py-3">Harga Jual</th>
              <th className="px-5 py-3">Stok</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Aksi</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {products.length === 0 ? (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-5 py-10 text-center text-slate-400"
                >
                  Belum ada produk.
                </td>
              </tr>
            ) : (
              products.map((product, index) => {
                const variants = (variantsByProduct?.get(Number(product.id)) ?? []).filter(
                  (variant) => variant.isActive
                );
                const multi = variants.length > 1;
                const open = multi && (expanded[product.id] ?? autoExpand);
                const totalStock = multi
                  ? variants.reduce((sum, variant) => sum + variant.stock, 0)
                  : product.stock;
                const isOutOfStock = product.isActive && totalStock === 0;
                const isBusy = busyId === product.id;

                const statusLabel = !product.isActive
                  ? 'Nonaktif'
                  : isOutOfStock
                    ? 'Stok Habis'
                    : 'Aktif';

                const statusVariant = !product.isActive
                  ? 'default'
                  : isOutOfStock
                    ? 'danger'
                    : 'success';

                return (
                  <Fragment key={product.id}>
                  <tr
                    className={`transition hover:bg-orange-50/30 ${
                      product.isActive ? '' : 'bg-slate-50/60 text-slate-400'
                    }`}
                  >
                    <td className="px-5 py-3 text-slate-400">
                      {(page - 1) * 10 + index + 1}
                    </td>

                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-lg">
                          📦
                        </div>

                        <div className="min-w-0">
                          <p className="whitespace-nowrap font-semibold text-slate-700">
                            {product.name}
                          </p>
                          {multi ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpanded((prev) => ({ ...prev, [product.id]: !open }))
                              }
                              aria-expanded={open}
                              className="mt-0.5 flex cursor-pointer items-center gap-1 text-xs font-semibold text-orange-600 hover:underline"
                            >
                              <span>{open ? '▾' : '▸'}</span>
                              {variants.length} varian · {open ? 'sembunyikan' : 'lihat rincian'}
                            </button>
                          ) : (
                            <VariantLine product={product} />
                          )}
                        </div>
                      </div>
                    </td>

                    {isOverview && (
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                        {product.storeName || '-'}
                      </td>
                    )}

                    <td className="whitespace-nowrap px-5 py-3 text-slate-500">
                      {multi ? (
                        <p className="text-xs text-slate-400">{variants.length} SKU</p>
                      ) : (
                        <p>{product.sku ?? '-'}</p>
                      )}
                      {!multi && product.barcode && (
                        <p className="text-xs text-slate-400">
                          {product.barcode}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-3">
                      <p className="whitespace-nowrap text-slate-700">
                        {product.category ?? '-'}
                      </p>
                      {product.brand && (
                        <p className="whitespace-nowrap text-xs text-slate-400">
                          {product.brand}
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-5 py-3 text-slate-500">
                      {multi
                        ? formatRange(variants.map((variant) => variant.costPrice))
                        : product.costPrice == null
                          ? '-'
                          : formatCurrency(product.costPrice)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-3 font-semibold text-slate-700">
                      {multi
                        ? formatRange(variants.map((variant) => variant.sellPrice))
                        : product.sellPrice == null
                          ? '-'
                          : formatCurrency(product.sellPrice)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                      {formatNumber(totalStock)} {product.unit ?? ''}
                      {multi && <span className="ml-1 text-xs text-slate-400">total</span>}
                    </td>

                    <td className="whitespace-nowrap px-5 py-3">
                      <Badge variant={statusVariant}>{statusLabel}</Badge>
                    </td>

                    <td className="whitespace-nowrap px-5 py-3">
                      <div className="flex items-center gap-3 text-sm">
                        <button
                          type="button"
                          aria-label={`Lihat ${product.name}`}
                          title="Lihat detail"
                          onClick={() => onView?.(product)}
                          className="cursor-pointer hover:opacity-70"
                        >
                          👁️
                        </button>

                        {isOverview ? (
                          <button
                            type="button"
                            onClick={() => onOpenStore?.(product)}
                            className="cursor-pointer text-xs font-semibold text-orange-600 hover:underline"
                          >
                            Buka Toko →
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-label={`Kelola varian ${product.name}`}
                              title="Kelola varian"
                              onClick={() => onManageVariants?.(product)}
                              disabled={isBusy}
                              className="cursor-pointer text-xs font-semibold text-orange-600 hover:underline disabled:opacity-40"
                            >
                              Varian ({product.variantCount})
                            </button>

                            {product.isActive && (
                              <button
                                type="button"
                                aria-label={`Edit ${product.name}`}
                                title="Edit produk"
                                onClick={() => onEdit?.(product)}
                                disabled={isBusy}
                                className="cursor-pointer hover:opacity-70 disabled:opacity-40"
                              >
                                ✏️
                              </button>
                            )}

                            {product.isActive ? (
                              <button
                                type="button"
                                aria-label={`Nonaktifkan ${product.name}`}
                                title="Nonaktifkan produk"
                                onClick={() => onDeactivate?.(product)}
                                disabled={isBusy}
                                className="cursor-pointer hover:opacity-70 disabled:opacity-40"
                              >
                                🗑️
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onReactivate?.(product)}
                                disabled={isBusy}
                                className="cursor-pointer text-xs font-semibold text-orange-600 hover:underline disabled:opacity-40"
                              >
                                {isBusy ? 'Memproses...' : 'Aktifkan'}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>

                  {open &&
                    variants.map((variant) => {
                      const matched = Boolean(highlightKey) && matchesVariantFilter(variant.name, highlightKey);
                      const empty = variant.stock <= 0;

                      return (
                        <tr
                          key={`${product.id}-${variant.id}`}
                          className={matched ? 'bg-orange-100/60' : 'bg-orange-50/30'}
                        >
                          <td className="px-5 py-2" />
                          <td className="px-5 py-2">
                            <span className="ml-12 inline-flex items-center gap-2 text-xs">
                              <span className="text-slate-300">↳</span>
                              <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-orange-600 ring-1 ring-orange-200">
                                {isDefaultVariantName(variant.name) ? 'Tanpa varian' : variant.name}
                              </span>
                            </span>
                          </td>
                          {isOverview && <td className="px-5 py-2" />}
                          <td className="whitespace-nowrap px-5 py-2 text-xs text-slate-500">
                            {variant.sku || '-'}
                          </td>
                          <td className="px-5 py-2" />
                          <td className="whitespace-nowrap px-5 py-2 text-xs text-slate-500">
                            {variant.costPrice == null ? '-' : formatCurrency(variant.costPrice)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-2 text-xs font-semibold text-slate-700">
                            {variant.sellPrice == null ? '-' : formatCurrency(variant.sellPrice)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-2 text-xs text-slate-600">
                            {formatNumber(variant.stock)} {product.unit ?? ''}
                          </td>
                          <td className="whitespace-nowrap px-5 py-2">
                            <Badge variant={empty ? 'danger' : 'success'}>
                              {empty ? 'Stok Habis' : 'Aktif'}
                            </Badge>
                          </td>
                          <td className="px-5 py-2" />
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <span>
          Menampilkan {products.length} dari {total ?? products.length} produk
        </span>

        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange?.(page - 1)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-orange-50 disabled:opacity-40"
              aria-label="Halaman sebelumnya"
            >
              ‹
            </button>

            {getPageWindow(page, totalPages).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange?.(p)}
                aria-current={p === page ? 'page' : undefined}
                className={`flex h-7 w-7 items-center justify-center rounded-lg font-medium transition ${
                  p === page
                    ? 'bg-orange-500 text-white'
                    : 'text-slate-500 hover:bg-orange-50'
                }`}
                aria-label={`Halaman ${p}`}
              >
                {p}
              </button>
            ))}

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange?.(page + 1)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-orange-50 disabled:opacity-40"
              aria-label="Halaman berikutnya"
            >
              ›
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

ProductTable.propTypes = {
  products: PropTypes.arrayOf(PropTypes.object).isRequired,
  mode: PropTypes.oneOf(['store', 'overview']),
  total: PropTypes.number,
  page: PropTypes.number,
  totalPages: PropTypes.number,
  onPageChange: PropTypes.func,
  onView: PropTypes.func,
  onEdit: PropTypes.func,
  onDeactivate: PropTypes.func,
  onReactivate: PropTypes.func,
  onManageVariants: PropTypes.func,
  onOpenStore: PropTypes.func,
  variantsByProduct: PropTypes.instanceOf(Map),
  highlightKey: PropTypes.string,
  busyId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
};

ProductTable.defaultProps = {
  mode: 'store',
  total: undefined,
  page: 1,
  totalPages: 1,
  busyId: null,
  variantsByProduct: undefined,
  highlightKey: '',
};

export default ProductTable;