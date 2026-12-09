
import { useState } from 'react';

import { Button } from '@shared/components/atoms';

import {
  useWarehouses,
  useCreateWarehouse,
  useUpdateWarehouse,
  useSetDefaultWarehouse,
  useSetWarehouseStatus,
} from '../../hooks/useWarehouses';

const WarehouseManagement = ({ storeId }) => {
  const {
    data: warehouses = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useWarehouses(storeId);

  const createMutation = useCreateWarehouse();
  const updateMutation = useUpdateWarehouse();
  const defaultMutation = useSetDefaultWarehouse();
  const statusMutation = useSetWarehouseStatus();

  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [formError, setFormError] = useState('');

  const isBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    defaultMutation.isPending ||
    statusMutation.isPending;

  const handleCreate = async (event) => {
    event.preventDefault();
    setFormError('');

    if (!newName.trim()) {
      setFormError('Nama gudang wajib diisi.');
      return;
    }

    try {
      await createMutation.mutateAsync({
        storeId,
        warehouse_name: newName.trim(),
      });

      setNewName('');
    } catch (err) {
      setFormError(
        err?.response?.data?.message ||
          err?.message ||
          'Gagal menambahkan gudang.'
      );
    }
  };

  const startEdit = (warehouse) => {
    setEditingId(warehouse.warehouse_id);
    setEditingName(warehouse.warehouse_name);
    setFormError('');
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    setFormError('');

    if (!editingName.trim()) {
      setFormError('Nama gudang wajib diisi.');
      return;
    }

    try {
      await updateMutation.mutateAsync({
        warehouseId: editingId,
        warehouse_name: editingName.trim(),
      });

      setEditingId(null);
      setEditingName('');
    } catch (err) {
      setFormError(
        err?.response?.data?.message ||
          err?.message ||
          'Gagal memperbarui nama gudang.'
      );
    }
  };

  const handleSetDefault = async (warehouseId) => {
    setFormError('');

    try {
      await defaultMutation.mutateAsync(warehouseId);
    } catch (err) {
      setFormError(
        err?.response?.data?.message ||
          err?.message ||
          'Gagal mengubah gudang utama.'
      );
    }
  };

  const handleStatus = async (warehouse) => {
    setFormError('');

    const nextStatus = Number(warehouse.is_active) === 1 ? 0 : 1;

    try {
      await statusMutation.mutateAsync({
        warehouseId: warehouse.warehouse_id,
        is_active: nextStatus,
      });
    } catch (err) {
      setFormError(
        err?.response?.data?.message ||
          err?.message ||
          'Gagal mengubah status gudang.'
      );
    }
  };

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-sm">
      <div className="flex flex-col justify-between gap-3 border-b border-orange-100 p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Manajemen Gudang
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Kelola gudang yang digunakan oleh toko ini.
          </p>
        </div>

        <div className="rounded-xl bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-600">
          {warehouses.length} Gudang
        </div>
      </div>

      <div className="space-y-4 p-5 sm:p-6">
        <form
          onSubmit={handleCreate}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Contoh: Gudang Cabang"
            disabled={isBusy}
            className="min-w-0 flex-1 rounded-xl border border-orange-100 px-4 py-2.5 text-sm outline-none focus:border-orange-300 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50"
          />

          <Button
            type="submit"
            variant="primary"
            disabled={isBusy}
            loading={createMutation.isPending}
          >
            + Tambah Gudang
          </Button>
        </form>

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {formError}
          </div>
        )}

        {isLoading && (
          <p className="py-6 text-center text-sm text-slate-500">
            Memuat daftar gudang...
          </p>
        )}

        {isError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p>
              {error?.response?.data?.message ||
                error?.message ||
                'Gagal mengambil daftar gudang.'}
            </p>

            <button
              type="button"
              onClick={() => refetch()}
              className="mt-2 font-semibold underline"
            >
              Coba lagi
            </button>
          </div>
        )}

        {!isLoading && !isError && warehouses.length === 0 && (
          <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/40 p-7 text-center">
            <p className="text-3xl">🏬</p>
            <p className="mt-2 font-semibold text-slate-800">
              Belum ada data gudang
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Tambahkan gudang untuk toko ini.
            </p>
          </div>
        )}

        {!isLoading && !isError && warehouses.length > 0 && (
          <div className="space-y-3">
            {warehouses.map((warehouse) => {
              const isDefault = Number(warehouse.is_default) === 1;
              const isActive = Number(warehouse.is_active) === 1;
              const isEditing =
                String(editingId) === String(warehouse.warehouse_id);

              return (
                <div
                  key={warehouse.warehouse_id}
                  className="rounded-xl border border-slate-100 p-4 transition hover:border-orange-200"
                >
                  {isEditing ? (
                    <form
                      onSubmit={handleUpdate}
                      className="flex flex-col gap-3 sm:flex-row"
                    >
                      <input
                        autoFocus
                        value={editingName}
                        onChange={(event) =>
                          setEditingName(event.target.value)
                        }
                        className="min-w-0 flex-1 rounded-lg border border-orange-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-100"
                      />

                      <div className="flex gap-2">
                        <Button
                          type="submit"
                          size="sm"
                          disabled={isBusy}
                          loading={updateMutation.isPending}
                        >
                          Simpan
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingId(null);
                            setEditingName('');
                          }}
                        >
                          Batal
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-xl">
                          🏬
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-slate-800">
                              {warehouse.warehouse_name}
                            </h3>

                            {isDefault && (
                              <span className="rounded-full bg-orange-100 px-2.5 py-1 text-[10px] font-bold text-orange-700">
                                GUDANG UTAMA
                              </span>
                            )}

                            <span
                              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                                isActive
                                  ? 'bg-green-50 text-green-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {isActive ? 'Aktif' : 'Tidak Aktif'}
                            </span>
                          </div>

                          <p className="mt-1 text-xs text-slate-400">
                            ID Gudang: {warehouse.warehouse_id}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => startEdit(warehouse)}
                        >
                          Ubah Nama
                        </Button>

                        {!isDefault && isActive && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            loading={defaultMutation.isPending}
                            onClick={() =>
                              handleSetDefault(warehouse.warehouse_id)
                            }
                          >
                            Jadikan Utama
                          </Button>
                        )}

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isBusy || isDefault}
                          onClick={() => handleStatus(warehouse)}
                        >
                          {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default WarehouseManagement;
