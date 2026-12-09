
import PropTypes from 'prop-types';

import { Badge, Button } from '@shared/components/atoms';

const StoreCard = ({ store, onView }) => {
  const hasManager = Boolean(store.manager);
  const isActive = Boolean(store.isActive);

  return (
    <div className="overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative h-32 bg-gradient-to-br from-orange-400 to-orange-500">
        <div className="absolute inset-0 flex items-center justify-center text-4xl">
          🏪
        </div>

        <div className="absolute right-3 top-3">
          <Badge variant={isActive ? 'success' : 'warning'}>
            {isActive ? 'Aktif' : 'Tidak Aktif'}
          </Badge>
        </div>
      </div>

      <div className="px-5 pb-5">
        <div className="-mt-6 mb-3 flex h-12 w-12 items-center justify-center rounded-xl border-4 border-white bg-orange-500 text-xl text-white shadow-sm">
          🏬
        </div>

        <h3 className="truncate text-base font-bold text-slate-900">
          {store.name || 'Toko tanpa nama'}
        </h3>

        <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
          <span>📍</span>
          <span className="truncate">
            {store.location || 'Lokasi belum diisi'}
          </span>
        </p>

        <div className="mt-4 flex w-full items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-sm">
              {hasManager ? '🧑' : '👤'}
            </div>

            <div className="min-w-0">
              <p className="text-[11px] text-slate-400">
                Manager
              </p>

              <p
                className={`truncate text-xs font-semibold ${
                  hasManager ? 'text-slate-700' : 'text-orange-500'
                }`}
              >
                {store.manager || 'Belum ada Manager'}
              </p>
            </div>
          </div>

          <span className="shrink-0 text-slate-300">›</span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-orange-50/70 p-3">
            <p className="text-xs text-slate-500">Total Produk</p>
            <p className="mt-1 text-lg font-bold text-slate-800">
              {Number(store.totalProduk || 0).toLocaleString('id-ID')}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Transaksi</p>
            <p className="mt-1 text-lg font-bold text-slate-800">
              {Number(store.totalTransaksi || 0).toLocaleString('id-ID')}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
          <span>Gudang aktif</span>
          <b className="text-slate-700">
            {Number(store.totalWarehouses || 0)}
          </b>
        </div>

        <div className="mt-5">
          <Button
            variant="outline"
            size="sm"
            fullWidth
            onClick={onView}
          >
            Lihat Detail →
          </Button>
        </div>
      </div>
    </div>
  );
};

StoreCard.propTypes = {
  store: PropTypes.shape({
    id: PropTypes.oneOfType([
      PropTypes.string,
      PropTypes.number,
    ]).isRequired,
    name: PropTypes.string,
    location: PropTypes.string,
    manager: PropTypes.string,
    isActive: PropTypes.bool,
    totalProduk: PropTypes.oneOfType([
      PropTypes.string,
      PropTypes.number,
    ]),
    totalTransaksi: PropTypes.oneOfType([
      PropTypes.string,
      PropTypes.number,
    ]),
    totalWarehouses: PropTypes.oneOfType([
      PropTypes.string,
      PropTypes.number,
    ]),
  }).isRequired,
  onView: PropTypes.func.isRequired,
};

export default StoreCard;
