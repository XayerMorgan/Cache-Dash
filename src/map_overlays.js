// Cache Dash: Leaflet Tile Layers & Field Instrument SVG DivIcon Factories
import { CACHE_ICONS } from './icons.js';

export function createBaseMapLayers(L) {
  return {
    street: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }),
    satellite: L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri'
      }
    ),
    topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17,
      attribution: '&copy; OpenTopoMap'
    })
  };
}

export function createCustomCacheIcon(L, iconId, isTarget = false, isFaded = false) {
  const iconObj = CACHE_ICONS.find((c) => c.id === iconId) || CACHE_ICONS[0];
  const size = isTarget ? 50 : 38;
  const classes = ['pin-bubble', isTarget ? 'pin-target' : 'pin-standard', isFaded ? 'pin-faded' : '']
    .filter(Boolean)
    .join(' ');

  return L.divIcon({
    className: 'custom-l-icon',
    html: `<div class="${classes}">${iconObj.svg}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

export function createCompletedCacheIcon(L) {
  return L.divIcon({
    className: 'custom-l-icon-completed',
    html: `<div class="pin-bubble pin-completed"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="3" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
}

export function createSequentialCacheIcon(L, seqNum, isTarget = false, isFaded = false) {
  const size = isTarget ? 50 : 38;
  const classes = ['pin-bubble', isTarget ? 'pin-target' : 'pin-seq', isFaded ? 'pin-faded' : '']
    .filter(Boolean)
    .join(' ');
  return L.divIcon({
    className: 'custom-l-icon-sequence',
    html: `<div class="${classes}">${seqNum}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

export function createDraftPinIcon(L) {
  return L.divIcon({
    className: 'custom-l-icon',
    html: `<div class="pin-bubble pin-draft"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2.2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22]
  });
}

export function createUserDotIcon(L) {
  return L.divIcon({
    className: 'user-location-dot',
    html: '<div class="user-gps-dot"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
}

export function createAdversaryIcon(L) {
  return L.divIcon({
    className: 'adversary-icon',
    html: `<div class="hunter-marker-dot" aria-label="The Hunter">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" style="width:15px;height:15px;">
        <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 5a5 5 0 110 10 5 5 0 010-10z"/>
      </svg>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  });
}

export function createHotDropIcon(L) {
  return L.divIcon({
    className: 'custom-l-icon',
    html: `<div class="pin-bubble pin-hotdrop">5x</div>`,
    iconSize: [46, 46],
    iconAnchor: [23, 23]
  });
}

export function createCaptureBurstIcon(L, points, combo = 1) {
  const isCombo = combo > 1;
  const label = isCombo ? `+${points} pts · ${combo}x!` : `+${points} pts`;
  return L.divIcon({
    className: 'capture-burst-icon',
    html: `
      <div class="capture-burst-wrap" aria-hidden="true">
        <div class="capture-burst-ring ${isCombo ? 'is-combo' : ''}"></div>
        <div class="capture-score-pop ${isCombo ? 'is-combo' : ''}">${label}</div>
      </div>`,
    iconSize: [120, 120],
    iconAnchor: [60, 60]
  });
}
