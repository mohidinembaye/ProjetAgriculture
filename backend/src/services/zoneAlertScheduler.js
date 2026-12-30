import { SENEGAL_ZONES } from '../adapters/weatherAdapter.js';

const DEFAULT_TTL_MS = 3 * 60 * 60 * 1000; // 3 heures
const DEFAULT_INTERVAL_MS = 60 * 60 * 1000; // Vérification horaire

export function createZoneAlertScheduler({
  alerteService,
  zones = SENEGAL_ZONES,
  ttlMs = DEFAULT_TTL_MS,
  nowFn = () => Date.now()
} = {}) {
  const lastEvaluatedAt = new Map();
  const inFlightZones = new Set();
  let sweepInFlight = false;
  let intervalHandle = null;

  function normalizeZoneKey(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  function zoneKey(zone) {
    if (zone?.id) return normalizeZoneKey(zone.id);
    if (zone?.region) return normalizeZoneKey(zone.region);
    return `${zone?.latitude},${zone?.longitude}`;
  }

  async function evaluateZoneIfStale(zone, { force = false } = {}) {
    if (!zone || !alerteService?.evaluateZone) {
      return { skipped: true, reason: 'INVALID_ZONE' };
    }
    const key = zoneKey(zone);
    if (inFlightZones.has(key)) {
      return { skipped: true, reason: 'IN_FLIGHT' };
    }

    const now = nowFn();
    const last = lastEvaluatedAt.get(key);
    if (!force && last !== undefined && now - last < ttlMs) {
      return { skipped: true, reason: 'FRESH' };
    }

    inFlightZones.add(key);
    try {
      const alertes = await alerteService.evaluateZone(
        {
          region: zone.region,
          latitude: zone.latitude,
          longitude: zone.longitude
        },
        null
      );
      lastEvaluatedAt.set(key, nowFn());
      return { skipped: false, region: zone.region, alertes };
    } catch (err) {
      return { skipped: false, region: zone.region, error: err?.message || 'EVALUATION_ERROR' };
    } finally {
      inFlightZones.delete(key);
    }
  }

  async function runAllZonesSweep() {
    if (sweepInFlight) {
      return { skipped: true, reason: 'SWEEP_IN_FLIGHT' };
    }
    sweepInFlight = true;
    const results = [];
    try {
      for (const zone of zones) {
        results.push(await evaluateZoneIfStale(zone));
      }
      return { skipped: false, results };
    } finally {
      sweepInFlight = false;
    }
  }

  function start({ intervalMs = DEFAULT_INTERVAL_MS } = {}) {
    if (intervalHandle) return { stop };
    intervalHandle = setInterval(() => {
      runAllZonesSweep().catch(() => {});
    }, intervalMs);
    intervalHandle.unref?.();
    return { stop };
  }

  function stop() {
    if (intervalHandle) {
      clearInterval(intervalHandle);
      intervalHandle = null;
    }
  }

  return {
    evaluateZoneIfStale,
    runAllZonesSweep,
    start,
    stop
  };
}
