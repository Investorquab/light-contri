import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, local, type Config } from '../api';
import { go } from '../router';
import { naira, currentPot, collected, burnRate, paidBy, openIous, weightOf, type Building, type Member, type Pot, type SplitRule } from '../../shared/model';
import { RULE_TEXT } from '../components/rules';
import { TokenCard } from '../components/TokenCard';

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};
const when = (t: number) => new Date(t).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function BuildingScreen({ id }: { id: string }) {
  const [b, setB] = useState<Building | null>(null);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [err, setErr] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [me, setMeState] = useState<string | null>(local.me(id));
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState('');
  const lastStatus = useRef<string | null>(null);

  const setMe = (m: string | null) => { local.setMe(id, m); setMeState(m); };
  const load = useCallback(async () => {
    try { const x = await api.building(id); setB(x); setErr(''); local.addRecent(id, x.name); }
    catch (e) { if (/not found/i.test((e as Error).message)) setNotFound(true); else setErr((e as Error).message); }
  }, [id]);

  useEffect(() => { load(); api.config().then(setCfg).catch(() => {}); const t = setInterval(load, 3000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get('paid') === '1') setFlash('Payment received.');
    if (q.get('paid') === '0') setErr('That payment did not go through. Nothing was taken.');
  }, []);
  const pot = b ? currentPot(b) : undefined;
  useEffect(() => {
    if (pot && lastStatus.current === 'open' && pot.status === 'bought') navigator.vibrate?.([80, 60, 160]);
    lastStatus.current = pot?.status ?? null;
  }, [pot?.status, pot]);

  const act = async (f: () => Promise<Building | { checkoutUrl: string }>) => {
    setBusy(true); setErr(''); setFlash('');
    try {
      const r = await f();
      if ('checkoutUrl' in r) { location.href = r.checkoutUrl; return; }
      setB(r);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  if (notFound) return <div className="card center"><p>We can't find that building. Check the link you were sent.</p><button className="btn" onClick={() => go('/')}>Home</button></div>;
  if (!b) return <div className="card center" aria-busy="true"><p className="muted">{err || 'Loading the building…'}</p></div>;

  const meMember = b.members.find((m) => m.id === me);
  if (!meMember) return <WhoAreYou b={b} onPick={(m) => { setMe(m); scrollTo(0, 0); }} />;

  return (
    <div className="building">
      <div className="b-head">
        <div>
          <h1 className="h-page">{b.name}</h1>
          <p className="muted small">Meter {b.meterNumber.replace(/(\d{4})(?=\d)/g, '$1 ')} · {cfg?.discos.find((d) => d.id === b.disco)?.name ?? b.disco}</p>
        </div>
        <button className="me-pill" onClick={() => setMe(null)} title="Switch flat">{meMember.flat} · {meMember.name} ▾</button>
      </div>
      {b.sample && <p className="banner">Sample building with made-up neighbours and three weeks of history. You're {meMember.name}. Pay your share and watch the token arrive.</p>}
      <ModeLine cfg={cfg} sample={!!b.sample} />
      {new URLSearchParams(location.search).get('new') === '1' && <ShareLink id={b.id} />}

      <nav className="jump" aria-label="Sections">
        {[['tonight', 'Tonight'], ['record', 'Record'], ['split', 'Split'], ['history', 'History']].map(([k, t]) => (
          <button key={k} onClick={() => document.getElementById(k)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{t}</button>
        ))}
      </nav>

      <div id="tonight" className="anchor" />
      {pot?.purchase && pot.status === 'bought' && <TokenCard p={pot.purchase} building={b} />}

      {pot && pot.status !== 'bought'
        ? <PotCard b={b} pot={pot} me={meMember} busy={busy}
            onPay={(memberId) => act(() => api.pay(b.id, memberId, meMember.id))}
            onRetry={() => act(() => api.retry(b.id))} />
        : <NewPot b={b} busy={busy} last={pot} onOpen={(t, away) => act(() => api.openPot(b.id, t, away))} />}

      {flash && <p className="flash" role="status">{flash}</p>}
      {err && <p className="err" role="alert">{err}</p>}

      <LightNow b={b} busy={busy} onOut={() => act(() => api.outage(b.id))} />
      <div id="record" className="anchor" />
      <Record b={b} />
      <div id="split" className="anchor" />
      <Rules b={b} me={meMember} onChange={(rule, note) => act(() => api.rule(b.id, rule, local.admin(b.id), meMember.name, note))} />
      <div id="history" className="anchor" />
      <History b={b} />
      <div className="actions left"><button className="btn" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}>Back to top ↑</button></div>
    </div>
  );
}

function ModeLine({ cfg, sample }: { cfg: Config | null; sample: boolean }) {
  if (!cfg) return null;
  const pay = sample || cfg.paystack === 'simulated' ? 'simulated' : 'Paystack test';
  const meter = cfg.vtpass === 'sandbox' ? 'VTpass sandbox' : 'simulated';
  return (
    <p className="mode">
      <span className="tag">Payments: {pay}</span>
      <span className="tag">Meter check: {meter}</span>
      <span className="tag">Store: {cfg.store}</span>
    </p>
  );
}

function ShareLink({ id }: { id: string }) {
  const url = `${location.origin}/b/${id}`;
  const [copied, setCopied] = useState(false);
  return (
    <div className="card share">
      <p><b>Send this link to the building.</b> Each person opens it and taps their flat.</p>
      <div className="row"><input readOnly value={url} onFocus={(e) => e.target.select()} /><button className="btn" onClick={async () => { await navigator.clipboard?.writeText(url); setCopied(true); }}>{copied ? 'Copied' : 'Copy'}</button></div>
      <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent('Light money for the building goes here now. Open and tap your flat: ' + url)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
    </div>
  );
}

function WhoAreYou({ b, onPick }: { b: Building; onPick: (id: string) => void }) {
  return (
    <div className="card">
      <h1 className="h-page">{b.name}</h1>
      <p className="muted">Which flat are you? Tap yours. You can switch later from the button at the top.</p>
      <div className="flat-grid">
        {b.members.map((m) => <button key={m.id} className="flat-btn" onClick={() => onPick(m.id)}><b>{m.flat}</b><span>{m.name}</span></button>)}
      </div>
      <p className="fine">Anyone with this link can pick any flat. Payments show who paid them, so mistakes are visible to everyone.</p>
      <button className="link" onClick={() => go('/')}>← Not your building? Go home</button>
    </div>
  );
}

function initials(n: string) { return n.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase(); }

function PotCard({ b, pot, me, busy, onPay, onRetry }: { b: Building; pot: Pot; me: Member; busy: boolean; onPay: (memberId: string) => void; onRetry: () => void }) {
  const got = collected(pot);
  const mine = pot.shares.find((s) => s.memberId === me.id)!;
  const left = pot.shares.filter((s) => !s.paid);
  const [cover, setCover] = useState('');
  const name = (id: string) => b.members.find((m) => m.id === id)!;
  const pct = Math.round((got / Math.max(1, pot.target)) * 100);
  return (
    <section className="card pot" aria-live="polite">
      <div className="pot-top">
        <div><p className="label">Tonight's light</p><p className="pot-amt"><b>{naira(got)}</b> <span>of {naira(pot.target)}</span></p></div>
        <p className="pot-left">{pot.status === 'buying' ? 'Buying token…' : pot.status === 'failed' ? 'Purchase failed' : left.length === 0 ? 'Full' : `${left.length} flat${left.length > 1 ? 's' : ''} left`}</p>
      </div>
      <div className="battery" role="img" aria-label={`${pct}% collected`}>
        <div className="cells">
          {pot.shares.filter((s) => s.amount > 0 || s.excused).map((s) => {
            const m = name(s.memberId);
            return (
              <div key={s.memberId} className={'cell' + (s.paid ? ' paid' : '') + (s.excused ? ' away' : '') + (s.memberId === me.id ? ' me' : '')} style={{ flexGrow: Math.max(s.amount, pot.target / 40) }} title={`${m.flat} ${m.name}: ${naira(s.amount)}${s.paid ? ' paid' : ''}`}>
                <span>{initials(m.name)}</span>
              </div>
            );
          })}
        </div>
        <div className="nub" />
      </div>
      <ul className="who">
        {pot.shares.map((s) => {
          const m = name(s.memberId);
          return (
            <li key={s.memberId} className={s.memberId === me.id ? 'me' : ''}>
              <span className={'dot' + (s.paid ? ' paid' : '')} aria-hidden />
              <span className="who-n">{m.flat} · {m.name}</span>
              <span className="who-a">
                {s.excused ? 'away' : naira(s.amount)}
                {s.iouIn > 0 && <em> incl. {naira(s.iouIn)} owed</em>}
                {s.iouOut > 0 && <em> after {naira(s.iouOut)} credit</em>}
              </span>
              <span className="who-s">{s.paid ? (s.paidBy && s.paidBy !== s.memberId ? `covered by ${name(s.paidBy).name}` : s.amount === 0 ? '—' : `paid ${ago(s.paidAt!)}`) : 'not yet'}</span>
            </li>
          );
        })}
      </ul>
      {pot.status === 'open' && (
        <div className="pay-zone">
          {!mine.paid
            ? <button className="btn primary big" disabled={busy} onClick={() => onPay(me.id)}>Pay my share · {naira(mine.amount)}</button>
            : <p className="ok-line">✓ Your share is in{mine.amount === 0 ? ' (nothing to pay this time)' : ''}.</p>}
          {left.filter((s) => s.memberId !== me.id).length > 0 && (
            <div className="cover">
              <select value={cover} onChange={(e) => setCover(e.target.value)} aria-label="Cover a neighbour">
                <option value="">Cover a neighbour…</option>
                {left.filter((s) => s.memberId !== me.id).map((s) => <option key={s.memberId} value={s.memberId}>{name(s.memberId).flat} · {name(s.memberId).name} ({naira(s.amount)})</option>)}
              </select>
              <button className="btn" disabled={!cover || busy} onClick={() => { onPay(cover); setCover(''); }}>Pay for them</button>
            </div>
          )}
          {cover && <p className="muted small">They'll owe you {naira(pot.shares.find((s) => s.memberId === cover)!.amount)}, settled first in the next pot.</p>}
        </div>
      )}
      {pot.status === 'buying' && <p className="muted">Everyone has paid. Buying the token from the DisCo…</p>}
      {pot.status === 'failed' && <div className="pay-zone"><p className="err">{pot.error}</p><button className="btn primary" onClick={onRetry} disabled={busy}>Try buying again</button></div>}
    </section>
  );
}

function NewPot({ b, busy, last, onOpen }: { b: Building; busy: boolean; last?: Pot; onOpen: (target: number, away: string[]) => void }) {
  const [target, setTarget] = useState(String(last?.target ?? 5000));
  const [away, setAway] = useState<string[]>([]);
  const [open, setOpen] = useState(!last);
  if (!open) return <div className="actions left"><button className="btn" onClick={() => setOpen(true)}>Start the next pot</button></div>;
  return (
    <section className="card">
      <h2 className="h-small">Start the next pot</h2>
      <label className="field"><span>How much light to buy (₦)</span><input inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value.replace(/\D/g, ''))} /></label>
      <div className="field"><span>Anyone away? They pay nothing this time.</span>
        <div className="chips">
          {b.members.map((m) => <button key={m.id} className={'chip' + (away.includes(m.id) ? ' on' : '')} aria-pressed={away.includes(m.id)} onClick={() => setAway((a) => a.includes(m.id) ? a.filter((x) => x !== m.id) : [...a, m.id])}>{m.flat} · {m.name}</button>)}
        </div>
      </div>
      <p className="muted small">Split: {RULE_TEXT[b.rule].title}. {openIous(b).length > 0 && `${openIous(b).length} IOU${openIous(b).length > 1 ? 's' : ''} will be settled first.`}</p>
      <div className="actions">{last && <button className="btn" onClick={() => setOpen(false)}>Cancel</button>}<button className="btn primary" disabled={busy || Number(target) < 500} onClick={() => onOpen(Number(target), away)}>Open pot</button></div>
    </section>
  );
}

function LightNow({ b, busy, onOut }: { b: Building; busy: boolean; onOut: () => void }) {
  const last = [...b.pots].reverse().find((p) => p.purchase)?.purchase;
  if (!last) return null;
  const outAfter = b.outages.some((o) => o > last.at);
  return (
    <section className="card light-now">
      <div>
        <p className="label">Last token</p>
        <p><b>{naira(last.amount)}</b>{last.units != null && <> · {last.units} kWh</>} · {ago(last.at)}</p>
        {outAfter && <p className="muted small">Light finished {ago(b.outages[b.outages.length - 1])}.</p>}
      </div>
      {!outAfter && <button className="btn" disabled={busy} onClick={onOut}>Light don finish</button>}
    </section>
  );
}

function Record({ b }: { b: Building }) {
  const now = Date.now();
  const r = useMemo(() => burnRate(b, now), [b, now]);
  const paid = useMemo(() => paidBy(b, now - 30 * 86400000), [b, now]);
  const ious = openIous(b);
  const n = (id: string) => b.members.find((m) => m.id === id)?.name ?? '?';
  return (
    <section className="card">
      <h2 className="h-small">The record</h2>
      <div className="stats">
        <div><b>{r.avgDaysPerToken != null ? r.avgDaysPerToken.toFixed(1) : '—'}</b><span>days a token lasts</span></div>
        <div><b>{r.nairaPerDay != null ? naira(r.nairaPerDay) : '—'}</b><span>light per day</span></div>
        <div><b>{naira(r.spent30)}</b><span>last 30 days</span></div>
      </div>
      <h3 className="h-tiny">Paid in the last 30 days</h3>
      <ul className="bars">
        {b.members.map((m) => {
          const v = paid.get(m.id) ?? 0; const max = Math.max(1, ...paid.values());
          return <li key={m.id}><span className="bn">{m.flat} · {m.name}</span><span className="bar"><span style={{ width: (v / max) * 100 + '%' }} /></span><span className="bv">{naira(v)}</span></li>;
        })}
      </ul>
      {ious.length > 0 && (<>
        <h3 className="h-tiny">Open IOUs</h3>
        <ul className="plain-list">{ious.map((x, i) => <li key={i}>{n(x.from)} owes {n(x.to)} {naira(x.amount)} · settled first in the next pot</li>)}</ul>
      </>)}
    </section>
  );
}

function Rules({ b, me, onChange }: { b: Building; me: Member; onChange: (r: SplitRule, note: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [rule, setRule] = useState<SplitRule>(b.rule);
  const [note, setNote] = useState('');
  const canEdit = b.sample || Boolean(local.admin(b.id));
  const total = b.members.reduce((a, m) => a + weightOf(m, b.rule), 0);
  return (
    <section className="card">
      <div className="row-between"><h2 className="h-small">How we split</h2>{canEdit && !edit && <button className="link" onClick={() => setEdit(true)}>Change</button>}</div>
      <p><b>{RULE_TEXT[b.rule].title}.</b> {RULE_TEXT[b.rule].text}</p>
      <ul className="weights">
        {b.members.map((m) => <li key={m.id}><span>{m.flat} · {m.name}{m.appliances.length ? ` (${m.appliances.join(', ')})` : ''}{b.rule === 'rooms' ? ` · ${m.rooms} room${m.rooms > 1 ? 's' : ''}` : ''}</span><b>{Math.round((weightOf(m, b.rule) / total) * 100)}%</b></li>)}
      </ul>
      {edit && (
        <div className="rule-edit">
          <div className="rule-pick">
            {(Object.keys(RULE_TEXT) as SplitRule[]).map((k) => <label key={k} className={'rule-opt' + (rule === k ? ' on' : '')}><input type="radio" checked={rule === k} onChange={() => setRule(k)} /><b>{RULE_TEXT[k].title}</b></label>)}
          </div>
          <label className="field"><span>Why (shown to everyone)</span><input value={note} maxLength={80} placeholder="e.g. Agreed at Sunday meeting" onChange={(e) => setNote(e.target.value)} /></label>
          <div className="actions"><button className="btn" onClick={() => setEdit(false)}>Cancel</button><button className="btn primary" onClick={() => { onChange(rule, note); setEdit(false); }}>Save for next pot</button></div>
        </div>
      )}
      <details><summary>Changes ({b.ruleLog.length})</summary>
        <ul className="plain-list small">{[...b.ruleLog].reverse().map((x, i) => <li key={i}>{when(x.at)} · {RULE_TEXT[x.rule].title} · {x.by}{x.note ? ` — ${x.note}` : ''}</li>)}</ul>
      </details>
      {!canEdit && <p className="muted small">Only the person who set up the building can change the split, and every change is listed here. You're {me.name}.</p>}
    </section>
  );
}

function History({ b }: { b: Building }) {
  const bought = [...b.pots].filter((p) => p.purchase).reverse();
  if (!bought.length) return null;
  return (
    <section className="card">
      <h2 className="h-small">Every token bought <span className="count">{bought.length}</span></h2>
      <ul className="history">
        {bought.slice(0, 20).map((p) => (
          <li key={p.id}>
            <div>
              <b>{naira(p.purchase!.amount)}</b>{p.purchase!.units != null && <span className="muted"> · {p.purchase!.units} kWh</span>}
              <div className="muted small">{when(p.purchase!.at)}{p.shares.filter((s) => s.excused).length ? ` · ${p.shares.filter((s) => s.excused).length} away` : ''}</div>
            </div>
            <div className="h-right">
              <span className="mono">…{p.purchase!.token.slice(-4)}</span>
              {p.purchase!.simulated && <span className="pill">simulated</span>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
