import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Small data-fetching hook used by the portal pages.
 * `fn` is called on mount and whenever `deps` change; `reload` re-runs it.
 */
export default function useFetch(fn, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const run = useCallback(async (options) => {
    // `reload({ silent: true })` refreshes the data in place without flashing the
    // loader, so live figures can update quietly while the page stays usable.
    const silent = Boolean(options && options.silent === true);
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      setData(result);
      return result;
    } catch (err) {
      setError(err.message || 'Unable to load data');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, reload: run, setData };
}
