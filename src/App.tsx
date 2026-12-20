import { usePath, go, back } from './router';
import { Landing } from './screens/Landing';
import { Setup } from './screens/Setup';
import { BuildingScreen } from './screens/Building';

export function App() {
  const p = usePath();
  const path = p.split('?')[0];
  const m = path.match(/^\/b\/([\w-]+)/);
  return (
    <div className="page">
      <header className="top">
        {path !== '/' && (
          <button className="back" onClick={back} aria-label="Back">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); go('/'); }}>
          <svg viewBox="0 0 40 26" width="30" height="20" aria-hidden><rect x="1.5" y="3" width="31" height="20" rx="4" fill="none" stroke="currentColor" strokeWidth="2.6" /><rect x="33" y="9" width="4" height="8" rx="1.4" fill="currentColor" /><rect x="5" y="6.5" width="7" height="13" rx="1.4" fill="var(--amber)" /><rect x="14" y="6.5" width="7" height="13" rx="1.4" fill="var(--amber)" /></svg>
          Light Contri
        </a>
        {path !== '/' && <a className="top-link" href="/" onClick={(e) => { e.preventDefault(); go('/'); }}>Home</a>}
      </header>
      <main>
        {m ? <BuildingScreen id={m[1]} /> : path === '/new' ? <Setup /> : <Landing />}
      </main>
      <footer className="foot">
        <p>Built for Zura Hack: Beta Edition · Fintech and payments</p>
        <p><a href="https://github.com/Investorquab/light-contri" target="_blank" rel="noreferrer">Source on GitHub</a> · Test mode: no real money moves</p>
      </footer>
    </div>
  );
}
