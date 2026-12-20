// Paystack test-mode checkout (https://paystack.com/docs/api/transaction/). Simulated when no key is set.
export const paystackLive = () => Boolean(process.env.PAYSTACK_SECRET_KEY);

async function call(method: string, p: string, body?: unknown) {
  const r = await fetch('https://api.paystack.co' + p, {
    method,
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = (await r.json()) as { status: boolean; message: string; data: Record<string, unknown> };
  if (!j.status) throw new Error('Paystack: ' + j.message);
  return j.data;
}

export interface PayMeta { buildingId: string; potId: string; memberId: string; payerId: string }

export async function startCheckout(amount: number, reference: string, callbackUrl: string, meta: PayMeta) {
  const d = await call('POST', '/transaction/initialize', {
    amount: Math.round(amount * 100), // kobo
    email: `${meta.payerId}.${meta.buildingId}@example.com`, // Paystack needs an email; members don't sign up
    reference, callback_url: callbackUrl, currency: 'NGN', metadata: meta,
  });
  return String(d.authorization_url);
}

export async function verifyPayment(reference: string): Promise<{ ok: boolean; amount: number; meta: PayMeta }> {
  const d = await call('GET', '/transaction/verify/' + encodeURIComponent(reference));
  return { ok: d.status === 'success', amount: Number(d.amount) / 100, meta: d.metadata as unknown as PayMeta };
}
