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
export function go(to: string, replace = false) {
  const depth = ((history.state as { depth?: number } | null)?.depth ?? 0) + (replace ? 0 : 1);
  if (replace) history.replaceState({ depth }, '', to); else history.pushState({ depth }, '', to);
  dispatchEvent(new PopStateEvent('popstate')); scrollTo(0, 0);
}
/** Back to the previous screen in this app; if the page was opened from a link, go home. */
export function back() {
  if (((history.state as { depth?: number } | null)?.depth ?? 0) > 0) history.back();
  else go('/', true);
}
