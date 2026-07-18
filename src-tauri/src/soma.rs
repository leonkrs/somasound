// THE SOMA DATA ROOT — the native side of persistence.
//
// Everything the instrument writes to disk lands under one deterministic
// place the user can actually find:
//
//   Documents/SOMA/{Sessions, Banks, Room Prints, Recordings, Exports, Recovery}
//
// The root is resolved through Tauri's path resolver, never from a hard-coded
// user name. Writes are atomic and never silently clobber an existing file.
// Reads are confined to the SOMA root plus whatever the user explicitly handed
// us through a native dialog, so the webview cannot walk the filesystem.

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

pub const SOMA_EXT: &str = "soma";

// ── errors ────────────────────────────────────────────────────────────────
// One shape for every failure so the frontend can branch on `code` and show
// `message` without parsing prose.

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SomaError {
    pub code: String,
    pub message: String,
}

impl SomaError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self { code: code.to_string(), message: message.into() }
    }
    pub fn io(err: std::io::Error) -> Self {
        Self::new("io", err.to_string())
    }
}

pub type SomaResult<T> = Result<T, SomaError>;

// ── shelves ───────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SomaDir {
    Sessions,
    Banks,
    RoomPrints,
    Recordings,
    Exports,
    Recovery,
}

impl SomaDir {
    pub fn folder(self) -> &'static str {
        match self {
            SomaDir::Sessions => "Sessions",
            SomaDir::Banks => "Banks",
            SomaDir::RoomPrints => "Room Prints",
            SomaDir::Recordings => "Recordings",
            SomaDir::Exports => "Exports",
            SomaDir::Recovery => "Recovery",
        }
    }
    pub const ALL: [SomaDir; 6] = [
        SomaDir::Sessions,
        SomaDir::Banks,
        SomaDir::RoomPrints,
        SomaDir::Recordings,
        SomaDir::Exports,
        SomaDir::Recovery,
    ];
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SomaDirectories {
    pub root: String,
    pub sessions: String,
    pub banks: String,
    pub room_prints: String,
    pub recordings: String,
    pub exports: String,
    pub recovery: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedDocument {
    pub path: String,
    pub name: String,
    /// true when the requested name was already taken and we wrote beside it
    pub renamed: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentEntry {
    pub path: String,
    pub name: String,
    pub bytes: u64,
    /// milliseconds since the Unix epoch, or null when the platform withholds it
    pub modified: Option<u64>,
}

// ── the guarded set ───────────────────────────────────────────────────────
// Paths the user chose in a native dialog, plus a document handed to us at
// launch. Reading anything else outside the SOMA root is refused.

#[derive(Default)]
pub struct SomaState {
    granted: Mutex<HashSet<PathBuf>>,
    launch: Mutex<Option<PathBuf>>,
}

impl SomaState {
    pub fn grant(&self, path: &Path) {
        if let Ok(mut set) = self.granted.lock() {
            set.insert(path.to_path_buf());
        }
    }
    pub fn is_granted(&self, path: &Path) -> bool {
        self.granted.lock().map(|s| s.contains(path)).unwrap_or(false)
    }
    pub fn set_launch(&self, path: Option<PathBuf>) {
        if let Ok(mut slot) = self.launch.lock() {
            *slot = path;
        }
    }
    pub fn take_launch(&self) -> Option<PathBuf> {
        self.launch.lock().ok().and_then(|mut slot| slot.take())
    }
}

// ── root resolution ───────────────────────────────────────────────────────

pub fn soma_root(app: &AppHandle) -> SomaResult<PathBuf> {
    if let Ok(docs) = app.path().document_dir() {
        return Ok(docs.join("SOMA"));
    }
    if let Ok(home) = app.path().home_dir() {
        return Ok(home.join("Documents").join("SOMA"));
    }
    app.path()
        .app_data_dir()
        .map(|dir| dir.join("SOMA"))
        .map_err(|err| SomaError::new("no-data-root", err.to_string()))
}

pub fn directories(app: &AppHandle) -> SomaResult<SomaDirectories> {
    let root = soma_root(app)?;
    let at = |dir: SomaDir| root.join(dir.folder()).to_string_lossy().to_string();
    Ok(SomaDirectories {
        root: root.to_string_lossy().to_string(),
        sessions: at(SomaDir::Sessions),
        banks: at(SomaDir::Banks),
        room_prints: at(SomaDir::RoomPrints),
        recordings: at(SomaDir::Recordings),
        exports: at(SomaDir::Exports),
        recovery: at(SomaDir::Recovery),
    })
}

pub fn ensure_directories(app: &AppHandle) -> SomaResult<SomaDirectories> {
    let root = soma_root(app)?;
    for dir in SomaDir::ALL {
        std::fs::create_dir_all(root.join(dir.folder())).map_err(SomaError::io)?;
    }
    directories(app)
}

// ── filenames ─────────────────────────────────────────────────────────────

const RESERVED: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Reduce anything the frontend sends to a single safe filename component.
/// Never returns an empty string, a path, or a name Windows refuses.
pub fn sanitize_filename(input: &str) -> String {
    let base = input.rsplit(['/', '\\']).next().unwrap_or(input);

    let mut cleaned: String = base
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '|' | '?' | '*' | '/' | '\\' => '-',
            c if (c as u32) < 0x20 => '-',
            c => c,
        })
        .collect();

    // Windows silently strips trailing dots and spaces; do it ourselves so the
    // name we report back is the name that exists on disk.
    while cleaned.ends_with('.') || cleaned.ends_with(' ') {
        cleaned.pop();
    }
    let cleaned = cleaned.trim_start().to_string();

    if cleaned.is_empty() {
        return "untitled".to_string();
    }

    let stem_upper = cleaned
        .split_once('.')
        .map(|(s, _)| s)
        .unwrap_or(&cleaned)
        .to_uppercase();
    if RESERVED.contains(&stem_upper.as_str()) {
        return format!("_{cleaned}");
    }

    // Keep well clear of MAX_PATH while preserving the extension.
    if cleaned.len() > 120 {
        let path = Path::new(&cleaned);
        let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("");
        let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("untitled");
        let keep = 120usize.saturating_sub(ext.len() + 1).min(stem.len());
        let stem: String = stem.chars().take(keep).collect();
        return if ext.is_empty() { stem } else { format!("{stem}.{ext}") };
    }

    cleaned
}

