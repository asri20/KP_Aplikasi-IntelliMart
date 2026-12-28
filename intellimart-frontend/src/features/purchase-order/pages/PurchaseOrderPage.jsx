import React, { useState, useEffect } from 'react';
import {
  createPurchaseOrder,
  receivePOItem,
  getPurchaseOrders,
  getPODetail,
  getSuppliers,
  getProductVariants,
} from '../api/poApi';

const STORE_ID = 1;
const USER_ID = 1;

// ==========================================
// DEFINISI TIPE (JSDoc)
// ==========================================

/**
 * @typedef {Object} ProductVariant
 * @property {number|string} [id]
 * @property {number|string} [variant_id]
 * @property {string} [product_name]
 * @property {string} [variant_name]
 * @property {string} [name]
 * @property {string} [sku]
 * @property {number|string} [cost_price]
 * @property {number|string} [price]
 */

/**
 * @typedef {Object} Supplier
 * @property {number|string} [id]
 * @property {number|string} [supplier_id]
 * @property {string} [name]
 * @property {string} [supplier_name]
 */

/**
 * @typedef {Object} PurchaseOrder
 * @property {number|string} [po_id]
 * @property {number|string} [id]
 * @property {string} [po_number]
 * @property {number|string} [supplier_id]
 * @property {string} [supplier_name]
 * @property {string} [status]
 */

/**
 * @typedef {Object} PODetailItem
 * @property {number|string} [po_detail_id]
 * @property {number|string} [po_id]
 * @property {string} [po_number]
 * @property {number|string} [variant_id]
 * @property {string} [variant_name]
 * @property {string} [product_name]
 * @property {string} [sku]
 * @property {number|string} [qty_ordered]
 * @property {number|string} [qty_received]
 * @property {number|string} [unit_price]
 */

/**
 * @typedef {Object} FormItem
 * @property {number} _key
 * @property {string} variant_id
 * @property {number|string} qty_ordered
 * @property {number|string} unit_price
 */

/**
 * @typedef {Object} UiMessage
 * @property {string} type
 * @property {string} text
 */

// Helper ID varian
/** @param {ProductVariant | null | undefined} variant */
const getVariantId = (variant) =>
  variant?.id ?? variant?.variant_id ?? '';

// Helper harga modal
/** @param {ProductVariant | null | undefined} variant */
const getVariantPrice = (variant) =>
  Number(variant?.cost_price ?? variant?.price ?? 0);

// Helper ID supplier
/** @param {Supplier | null | undefined} supplier */
const getSupplierId = (supplier) =>
  supplier?.id ?? supplier?.supplier_id ?? '';

// Helper pesan error dari API / Error biasa
/**
 * @param {unknown} err
 * @param {boolean} [withMessageField]
 * @returns {string}
 */
const getApiErrorText = (err, withMessageField = true) => {
  const e = /** @type {any} */ (err);

  if (withMessageField) {
    return (
      e?.response?.data?.error ||
      e?.response?.data?.message ||
      e?.message
    );
  }

  return e?.response?.data?.error || e?.message;
};

