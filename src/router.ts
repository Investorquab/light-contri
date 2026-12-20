import { useEffect, useState } from 'react';
export function usePath() {
  const [p, setP] = useState(location.pathname + location.search);
  useEffect(() => {
    const on = () => setP(location.pathname + location.search);
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  return p;
}
export function go(to: string) { history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate')); scrollTo(0, 0); }
