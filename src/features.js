// MOOD (the separate authored-room page) is paused — its intent now lives as
// the ROOM INTENTIONS library category, which plays through the instrument
// itself. The page and its code remain in the tree/history, dark behind this
// flag, in case the standalone room returns.
export const FEATURE_DEFAULTS = Object.freeze({ mood: false });

export function featureEnabled(name, runtime = globalThis) {
  const override = runtime?.__SOMA_FEATURES__?.[name];
  if (typeof override === 'boolean') return override;
  return FEATURE_DEFAULTS[name] === true;
}

export function mountFeatureLinks(doc = globalThis.document, runtime = globalThis) {
  if (!doc?.querySelectorAll) return;
  for (const element of doc.querySelectorAll('[data-feature]')) {
    const enabled = featureEnabled(element.dataset.feature, runtime);
    element.hidden = !enabled;
    element.setAttribute('aria-hidden', String(!enabled));
  }
}
