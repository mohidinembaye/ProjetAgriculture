import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  CloudRain,
  MapPin,
  Package,
  Thermometer
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { SENEGAL_ZONES } from '../utils/senegalRegions.js';

function StatsTooltip({ active, payload, metric }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="recharts-glass-tooltip">
      <div style={{ fontWeight: 700, color: '#10B981' }}>{row.region}</div>
      <div className="mono" style={{ fontSize: '0.78rem', marginTop: '0.2rem', display: 'grid', gap: '0.15rem' }}>
        {metric === 'meteo' && (
          <>
            <span>Température : <strong>{row.temp_c !== null ? `${row.temp_c}°C` : '—'}</strong></span>
            <span>Pluie : <strong>{row.pluie_mm} mm</strong></span>
            <span>Vent : <strong>{row.vent_kmh} km/h</strong></span>
          </>
        )}
        {metric === 'stock' && (
          <>
            <span>Stock : <strong>{row.stock_total.toLocaleString('fr-FR')} unités</strong></span>
            <span>Lots : <strong>{row.nb_lots}</strong></span>
          </>
        )}
        {metric === 'prix' && (
          <>
            <span>Prix moyen : <strong>{row.prix_moyen ? `${row.prix_moyen.toLocaleString('fr-FR')} FCFA` : '—'}</strong></span>
            <span>Lots : <strong>{row.nb_lots}</strong></span>
          </>
        )}
        {metric === 'alertes' && (
          <span>Alertes actives : <strong>{row.nb_alertes}</strong></span>
        )}
      </div>
    </div>
  );
}

function getRiskLabel(risk) {
  const r = String(risk || '').toUpperCase();
  if (r.includes('CRIT') || r.includes('ELEV') || r.includes('HAUT')) return { label: 'Élevé', color: 'var(--error)' };
  if (r.includes('MOD') || r.includes('MOYEN') || r.includes('AVERT')) return { label: 'Modéré', color: 'var(--warning)' };
  return { label: 'Normal', color: 'var(--primary)' };
}

