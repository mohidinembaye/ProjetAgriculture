import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingCart,
  Trash2,
  User,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useToast } from './ToastProvider.jsx';
import { apiRequest } from '../services/apiClient.js';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';
import { SmartImage } from './SmartImage.jsx';
import { getProductFallbackImage, getProductPrimaryImage } from '../utils/media.js';
import { humanizeError } from '../utils/humanizeError.js';

const PAYMENT_OPTIONS = [
  { id: 'LIVRAISON', label: 'Paiement à la livraison' },
  { id: 'WAVE', label: 'Wave Mobile Money' },
  { id: 'ORANGE_MONEY', label: 'Orange Money' }
];

function isValidSenegalPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  const normalized = digits.startsWith('221') ? digits.slice(3) : digits;
  return /^(70|75|76|77|78)\d{7}$/.test(normalized);
}

export function CartDrawerModal({ onOrderSuccess }) {
  const { user, token } = useAuth();
  const {
    cart,
    itemCount,
    estimatedTotal,
    isOpen,
    closeCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    adjustToRealStock
  } = useCart();
  const toast = useToast();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [region, setRegion] = useState('Dakar');
  const [address, setAddress] = useState('');
  const [paymentMode, setPaymentMode] = useState('LIVRAISON');
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.nom || '');
      setRegion((prev) => prev || user.region || 'Dakar');
    }
  }, [user]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeCart();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeCart]);

  useEffect(() => {
    if (isOpen && cart.length === 0) {
      setStep(1);
    }
    if (!isOpen) {
      setSubmitError(null);
    }
  }, [isOpen, cart.length]);

  const isClient = user?.role === 'CLIENT';
  if (!isOpen || !isClient) return null;

  function validateStep2() {
    const nextErrors = {};
    if (!user || !token || user.role !== 'CLIENT') {
      nextErrors.auth = 'Un compte Client est requis pour valider la commande.';
    }
    if (!fullName.trim() || fullName.trim().length < 2) {
      nextErrors.fullName = 'Veuillez indiquer votre nom complet.';
    }
    if (!isValidSenegalPhone(phone)) {
      nextErrors.phone = 'Numéro sénégalais requis (ex. 77 123 45 67).';
    }
    if (!address.trim() || address.trim().length < 5) {
      nextErrors.address = 'Indiquez une adresse ou un point de repère précis.';
    }
    if (!acceptedRules) {
      nextErrors.acceptedRules = 'Acceptez les règles de commande pour continuer.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleNextFromCart() {
    if (cart.length === 0) return;
    setStep(2);
  }

  function handleNextFromIdentity() {
    if (!validateStep2()) return;
    setStep(3);
  }

  async function handleConfirmOrder() {
    setSubmitError(null);
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    setSubmitting(true);
    try {
      const items = cart.map((c) => ({
        produit_id: c.produit.id,
        quantite: Number(c.quantite)
      }));
      const data = await apiRequest('/api/commandes', {
        method: 'POST',
        token,
        body: {
          items,
          destinataire_nom: fullName.trim(),
          telephone: phone.trim(),
          region,
          adresse_livraison: address.trim(),
          mode_paiement: paymentMode
        }
      });
      clearCart();
      setStep(1);
      setAcceptedRules(false);
      setSubmitError(null);
      closeCart();
      toast.success(
        `Commande confirmée (${Number(data.commande.montant_total).toLocaleString('fr-FR')} FCFA) — livraison ${region}.`,
        { title: 'Commande validée' }
      );
      onOrderSuccess?.();
    } catch (err) {
      const info = humanizeError(err, 'checkout');
      if (err.status === 409 && err.details?.produit_id) {
        setSubmitError({
          message: info.message,
          details: err.details,
          isStockConflict: true
        });
        toast.apiError(err, 'checkout', {
          action: {
            label: `Ajuster (${err.details.stock_disponible})`,
            onClick: () => adjustToRealStock(err.details)
          }
        });
        setStep(1);
      } else {
        setSubmitError({
          message: info.message,
          details: null,
          isStockConflict: false
        });
        toast.apiError(err, 'checkout');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="cart-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Panier et validation de commande"
      onClick={closeCart}
    >
      <div className="cart-modal-panel" onClick={(e) => e.stopPropagation()}>
        {/* En-tête */}
        <div className="cart-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="brand-mark" style={{ width: 34, height: 34 }}>
              <ShoppingCart size={16} aria-hidden="true" />
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--on-surface)' }}>
                Mon panier ({itemCount})
              </h2>
              <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)' }}>
                Étape {step} / 3 • {step === 1 ? 'Sélection' : step === 2 ? 'Identité' : 'Confirmation'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="theme-toggle-btn"
            onClick={closeCart}
            aria-label="Fermer le panier"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Indicateur 3 étapes */}
        <div className="cart-modal-steps" aria-hidden="true">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className={`cart-step-bar ${step >= idx ? 'active' : ''}`} />
          ))}
        </div>

        {/* Corps scrollable */}
        <div className="cart-modal-body">
          {submitError && (
            <div
              className="alert-banner alert-error"
              role="alert"
              style={{ marginBottom: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>{submitError.message}</span>
              </span>
              {submitError.isStockConflict && submitError.details && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: '34px', padding: '0.25rem 0.7rem', fontSize: '0.8rem' }}
                  onClick={() => {
                    adjustToRealStock(submitError.details);
                    setSubmitError(null);
                  }}
                >
                  Ajuster ({submitError.details.stock_disponible})
                </button>
              )}
            </div>
          )}
          {cart.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
              <ShoppingCart size={32} color="var(--on-surface-variant)" aria-hidden="true" />
              <strong style={{ color: 'var(--on-surface)' }}>Votre panier est vide</strong>
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--on-surface-variant)', maxWidth: '28ch' }}>
                Ajoutez des récoltes certifiées depuis l’Accueil ou le Catalogue.
              </p>
              <button type="button" className="btn btn-secondary" onClick={closeCart}>
                Parcourir les produits
              </button>
            </div>
          ) : step === 1 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {cart.map((item) => {
                const maxStock = Number(item.produit.stock_disponible || 0);
                const subTotal = Number(item.produit.prix_unitaire || 0) * Number(item.quantite || 0);
                return (
                  <div key={item.produit.id} className="cart-line-card">
                    <div className="cart-line-thumb">
                      <SmartImage
                        src={getProductPrimaryImage(item.produit)}
                        fallbackSrc={getProductFallbackImage(item.produit)}
                        alt={item.produit.titre}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--on-surface)' }}>
                        {item.produit.titre}
                      </div>
                      <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                        {Number(item.produit.prix_unitaire).toLocaleString('fr-FR')} FCFA / {item.produit.unite || 'kg'} • Stock {maxStock}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <div className="cart-qty-control">
                          <button
                            type="button"
                            aria-label="Diminuer la quantité"
                            onClick={() => updateCartQty(item.produit.id, item.quantite - 1)}
                          >
                            <Minus size={14} />
                          </button>
                          <span className="mono tabular-nums">{item.quantite}</span>
                          <button
                            type="button"
                            aria-label="Augmenter la quantité"
                            disabled={maxStock > 0 && item.quantite >= maxStock}
                            onClick={() => updateCartQty(item.produit.id, item.quantite + 1)}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <strong className="mono tabular-nums" style={{ fontSize: '0.84rem', color: 'var(--primary)' }}>
                            {subTotal.toLocaleString('fr-FR')} FCFA
                          </strong>
                          <button
                            type="button"
                            className="cart-remove-btn"
                            aria-label={`Retirer ${item.produit.titre}`}
                            onClick={() => removeFromCart(item.produit.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                className="btn btn-secondary"
                style={{ alignSelf: 'flex-end', minHeight: '38px', fontSize: '0.8rem', padding: '0.35rem 0.85rem' }}
                onClick={clearCart}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Vider le panier</span>
              </button>
            </div>
          ) : step === 2 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-field">
                <label className="form-label" htmlFor="cart-full-name">
                  <User size={14} /> Nom complet du destinataire
                </label>
                <input
                  id="cart-full-name"
                  type="text"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Aminata Diop"
                />
                {errors.fullName && <span className="field-hint-error">{errors.fullName}</span>}
              </div>

              <div className="form-grid-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="cart-phone">
                    <Phone size={14} /> Téléphone (Sénégal)
                  </label>
                  <input
                    id="cart-phone"
                    type="tel"
                    className="input mono"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="77 123 45 67"
                  />
                  {errors.phone && <span className="field-hint-error">{errors.phone}</span>}
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="cart-region">
                    <MapPin size={14} /> Région de livraison
                  </label>
                  <select
                    id="cart-region"
                    className="input"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                  >
                    {SENEGAL_ZONES.map((z) => (
                      <option key={z.region} value={z.region}>
                        {z.region}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cart-address">Adresse / Point de repère</label>
                <textarea
                  id="cart-address"
                  rows={2}
                  className="input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Quartier, rue ou marché proche..."
                />
                {errors.address && <span className="field-hint-error">{errors.address}</span>}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cart-payment">
                  <CreditCard size={14} /> Mode de règlement
                </label>
                <select
                  id="cart-payment"
                  className="input"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                >
                  {PAYMENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', fontSize: '0.8rem', color: 'var(--on-surface-variant)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={acceptedRules}
                  onChange={(e) => setAcceptedRules(e.target.checked)}
                />
                <span>
                  Je confirme mon identité et accepte la vérification du stock disponible lors de la validation de la commande.
                </span>
              </label>
              {errors.acceptedRules && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--error)' }}>
                  <AlertCircle size={14} />
                  <span>{errors.acceptedRules}</span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="kpi-box" style={{ display: 'grid', gap: '0.4rem' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--primary)' }}>
                  Identité &amp; Livraison
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--on-surface)' }}>{fullName}</div>
                <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                  {phone} • {region}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)' }}>{address}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--on-surface-variant)', marginTop: '0.15rem' }}>
                  Règlement : <strong style={{ color: 'var(--on-surface)' }}>{PAYMENT_OPTIONS.find((p) => p.id === paymentMode)?.label}</strong>
                </div>
              </div>

              <div className="kpi-box" style={{ display: 'grid', gap: '0.45rem' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--on-surface-variant)' }}>
                  Articles ({itemCount})
                </div>
                {cart.map((item) => (
                  <div key={item.produit.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.82rem' }}>
                    <span style={{ color: 'var(--on-surface)' }}>
                      {item.quantite} × {item.produit.titre}
                    </span>
                    <span className="mono tabular-nums" style={{ fontWeight: 700, color: 'var(--on-surface)' }}>
                      {(Number(item.produit.prix_unitaire) * Number(item.quantite)).toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Pied de modale */}
        {cart.length > 0 && (
          <div className="cart-modal-footer">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
              <span style={{ fontSize: '0.84rem', color: 'var(--on-surface-variant)' }}>Total estimé</span>
              <strong className="mono tabular-nums" style={{ fontSize: '1.12rem', color: 'var(--on-surface)' }}>
                {estimatedTotal.toLocaleString('fr-FR')} FCFA
              </strong>
            </div>

            {step === 1 && (
              <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={handleNextFromCart}>
                <span>Continuer vers identité</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}

            {step === 2 && (
              <div style={{ display: 'flex', gap: '0.55rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
                  <ArrowLeft size={16} aria-hidden="true" />
                  <span>Retour</span>
                </button>
                <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={handleNextFromIdentity}>
                  <span>Vérifier la commande</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}

            {step === 3 && (
              <div style={{ display: 'flex', gap: '0.55rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStep(2)} disabled={submitting}>
                  <ArrowLeft size={16} aria-hidden="true" />
                  <span>Modifier</span>
                </button>
                <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={handleConfirmOrder} disabled={submitting}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{submitting ? 'Validation...' : 'Confirmer la commande'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
