//! The dialogs on Linux, shown with GTK by the window's own thread, the only one that may use it, which goes on attending
//! to the window meanwhile. A library that shows them from a thread of its own (rfd 0.18) waits on this one for ever.

use std::cell::Cell;
use std::path::PathBuf;
use std::rc::Rc;

use gtk::prelude::*;
use gtk::{ButtonsType, DialogFlags, FileChooserAction, FileChooserNative, FileFilter, MessageDialog, MessageType, ResponseType};
use serde_json::Value;
use tao::platform::unix::WindowExtUnix;
use tao::window::Window;

use super::{Chosen, text};

fn chooser(window: &Window, request: &Value, action: FileChooserAction) -> FileChooserNative {
    // With no words of ours, its buttons are the system's, in its language.
    let dialog = FileChooserNative::new(Some(text(request, "title")), Some(window.gtk_window()), action, None, None);
    dialog.set_modal(true);
    dialog.set_do_overwrite_confirmation(true);
    dialog
}

/// Shows `dialog` and gives the paths chosen, none if it was cancelled.
fn ask(dialog: FileChooserNative, chosen: Chosen<Option<Vec<PathBuf>>>) {
    // Nobody else holds it while it is open, and it is called once: what it holds goes with the answer.
    let waiting = Rc::new(Cell::new(None));
    let answered = waiting.clone();
    dialog.connect_response(move |dialog, response| {
        let Some((_open, chosen)) = answered.take() else { return };
        let chosen: Chosen<Option<Vec<PathBuf>>> = chosen;
        chosen((response == ResponseType::Accept).then(|| dialog.filenames()));
    });
    waiting.set(Some((dialog.clone(), chosen)));
    dialog.show();
}

fn first(chosen: Chosen<Option<PathBuf>>) -> Chosen<Option<Vec<PathBuf>>> {
    Box::new(|paths| chosen(paths.and_then(|paths| paths.into_iter().next())))
}

/// To open a file, or to say where one goes.
fn open_or_save(existing: bool) -> FileChooserAction {
    if existing { FileChooserAction::Open } else { FileChooserAction::Save }
}

/// The dialog of a file function whose path is unwired: `{ title, mode }`.
pub fn choose(window: &Window, request: &Value, chosen: Chosen<Option<PathBuf>>) {
    ask(chooser(window, request, open_or_save(text(request, "mode") == "existing")), first(chosen));
}

/// OK or Cancel.
pub fn confirm(window: &Window, words: &str, answered: Chosen<bool>) {
    let dialog = MessageDialog::new(Some(window.gtk_window()), DialogFlags::MODAL, MessageType::Question, ButtonsType::None, words);
    dialog.add_button("Cancel", ResponseType::Cancel);
    dialog.add_button("OK", ResponseType::Ok);
    dialog.set_default_response(ResponseType::Ok);
    let answered = Cell::new(Some(answered));
    dialog.connect_response(move |dialog, response| {
        // Closing it answers again, when nobody asks any more.
        let Some(answered) = answered.take() else { return };
        dialog.close();
        answered(response == ResponseType::Ok);
    });
    dialog.show();
}

/// File Dialog's own: `{ title, selection, existence, multiple, filters, startPath, defaultName }`. As in the editor
/// (editor/electron/file-dialog-options.mjs), "file or folder" picks folders.
pub fn file(window: &Window, request: &Value, chosen: Chosen<Option<Vec<PathBuf>>>) {
    let folders = text(request, "selection") != "file";
    let multiple = !folders && request["multiple"] == true;
    let action = if folders { FileChooserAction::SelectFolder } else { open_or_save(multiple || text(request, "existence") == "existing") };
    let dialog = chooser(window, request, action);
    dialog.set_select_multiple(multiple);
    if let Some(start) = request["startPath"].as_str() {
        dialog.set_current_folder(start);
    }
    if let Some(name) = request["defaultName"].as_str().filter(|name| !name.is_empty() && action == FileChooserAction::Save) {
        dialog.set_current_name(name);
    }
    for filter in request["filters"].as_array().into_iter().flatten() {
        dialog.add_filter(filter_of(filter));
    }
    ask(dialog, chosen);
}

/// A filter of the dialog's list: `{ name, extensions }`, where `*` is any.
fn filter_of(filter: &Value) -> FileFilter {
    let shown = FileFilter::new();
    shown.set_name(Some(text(filter, "name")));
    for extension in filter["extensions"].as_array().into_iter().flatten().filter_map(Value::as_str) {
        shown.add_pattern(&if extension == "*" { "*".to_owned() } else { format!("*.{extension}") });
    }
    shown
}
