// THE NATIVE COMMAND SURFACE — the whole contract between SOMA's frontend
// and the machine it runs on.
//
// The instrument stays a static HTML/CSS/JS application. It reaches the
// filesystem only through the commands below, called with
// `window.__TAURI__.core.invoke(name, args)`. Nothing here knows anything
// about audio; the acoustic engine remains untouched in Web Audio.
//
// Every command returns either its payload or a `SomaError { code, message }`.

use crate::soma::{
    self, DocumentEntry, SavedDocument, SomaDir, SomaDirectories, SomaError, SomaResult, SomaState,
    SOMA_EXT,
};
use base64::Engine as _;
use serde::Deserialize;
use std::path::PathBuf;
use tauri::{ipc::Response, AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DialogFilter {
    pub name: String,
    pub extensions: Vec<String>,
}

/// Where a write should land: either a SOMA shelf plus a filename, or an
/// absolute path the user already chose through `save_file_dialog`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteTarget {
    pub dir: Option<SomaDir>,
    pub name: Option<String>,
    pub path: Option<String>,
    #[serde(default)]
    pub overwrite: bool,
}

fn soma_filter() -> DialogFilter {
    DialogFilter { name: "SOMA document".into(), extensions: vec![SOMA_EXT.into()] }
}

fn write_to_target(
    app: &AppHandle,
    state: &SomaState,
    target: WriteTarget,
    bytes: &[u8],
) -> SomaResult<SavedDocument> {
    // An explicit path is only honoured when the user picked it themselves.
    if let Some(raw) = target.path.as_deref() {
        let path = PathBuf::from(raw);
        if !state.is_granted(&path) {
            return Err(SomaError::new(
                "denied",
                "choose the destination through save_file_dialog before writing to it",
            ));
        }
        soma::write_granted(&path, bytes)?;
        return Ok(SavedDocument {
            path: path.to_string_lossy().to_string(),
            name: path.file_name().and_then(|n| n.to_str()).unwrap_or("untitled").to_string(),
            renamed: false,
        });
    }

    let dir = target
        .dir
        .ok_or_else(|| SomaError::new("bad-request", "either dir+name or path is required"))?;
    let name = target
        .name
        .as_deref()
        .ok_or_else(|| SomaError::new("bad-request", "name is required when writing to a shelf"))?;
    soma::save_document(app, dir, name, bytes, target.overwrite)
}

// ── directories ───────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_soma_directories(app: AppHandle) -> SomaResult<SomaDirectories> {
    soma::directories(&app)
}

#[tauri::command]
pub fn ensure_soma_directories(app: AppHandle) -> SomaResult<SomaDirectories> {
    soma::ensure_directories(&app)
}

// ── documents ─────────────────────────────────────────────────────────────

#[tauri::command]
pub fn save_text_document(
    app: AppHandle,
    state: State<'_, SomaState>,
    target: WriteTarget,
    contents: String,
) -> SomaResult<SavedDocument> {
    write_to_target(&app, &state, target, contents.as_bytes())
}

/// `contents` is standard base64. JSON number arrays are unusable for
/// multi-megabyte recordings, so binary crosses the IPC boundary encoded.
#[tauri::command]
pub fn save_binary_document(
    app: AppHandle,
    state: State<'_, SomaState>,
    target: WriteTarget,
    contents: String,
) -> SomaResult<SavedDocument> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(contents.as_bytes())
        .map_err(|err| SomaError::new("bad-base64", err.to_string()))?;
    write_to_target(&app, &state, target, &bytes)
}

#[tauri::command]
pub fn read_text_document(
    app: AppHandle,
    state: State<'_, SomaState>,
    path: String,
) -> SomaResult<String> {
    let resolved = soma::guard_read(&app, &state, &PathBuf::from(&path))?;
    std::fs::read_to_string(&resolved).map_err(SomaError::io)
}

/// Audio chosen by the operator crosses IPC as a raw array buffer. Returning
/// Vec<u8> directly would JSON-serialise every sample byte.
/// Audio the operator can pour into a room. Capped so a mistaken pick of a
/// huge file cannot balloon memory across the IPC boundary before decode.
const MAX_BINARY_BYTES: u64 = 512 * 1024 * 1024; // 512 MB — audio, not a disk image

