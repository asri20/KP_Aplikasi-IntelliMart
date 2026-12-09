import PropTypes from 'prop-types';

import { Badge, Button } from '@shared/components/atoms';
import { Modal } from '@shared/components/molecules';
import { formatCurrency, formatNumber } from '@shared/lib/utils/format';

import { useProductVariants } from '../../hooks';

const InfoItem = ({ label, children }) => (
  <div>
    <p className="text-xs text-slate-500">{label}</p>
    <p className="mt-0.5 font-medium text-slate-800">{children || '-'}</p>
  </div>
);

InfoItem.propTypes = { label: PropTypes.string.isRequired, children: PropTypes.node };

const ProductDetailModal = ({ isOpen, onClose, product }) => {
  const variantsQuery = useProductVariants(
    product?.storeId,
    product?.id,
    isOpen && Boolean(product)
  );

  if (!product) return null;

  const variants = variantsQuery.data ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Detail Produk"
      description={product.storeName ? `Toko ${product.storeName}` : undefined}
    >
      <div className="space-y-5 text-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <InfoItem label="Nama produk">{product.name}</InfoItem>
          <InfoItem label="Status">
            <Badge variant={product.isActive ? 'success' : 'default'}>
              {product.isActive ? 'Aktif' : 'Nonaktif'}
            </Badge>
          </InfoItem>
          <InfoItem label="Kategori">{product.category}</InfoItem>
          <InfoItem label="Merek">{product.brand}</InfoItem>
          <InfoItem label="Satuan dasar">{product.unit}</InfoItem>
          <InfoItem label="Total stok">
            {`${formatNumber(product.stock)} ${product.unit ?? ''}`}
          </InfoItem>
        </div>

        <div>
          <p className="text-xs text-slate-500">Deskripsi</p>
          <p className="mt-0.5 whitespace-pre-wrap text-slate-700">
            {product.description || '-'}
          </p>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-bold text-slate-800">
            Varian ({variants.length || product.variantCount})
          </h3>

          {variantsQuery.isLoading && (
            <p className="text-slate-400">Memuat varian...</p>
          )}

          {variantsQuery.isError && (
            <p className="text-red-600">Gagal memuat varian.</p>
          )}

          {!variantsQuery.isLoading && variants.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-left text-xs">
                <thead className="bg-orange-50/50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Varian</th>
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">Harga Beli</th>
                    <th className="px-3 py-2">Harga Jual</th>
                    <th className="px-3 py-2">Stok</th>
                    <th className="px-3 py-2">Min.</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {variants.map((variant) => (
                    <tr key={variant.id}>
                      <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-700">
                        {variant.name}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                        {variant.sku}
                        {variant.barcode && (
                          <span className="block text-slate-400">{variant.barcode}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">{formatCurrency(variant.costPrice)}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-semibold">{formatCurrency(variant.sellPrice)}</td>
                      <td className="px-3 py-2">{formatNumber(variant.stock)}</td>
                      <td className="px-3 py-2">{formatNumber(variant.minStock)}</td>
                      <td className="px-3 py-2">
                        <Badge variant={variant.isActive ? 'success' : 'default'}>
                          {variant.isActive ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Modal>
  );
};

ProductDetailModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  product: PropTypes.object,
};

ProductDetailModal.defaultProps = { product: null };

export default ProductDetailModal;