import { useEffect, useState } from 'react';
import { api, local, type Config } from '../api';
import { go } from '../router';
import { APPLIANCES, type SplitRule } from '../../shared/model';
import { RULE_TEXT } from '../components/rules';

interface Row { name: string; flat: string; rooms: number; appliances: string[] }

export function Setup() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [name, setName] = useState('');
  const [disco, setDisco] = useState('ikeja-electric');
  const [meter, setMeter] = useState('');
  const [meterInfo, setMeterInfo] = useState<{ name: string; address?: string; simulated: boolean } | null>(null);
  const [rows, setRows] = useState<Row[]>([0, 1, 2].map((i) => ({ name: '', flat: 'Flat ' + (i + 1), rooms: 1, appliances: [] })));
  const [rule, setRule] = useState<SplitRule>('equal');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.config().then(setCfg).catch(() => {}); }, []);

  const verify = async () => {
    setErr(''); setMeterInfo(null); setBusy(true);
    try { setMeterInfo(await api.verify(disco, meter.replace(/\s/g, ''))); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const setRow = (i: number, r: Partial<Row>) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, ...r } : x)));
  const create = async () => {
    setErr('');
    if (!meterInfo) return setErr('Check the meter number first.');
    const members = rows.filter((r) => r.name.trim());
    if (members.length < 2) return setErr('Add at least two flats with a name.');
    setBusy(true);
    try {
      const { id, adminKey } = await api.create({ name, disco, meterNumber: meter.replace(/\s/g, ''), rule, members });
      local.setAdmin(id, adminKey);
      local.addRecent(id, name || 'Our building');
      go('/b/' + id + '?new=1');
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  return (
    <div className="setup">
      <h1 className="h-page">Set up your building</h1>
      <p className="muted">Three steps, about two minutes. You'll get one link to send to the building's WhatsApp group.</p>
      <section className="card">
        <h2 className="h-small"><span className="step">1</span> The building and its meter</h2>
        <label className="field"><span>Name people know it by</span><input value={name} maxLength={40} placeholder="e.g. No. 7 Bode Thomas" onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>DisCo</span>
          <select value={disco} onChange={(e) => { setDisco(e.target.value); setMeterInfo(null); }}>
            {(cfg?.discos ?? [{ id: 'ikeja-electric', name: 'Ikeja Electric (IKEDC)' }]).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <div className="field">
          <span>Prepaid meter number</span>
          <div className="row">
            <input inputMode="numeric" value={meter} placeholder="13 digits on the meter" onChange={(e) => { setMeter(e.target.value); setMeterInfo(null); }} />
            <button className="btn" onClick={verify} disabled={busy || !meter.trim()}>Check</button>
          </div>
          {cfg?.vtpass === 'sandbox' && <small className="muted">Sandbox: use the VTpass test meter 1111111111111 (Ikeja Electric).</small>}
        </div>
        {meterInfo && <p className="ok-line">✓ {meterInfo.name}{meterInfo.address ? ', ' + meterInfo.address : ''}{meterInfo.simulated ? ' — simulated, no VTpass key set' : ''}</p>}
      </section>

      <section className="card">
        <h2 className="h-small"><span className="step">2</span> Who shares the meter</h2>
        {rows.map((r, i) => (
          <div className="member-row" key={i}>
            <input aria-label={`Flat ${i + 1} label`} className="flat-in" value={r.flat} maxLength={20} onChange={(e) => setRow(i, { flat: e.target.value })} />
            <input aria-label={`Flat ${i + 1} name`} value={r.name} maxLength={30} placeholder="Name" onChange={(e) => setRow(i, { name: e.target.value })} />
            <label className="rooms">Rooms <input type="number" min={1} max={6} value={r.rooms} onChange={(e) => setRow(i, { rooms: Math.max(1, Math.min(6, Number(e.target.value) || 1)) })} /></label>
            <div className="chips">
              {APPLIANCES.map((a) => (
                <button key={a} className={'chip' + (r.appliances.includes(a) ? ' on' : '')} aria-pressed={r.appliances.includes(a)}
                  onClick={() => setRow(i, { appliances: r.appliances.includes(a) ? r.appliances.filter((x) => x !== a) : [...r.appliances, a] })}>{a}</button>
              ))}
            </div>
          </div>
        ))}
        <button className="link" onClick={() => setRows((rs) => [...rs, { name: '', flat: 'Flat ' + (rs.length + 1), rooms: 1, appliances: [] }])} disabled={rows.length >= 40}>+ Add a flat</button>
      </section>

      <section className="card">
        <h2 className="h-small"><span className="step">3</span> How you split it</h2>
        <div className="rule-pick">
          {(Object.keys(RULE_TEXT) as SplitRule[]).map((k) => (
            <label key={k} className={'rule-opt' + (rule === k ? ' on' : '')}>
              <input type="radio" name="rule" checked={rule === k} onChange={() => setRule(k)} />
              <b>{RULE_TEXT[k].title}</b><span>{RULE_TEXT[k].text}</span>
            </label>
          ))}
        </div>
      </section>
      {err && <p className="err">{err}</p>}
      <div className="actions"><button className="btn" onClick={() => go('/')}>Cancel</button><button className="btn primary" onClick={create} disabled={busy}>Create building</button></div>
    </div>
  );
}