export function SenegalAgroStats({
  produits: produitsProp = null,
  alertes = [],
  selectable = false,
  selectedRegion = '',
  selectedPosition = null,
  onSelectLocation,
  onRegionSelect,
  hideVigilance = false,
  title = 'Statistiques régionales en temps réel'
}) {
  const hasAlertesMode = !hideVigilance && Array.isArray(alertes) && alertes.length > 0;
  const [zonesLive, setZonesLive] = useState([]);
  const [produitsLive, setProduitsLive] = useState([]);
  const [loading, setLoading] = useState(true);
  const [metric, setMetric] = useState(hasAlertesMode ? 'alertes' : 'meteo');

  useEffect(() => {
    let active = true;
    async function loadLive() {
      setLoading(true);
      try {
        const reqs = [apiRequest('/api/meteo/zones').catch(() => ({ zones: [] }))];
        if (!Array.isArray(produitsProp)) {
          reqs.push(apiRequest('/api/boutique/produits').catch(() => ({ produits: [] })));
        }
        const [zonesRes, prodRes] = await Promise.all(reqs);
        if (!active) return;
        setZonesLive(zonesRes?.zones || []);
        if (prodRes?.produits) setProduitsLive(prodRes.produits);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadLive();
    return () => {
      active = false;
    };
  }, [produitsProp]);

  const effectiveProduits = Array.isArray(produitsProp) ? produitsProp : produitsLive;

  const regionRows = useMemo(() => {
    return SENEGAL_ZONES.map((base) => {
      const live = zonesLive.find(
        (z) => String(z.region || '').toLowerCase() === base.region.toLowerCase()
      );
      const regionProds = effectiveProduits.filter(
        (p) => String(p.region || '').toLowerCase() === base.region.toLowerCase()
      );
      const regionAlertes = (alertes || []).filter(
        (a) => String(a.region || '').toLowerCase() === base.region.toLowerCase() && !a.est_lue
      );
      const stockTotal = regionProds.reduce((acc, p) => acc + Number(p.stock_disponible || 0), 0);
      const prixAvg =
        regionProds.length > 0
          ? Math.round(regionProds.reduce((acc, p) => acc + Number(p.prix_unitaire || 0), 0) / regionProds.length)
          : 0;

      const tempVal =
        live?.temp_actuelle_c ?? live?.temperature_c ?? live?.meteo?.temp_actuelle_c ?? null;
      const pluieVal = Number(live?.pluie_mm ?? live?.precipitations_mm ?? live?.meteo?.pluie_mm ?? 0);
      const ventVal = Number(live?.vent_kmh ?? live?.meteo?.vent_kmh ?? 0);
      const riskRaw = live?.niveau_risque || (regionAlertes.length > 0 ? 'ELEVE' : 'NORMAL');

      return {
        region: base.region,
        latitude: base.latitude,
        longitude: base.longitude,
        temp_c: tempVal !== null && Number.isFinite(Number(tempVal)) ? Math.round(Number(tempVal)) : null,
        pluie_mm: Number.isFinite(pluieVal) ? Math.round(pluieVal * 10) / 10 : 0,
        vent_kmh: Number.isFinite(ventVal) ? Math.round(ventVal) : 0,
        niveau_risque: riskRaw,
        nb_lots: regionProds.length,
        stock_total: stockTotal,
        prix_moyen: prixAvg,
        nb_alertes: regionAlertes.length
      };
    });
  }, [zonesLive, effectiveProduits, alertes]);

  const summary = useMemo(() => {
    const withTemp = regionRows.filter((r) => r.temp_c !== null);
    const avgTemp =
      withTemp.length > 0
        ? Math.round(withTemp.reduce((s, r) => s + r.temp_c, 0) / withTemp.length)
        : null;
    const totalLots = regionRows.reduce((s, r) => s + r.nb_lots, 0);
    const totalStock = regionRows.reduce((s, r) => s + r.stock_total, 0);
    const totalAlertes = regionRows.reduce((s, r) => s + r.nb_alertes, 0);
    const riskZones = regionRows.filter(
      (r) => getRiskLabel(r.niveau_risque).label !== 'Normal'
    ).length;
    return { avgTemp, totalLots, totalStock, totalAlertes, riskZones };
  }, [regionRows]);

  function handleSelectRegion(regionName) {
    const base = SENEGAL_ZONES.find((z) => z.region === regionName);
    if (!base) {
      onRegionSelect?.('');
      return;
    }
    onRegionSelect?.(base.region);
    if (selectable && onSelectLocation) {
      onSelectLocation({
        latitude: Number(base.latitude.toFixed(5)),
        longitude: Number(base.longitude.toFixed(5)),
        region: base.region
      });
    }
  }

  const chartDataKey =
    metric === 'meteo'
      ? 'temp_c'
      : metric === 'stock'
      ? 'stock_total'
      : metric === 'prix'
      ? 'prix_moyen'
      : 'nb_alertes';

  const activeRegionLabel = selectedRegion || (selectedPosition ? 'Zone sélectionnée' : '');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '1.02rem' }}>
            <BarChart3 size={18} color="var(--primary)" aria-hidden="true" />
            <span>{title}</span>
          </h3>
          {activeRegionLabel && (
            <div style={{ fontSize: '0.78rem', color: 'var(--on-surface-variant)', marginTop: '0.18rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <MapPin size={12} color="var(--primary)" aria-hidden="true" />
              <span>Zone active : <strong>{activeRegionLabel}</strong></span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', width: '100%', maxWidth: '420px' }}>
          <div className="form-field" style={{ flex: '1 1 160px', marginBottom: 0 }}>
            <label htmlFor="stats-region-select">Région</label>
            <select
              id="stats-region-select"
              className="input"
              value={selectedRegion || ''}
              onChange={(e) => handleSelectRegion(e.target.value)}
            >
              {!selectable && <option value="">Toutes les régions</option>}
              {SENEGAL_ZONES.map((z) => (
                <option key={z.region} value={z.region}>
                  {z.region}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field" style={{ flex: '1 1 150px', marginBottom: 0 }}>
            <label htmlFor="stats-metric-select">Indicateur</label>
            <select
              id="stats-metric-select"
              className="input"
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
            >
              <option value="meteo">Météo (°C)</option>
              <option value="stock">Stock réel</option>
              <option value="prix">Prix moyen (FCFA)</option>
              {!hideVigilance && <option value="alertes">Alertes actives</option>}
            </select>
          </div>
        </div>
      </div>

      {/* KPI temps réel */}
      <div className="kpi-grid admin-kpi-grid" aria-label="Indicateurs temps réel">
        <div className="kpi-box">
          <div className="kpi-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <Thermometer size={13} color="var(--primary)" aria-hidden="true" /> Temp. moy.
          </div>
          <div className="font-headline tabular-nums admin-kpi-value">
            {summary.avgTemp !== null ? `${summary.avgTemp}°C` : '—'}
          </div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <Package size={13} color="var(--primary)" aria-hidden="true" /> Lots / Stock
          </div>
          <div className="font-headline tabular-nums admin-kpi-value">
            {summary.totalLots} <span className="admin-kpi-unit">({summary.totalStock.toLocaleString('fr-FR')})</span>
          </div>
        </div>
        {!hideVigilance && (
          <>
            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <AlertTriangle size={13} color="var(--warning)" aria-hidden="true" /> Alertes
              </div>
              <div className="font-headline tabular-nums admin-kpi-value">
                {summary.totalAlertes}
              </div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <CloudRain size={13} color="var(--primary)" aria-hidden="true" /> Zones à risque
              </div>
              <div className="font-headline tabular-nums admin-kpi-value">
                {summary.riskZones} / {regionRows.length}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Graphique live */}
      {loading ? (
        <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--on-surface-variant)', fontSize: '0.86rem' }}>
          Chargement des statistiques temps réel...
        </div>
      ) : (
        <div style={{ width: '100%', height: 230, minWidth: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={regionRows} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--outline-variant)" vertical={false} />
              <XAxis
                dataKey="region"
                tick={{ fontSize: 11, fill: 'var(--on-surface-variant)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--on-surface-variant)' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<StatsTooltip metric={metric} />} cursor={{ fill: 'rgba(16, 185, 129, 0.08)' }} />
              <Bar dataKey={chartDataKey} radius={[8, 8, 0, 0]} maxBarSize={44}>
                {regionRows.map((entry) => {
                  const isSelected = selectedRegion && entry.region === selectedRegion;
                  const fill = isSelected
                    ? '#047857'
                    : metric === 'alertes' && entry.nb_alertes > 0
                    ? '#DC2626'
                    : '#10B981';
                  return <Cell key={entry.region} fill={fill} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Synthèse compacte par zone (mobile-first) */}
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Région</th>
              <th>Temp.</th>
              <th>Stock</th>
              <th>Prix moy.</th>
              {!hideVigilance && <th>Risque</th>}
            </tr>
          </thead>
          <tbody>
            {regionRows.map((row) => {
              const risk = getRiskLabel(row.niveau_risque);
              const isSelected = selectedRegion && row.region === selectedRegion;
              return (
                <tr
                  key={row.region}
                  onClick={() => handleSelectRegion(row.region)}
                  style={{
                    cursor: 'pointer',
                    background: isSelected ? 'var(--emerald-soft)' : undefined
                  }}
                >
                  <td><strong>{row.region}</strong></td>
                  <td className="mono">{row.temp_c !== null ? `${row.temp_c}°C` : '—'}</td>
                  <td className="mono">{row.stock_total.toLocaleString('fr-FR')} ({row.nb_lots})</td>
                  <td className="mono">{row.prix_moyen ? `${row.prix_moyen.toLocaleString('fr-FR')} F` : '—'}</td>
                  {!hideVigilance && <td style={{ fontWeight: 700, color: risk.color, fontSize: '0.8rem' }}>{risk.label}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
