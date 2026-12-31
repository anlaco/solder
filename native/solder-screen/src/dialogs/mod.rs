//! The system's file dialogs for the questions of the file functions (DT-142): the page says which one, with the words
//! core/runtime/file-dialogs.mjs gives it, and hears what was chosen, as JSON.

#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(windows, path = "windows.rs")]
mod system;

use std::path::{Path, PathBuf};

use serde_json::{Value, json};
use tao::window::Window;

/// What is done with the user's answer, on the window's thread: at once, or once the dialog is closed.
type Chosen<Answer> = Box<dyn FnOnce(Answer)>;

fn text<'a>(request: &'a Value, field: &str) -> &'a str {
    request[field].as_str().unwrap_or_default()
}

fn written(path: &Path) -> Value {
    json!(path.to_string_lossy())
}

/// Shows the dialog `asked` for, `{ kind, request }`, over `window`, and calls `answer` with the page's; with none for a
/// kind it does not know.
pub fn show(window: &Window, asked: &Value, answer: impl FnOnce(Option<Value>) + 'static) {
    let request = &asked["request"];
    match asked["kind"].as_str() {
        Some("choose") => system::choose(window, request, Box::new(|path| answer(Some(path.map_or(Value::Null, |path| written(&path)))))),
        Some("confirm") => system::confirm(window, &words(request), Box::new(|accepted| answer(Some(json!(accepted))))),
        Some("file") => system::file(window, request, Box::new(|paths| answer(Some(paths.map_or(Value::Null, |paths| described(&paths)))))),
        _ => answer(None),
    }
}

/// What File Dialog gives: the paths, and whether they all exist.
fn described(paths: &[PathBuf]) -> Value {
    json!({ "exists": paths.iter().all(|path| path.exists()), "paths": paths.iter().map(|path| written(path)).collect::<Vec<_>>() })
}

/// The words of a question: `{ message, detail }`.
fn words(request: &Value) -> String {
    [text(request, "message"), text(request, "detail")].into_iter().filter(|part| !part.is_empty()).collect::<Vec<_>>().join("\n")
}
