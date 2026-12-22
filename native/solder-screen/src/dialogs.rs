//! The system's file dialogs for the questions of the file functions (DT-142): the page says which one, with the words
//! core/runtime/file-dialogs.mjs gives it, and hears what was chosen, as JSON.

use std::path::{Path, PathBuf};

use rfd::{FileDialog, MessageButtons, MessageDialog, MessageDialogResult};
use serde_json::{Value, json};
use tao::window::Window;

fn text<'a>(request: &'a Value, field: &str) -> &'a str {
    request[field].as_str().unwrap_or_default()
}

fn written(path: &Path) -> Value {
    json!(path.to_string_lossy())
}

/// Shows the dialog `asked` for, `{ kind, request }`, over `window`, and gives the page's answer; none for a kind it
/// does not know.
pub fn show(window: &Window, asked: &Value) -> Option<Value> {
    let request = &asked["request"];
    match asked["kind"].as_str()? {
        "choose" => Some(choose(window, request).map_or(Value::Null, |path| written(&path))),
        "confirm" => Some(json!(confirm(window, request))),
        "file" => Some(file(window, request).map_or(Value::Null, |paths| json!({ "exists": paths.iter().all(|path| path.exists()), "paths": paths.iter().map(|path| written(path)).collect::<Vec<_>>() }))),
        _ => None,
    }
}

/// The dialog of a file function whose path is unwired: `{ title, mode }`.
fn choose(window: &Window, request: &Value) -> Option<PathBuf> {
    let dialog = FileDialog::new().set_parent(window).set_title(text(request, "title"));
    if text(request, "mode") == "existing" { dialog.pick_file() } else { dialog.save_file() }
}

/// OK or Cancel: `{ message, detail }`.
fn confirm(window: &Window, request: &Value) -> bool {
    let words = [text(request, "message"), text(request, "detail")].into_iter().filter(|part| !part.is_empty()).collect::<Vec<_>>().join("\n");
    MessageDialog::new().set_parent(window).set_description(words).set_buttons(MessageButtons::OkCancel).show() == MessageDialogResult::Ok
}

/// File Dialog's own: `{ title, selection, existence, multiple, filters, startPath, defaultName }`. As in the editor
/// (editor/electron/file-dialog-options.mjs), "file or folder" picks folders.
fn file(window: &Window, request: &Value) -> Option<Vec<PathBuf>> {
    let mut dialog = FileDialog::new().set_parent(window).set_title(text(request, "title"));
    if let Some(start) = request["startPath"].as_str() {
        dialog = dialog.set_directory(start);
    }
    if let Some(name) = request["defaultName"].as_str().filter(|name| !name.is_empty()) {
        dialog = dialog.set_file_name(name);
    }
    for filter in request["filters"].as_array().into_iter().flatten() {
        let extensions: Vec<&str> = filter["extensions"].as_array().into_iter().flatten().filter_map(Value::as_str).collect();
        dialog = dialog.add_filter(text(filter, "name"), &extensions);
    }
    if text(request, "selection") != "file" {
        return dialog.pick_folder().map(|folder| vec![folder]);
    }
    if request["multiple"] == true {
        return dialog.pick_files();
    }
    let chosen = if text(request, "existence") == "existing" { dialog.pick_file() } else { dialog.save_file() };
    chosen.map(|path| vec![path])
}
