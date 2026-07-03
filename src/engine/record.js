// Observation plates — the pandora-box gimmick, adapted to the
// laboratory. An instrument state is a deterministic recipe: capture it
// as a token, sign it with a keypair that never leaves this machine
// (localStorage), and any copy of the instrument can reproduce the
// observation exactly. A plate is a lab record, not a "share".
//
// token   = base64url(JSON recipe)
// plate   = { record, signature, publicKey, algorithm, issued }
// Ed25519 via WebCrypto where available; ECDSA P-256 fallback.

const KEY_STORE = 'somatone.plate.keys.v1';

function b64url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function getKeypair() {
  const stored = localStorage.getItem(KEY_STORE);
  if (stored) {
    try {
      const { alg, priv, pub } = JSON.parse(stored);
      const params = alg === 'Ed25519' ? { name: 'Ed25519' } : { name: 'ECDSA', namedCurve: 'P-256' };
      const usages = ['sign'];
      const privKey = await crypto.subtle.importKey('jwk', priv, params, true, usages);
      const pubKey = await crypto.subtle.importKey('jwk', pub, params, true, ['verify']);
      return { alg, privKey, pubKey };
    } catch { /* regenerate below */ }
  }
  let alg = 'Ed25519';
  let pair;
  try {
    pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  } catch {
    alg = 'ECDSA-P256';
    pair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  }
  localStorage.setItem(KEY_STORE, JSON.stringify({
    alg,
    priv: await crypto.subtle.exportKey('jwk', pair.privateKey),
    pub: await crypto.subtle.exportKey('jwk', pair.publicKey),
  }));
  return { alg, privKey: pair.privateKey, pubKey: pair.publicKey };
}

function signParams(alg) {
  return alg === 'Ed25519' ? { name: 'Ed25519' } : { name: 'ECDSA', hash: 'SHA-256' };
}

// recipe → token
export function encodeToken(recipe) {
  return b64url(new TextEncoder().encode(JSON.stringify(recipe)));
}

// token → recipe (throws on malformed input)
export function decodeToken(token) {
  const recipe = JSON.parse(new TextDecoder().decode(b64urlDecode(token.trim())));
  if (recipe.v !== 1 || !Array.isArray(recipe.voices)) throw new Error('not a plate token');
  return recipe;
}

// capture + sign → downloadable certificate object
export async function filePlate(recipe) {
  const token = encodeToken(recipe);
  const { alg, privKey, pubKey } = await getKeypair();
  const sig = await crypto.subtle.sign(
    signParams(alg), privKey, new TextEncoder().encode(token));
  return {
    instrument: 'SOMA.TONE SM-01',
    kind: 'observation plate',
    algorithm: alg,
    issued: new Date().toISOString(),
    token,
    signature: b64url(sig),
    publicKey: await crypto.subtle.exportKey('jwk', pubKey),
    record: recipe,
  };
}

// verify a plate certificate (returns boolean; never throws)
export async function verifyPlate(plate) {
  try {
    const params = plate.algorithm === 'Ed25519'
      ? { name: 'Ed25519' }
      : { name: 'ECDSA', namedCurve: 'P-256' };
    const pubKey = await crypto.subtle.importKey('jwk', plate.publicKey, params, true, ['verify']);
    return await crypto.subtle.verify(
      signParams(plate.algorithm), pubKey,
      b64urlDecode(plate.signature), new TextEncoder().encode(plate.token));
  } catch {
    return false;
  }
}

// trigger a browser download of the certificate
export function downloadPlate(plate) {
  const stamp = plate.issued.replace(/[:.]/g, '-').slice(0, 19);
  const blob = new Blob([JSON.stringify(plate, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `somatone-plate-${stamp}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
