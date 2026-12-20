import { useState } from 'react';
import { api, local } from '../api';
import { go } from '../router';

export function Landing() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const recent = local.recent();
  const demo = async () => {
    setBusy(true); setErr('');
    try { const { id } = await api.demo(); go('/b/' + id); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <div className="landing">
      <section className="hero">
        <p className="kicker">For buildings that share one prepaid meter</p>
        <h1>Everybody pays their share. The light buys itself.</h1>
        <p className="lede">Each flat pays into tonight's pot. The moment the last share lands, Light Contri buys the token from your DisCo and sends it to every flat. No caretaker holding cash, no "who never pay" palaver.</p>
        <div className="cta">
          <button className="btn primary big" onClick={demo} disabled={busy}>{busy ? 'Opening…' : 'Open a sample building'}</button>
          <button className="btn big" onClick={() => go('/new')}>Set up your building</button>
        </div>
        {err && <p className="err">{err}</p>}
      </section>

      {recent.length > 0 && (
        <section>
          <h2 className="h-small">Your buildings</h2>
          <ul className="plain-list">
            {recent.map((r) => <li key={r.id}><a href={'/b/' + r.id} onClick={(e) => { e.preventDefault(); go('/b/' + r.id); }}>{r.name}</a></li>)}
          </ul>
        </section>
      )}

      <section className="how">
        <div><span className="num">1</span><h3>Agree the split once</h3><p>Equal, by rooms, or by the heavy appliances the building agreed on (AC, freezer). Flats that travelled are excused that night.</p></div>
        <div><span className="num">2</span><h3>Everyone pays in</h3><p>Each flat sees its own share and who has paid. Cover a neighbour and it becomes a small IOU, settled first next time.</p></div>
        <div><span className="num">3</span><h3>The pot buys the token</h3><p>When the pot is full, the token and the units appear on every phone. Every purchase stays on record for when there's an argument.</p></div>
      </section>

      <p className="fine">Demo: payments run in Paystack test mode or simulation, and tokens come from the VTpass sandbox or simulation. No real money moves.</p>
    </div>
  );
}
