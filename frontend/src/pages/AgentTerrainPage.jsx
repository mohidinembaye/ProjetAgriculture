import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileLock2, Lock, Package, PlusCircle, ShieldOff, Truck, XCircle } from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function AgentTerrainPage({ onRequireAuth }) {
  const { user, token } = useAuth();
  const [tab, setTab] = useState('file'); // 'file' | 'stock'
  const [signalements, setSignalements] = useState([]);
  const [stockProduits, setStockProduits] = useState([]);
  const [alertesSeuil, setAlertesSeuil] = useState([]);
  const [mouvements, setMouvements] = useState([]);
  const [modal, setModal] = useState(null); // { type: 'collecter'|'rejeter'|'publier', sig }
  const [modalInput, setModalInput] = useState('');
  const [ajustement, setAjustement] = useState({ produit_id: '', type_mouvement: 'AJUSTEMENT', quantite_delta: '', motif: '' });
  const [feedback, setFeedback] = useState(null);

  const isAllowed = user && (user.role === 'AGENT_TERRAIN' || user.role === 'ADMIN');

  async function loadAll() {
    if (!token || !isAllowed) return;
    try {
      const [sigData, stkData, alrData, mvtData] = await Promise.all([
        apiRequest('/api/signalements', { token }),
        apiRequest('/api/stock', { token }),
        apiRequest('/api/stock/alertes-seuil', { token }),
        apiRequest('/api/stock/mouvements', { token })
      ]);
      setSignalements(sigData.signalements || []);
      setStockProduits(stkData.produits || []);
      setAlertesSeuil(alrData.produits || []);
      setMouvements(mvtData.mouvements || []);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  useEffect(() => {
    loadAll();
  }, [token, isAllowed]);

  if (!user) {
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Lock size={20} color="var(--color-danger)" />
          <span>Authentification requise pour accéder à la console Agent Terrain.</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Se connecter
        </button>
      </div>
    );
  }

  if (!isAllowed) {
    return (
      <div className="card" role="alert" style={{ borderColor: 'var(--color-danger)', backgroundColor: 'var(--color-danger-bg)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: 700, color: 'var(--color-danger)' }}>
          <ShieldOff size={20} />
          <span>403 Forbidden — Accès réservé aux Agents Terrain et Administrateurs.</span>
        </div>
      </div>
    );
  }

  async function handleAssigner(id) {
    setFeedback(null);
    try {
      await apiRequest(`/api/signalements/${id}/assigner`, { method: 'PATCH', token });
      setFeedback({ type: 'success', message: 'Signalement pris en charge (ASSIGNE).' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleModalSubmit(e) {
    e.preventDefault();
    if (!modal) return;
    setFeedback(null);
    try {
      if (modal.type === 'collecter') {
        await apiRequest(`/api/signalements/${modal.sig.id}/collecter`, {
          method: 'PATCH',
          token,
          body: { quantite_collectee: Number(modalInput) }
        });
        setFeedback({ type: 'success', message: 'Récolte collectée et entrée de stock enregistrée (ENTREE).' });
      } else if (modal.type === 'rejeter') {
        await apiRequest(`/api/signalements/${modal.sig.id}/rejeter`, {
          method: 'PATCH',
          token,
          body: { motif_rejet: modalInput }
        });
        setFeedback({ type: 'success', message: 'Signalement rejeté avec motif tracé.' });
      } else if (modal.type === 'publier') {
        await apiRequest(`/api/signalements/${modal.sig.id}/publier`, {
          method: 'PATCH',
          token,
          body: { prix_unitaire: Number(modalInput) }
        });
        setFeedback({ type: 'success', message: 'Produit publié en boutique (EN_VENTE).' });
      }
      setModal(null);
      setModalInput('');
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleAjustement(e) {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/stock/ajustements', {
        method: 'POST',
        token,
        body: {
          produit_id: ajustement.produit_id,
          type_mouvement: ajustement.type_mouvement,
          quantite_delta: Number(ajustement.quantite_delta),
          motif: ajustement.motif
        }
      });
      setAjustement({ produit_id: '', type_mouvement: 'AJUSTEMENT', quantite_delta: '', motif: '' });
      setFeedback({ type: 'success', message: 'Mouvement compensatoire enregistré.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', color: 'var(--color-primary)' }}>
            Console Agent Terrain &amp; Stock
          </h1>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)' }}>
            Collecte terrain, publication boutique et registre de stock immuable.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            className={`btn ${tab === 'file' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('file')}
          >
            <Truck size={16} />
            <span>File Signalements ({signalements.length})</span>
          </button>
          <button
            type="button"
            className={`btn ${tab === 'stock' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('stock')}
          >
            <Package size={16} />
            <span>Stock &amp; Mouvements</span>
          </button>
        </div>
      </header>

      {alertesSeuil.length > 0 && (
        <div
          role="status"
          className="card"
          style={{
            borderLeft: '4px solid var(--color-warning)',
            backgroundColor: 'var(--color-warning-bg)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem'
          }}
        >
          <AlertTriangle size={18} color="var(--color-warning)" />
          <span>
            <strong>Alerte seuil bas :</strong> {alertesSeuil.length} produit(s) ont un stock inférieur ou égal au seuil ({alertesSeuil.map((p) => `${p.titre}: ${p.stock_disponible}`).join(', ')}).
          </span>
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          className="card"
          style={{
            borderColor: feedback.type === 'success' ? 'var(--color-success)' : 'var(--color-danger)',
            backgroundColor: feedback.type === 'success' ? 'var(--color-success-bg)' : 'var(--color-danger-bg)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={18} color="var(--color-success)" /> : <XCircle size={18} color="var(--color-danger)" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {tab === 'file' ? (
        <section className="card" aria-label="File des signalements">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-subtle)', textAlign: 'left' }}>
                  <th style={{ padding: '0.65rem' }}>Titre</th>
                  <th style={{ padding: '0.65rem' }}>Région</th>
                  <th style={{ padding: '0.65rem' }}>Quantité</th>
                  <th style={{ padding: '0.65rem' }}>Statut</th>
                  <th style={{ padding: '0.65rem' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {signalements.map((sig) => (
                  <tr key={sig.id} style={{ borderBottom: '1px solid var(--border-default)' }}>
                    <td style={{ padding: '0.65rem', fontWeight: 600 }}>{sig.titre}</td>
                    <td style={{ padding: '0.65rem' }}>{sig.region}</td>
                    <td style={{ padding: '0.65rem', fontVariantNumeric: 'tabular-nums' }}>
                      {sig.quantite_collectee ?? sig.quantite_estimee} {sig.unite}
                    </td>
                    <td style={{ padding: '0.65rem' }}>
                      <StatusBadge status={sig.statut} />
                    </td>
                    <td style={{ padding: '0.65rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {sig.statut === 'SIGNALE' && (
                        <button type="button" className="btn btn-primary" onClick={() => handleAssigner(sig.id)}>
                          Prendre en charge
                        </button>
                      )}
                      {sig.statut === 'ASSIGNE' && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => {
                              setModal({ type: 'collecter', sig });
                              setModalInput(String(sig.quantite_estimee));
                            }}
                          >
                            Collecter
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => {
                              setModal({ type: 'rejeter', sig });
                              setModalInput('');
                            }}
                          >
                            Rejeter
                          </button>
                        </>
                      )}
                      {sig.statut === 'COLLECTE_STOCKEE' && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => {
                            setModal({ type: 'publier', sig });
                            setModalInput(String(sig.prix_souhaite || 500));
                          }}
                        >
                          Publier en boutique
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="card" aria-label="Ajustement compensatoire">
            <h2 style={{ marginTop: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <PlusCircle size={18} />
              <span>Écriture compensatoire (AJUSTEMENT / RETOUR)</span>
            </h2>
            <form
              onSubmit={handleAjustement}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', alignItems: 'end' }}
            >
              <div>
                <label htmlFor="adj-prod">Produit</label>
                <select
                  id="adj-prod"
                  required
                  value={ajustement.produit_id}
                  onChange={(e) => setAjustement((a) => ({ ...a, produit_id: e.target.value }))}
                >
                  <option value="">Sélectionner...</option>
                  {stockProduits.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titre} (Stock: {p.stock_disponible})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="adj-type">Type</label>
                <select
                  id="adj-type"
                  value={ajustement.type_mouvement}
                  onChange={(e) => setAjustement((a) => ({ ...a, type_mouvement: e.target.value }))}
                >
                  <option value="AJUSTEMENT">AJUSTEMENT</option>
                  <option value="RETOUR">RETOUR</option>
                </select>
              </div>
              <div>
                <label htmlFor="adj-delta">Delta (+/-)</label>
                <input
                  id="adj-delta"
                  type="number"
                  step="0.01"
                  required
                  value={ajustement.quantite_delta}
                  onChange={(e) => setAjustement((a) => ({ ...a, quantite_delta: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="adj-motif">Motif obligatoire</label>
                <input
                  id="adj-motif"
                  type="text"
                  required
                  value={ajustement.motif}
                  onChange={(e) => setAjustement((a) => ({ ...a, motif: e.target.value }))}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                Enregistrer
              </button>
            </form>
          </section>

          <section className="card" aria-label="Registre stock immuable">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Mouvements de stock</h2>
              <span className="badge" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                <FileLock2 size={14} aria-hidden="true" />
                <span>Registre immuable (lecture seule)</span>
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                <thead>
                  <tr style={{ backgroundColor: 'var(--bg-subtle)', textAlign: 'left' }}>
                    <th style={{ padding: '0.55rem' }}>Date</th>
                    <th style={{ padding: '0.55rem' }}>Produit</th>
                    <th style={{ padding: '0.55rem' }}>Type</th>
                    <th style={{ padding: '0.55rem' }}>Delta</th>
                    <th style={{ padding: '0.55rem' }}>Avant → Après</th>
                    <th style={{ padding: '0.55rem' }}>Motif</th>
                  </tr>
                </thead>
                <tbody>
                  {mouvements.map((m) => (
                    <tr key={m.id} style={{ borderBottom: '1px solid var(--border-default)' }}>
                      <td style={{ padding: '0.55rem', fontFamily: 'var(--font-mono)' }}>
                        {new Date(m.created_at).toLocaleString('fr-FR')}
                      </td>
                      <td style={{ padding: '0.55rem', fontWeight: 600 }}>{m.produit_titre || m.produit_id}</td>
                      <td style={{ padding: '0.55rem' }}>{m.type_mouvement}</td>
                      <td style={{ padding: '0.55rem', fontVariantNumeric: 'tabular-nums' }}>
                        {m.quantite_delta > 0 ? `+${m.quantite_delta}` : m.quantite_delta}
                      </td>
                      <td style={{ padding: '0.55rem', fontVariantNumeric: 'tabular-nums' }}>
                        {m.stock_avant} → {m.stock_apres}
                      </td>
                      <td style={{ padding: '0.55rem' }}>{m.motif}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 50
          }}
        >
          <form onSubmit={handleModalSubmit} className="card" style={{ width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
              {modal.type === 'collecter' && `Collecter : ${modal.sig.titre}`}
              {modal.type === 'rejeter' && `Rejeter : ${modal.sig.titre}`}
              {modal.type === 'publier' && `Publier : ${modal.sig.titre}`}
            </h2>
            <div>
              <label htmlFor="modal-field">
                {modal.type === 'collecter' && `Quantité réelle collectée (${modal.sig.unite})`}
                {modal.type === 'rejeter' && 'Motif du rejet (obligatoire)'}
                {modal.type === 'publier' && `Prix unitaire de vente (FCFA / ${modal.sig.unite})`}
              </label>
              <input
                id="modal-field"
                type={modal.type === 'rejeter' ? 'text' : 'number'}
                step={modal.type === 'rejeter' ? undefined : '0.01'}
                required
                value={modalInput}
                onChange={(e) => setModalInput(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>
                Annuler
              </button>
              <button type="submit" className="btn btn-primary">
                Confirmer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
