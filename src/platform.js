// SOMA's single browser/native boundary. Application code never reaches into
// window.__TAURI__ directly; the static browser instrument remains first-class.

export const BINARY_CHUNK_BYTES = 8190; // divisible by 3, safely below call-stack limits

function runtimeWindow(runtime = globalThis) {
  return runtime?.window || runtime;
}

export function isDesktop(runtime = globalThis) {
  const win = runtimeWindow(runtime);
  return typeof win?.__TAURI__?.core?.invoke === 'function';
}

export async function invokeNative(command, args, runtime = globalThis) {
  const win = runtimeWindow(runtime);
  if (!isDesktop(win)) {
    throw { code: 'bridge-unavailable', message: 'The SOMA desktop bridge is unavailable.' };
  }
  return win.__TAURI__.core.invoke(command, args);
}

export function normaliseNativeError(error, fallback = 'The native operation failed.') {
  if (error && typeof error === 'object') {
    return {
      code: typeof error.code === 'string' ? error.code : 'unknown',
      message: typeof error.message === 'string' ? error.message : fallback,
    };
  }
  return { code: 'unknown', message: typeof error === 'string' ? error : fallback };
}

export function base64FromBytes(value, chunkBytes = BINARY_CHUNK_BYTES) {
  const bytes = value instanceof Uint8Array
    ? value
    : value instanceof ArrayBuffer
      ? new Uint8Array(value)
      : ArrayBuffer.isView(value)
        ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
        : null;
  if (!bytes) throw new TypeError('Binary delivery requires an ArrayBuffer or typed array.');
  if (!Number.isInteger(chunkBytes) || chunkBytes < 3) throw new RangeError('chunkBytes must be at least 3.');

  // Every chunk except the last ends on a three-byte boundary, so separately
  // encoded segments concatenate without interior base64 padding.
  const aligned = chunkBytes - (chunkBytes % 3);
  let encoded = '';
  for (let offset = 0; offset < bytes.length; offset += aligned) {
    const chunk = bytes.subarray(offset, Math.min(bytes.length, offset + aligned));
    let binary = '';
    for (let i = 0; i < chunk.length; i += 0x800) {
      binary += String.fromCharCode(...chunk.subarray(i, Math.min(chunk.length, i + 0x800)));
    }
    encoded += btoa(binary);
  }
  return encoded;
}

export function downloadBytes(bytes, name, type = 'application/octet-stream', runtime = globalThis) {
  const win = runtimeWindow(runtime);
  // The deployed browser demo keeps no download path — the flag is set at
  // boot by src/web-demo.js (markWebDemo), never inside the desktop shell.
  if (win?.__SOMA_WEB_DEMO__ === true) {
    throw { code: 'web-demo', message: 'Exports live in the desktop instrument.' };
  }
  const doc = win?.document;
  if (!doc?.createElement || typeof win.Blob !== 'function' || !win.URL?.createObjectURL) {
    throw new Error('Browser downloads are unavailable in this environment.');
  }
  const href = win.URL.createObjectURL(new win.Blob([bytes], { type }));
  const anchor = doc.createElement('a');
  anchor.href = href;
  anchor.download = name;
  anchor.click();
  win.setTimeout(() => win.URL.revokeObjectURL(href), 0);
  return { path: null, name, renamed: false, browser: true };
}

export function downloadText(contents, name, type = 'application/json', runtime = globalThis) {
  return downloadBytes(new TextEncoder().encode(contents), name, type, runtime);
}

export const getSomaDirectories = (runtime) => invokeNative('get_soma_directories', undefined, runtime);
export const ensureSomaDirectories = (runtime) => invokeNative('ensure_soma_directories', undefined, runtime);
export const listRecentDocuments = (dir, limit = 25, runtime) =>
  invokeNative('list_recent_documents', { dir, limit }, runtime);
export const revealInFileManager = (path, runtime) =>
  invokeNative('reveal_in_file_manager', { path }, runtime);
export const getLaunchDocument = (runtime) => invokeNative('get_launch_document', undefined, runtime);

export async function openFileDialog(filters, multiple = false, runtime = globalThis) {
  if (isDesktop(runtime)) return invokeNative('open_file_dialog', { filters, multiple }, runtime);
  const win = runtimeWindow(runtime);
  const doc = win?.document;
  if (!doc?.createElement) return [];
  return new Promise(resolve => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.multiple = multiple;
    input.accept = (filters || []).flatMap(filter => filter.extensions || [])
      .map(ext => `.${String(ext).replace(/^\./, '')}`).join(',');
    input.addEventListener('change', () => resolve(Array.from(input.files || [])), { once: true });
    input.addEventListener('cancel', () => resolve([]), { once: true });
    input.click();
  });
}

export async function saveFileDialog(defaultName, filters, runtime = globalThis) {
  if (!isDesktop(runtime)) return null;
  return invokeNative('save_file_dialog', { defaultName, filters }, runtime);
}

export async function readTextDocument(source, runtime = globalThis) {
  if (isDesktop(runtime)) return invokeNative('read_text_document', { path: source }, runtime);
  if (source && typeof source.text === 'function') return source.text();
  throw new TypeError('Browser document reads require a File.');
}


export async function readBinaryDocument(source, runtime = globalThis) {
  if (isDesktop(runtime)) {
    const value = await invokeNative('read_binary_document', { path: source }, runtime);
    if (value instanceof ArrayBuffer) return value;
    if (ArrayBuffer.isView(value)) {
      return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
    }
    throw new TypeError('The desktop bridge returned an invalid audio buffer.');
  }
  if (source && typeof source.arrayBuffer === 'function') return source.arrayBuffer();
  throw new TypeError('Browser binary reads require a File.');
}
export async function saveTextDocument(target, contents, options = {}) {
  const { name = target?.name || 'untitled.soma', type = 'application/x-soma', runtime = globalThis } = options;
  if (isDesktop(runtime)) return invokeNative('save_text_document', { target, contents }, runtime);
  return downloadText(contents, name, type, runtime);
}

export async function saveBinaryDocument(target, contents, options = {}) {
  const { name = target?.name || 'untitled', type = 'application/octet-stream', runtime = globalThis } = options;
  if (isDesktop(runtime)) {
    return invokeNative('save_binary_document', {
      target,
      contents: typeof contents === 'string' ? contents : base64FromBytes(contents),
    }, runtime);
  }
  return downloadBytes(contents, name, type, runtime);
}

export async function deliver(bytes, name, type, dir, options = {}) {
  const { target = { dir, name }, runtime = globalThis } = options;
  if (typeof bytes === 'string') {
    return saveTextDocument(target, bytes, { name, type, runtime });
  }
  return saveBinaryDocument(target, bytes, { name, type, runtime });
}

export async function listenForOpenDocument(handler, runtime = globalThis) {
  const win = runtimeWindow(runtime);
  if (!isDesktop(win) || typeof win.__TAURI__?.event?.listen !== 'function') return () => {};
  return win.__TAURI__.event.listen('soma://open-document', ({ payload }) => handler(payload));
}
