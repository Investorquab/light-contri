import { useState } from 'react';
import { naira, type Building, type Purchase } from '../../shared/model';

export function TokenCard({ p, building }: { p: Purchase; building: Building }) {
  const [copied, setCopied] = useState(false);
  const groups = p.token.match(/.{1,4}/g) ?? [p.token];
  const text = `${building.name}: light token for meter ${building.meterNumber}\n${groups.join(' ')}\n${naira(p.amount)}${p.units != null ? ` · ${p.units} kWh` : ''}`;
  return (
    <section className="token" aria-label="Token">
      <div className="token-top"><span>TOKEN</span><span>{p.simulated ? 'SIMULATED' : 'VTPASS SANDBOX'}</span></div>
      <p className="token-head">Light don come. Token for meter {building.meterNumber.replace(/(\d{4})(?=\d)/g, '$1 ')}</p>
      <div className="lcd" aria-label={'Token ' + groups.join(' ')}>{groups.map((g, i) => <span key={i}>{g}</span>)}</div>
      <div className="token-meta">
        <span>{naira(p.amount)}</span>
        {p.units != null && <span>{p.units} kWh</span>}
        <span>{new Date(p.at).toLocaleTimeString('en-NG', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit' })}</span>
      </div>
      <p className="token-help">Type it into the meter's keypad, then press Enter. Everyone in the building sees this token.</p>
      <div className="token-actions">
        <button className="btn" onClick={async () => { await navigator.clipboard?.writeText(groups.join('')); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy token'}</button>
        <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
      </div>
    </section>
  );
}
