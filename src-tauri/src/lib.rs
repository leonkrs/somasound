mod commands;
mod soma;

use soma::SomaState;
use tauri::{Emitter, Manager};

/// Emitted to the frontend when a `.soma` document is opened while SOMA is
/// already running. The payload is the absolute path as a string.
pub const OPEN_DOCUMENT_EVENT: &str = "soma://open-document";

// WebView2 asks the host application to answer every permission request, and
// wry only answers the clipboard one — so getUserMedia is refused and HANDMADE
// reports a closed sensor. We answer camera and microphone ourselves.
//
// This grants nothing the operator has not already asked for: the sensor opens
// only after an explicit press inside HANDMADE, and closes when the lens is
// left. The webview permission is the plumbing under that consent, not a
// replacement for it. macOS keeps its own OS-level prompt via Info.plist.
#[cfg(target_os = "windows")]
fn allow_media_permissions(window: &tauri::WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_CAMERA,
        COREWEBVIEW2_PERMISSION_KIND_MICROPHONE, COREWEBVIEW2_PERMISSION_STATE_ALLOW,
    };
    use webview2_com::PermissionRequestedEventHandler;

    let result = window.with_webview(|webview| unsafe {
        let core = match webview.controller().CoreWebView2() {
            Ok(core) => core,
            Err(err) => {
                eprintln!("SOMA: no webview core for permissions: {err}");
                return;
            }
        };
        let mut token: i64 = 0;
        let handler = PermissionRequestedEventHandler::create(Box::new(|_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
            args.PermissionKind(&mut kind)?;
            if kind == COREWEBVIEW2_PERMISSION_KIND_CAMERA
                || kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE
            {
                args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)?;
            }
            Ok(())
        }));
        if let Err(err) = core.add_PermissionRequested(&handler, &mut token) {
            eprintln!("SOMA: could not answer webview permissions: {err}");
        }
    });
    if let Err(err) = result {
        eprintln!("SOMA: webview unavailable for permissions: {err}");
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // A second launch (double-clicking a .soma while SOMA is open) must not
    // start a second instrument. Hand the path to the running window instead.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(path) = soma::soma_path_from_args(argv) {
                let state = app.state::<SomaState>();
                state.grant(&path);
                let _ = app.emit(OPEN_DOCUMENT_EVENT, path.to_string_lossy().to_string());
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(SomaState::default())
        .setup(|app| {
            let handle = app.handle();

            // The user-facing folders should exist before the instrument asks.
            if let Err(err) = soma::ensure_directories(handle) {
                eprintln!("SOMA: could not prepare the data folders: {}", err.message);
            }

            #[cfg(target_os = "windows")]
            if let Some(window) = app.get_webview_window("main") {
                allow_media_permissions(&window);
            }

            // A document passed on the command line is held until the frontend
            // is ready to ask for it via get_launch_document.
            if let Some(path) = soma::soma_path_from_args(std::env::args()) {
                let state = app.state::<SomaState>();
                state.grant(&path);
                state.set_launch(Some(path));
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_soma_directories,
            commands::ensure_soma_directories,
            commands::save_text_document,
            commands::save_binary_document,
            commands::read_text_document,
            commands::read_binary_document,
            commands::list_recent_documents,
            commands::open_file_dialog,
            commands::save_file_dialog,
            commands::reveal_in_file_manager,
            commands::get_launch_document,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SOMA Studio");
}
