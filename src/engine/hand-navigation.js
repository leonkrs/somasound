import { STATIONS } from './hand-protocol.js';

export function handStationShortcutIndex(event) {
  if (!event?.shiftKey) return -1;
  const match = /^Digit([1-9])$/.exec(event.code || '');
  const index = match ? Number(match[1]) - 1 : -1;
  return index >= 0 && index < STATIONS.length ? index : -1;
}

export function handStationAtPoint(x, y, width, height) {
  const radius = width < 650 ? 44 : 50;
  let best = -1;
  let bestDistance = Infinity;
  STATIONS.forEach((station, index) => {
    const distance = Math.hypot(x - width * station.x, y - height * station.y);
    if (distance <= radius && distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

export function handStationStripRects(width, height) {
  const gap = width < 650 ? 3 : 6;
  const margin = width < 650 ? 12 : 24;
  const available = width - margin * 2 - gap * (STATIONS.length - 1);
  const itemWidth = available / STATIONS.length;
  const y = height - 146;
  return STATIONS.map((station, index) => ({
    station,
    index,
    x: margin + index * (itemWidth + gap),
    y,
    w: itemWidth,
    h: 24,
  }));
}

export function handStationStripHit(x, y, width, height) {
  const match = handStationStripRects(width, height).find(rect =>
    x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h);
  return match ? match.index : -1;
}
