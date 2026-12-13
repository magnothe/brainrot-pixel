import { useEffect, useState } from 'react';
import { loadGameData } from '../render/assets.js';

/** { manifest, roster, manifestIds } ou null enquanto carrega. */
export function useGameData() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let alive = true;
    loadGameData().then(
      (d) => alive && setData(d),
      (e) => alive && setError(e),
    );
    return () => {
      alive = false;
    };
  }, []);
  if (error) throw error;
  return data;
}
