//! The dialogs on Windows, which its own library shows; each waits here until the user answers.

use std::path::PathBuf;

use rfd::{FileDialog, MessageButtons, MessageDialog, MessageDialogResult};
use serde_json::Value;
use tao::window::Window;

use super::{Chosen, text};

/// The dialog of a file function whose path is unwired: `{ title, mode }`.
pub fn choose(window: &Window, request: &Value, chosen: Chosen<Option<PathBuf>>) {
    let dialog = FileDialog::new().set_parent(window).set_title(text(request, "title"));
    chosen(if text(request, "mode") == "existing" { dialog.pick_file() } else { dialog.save_file() });
}

/// OK or Cancel.
pub fn confirm(window: &Window, words: &str, answered: Chosen<bool>) {
    answered(MessageDialog::new().set_parent(window).set_description(words).set_buttons(MessageButtons::OkCancel).show() == MessageDialogResult::Ok);
}

/// File Dialog's own: `{ title, selection, existence, multiple, filters, startPath, defaultName }`. As in the editor
/// (editor/electron/file-dialog-options.mjs), "file or folder" picks folders.
pub fn file(window: &Window, request: &Value, chosen: Chosen<Option<Vec<PathBuf>>>) {
    chosen(ask_for_files(window, request));
}

fn ask_for_files(window: &Window, request: &Value) -> Option<Vec<PathBuf>> {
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
