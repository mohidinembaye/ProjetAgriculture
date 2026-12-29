import React, { useEffect, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  CloudDrizzle,
  CloudRain,
  CloudSun,
  Droplets,
  MapPin,
  RefreshCw,
  Sun,
  ThermometerSun,
  Wind
} from 'lucide-react';
import { apiRequest } from '../services/apiClient.js';
import { SENEGAL_ZONES, getRegionBase, normalizeZoneWeather } from '../utils/senegalRegions.js';

function WeatherIconSvg({ type, size = 22 }) {
  switch (type) {
    case 'rain':
      return <CloudRain size={size} color="#10B981" aria-hidden="true" />;
    case 'drizzle':
      return <CloudDrizzle size={size} color="#10B981" aria-hidden="true" />;
    case 'wind':
      return <Wind size={size} color="#10B981" aria-hidden="true" />;
    case 'hot':
      return <ThermometerSun size={size} color="#10B981" aria-hidden="true" />;
    case 'cloud-sun':
      return <CloudSun size={size} color="#10B981" aria-hidden="true" />;
    default:
      return <Sun size={size} color="#10B981" aria-hidden="true" />;
  }
}

function WeatherChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="recharts-glass-tooltip">
      <div style={{ fontWeight: 700, marginBottom: '0.2rem', color: '#10B981' }}>{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="mono" style={{ fontSize: '0.76rem' }}>
          {entry.name} : <strong>{entry.value}{entry.dataKey === 'pluie_mm' ? ' mm' : '°C'}</strong>
        </div>
      ))}
    </div>
  );
}

export function WeatherLiveWidget({ region = 'Thiès', latitude, longitude, onRegionChange = null, compact = false }) {
  const base = getRegionBase(region);
  const targetLat = Number.isFinite(Number(latitude)) ? Number(latitude) : base.latitude;
  const targetLon = Number.isFinite(Number(longitude)) ? Number(longitude) : base.longitude;

  const [weather, setWeather] = useState(() => normalizeZoneWeather(base));
  const [loading, setLoading] = useState(false);

  async function fetchWeather() {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        lat: String(targetLat),
        lon: String(targetLon),
        region: base.region
      }).toString();
      const res = await apiRequest(`/api/meteo?${qs}`);
      const raw = res?.meteo ? { ...res, ...res.meteo } : res;
      setWeather(normalizeZoneWeather({ ...raw, region: base.region, latitude: targetLat, longitude: targetLon }));
    } catch {
      setWeather(normalizeZoneWeather(base));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchWeather();
  }, [base.region, targetLat, targetLon]);

  return (
    <section className="card-dark surface-enter" aria-label={`Météo à ${weather.region}`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', color: '#10B981', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <span className="pulse-dot" style={{ backgroundColor: '#10B981' }} />
              <span>Météo {weather.source === 'live' ? 'Live' : 'Sahel'}</span>
            </div>
            <h3 style={{ margin: '0.2rem 0 0', fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <MapPin size={16} color="#10B981" aria-hidden="true" />
              <span>{weather.region}</span>
            </h3>
            <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.9)', marginTop: '0.15rem' }}>
              {weather.condition_fr} — {weather.condition_wolof}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <WeatherIconSvg type={weather.iconType} size={24} />
            <div className="mono tabular-nums" style={{ fontSize: '1.9rem', fontWeight: 700, lineHeight: 1 }}>
              {Math.round(weather.temp_actuelle_c)}°C
            </div>
            <button
              type="button"
              aria-label="Actualiser la météo"
              onClick={fetchWeather}
              disabled={loading}
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#FFFFFF',
                borderRadius: '8px',
                minWidth: '40px',
                minHeight: '40px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        {typeof onRegionChange === 'function' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {SENEGAL_ZONES.map((z) => {
              const active = z.region.toLowerCase() === weather.region.toLowerCase();
              return (
                <button
                  key={z.region}
                  type="button"
                  onClick={() => onRegionChange(z.region)}
                  style={{
                    minHeight: '38px',
                    padding: '0.3rem 0.72rem',
                    borderRadius: '9999px',
                    border: active ? '1px solid #10B981' : '1px solid rgba(255,255,255,0.14)',
                    background: active ? '#10B981' : 'rgba(255,255,255,0.06)',
                    color: active ? '#FFFFFF' : '#F0F7F4',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {z.region}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: '0.55rem' }}>
          <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: '10px', padding: '0.6rem', border: '1px solid rgba(255,255,255,0.12)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', color: '#D2E5DC', fontWeight: 700 }}>
              <CloudRain size={12} color="#34D399" /> PLUIE 7J
            </div>
            <div className="mono tabular-nums" style={{ fontSize: '1.02rem', fontWeight: 700, marginTop: '0.2rem', color: '#FFFFFF' }}>
              {weather.pluie_7j_mm} mm
            </div>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: '10px', padding: '0.6rem', border: '1px solid rgba(255,255,255,0.12)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', color: '#D2E5DC', fontWeight: 700 }}>
              <Droplets size={12} color="#34D399" /> HUMIDITÉ
            </div>
            <div className="mono tabular-nums" style={{ fontSize: '1.02rem', fontWeight: 700, marginTop: '0.2rem', color: '#FFFFFF' }}>
              {weather.humidite_pct}%
            </div>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: '10px', padding: '0.6rem', border: '1px solid rgba(255,255,255,0.12)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', color: '#D2E5DC', fontWeight: 700 }}>
              <Wind size={12} color="#34D399" /> VENT
            </div>
            <div className="mono tabular-nums" style={{ fontSize: '1.02rem', fontWeight: 700, marginTop: '0.2rem', color: '#FFFFFF' }}>
              {weather.vent_kmh} km/h
            </div>
          </div>
        </div>

        <div style={{ width: '100%', height: compact ? 140 : 165 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={weather.previsions_7j} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" vertical={false} />
              <XAxis dataKey="jour" tick={{ fill: '#D8EAE2', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="temp" tick={{ fill: '#D8EAE2', fontSize: 11 }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
              <YAxis yAxisId="rain" orientation="right" hide />
              <Tooltip content={<WeatherChartTooltip />} />
              <Bar
                yAxisId="rain"
                dataKey="pluie_mm"
                name="Pluie"
                fill="rgba(16, 185, 129, 0.38)"
                radius={[5, 5, 0, 0]}
                barSize={16}
                isAnimationActive={true}
                animationDuration={850}
              />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="temp_max_c"
                name="T° Max"
                stroke="#10B981"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#10B981', stroke: '#0E1714', strokeWidth: 2 }}
                isAnimationActive={true}
                animationDuration={1000}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div style={{ fontSize: '0.82rem', color: '#F0F7F4', borderTop: '1px solid rgba(255,255,255,0.14)', paddingTop: '0.7rem' }}>
          {weather.conseil_agricole}
        </div>
      </div>
    </section>
  );
}