#[tauri::command]
pub fn read_binary_document(
    app: AppHandle,
    state: State<'_, SomaState>,
    path: String,
) -> SomaResult<Response> {
    let resolved = soma::guard_read(&app, &state, &PathBuf::from(&path))?;
    let len = std::fs::metadata(&resolved).map_err(SomaError::io)?.len();
    if len > MAX_BINARY_BYTES {
        return Err(SomaError::new(
            "too-large",
            format!(
                "file is {} MB; a room accepts up to {} MB",
                len / (1024 * 1024),
                MAX_BINARY_BYTES / (1024 * 1024)
            ),
        ));
    }
    std::fs::read(&resolved)
        .map(Response::new)
        .map_err(SomaError::io)
}

#[tauri::command]
pub fn list_recent_documents(
    app: AppHandle,
    dir: SomaDir,
    limit: Option<usize>,
) -> SomaResult<Vec<DocumentEntry>> {
    soma::list_documents(&app, dir, limit.unwrap_or(25).min(500))
}

// ── native dialogs ────────────────────────────────────────────────────────

#[tauri::command]
pub async fn open_file_dialog(
    app: AppHandle,
    filters: Option<Vec<DialogFilter>>,
    multiple: Option<bool>,
) -> SomaResult<Vec<String>> {
    let filters = filters.unwrap_or_else(|| vec![soma_filter()]);
    let multiple = multiple.unwrap_or(false);
    let handle = app.clone();

    // Blocking dialog helpers must never run on the main thread.
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = handle.dialog().file();
        for filter in &filters {
            let exts: Vec<&str> = filter.extensions.iter().map(|e| e.as_str()).collect();
            builder = builder.add_filter(&filter.name, &exts);
        }
        if multiple {
            builder.blocking_pick_files().unwrap_or_default()
        } else {
            builder.blocking_pick_file().map(|f| vec![f]).unwrap_or_default()
        }
    })
    .await
    .map_err(|err| SomaError::new("dialog-failed", err.to_string()))?;

    let state = app.state::<SomaState>();
    let mut out = Vec::new();
    for file in picked {
        if let Ok(path) = file.into_path() {
            state.grant(&path);
            if let Ok(canonical) = std::fs::canonicalize(&path) {
                state.grant(&canonical);
            }
            out.push(path.to_string_lossy().to_string());
        }
    }
    Ok(out)
}

#[tauri::command]
pub async fn save_file_dialog(
    app: AppHandle,
    default_name: Option<String>,
    filters: Option<Vec<DialogFilter>>,
) -> SomaResult<Option<String>> {
    let filters = filters.unwrap_or_else(|| vec![soma_filter()]);
    let default_name = default_name.unwrap_or_else(|| format!("untitled.{SOMA_EXT}"));
    let handle = app.clone();

    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = handle.dialog().file();
        for filter in &filters {
            let exts: Vec<&str> = filter.extensions.iter().map(|e| e.as_str()).collect();
            builder = builder.add_filter(&filter.name, &exts);
        }
        builder.set_file_name(&default_name).blocking_save_file()
    })
    .await
    .map_err(|err| SomaError::new("dialog-failed", err.to_string()))?;

    let state = app.state::<SomaState>();
    match picked.and_then(|file| file.into_path().ok()) {
        Some(path) => {
            state.grant(&path);
            Ok(Some(path.to_string_lossy().to_string()))
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub fn reveal_in_file_manager(
    app: AppHandle,
    state: State<'_, SomaState>,
    path: String,
) -> SomaResult<()> {
    let candidate = PathBuf::from(&path);
    // Reading is the tighter gate; reuse it, but allow directories too.
    let resolved = if candidate.is_dir() {
        let root = soma::soma_root(&app)?;
        let canonical = std::fs::canonicalize(&candidate)
            .map_err(|_| SomaError::new("not-found", "no such folder"))?;
        let root_canonical = std::fs::canonicalize(&root).unwrap_or(root);
        if !canonical.starts_with(&root_canonical) && !state.is_granted(&canonical) {
            return Err(SomaError::new("denied", "folder is outside the SOMA folder"));
        }
        canonical
    } else {
        soma::guard_read(&app, &state, &candidate)?
    };

    app.opener()
        .reveal_item_in_dir(&resolved)
        .map_err(|err| SomaError::new("reveal-failed", err.to_string()))
}

// ── launch documents ──────────────────────────────────────────────────────

/// The `.soma` file a user double-clicked to start SOMA, consumed once.
/// While the app is already running, later opens arrive as a
/// `soma://open-document` event instead.
#[tauri::command]
pub fn get_launch_document(state: State<'_, SomaState>) -> Option<String> {
    state.take_launch().map(|p| p.to_string_lossy().to_string())
}
