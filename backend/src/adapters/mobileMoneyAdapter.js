import crypto from 'node:crypto';

const PROVIDERS = new Set(['WAVE', 'ORANGE_MONEY']);

export function serializePayload(payload) {
  if (typeof payload === 'string') return payload;
  if (Buffer.isBuffer(payload)) return payload.toString('utf8');
  return JSON.stringify(payload ?? {});
}

export function signWebhookPayload(payload, secret) {
  if (!secret || String(secret).trim() === '') {
    throw new Error('PAYMENT_WEBHOOK_SECRET manquant pour signer le webhook');
  }
  const raw = serializePayload(payload);
  return crypto.createHmac('sha256', String(secret)).update(raw).digest('hex');
}

export function verifyWebhookSignature(payload, signature, secret) {
  if (!secret || !signature || typeof signature !== 'string') {
    return false;
  }
  const normalizedSig = signature.trim().toLowerCase().replace(/^sha256=/, '');
  if (!/^[0-9a-f]{64}$/.test(normalizedSig)) {
    return false;
  }
  const expectedHex = signWebhookPayload(payload, secret).toLowerCase();
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(normalizedSig, 'hex');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function createMobileMoneyAdapter() {
  return {
    async createCheckout({ provider, montant, commandeId, idempotencyKey }) {
      const normalized = String(provider || '').toUpperCase();
      if (!PROVIDERS.has(normalized)) {
        throw new Error(`Fournisseur mobile money non supporté: ${provider}`);
      }
      const shortId = crypto.randomBytes(6).toString('hex').toUpperCase();
      const prefix = normalized === 'WAVE' ? 'WV' : 'OM';
      const referenceLocale = `${prefix}-${shortId}`;
      const baseHost =
        normalized === 'WAVE' ? 'https://pay.wave.sn/checkout' : 'https://pay.orange.sn/checkout';
      const checkoutUrl = `${baseHost}/${referenceLocale}?amount=${encodeURIComponent(String(montant))}&ref=${encodeURIComponent(commandeId)}&idem=${encodeURIComponent(idempotencyKey)}`;

      return {
        provider: normalized,
        reference_locale: referenceLocale,
        checkout_url: checkoutUrl
      };
    }
  };
}
