
import { useState } from 'react';
import PropTypes from 'prop-types';

import { Button } from '@shared/components/atoms';
import { FormField, Modal } from '@shared/components/molecules';

import { useCreateStore } from '../../hooks/useStores';

const EMPTY_FORM = {
  name: '',
  location: '',
  phone: '',
};

const CreateStoreModal = ({ isOpen, onClose }) => {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');

  const createStore = useCreateStore();

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleClose = () => {
    if (createStore.isPending) return;

    setForm(EMPTY_FORM);
    setError('');
    onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!form.name.trim()) {
      setError('Nama toko wajib diisi.');
      return;
    }

    if (!form.location.trim()) {
      setError('Alamat toko wajib diisi.');
      return;
    }

    try {
      await createStore.mutateAsync(form);

      setForm(EMPTY_FORM);
      setError('');
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Gagal membuat toko. Silakan coba lagi.'
      );
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Tambah Toko Baru"
      description="Toko akan terhubung dengan akun Owner Anda. Gudang Utama akan dibuat secara otomatis."
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-4"
        noValidate
      >
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <FormField
          label="Nama Toko"
          name="name"
          value={form.name}
          onChange={handleChange}
          placeholder="IntelliMart Dago"
          fullWidth
        />

        <FormField
          label="Alamat"
          name="location"
          value={form.location}
          onChange={handleChange}
          placeholder="Jl. Ir. H. Djuanda No. 88, Bandung"
          fullWidth
        />

        <FormField
          label="No. Telepon (opsional)"
          name="phone"
          value={form.phone}
          onChange={handleChange}
          placeholder="08123456789"
          fullWidth
        />

        <div className="rounded-xl border border-orange-100 bg-orange-50/60 p-3">
          <p className="text-sm font-semibold text-slate-800">
            🏬 Gudang Utama
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Sistem akan otomatis membuat Gudang Utama ketika toko berhasil dibuat.
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
            disabled={createStore.isPending}
          >
            Batal
          </Button>

          <Button
            type="submit"
            loading={createStore.isPending}
            disabled={createStore.isPending}
          >
            Simpan Toko
          </Button>
        </div>
      </form>
    </Modal>
  );
};

CreateStoreModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default CreateStoreModal;
