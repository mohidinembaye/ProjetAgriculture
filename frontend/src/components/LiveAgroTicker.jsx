import React from 'react';
import { CloudSun, Droplets, Leaf, MapPin, ShieldCheck, Sprout, TrendingUp } from 'lucide-react';

const TICKER_ITEMS = [
  { icon: CloudSun, zone: 'Thiès', value: '29°C • Ciel dégagé' },
  { icon: TrendingUp, zone: 'Oignon Dakar', value: '465 FCFA/kg (+6%)' },
  { icon: Droplets, zone: 'Saint-Louis', value: 'Irrigation 06h–08h' },
  { icon: Sprout, zone: 'Casamance', value: 'Riz & mangues certifiés' },
  { icon: Leaf, zone: 'Kaolack', value: 'Arachide lot vérifié' },
  { icon: ShieldCheck, zone: 'Stock ACID', value: 'Traçabilité temps réel' },
  { icon: MapPin, zone: 'Tambacounda', value: '33°C • Alerte chaleur' }
];

function TickerSet({ prefix }) {
  return (
    <div className="agro-ticker-group" aria-hidden={prefix === 'clone'}>
      {TICKER_ITEMS.map((item, idx) => {
        const Icon = item.icon;
        return (
          <div key={`${prefix}-${idx}`} className="agro-ticker-item">
            <span className="pulse-dot agro-ticker-dot" aria-hidden="true" />
            <Icon size={13} className="agro-ticker-icon" aria-hidden="true" />
            <strong className="agro-ticker-zone">{item.zone}</strong>
            <span className="mono agro-ticker-val">{item.value}</span>
          </div>
        );
      })}
    </div>
  );
}

export function LiveAgroTicker() {
  return (
    <div className="agro-ticker-wrap" role="region" aria-label="Flux agricole en direct du Sénégal">
      <div className="agro-ticker-track">
        <TickerSet prefix="main" />
        <TickerSet prefix="clone" />
      </div>
    </div>
  );
}
