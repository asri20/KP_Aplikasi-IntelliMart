import { useCallback, useEffect, useState } from 'react';

export function useManagerRequest(request, dependencies = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await request();
      setData(response?.data ?? response);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Gagal memuat data.');
    } finally {
      setLoading(false);
    }
  // request identity is intentionally controlled by dependencies from caller.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload };
}
