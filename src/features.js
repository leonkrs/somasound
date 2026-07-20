export const FEATURE_DEFAULTS = Object.freeze({ mood: true });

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