/// Never overwrite silently: if the name is taken, step aside to "name-2.ext".
fn unique_path(dir: &Path, name: &str) -> PathBuf {
    let candidate = dir.join(name);
    if !candidate.exists() {
        return candidate;
    }
    let path = Path::new(name);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("untitled");
    let ext = path.extension().and_then(|e| e.to_str());
    for n in 2..10_000u32 {
        let next = match ext {
            Some(ext) => format!("{stem}-{n}.{ext}"),
            None => format!("{stem}-{n}"),
        };
        let candidate = dir.join(&next);
        if !candidate.exists() {
            return candidate;
        }
    }
    dir.join(name)
}

// ── writing ───────────────────────────────────────────────────────────────

/// Write through a temporary file in the same directory, then rename. A crash
/// mid-write leaves the previous file intact instead of a half-written one.
fn write_atomic(target: &Path, bytes: &[u8]) -> SomaResult<()> {
    let parent = target
        .parent()
        .ok_or_else(|| SomaError::new("bad-path", "target has no parent directory"))?;
    std::fs::create_dir_all(parent).map_err(SomaError::io)?;

    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let temp = parent.join(format!(
        ".{}.{stamp}.tmp",
        target.file_name().and_then(|n| n.to_str()).unwrap_or("soma")
    ));

    if let Err(err) = std::fs::write(&temp, bytes) {
        let _ = std::fs::remove_file(&temp);
        return Err(SomaError::io(err));
    }
    // rename() replaces an existing destination on both Windows and Unix.
    if let Err(err) = std::fs::rename(&temp, target) {
        let _ = std::fs::remove_file(&temp);
        return Err(SomaError::io(err));
    }
    Ok(())
}

/// Atomic write to an exact path the user chose in a save dialog. They already
/// answered the overwrite question in the dialog itself, so we honour it.
pub fn write_granted(path: &Path, bytes: &[u8]) -> SomaResult<()> {
    write_atomic(path, bytes)
}

pub fn save_document(
    app: &AppHandle,
    dir: SomaDir,
    name: &str,
    bytes: &[u8],
    overwrite: bool,
) -> SomaResult<SavedDocument> {
    let root = soma_root(app)?;
    let folder = root.join(dir.folder());
    std::fs::create_dir_all(&folder).map_err(SomaError::io)?;

    let safe = sanitize_filename(name);
    let target = if overwrite { folder.join(&safe) } else { unique_path(&folder, &safe) };
    let renamed = target.file_name().and_then(|n| n.to_str()) != Some(safe.as_str());

    write_atomic(&target, bytes)?;

    Ok(SavedDocument {
        path: target.to_string_lossy().to_string(),
        name: target.file_name().and_then(|n| n.to_str()).unwrap_or(&safe).to_string(),
        renamed,
    })
}

