import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, Check, Package, Sprout, X } from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';

const ALERT_TYPE_LABELS = {
  METEO_DANGEREUSE: 'Météo dangereuse',
  SECHERESSE: 'Risque de sécheresse',
  FORTE_PLUIE: 'Fortes pluies',
  PLUIE_INTENSE: 'Pluie intense',
  CANICULE: 'Forte chaleur',
  VENT_FORT: 'Vents forts',
  INONDATION: 'Risque d’inondation',
  MALADIE_ZONE: 'Maladie / foyer',
  MALADIE: 'Alerte sanitaire',
  MALADIE_PLANTE: 'Maladie végétale',
  RAVAGEUR: 'Risque ravageurs',
  GEL: 'Risque de froid',
  STOCK_BAS: 'Stock faible',
  PRIX_FAVORABLE: 'Prix favorable'
};

function getAlertTitle(alerte) {
  if (alerte?.titre) return alerte.titre;
  return ALERT_TYPE_LABELS[alerte?.type_alerte] || 'Alerte agricole';
}

export function NotificationsBell() {
  const { user, token } = useAuth();
  const [open, setOpen] = useState(false);
  const [alertes, setAlertes] = useState([]);
  const [stockAlertes, setStockAlertes] = useState([]);
  const [pendingLots, setPendingLots] = useState([]);
  const containerRef = useRef(null);

  const isFarmer = user?.role === 'AGRICULTEUR';
  const isAgent = user?.role === 'AGENT_TERRAIN';
  const visible = Boolean(token && (isFarmer || isAgent));

  async function loadNotifications() {
    if (!visible) return;
    try {
      const requests = [apiRequest('/api/alertes', { token }).catch(() => ({ alertes: [] }))];
      if (isAgent) {
        requests.push(apiRequest('/api/stock/alertes-seuil', { token }).catch(() => ({ produits: [] })));
        requests.push(apiRequest('/api/signalements', { token }).catch(() => ({ signalements: [] })));
      }
      const [alRes, stRes, sigRes] = await Promise.all(requests);
      const dangerOnly = (alRes?.alertes || []).filter(
        (a) => a.type_alerte !== 'STOCK_BAS' && a.type_alerte !== 'PRIX_FAVORABLE'
      );
      setAlertes(dangerOnly);
      if (isAgent) {
        setStockAlertes(stRes?.produits || []);
        setPendingLots((sigRes?.signalements || []).filter((s) => s.statut === 'SIGNALE'));
      }
    } catch {}
  }

  useEffect(() => {
    loadNotifications();
  }, [token, user?.role]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onOutsideClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onOutsideClick);
    };
  }, [open]);

  if (!visible) return null;

  async function handleMarkRead(id) {
    try {
      await apiRequest(`/api/alertes/${id}/lire`, { method: 'PATCH', token });
      setAlertes((prev) => prev.map((a) => (a.id === id ? { ...a, est_lue: true } : a)));
    } catch {}
  }

  const unreadAlerts = alertes.filter((a) => !a.est_lue).length;
  const totalBadge = unreadAlerts + (isAgent ? stockAlertes.length + pendingLots.length : 0);

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="cart-nav-btn"
        aria-label={`Notifications (${totalBadge} non lues)`}
        aria-expanded={open}
        title="Notifications"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) loadNotifications();
        }}
      >
        <Bell size={16} aria-hidden="true" />
        {totalBadge > 0 && <span className="cart-nav-badge mono">{totalBadge > 9 ? '9+' : totalBadge}</span>}
      </button>

      {open && (
        <div
          className="notif-popover surface-enter"
          role="dialog"
          aria-label="Notifications et annonces"
        >
          <div className="notif-popover-header">
            <strong style={{ fontSize: '0.9rem', color: 'var(--on-surface)' }}>
              Notifications
            </strong>
            <button
              type="button"
              className="theme-toggle-btn"
              style={{ width: 32, height: 32, minWidth: 32, minHeight: 32 }}
              aria-label="Fermer les notifications"
              onClick={() => setOpen(false)}
            >
              <X size={15} />
            </button>
          </div>

          <div className="notif-popover-body">
            {isAgent && pendingLots.length > 0 && (
              <div className="notif-section">
                <div className="notif-section-title">
                  <Sprout size={13} color="var(--primary)" /> Récoltes à collecter ({pendingLots.length})
                </div>
                {pendingLots.slice(0, 4).map((s) => (
                  <div key={s.id} className="notif-item">
                    <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--on-surface)' }}>
                      {s.titre}
                    </div>
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)' }}>
                      {s.region} • {s.quantite_estimee} {s.unite || 'kg'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isAgent && stockAlertes.length > 0 && (
              <div className="notif-section">
                <div className="notif-section-title">
                  <Package size={13} color="var(--warning)" /> Annonces stock bas ({stockAlertes.length})
                </div>
                {stockAlertes.slice(0, 4).map((p) => (
                  <div key={p.id} className="notif-item">
                    <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--on-surface)' }}>
                      {p.titre}
                    </div>
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--warning)' }}>
                      Reste {p.stock_disponible} {p.unite || 'kg'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="notif-section">
              <div className="notif-section-title">
                <AlertTriangle size={13} color="var(--error)" /> Alertes danger ({unreadAlerts})
              </div>
              {alertes.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--on-surface-variant)' }}>
                  Aucune alerte de danger active.
                </p>
              ) : (
                alertes.slice(0, 6).map((a) => (
                  <div
                    key={a.id}
                    className="notif-item"
                    style={{ opacity: a.est_lue ? 0.65 : 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--on-surface)', overflowWrap: 'break-word' }}>
                        {getAlertTitle(a)}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', overflowWrap: 'break-word' }}>
                        {a.region} — {a.message}
                      </div>
                    </div>
                    {!a.est_lue && (
                      <button
                        type="button"
                        aria-label="Marquer comme lue"
                        className="btn btn-secondary"
                        style={{ minHeight: 32, minWidth: 32, padding: 0, flexShrink: 0 }}
                        onClick={() => handleMarkRead(a.id)}
                      >
                        <Check size={13} />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