export default function PurchaseOrderPage() {
  // ==========================================
  // STATE MASTER DATA
  // ==========================================
  const [poList, setPoList] = useState(
    /** @type {PurchaseOrder[]} */ ([])
  );
  const [suppliers, setSuppliers] = useState(
    /** @type {Supplier[]} */ ([])
  );
  const [variants, setVariants] = useState(
    /** @type {ProductVariant[]} */ ([])
  );

  // ==========================================
  // STATE DETAIL PO
  // ==========================================
  const [poDetails, setPoDetails] = useState(
    /** @type {Record<string, PODetailItem[]>} */ ({})
  );
  const [loadingDetails, setLoadingDetails] = useState(
    /** @type {Record<string, boolean>} */ ({})
  );

  // ==========================================
  // STATE UI
  // ==========================================
  const [loading, setLoading] = useState(false);
  const [masterLoading, setMasterLoading] = useState(true);
  const [message, setMessage] = useState(
    /** @type {UiMessage} */ ({
      type: '',
      text: '',
    })
  );

  const [filterStatus, setFilterStatus] = useState('ALL');
  const [expandedPoId, setExpandedPoId] = useState(
    /** @type {number|string|null} */ (null)
  );

  // ==========================================
  // STATE FORM PO
  // ==========================================
  const [supplierId, setSupplierId] = useState('');

  const [expectedDate, setExpectedDate] = useState(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0]
  );

  const [items, setItems] = useState(
    /** @type {FormItem[]} */ ([
      {
        _key: Date.now(),
        variant_id: '',
        qty_ordered: 10,
        unit_price: 0,
      },
    ])
  );

  // ==========================================
  // STATE PENERIMAAN BARANG
  // ==========================================
  const [selectedItemForReceive, setSelectedItemForReceive] =
    useState(/** @type {PODetailItem | null} */ (null));

  const [receiveQty, setReceiveQty] = useState('');

  // ==========================================
  // RESET FORM PO
  // ==========================================
  /**
   * @param {Supplier[]} [supplierList]
   * @param {ProductVariant[]} [variantList]
   */
  const resetPoForm = (
    supplierList = suppliers,
    variantList = variants
  ) => {
    const firstSupplier = supplierList[0];

    setSupplierId(
      firstSupplier ? String(getSupplierId(firstSupplier)) : ''
    );

    const firstVariant = variantList[0];

    if (firstVariant) {
      setItems([
        {
          _key: Date.now(),
          variant_id: String(getVariantId(firstVariant)),
          qty_ordered: 10,
          unit_price: getVariantPrice(firstVariant),
        },
      ]);
    } else {
      setItems([
        {
          _key: Date.now(),
          variant_id: '',
          qty_ordered: 10,
          unit_price: 0,
        },
      ]);
    }

    setExpectedDate(
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0]
    );
  };

  // ==========================================
  // FETCH MASTER DATA
  // ==========================================
  const loadInitialData = async () => {
    setMasterLoading(true);

    try {
      // Menggunakan allSettled agar kegagalan satu API
      // tidak menghentikan pengambilan data API lainnya.
      const results = await Promise.allSettled([
        getPurchaseOrders(STORE_ID),
        getSuppliers(),
        getProductVariants(STORE_ID),
      ]);

      const [poResult, supplierResult, variantResult] = results;

      /** @type {any} */
      const fetchedPOs =
        poResult.status === 'fulfilled'
          ? poResult.value
          : [];

      /** @type {any} */
      const fetchedSuppliers =
        supplierResult.status === 'fulfilled'
          ? supplierResult.value
          : [];

      /** @type {any} */
      const fetchedVariants =
        variantResult.status === 'fulfilled'
          ? variantResult.value
          : [];

      /** @type {PurchaseOrder[]} */
      const safePOs = Array.isArray(fetchedPOs) ? fetchedPOs : [];

      /** @type {Supplier[]} */
      const safeSuppliers = Array.isArray(fetchedSuppliers)
        ? fetchedSuppliers
        : [];

      /** @type {ProductVariant[]} */
      const safeVariants = Array.isArray(fetchedVariants)
        ? fetchedVariants
        : [];

      setPoList(safePOs);
      setSuppliers(safeSuppliers);
      setVariants(safeVariants);

      resetPoForm(safeSuppliers, safeVariants);

      // Tampilkan informasi jika ada API yang gagal.
      /** @type {string[]} */
      const failedAPIs = [];

      if (poResult.status === 'rejected') {
        console.error('Gagal mengambil daftar PO:', poResult.reason);
        failedAPIs.push('daftar PO');
      }

      if (supplierResult.status === 'rejected') {
        console.error(
          'Gagal mengambil supplier:',
          supplierResult.reason
        );
        failedAPIs.push('supplier');
      }

      if (variantResult.status === 'rejected') {
        console.error(
          'Gagal mengambil varian:',
          variantResult.reason
        );
        failedAPIs.push('varian produk');
      }

      if (failedAPIs.length > 0) {
        setMessage({
          type: 'error',
          text: `Gagal mengambil data: ${failedAPIs.join(', ')}. Periksa koneksi backend.`,
        });
      } else if (safeVariants.length === 0) {
        setMessage({
          type: 'error',
          text: 'Data varian produk belum tersedia untuk toko ini.',
        });
      }
    } catch (err) {
      console.error('Gagal memuat data awal:', err);

      setMessage({
        type: 'error',
        text: 'Gagal terhubung ke Database Backend.',
      });
    } finally {
      setMasterLoading(false);
    }
  };

  // ==========================================
  // REFRESH DAFTAR PO
  // ==========================================
  const refreshPOList = async () => {
    try {
      /** @type {any} */
      const fetchedPOs = await getPurchaseOrders(STORE_ID);

      setPoList(Array.isArray(fetchedPOs) ? fetchedPOs : []);
    } catch (err) {
      console.error('Gagal refresh daftar PO:', err);
    }
  };

  // ==========================================
  // INITIAL EFFECT
  // ==========================================
  useEffect(() => {
    loadInitialData();
  }, []);

  // ==========================================
  // FORM MULTI ITEM
  // ==========================================
  const handleAddItemRow = () => {
    const defaultVariant = variants[0];

    setItems((prev) => [
      ...prev,
      {
        _key: Date.now() + Math.random(),
        variant_id: defaultVariant
          ? String(getVariantId(defaultVariant))
          : '',
        qty_ordered: 1,
        unit_price: defaultVariant
          ? getVariantPrice(defaultVariant)
          : 0,
      },
    ]);
  };

  /** @param {number} index */
  const handleRemoveItemRow = (index) => {
    if (items.length === 1) return;

    setItems((prev) =>
      prev.filter((_, i) => i !== index)
    );
  };

  // ==========================================
  // PILIH VARIAN PRODUK
  // ==========================================
  /**
   * @param {number} index
   * @param {string} selectedVarId
   */
  const handleVariantSelect = (index, selectedVarId) => {
    const foundVariant = variants.find(
      (variant) =>
        String(getVariantId(variant)) === String(selectedVarId)
    );

    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;

        return {
          ...item,
          variant_id: selectedVarId,
          unit_price: foundVariant
            ? getVariantPrice(foundVariant)
            : item.unit_price,
        };
      })
    );
  };

  // ==========================================
  // INPUT QTY DAN HARGA
  // ==========================================
  /**
   * @param {number} index
   * @param {'qty_ordered' | 'unit_price'} field
   * @param {string} value
   */
  const handleItemChange = (index, field, value) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;

        return {
          ...item,
          [field]:
            value === ''
              ? ''
              : Number(value),
        };
      })
    );
  };

  // ==========================================
  // HITUNG TOTAL PO
  // ==========================================
  const totalPOAmount = items.reduce(
    (sum, item) =>
      sum +
      (Number(item.qty_ordered) || 0) *
        (Number(item.unit_price) || 0),
    0
  );

  // ==========================================
  // FORMAT RUPIAH
  // ==========================================
  /** @param {number|string|null|undefined} value */
  const formatRupiah = (value) =>
    Number(value || 0).toLocaleString('id-ID');

  // ==========================================
  // HELPER NAMA SUPPLIER
  // ==========================================
  /** @param {PurchaseOrder} po */
  const getSupplierDisplayName = (po) => {
    if (po.supplier_name) return po.supplier_name;

    const found = suppliers.find(
      (supplier) =>
        String(getSupplierId(supplier)) ===
        String(po.supplier_id)
    );

    return found
      ? found.name ||
          found.supplier_name ||
          `Supplier #${po.supplier_id}`
      : `Supplier #${po.supplier_id}`;
  };

  // ==========================================
  // HELPER NAMA VARIAN
  // ==========================================
  /** @param {PODetailItem | null | undefined} item */
  const getVariantDisplayName = (item) => {
    if (!item) return '-';

    if (item.product_name && item.variant_name) {
      return `${item.product_name} - ${item.variant_name}`;
    }

    if (item.variant_name) return item.variant_name;

    const found = variants.find(
      (variant) =>
        String(getVariantId(variant)) ===
        String(item.variant_id)
    );

    if (!found) {
      return `Variant #${item.variant_id}`;
    }

    return `${found.product_name || 'Produk'} - ${
      found.variant_name || found.name || 'Varian'
    }`;
  };

  // ==========================================
  // SUBMIT PEMBUATAN PO
  // ==========================================
  /** @param {React.FormEvent<HTMLFormElement>} e */
  const handleCreatePO = async (e) => {
    e.preventDefault();

    setMessage({
      type: '',
      text: '',
    });

    if (!supplierId) {
      setMessage({
        type: 'error',
        text: 'Silakan pilih Supplier.',
      });
      return;
    }

    if (variants.length === 0) {
      setMessage({
        type: 'error',
        text: 'Tidak ada varian produk yang tersedia.',
      });
      return;
    }

    const hasInvalid = items.some(
      (item) =>
        !item.variant_id ||
        Number(item.qty_ordered) <= 0 ||
        Number(item.unit_price) < 0 ||
        item.qty_ordered === ''
    );

    if (hasInvalid) {
      setMessage({
        type: 'error',
        text: 'Pastikan varian dipilih, Qty lebih dari 0, dan harga tidak negatif.',
      });
      return;
    }

    setLoading(true);

    try {
      // Payload mengikuti routes/purchaseOrder.js
      const payload = {
        po_number: `PO-${Date.now()}`,
        store_id: STORE_ID,
        supplier_id: Number(supplierId),
        created_by: USER_ID,
        expected_date: expectedDate,
        items: items.map((item) => ({
          variant_id: Number(item.variant_id),
          qty_ordered: Number(item.qty_ordered),
          unit_price: Number(item.unit_price),
        })),
      };

      console.log('Payload Create PO:', payload);

      await createPurchaseOrder(payload);

      setMessage({
        type: 'success',
        text: 'Purchase Order baru berhasil dibuat!',
      });

      resetPoForm();
      await refreshPOList();
    } catch (err) {
      console.error('Gagal membuat PO:', err);

      setMessage({
        type: 'error',
        text: `Gagal simpan PO: ${getApiErrorText(err)}`,
      });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // EXPAND DAN AMBIL DETAIL PO
  // ==========================================
  /** @param {number|string} poId */
  const toggleExpandPo = async (poId) => {
    if (expandedPoId === poId) {
      setExpandedPoId(null);
      return;
    }

    setExpandedPoId(poId);

    if (poDetails[poId]) return;

    try {
      setLoadingDetails((prev) => ({
        ...prev,
        [poId]: true,
      }));

      /** @type {any} */
      const res = await getPODetail(poId);

      if (res && Array.isArray(res.items)) {
        setPoDetails((prev) => ({
          ...prev,
          [poId]: res.items,
        }));
      } else {
        setPoDetails((prev) => ({
          ...prev,
          [poId]: [],
        }));
      }
    } catch (err) {
      console.error(
        `Gagal mengambil detail PO #${poId}:`,
        err
      );

      setMessage({
        type: 'error',
        text: `Gagal mengambil detail PO: ${getApiErrorText(
          err,
          false
        )}`,
      });
    } finally {
      setLoadingDetails((prev) => ({
        ...prev,
        [poId]: false,
      }));
    }
  };

  // ==========================================
  // REFRESH DETAIL PO
  // ==========================================
  /** @param {number|string} poId */
  const refreshSinglePODetail = async (poId) => {
    try {
      /** @type {any} */
      const res = await getPODetail(poId);

      if (res && Array.isArray(res.items)) {
        setPoDetails((prev) => ({
          ...prev,
          [poId]: res.items,
        }));
      }
    } catch (err) {
      console.error(
        `Gagal refresh detail PO #${poId}:`,
        err
      );
    }
  };

  // ==========================================
  // SUBMIT PENERIMAAN BARANG
  // ==========================================
  /** @param {React.FormEvent<HTMLFormElement>} e */
  const handleReceiveBarang = async (e) => {
    e.preventDefault();

    if (!selectedItemForReceive) return;

    const qty = Number(receiveQty);

    if (
      receiveQty === '' ||
      !Number.isFinite(qty) ||
      qty <= 0
    ) {
      setMessage({
        type: 'error',
        text: 'Jumlah barang diterima harus lebih dari 0.',
      });
      return;
    }

    const orderedQty = Number(
      selectedItemForReceive.qty_ordered || 0
    );

    const receivedQty = Number(
      selectedItemForReceive.qty_received || 0
    );

    const remainingQty = orderedQty - receivedQty;

    if (qty > remainingQty) {
      setMessage({
        type: 'error',
        text: `Jumlah penerimaan melebihi sisa pesanan. Sisa barang: ${remainingQty}.`,
      });
      return;
    }

    const detailId = Number(
      selectedItemForReceive.po_detail_id
    );

    if (!detailId) {
      setMessage({
        type: 'error',
        text: 'Gagal: po_detail_id tidak valid.',
      });
      return;
    }

    setLoading(true);
    setMessage({
      type: '',
      text: '',
    });

    try {
      // Backend menggunakan penambahan qty_received
      // sehingga yang dikirim adalah jumlah penerimaan baru.
      await receivePOItem({
        po_detail_id: detailId,
        qty_received: qty,
        user_id: USER_ID,
      });

      const activePoId = selectedItemForReceive.po_id;

      setSelectedItemForReceive(null);
      setReceiveQty('');

      await refreshPOList();

      if (activePoId) {
        await refreshSinglePODetail(activePoId);
      }

      setMessage({
        type: 'success',
        text: `Berhasil menerima ${qty} unit barang!`,
      });
    } catch (err) {
      console.error('Error receivePOItem:', err);

      setMessage({
        type: 'error',
        text: `Gagal proses penerimaan: ${getApiErrorText(err)}`,
      });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // FILTER DAFTAR PO
  // ==========================================
  const filteredPOList = poList.filter((po) => {
    const statusUpper = String(
      po.status || ''
    ).toUpperCase();

    if (filterStatus === 'ALL') return true;

    if (filterStatus === 'PARTIALLY_RECEIVED') {
      return (
        statusUpper === 'PARTIALLY_RECEIVED' ||
        statusUpper === 'PARTIAL'
      );
    }

    return statusUpper === filterStatus.toUpperCase();
  });

  // ==========================================
  // STATUS BADGE
  // ==========================================
  /** @param {string | undefined} status */
  const getStatusBadge = (status) => {
    const formattedStatus = String(
      status || ''
    ).toUpperCase();

    switch (formattedStatus) {
      case 'RECEIVED':
        return (
          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-full dark:bg-emerald-900/30 dark:text-emerald-400">
            RECEIVED
          </span>
        );

      case 'PARTIALLY_RECEIVED':
      case 'PARTIAL':
        return (
          <span className="px-2.5 py-1 bg-amber-100 text-amber-800 text-xs font-semibold rounded-full dark:bg-amber-900/30 dark:text-amber-400">
            PARTIAL
          </span>
        );

      default:
        return (
          <span className="px-2.5 py-1 bg-zinc-100 text-zinc-800 text-xs font-semibold rounded-full dark:bg-zinc-700 dark:text-zinc-300">
            {formattedStatus || 'DRAFT'}
          </span>
        );
    }
  };

  // ==========================================
  // LOADING
  // ==========================================
  if (masterLoading) {
    return (
      <div className="p-8 text-center text-zinc-500 animate-pulse">
        Menghubungkan ke Database & Mengambil Master Data...
      </div>
    );
  }

  // ==========================================
  // RENDER
  // ==========================================
  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div>
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          Modul Purchase Order & Penerimaan Stok
        </h1>

        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Kelola pengadaan barang ke supplier dan pencatatan
          penerimaan fisik gudang.
        </p>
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

      {/* MASTER DATA INFORMATION */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800">
          <p className="text-xs text-zinc-500">
            Supplier tersedia
          </p>
          <p className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {suppliers.length}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800">
          <p className="text-xs text-zinc-500">
            Varian produk tersedia
          </p>
          <p className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {variants.length}
          </p>
        </div>
      </div>

      {/* CONTAINER UTAMA */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ==================================
            PANEL FORM PEMBUATAN PO
        ================================== */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-sm space-y-5">

          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 border-b pb-3 border-zinc-200 dark:border-zinc-700">
            1. Buat Dokumen Purchase Order (PO)
          </h2>

          <form
            onSubmit={handleCreatePO}
            className="space-y-4"
          >
            {/* SUPPLIER DAN TANGGAL */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
                  Pilih Supplier
                </label>

                <select
                  value={supplierId}
                  onChange={(e) =>
                    setSupplierId(e.target.value)
                  }
                  className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 dark:text-zinc-100"
                  required
                >
                  <option value="">
                    -- Pilih Supplier --
                  </option>

                  {suppliers.map((sup) => {
                    const sId = getSupplierId(sup);

                    return (
                      <option key={sId} value={sId}>
                        {sup.name ||
                          sup.supplier_name ||
                          `Supplier #${sId}`}
                      </option>
                    );
                  })}
                </select>

                {suppliers.length === 0 && (
                  <p className="text-xs text-red-500 mt-1">
                    Data supplier belum tersedia.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
                  Estimasi Tiba (Expected Date)
                </label>

                <input
                  type="date"
                  value={expectedDate}
                  onChange={(e) =>
                    setExpectedDate(e.target.value)
                  }
                  className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 dark:text-zinc-100"
                  required
                />
              </div>
            </div>

            {/* DAFTAR BARANG */}
            <div className="space-y-3 pt-2">

              <div className="flex justify-between items-center">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
                  Daftar Barang Pesanan
                </label>

                <button
                  type="button"
                  onClick={handleAddItemRow}
                  disabled={variants.length === 0}
                  className="text-xs text-brand-600 dark:text-brand-400 font-semibold hover:underline disabled:opacity-40"
                >
                  + Tambah Baris Barang
                </button>
              </div>

              {items.map((item, index) => (
                <div
                  key={item._key || index}
                  className="grid grid-cols-12 gap-2 items-center bg-zinc-50 dark:bg-zinc-900/50 p-3 rounded-lg border border-zinc-200 dark:border-zinc-700"
                >

                  {/* DROPDOWN VARIAN */}
                  <div className="col-span-12 md:col-span-5">
                    <span className="text-[10px] text-zinc-400 block mb-0.5">
                      Nama Produk / Varian
                    </span>

                    <select
                      value={item.variant_id}
                      onChange={(e) =>
                        handleVariantSelect(
                          index,
                          e.target.value
                        )
                      }
                      className="w-full p-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded text-sm dark:text-zinc-100"
                      required
                    >
                      <option value="">
                        -- Pilih Varian --
                      </option>

                      {variants.map((v) => {
                        const vId = getVariantId(v);

                        return (
                          <option key={vId} value={vId}>
                            {v.product_name
                              ? `${v.product_name} - ${v.variant_name} (${v.sku})`
                              : `${v.variant_name || v.name} (${v.sku || vId})`}
                          </option>
                        );
                      })}
                    </select>

                    {variants.length === 0 && (
                      <p className="text-xs text-red-500 mt-1">
                        Tidak ada varian untuk toko ini.
                      </p>
                    )}
                  </div>

                  {/* QTY */}
                  <div className="col-span-4 md:col-span-3">
                    <span className="text-[10px] text-zinc-400 block mb-0.5">
                      Qty Pesan
                    </span>

                    <input
                      type="number"
                      min="1"
                      value={item.qty_ordered}
                      onChange={(e) =>
                        handleItemChange(
                          index,
                          'qty_ordered',
                          e.target.value
                        )
                      }
                      className="w-full p-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded text-sm dark:text-zinc-100"
                      required
                    />
                  </div>

                  {/* HARGA BELI */}
                  <div className="col-span-6 md:col-span-3">
                    <span className="text-[10px] text-zinc-400 block mb-0.5">
                      Harga Beli (@Rp)
                    </span>

                    <input
                      type="number"
                      min="0"
                      value={item.unit_price}
                      onChange={(e) =>
                        handleItemChange(
                          index,
                          'unit_price',
                          e.target.value
                        )
                      }
                      className="w-full p-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded text-sm dark:text-zinc-100"
                      required
                    />
                  </div>

                  {/* HAPUS BARIS */}
                  <div className="col-span-2 md:col-span-1 text-right pt-4">
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          handleRemoveItemRow(index)
                        }
                        className="text-red-500 hover:text-red-700 text-sm font-bold"
                        title="Hapus item"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* INFORMASI SKU */}
                  {item.variant_id && (
                    <div className="col-span-12 text-[10px] text-zinc-400">
                      SKU:{' '}
                      {variants.find(
                        (v) =>
                          String(getVariantId(v)) ===
                          String(item.variant_id)
                      )?.sku || '-'}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* TOTAL PO */}
            <div className="flex justify-between items-center p-3 bg-brand-50 dark:bg-brand-950/20 rounded-lg text-brand-900 dark:text-brand-200">
              <span className="text-sm font-semibold">
                Total Estimasi Nilai PO:
              </span>

              <span className="text-lg font-bold">
                Rp {formatRupiah(totalPOAmount)}
              </span>
            </div>

            {/* SUBMIT */}
            <button
              type="submit"
              disabled={
                loading ||
                variants.length === 0 ||
                suppliers.length === 0
              }
              className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-lg shadow transition disabled:opacity-50"
            >
              {loading
                ? 'Menyimpan...'
                : 'Kirim & Terbitkan PO'}
            </button>
          </form>
        </div>

        {/* ==================================
            PANEL PENERIMAAN BARANG
        ================================== */}
        <div className="bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-sm space-y-4">

          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 border-b pb-3 border-zinc-200 dark:border-zinc-700">
            2. Form Penerimaan Fisik
          </h2>

          {selectedItemForReceive ? (
            <form
              onSubmit={handleReceiveBarang}
              className="space-y-4 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 rounded-lg border border-emerald-200 dark:border-emerald-800"
            >

              <div className="text-xs space-y-2 text-zinc-700 dark:text-zinc-300">

                <p>
                  <strong>No. PO:</strong>{' '}
                  <span className="font-mono text-brand-600 dark:text-brand-400 font-bold">
                    {selectedItemForReceive.po_number || '-'}
                  </span>
                </p>

                <p>
                  <strong>Detail ID:</strong>{' '}
                  <span className="font-mono text-emerald-600 font-bold">
                    #{selectedItemForReceive.po_detail_id}
                  </span>
                </p>

                <p>
                  <strong>Produk:</strong>{' '}
                  {getVariantDisplayName(
                    selectedItemForReceive
                  )}
                </p>

                <p>
                  <strong>Qty Dipesan:</strong>{' '}
                  {selectedItemForReceive.qty_ordered}
                </p>

                <p>
                  <strong>Sudah Diterima:</strong>{' '}
                  {selectedItemForReceive.qty_received || 0}
                </p>

                <p>
                  <strong>Sisa Pesanan:</strong>{' '}
                  {Number(
                    selectedItemForReceive.qty_ordered || 0
                  ) -
                    Number(
                      selectedItemForReceive.qty_received || 0
                    )}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase mb-1">
                  Jumlah Barang Diterima
                </label>

                <input
                  type="number"
                  min="1"
                  max={
                    Number(
                      selectedItemForReceive.qty_ordered || 0
                    ) -
                    Number(
                      selectedItemForReceive.qty_received || 0
                    )
                  }
                  value={receiveQty}
                  onChange={(e) =>
                    setReceiveQty(e.target.value)
                  }
                  placeholder="Masukkan Qty Diterima"
                  className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 dark:text-zinc-100"
                  required
                />
              </div>

              <div className="flex gap-2">

                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-lg shadow transition disabled:opacity-50"
                >
                  {loading
                    ? 'Menyimpan...'
                    : 'Konfirmasi Penerimaan'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedItemForReceive(null);
                    setReceiveQty('');
                  }}
                  className="px-3 py-2 bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-sm rounded-lg hover:bg-zinc-300 transition"
                >
                  Batal
                </button>
              </div>
            </form>
          ) : (
            <div className="p-6 text-center border-2 border-dashed border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-400">
              <p className="text-sm">
                Klik tombol{' '}
                <strong>"Lihat Item / Terima"</strong>{' '}
                pada riwayat PO untuk memproses penerimaan
                fisik barang.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ======================================
          MONITORING DAN RIWAYAT PO
      ====================================== */}
      <div className="bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-sm space-y-4">

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">

          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            3. Monitoring & Riwayat Purchase Order
          </h2>

          <div className="flex items-center gap-2 text-xs flex-wrap">
            <span className="text-zinc-500">
              Filter Status:
            </span>

            {[
              'ALL',
              'DRAFT',
              'PARTIALLY_RECEIVED',
              'RECEIVED',
            ].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1 rounded-full font-medium transition ${
                  filterStatus === st
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-zinc-100 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* TABEL PO */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">

            <thead className="bg-zinc-100 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300 text-xs uppercase tracking-wider">
              <tr>
                <th className="p-3">No. PO</th>
                <th className="p-3">Supplier</th>
                <th className="p-3">Status Dokumen</th>
                <th className="p-3 text-right">
                  Detail & Aksi
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-700">

              {filteredPOList.length > 0 ? (
                filteredPOList.map((po) => {
                  const poId = /** @type {number|string} */ (
                    po.po_id || po.id
                  );

                  return (
                    <React.Fragment key={poId}>

                      {/* HEADER PO */}
                      <tr className="hover:bg-zinc-50 dark:hover:bg-zinc-700/40">

                        <td className="p-3 font-mono font-medium text-brand-600 dark:text-brand-400">
                          {po.po_number}
                        </td>

                        <td className="p-3">
                          {getSupplierDisplayName(po)}
                        </td>

                        <td className="p-3">
                          {getStatusBadge(po.status)}
                        </td>

                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              toggleExpandPo(poId)
                            }
                            className="px-3 py-1 bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded hover:bg-zinc-300 transition"
                          >
                            {expandedPoId === poId
                              ? 'Sembunyikan Item'
                              : 'Lihat Item / Terima'}
                          </button>
                        </td>
                      </tr>

                      {/* DETAIL ITEM PO */}
                      {expandedPoId === poId && (
                        <tr>
                          <td
                            colSpan={4}
                            className="p-4 bg-zinc-50 dark:bg-zinc-900/60 border-y border-zinc-200 dark:border-zinc-700"
                          >
                            <div className="space-y-3">

                              <h4 className="text-xs font-bold uppercase text-zinc-500 tracking-wider">
                                Daftar Item Pesanan (PO #
                                {po.po_number})
                              </h4>

                              {loadingDetails[poId] ? (
                                <p className="text-xs text-zinc-400 animate-pulse">
                                  Mengambil detail barang dari database...
                                </p>
                              ) : poDetails[poId] &&
                                poDetails[poId].length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">

                                  {poDetails[poId].map((item) => {
                                    const ordered = Number(
                                      item.qty_ordered || 0
                                    );

                                    const received = Number(
                                      item.qty_received || 0
                                    );

                                    const remaining =
                                      ordered - received;

                                    const fullyReceived =
                                      remaining <= 0;

                                    return (
                                      <div
                                        key={item.po_detail_id}
                                        className="p-3 bg-white dark:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-700 flex justify-between items-center gap-3 text-xs"
                                      >

                                        <div className="min-w-0">
                                          <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                                            {getVariantDisplayName(
                                              item
                                            )}
                                          </p>

                                          <p className="text-zinc-500 mt-1">
                                            Qty Pesan: {ordered}
                                          </p>

                                          <p className="text-zinc-500">
                                            Diterima: {received}
                                          </p>

                                          <p className="text-zinc-500">
                                            Sisa: {remaining}
                                          </p>

                                          {item.sku && (
                                            <p className="text-zinc-400 mt-1">
                                              SKU: {item.sku}
                                            </p>
                                          )}
                                        </div>

                                        {!fullyReceived && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedItemForReceive({
                                                ...item,
                                                po_id: poId,
                                                po_number: po.po_number,
                                              });

                                              setReceiveQty('');
                                              setMessage({
                                                type: '',
                                                text: '',
                                              });
                                            }}
                                            className="shrink-0 px-2.5 py-1 bg-emerald-600 text-white text-[11px] font-semibold rounded hover:bg-emerald-700 transition"
                                          >
                                            Terima Item
                                          </button>
                                        )}

                                        {fullyReceived && (
                                          <span className="shrink-0 text-emerald-600 font-semibold">
                                            Lengkap
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-xs text-zinc-500">
                                  Belum ada item terdaftar pada PO ini.
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={4}
                    className="p-6 text-center text-zinc-500"
                  >
                    Belum ada dokumen PO yang sesuai dari Database.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}