// ── reading ───────────────────────────────────────────────────────────────

/// A path is readable when it sits inside the SOMA root or the user handed it
/// to us themselves (native dialog, or a document opened at launch).
pub fn guard_read(app: &AppHandle, state: &SomaState, path: &Path) -> SomaResult<PathBuf> {
    if path.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err(SomaError::new("denied", "path traversal is not allowed"));
    }
    let resolved = std::fs::canonicalize(path).map_err(|_| {
        SomaError::new("not-found", format!("no file at {}", path.display()))
    })?;

    if state.is_granted(path) || state.is_granted(&resolved) {
        return Ok(resolved);
    }
    let root = soma_root(app)?;
    if let Ok(root) = std::fs::canonicalize(&root) {
        if resolved.starts_with(&root) {
            return Ok(resolved);
        }
    }
    Err(SomaError::new(
        "denied",
        "file is outside the SOMA folder — open it through a dialog first",
    ))
}

pub fn list_documents(app: &AppHandle, dir: SomaDir, limit: usize) -> SomaResult<Vec<DocumentEntry>> {
    let folder = soma_root(app)?.join(dir.folder());
    if !folder.exists() {
        return Ok(Vec::new());
    }
    let mut entries: Vec<DocumentEntry> = std::fs::read_dir(&folder)
        .map_err(SomaError::io)?
        .filter_map(|entry| entry.ok())
        .filter(|entry| entry.path().is_file())
        .filter(|entry| {
            // skip our own in-flight temporaries
            !entry.file_name().to_string_lossy().starts_with('.')
        })
        .map(|entry| {
            let meta = entry.metadata().ok();
            DocumentEntry {
                path: entry.path().to_string_lossy().to_string(),
                name: entry.file_name().to_string_lossy().to_string(),
                bytes: meta.as_ref().map(|m| m.len()).unwrap_or(0),
                modified: meta
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64),
            }
        })
        .collect();

    entries.sort_by(|a, b| b.modified.cmp(&a.modified));
    entries.truncate(limit);
    Ok(entries)
}

// ── launch documents ──────────────────────────────────────────────────────

/// Pick a .soma path out of a process argv (double-click, "Open with", CLI).
pub fn soma_path_from_args<I: IntoIterator<Item = String>>(args: I) -> Option<PathBuf> {
    args.into_iter()
        .skip(1)
        .filter(|arg| !arg.starts_with('-'))
        .map(PathBuf::from)
        .find(|path| {
            path.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case(SOMA_EXT))
                == Some(true)
                && path.is_file()
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_strips_paths_and_illegal_characters() {
        assert_eq!(sanitize_filename("../../etc/passwd"), "passwd");
        assert_eq!(sanitize_filename(r"C:\Windows\evil.soma"), "evil.soma");
        assert_eq!(sanitize_filename("a:b*c?.soma"), "a-b-c-.soma");
    }

    #[test]
    fn sanitize_never_returns_empty_or_reserved() {
        assert_eq!(sanitize_filename(""), "untitled");
        assert_eq!(sanitize_filename("   "), "untitled");
        assert_eq!(sanitize_filename("..."), "untitled");
        assert_eq!(sanitize_filename("CON"), "_CON");
        assert_eq!(sanitize_filename("com1.soma"), "_com1.soma");
    }

    #[test]
    fn sanitize_drops_trailing_dots_and_spaces() {
        assert_eq!(sanitize_filename("session. "), "session");
        assert_eq!(sanitize_filename("session.soma"), "session.soma");
    }

    #[test]
    fn sanitize_keeps_extension_when_truncating() {
        let long = format!("{}.soma", "n".repeat(400));
        let out = sanitize_filename(&long);
        assert!(out.len() <= 120, "got {} chars", out.len());
        assert!(out.ends_with(".soma"));
    }

    #[test]
    fn launch_document_only_matches_existing_soma_files() {
        assert_eq!(soma_path_from_args(vec!["soma.exe".into()]), None);
        assert_eq!(
            soma_path_from_args(vec!["soma.exe".into(), "--flag".into(), "nope.txt".into()]),
            None
        );
    }
}
