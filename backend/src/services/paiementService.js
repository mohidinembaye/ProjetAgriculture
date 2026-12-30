import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';
import { verifyWebhookSignature, createMobileMoneyAdapter } from '../adapters/mobileMoneyAdapter.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_PROVIDERS = new Set(['WAVE', 'ORANGE_MONEY']);

export function createPaiementService({
  paiementStore,
  commandeStore,
  auditStore,
  config,
  mobileMoneyAdapter = createMobileMoneyAdapter()
}) {
  function getWebhookSecret() {
    return process.env.PAYMENT_WEBHOOK_SECRET || config.jwtSecret;
  }

  return {
    async initierPaiement(commandeId, input, user, { ipAddress = null, idempotencyKeyHeader = null } = {}) {
      if (!commandeId || !UUID_REGEX.test(commandeId)) {
        throw new AppError(400, 'Identifiant commande invalide (UUID attendu)', 'INVALID_UUID');
      }

      const rawProvider = String(input?.fournisseur || input?.provider || '').trim().toUpperCase();
      if (!ALLOWED_PROVIDERS.has(rawProvider)) {
        throw new AppError(400, 'Fournisseur de paiement invalide (WAVE ou ORANGE_MONEY)', 'INVALID_PROVIDER');
      }

      const commande = await commandeStore.findById(commandeId);
      if (!commande) {
        throw new AppError(404, 'Commande introuvable', 'NOT_FOUND');
      }
      if (commande.client_id !== user.id) {
        throw new AppError(403, 'Accès interdit à cette commande', 'FORBIDDEN');
      }
      if (commande.statut === 'ANNULEE') {
        throw new AppError(409, 'Impossible de payer une commande annulée', 'INVALID_TRANSITION');
      }
      if (commande.statut_paiement === 'PAYE') {
        throw new AppError(409, 'Cette commande est déjà payée', 'ALREADY_PAID');
      }

      const idempotencyKey =
        (typeof idempotencyKeyHeader === 'string' && idempotencyKeyHeader.trim()) ||
        (typeof input?.idempotency_key === 'string' && input.idempotency_key.trim()) ||
        `PAY-${commande.id}-${rawProvider}-${crypto.randomBytes(4).toString('hex')}`;

      const existingByKey = await paiementStore.findByIdempotencyKey(idempotencyKey);
      if (existingByKey) {
        if (existingByKey.commande_id !== commande.id) {
          throw new AppError(409, 'Clé d\'idempotence déjà utilisée pour une autre commande', 'IDEMPOTENCY_CONFLICT');
        }
        return {
          paiement: existingByKey,
          checkout_url: existingByKey.checkout_url,
          reference_locale: existingByKey.reference_externe
        };
      }

      const montant = Number(commande.montant_total);
      if (!Number.isFinite(montant) || montant <= 0) {
        throw new AppError(400, 'Montant de commande invalide', 'INVALID_AMOUNT');
      }

      const checkout = await mobileMoneyAdapter.createCheckout({
        provider: rawProvider,
        montant,
        commandeId: commande.id,
        idempotencyKey
      });

      const paiement = await paiementStore.create({
        commandeId: commande.id,
        fournisseur: rawProvider,
        montant,
        referenceExterne: checkout.reference_locale,
        idempotencyKey,
        statut: 'EN_ATTENTE',
        checkoutUrl: checkout.checkout_url
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'PAIEMENT_INITIE',
        entiteType: 'PAIEMENT_COMMANDE',
        entiteId: paiement.id,
        resultat: 'SUCCES',
        ipAddress,
        details: {
          commande_id: commande.id,
          fournisseur: rawProvider,
          montant,
          reference_locale: checkout.reference_locale
        }
      });

      return {
        paiement,
        checkout_url: checkout.checkout_url,
        reference_locale: checkout.reference_locale
      };
    },

    async handleWebhook(provider, payload, signature, { rawBody = null, ipAddress = null } = {}) {
      const normalizedProvider = String(provider || '').trim().toUpperCase();
      if (!ALLOWED_PROVIDERS.has(normalizedProvider)) {
        throw new AppError(400, 'Fournisseur webhook invalide (WAVE ou ORANGE_MONEY)', 'INVALID_PROVIDER');
      }

      const secret = getWebhookSecret();
      const bodyToVerify = rawBody !== null ? rawBody : payload;
      const valid = verifyWebhookSignature(bodyToVerify, signature, secret);
      if (!valid) {
        await auditStore.record({
          acteurRole: 'WEBHOOK',
          action: 'PAIEMENT_WEBHOOK_INVALID_SIGNATURE',
          entiteType: 'PAIEMENT_COMMANDE',
          resultat: 'REFUS',
          ipAddress,
          details: { provider: normalizedProvider }
        });
        throw new AppError(401, 'Signature webhook invalide', 'INVALID_SIGNATURE');
      }

      const reference =
        payload?.reference_externe ||
        payload?.reference_locale ||
        payload?.reference ||
        null;
      const idempotencyKey = payload?.idempotency_key || null;

      let paiement = null;
      if (reference) {
        paiement = await paiementStore.findByReference(String(reference));
      }
      if (!paiement && idempotencyKey) {
        paiement = await paiementStore.findByIdempotencyKey(String(idempotencyKey));
      }
      if (!paiement) {
        throw new AppError(404, 'Paiement introuvable pour ce webhook', 'NOT_FOUND');
      }

      const result = await paiementStore.markWebhookSuccessAtomic({
        paiementId: paiement.id,
        webhookPayload: payload
      });

      if (!result) {
        throw new AppError(404, 'Paiement introuvable', 'NOT_FOUND');
      }

      if (!result.alreadyPaid) {
        await auditStore.record({
          acteurRole: 'WEBHOOK',
          action: 'PAIEMENT_WEBHOOK_SUCCES',
          entiteType: 'PAIEMENT_COMMANDE',
          entiteId: paiement.id,
          resultat: 'SUCCES',
          ipAddress,
          details: {
            provider: normalizedProvider,
            commande_id: result.paiement.commande_id,
            reference_externe: result.paiement.reference_externe,
            montant: result.paiement.montant
          }
        });
      }

      return {
        received: true,
        idempotent: result.alreadyPaid,
        paiement: result.paiement
      };
    }
  };
}
