//! The application's files as the page asks for them: those of its `panel` folder and no other.

use std::fs;
use std::path::{Component, Path, PathBuf};

use wry::http::Response;

pub const BYTES: &str = "application/octet-stream";
const PLAIN_TEXT: &str = "text/plain";

/// A response of the application's scheme. Nothing of it is kept by the web engine: the files are read where they are.
pub fn answer(status: u16, media_type: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder().status(status).header("Content-Type", media_type).header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff").body(body).expect("a valid response")
}

fn media_type(file: &Path) -> &'static str {
    match file.extension().and_then(|extension| extension.to_str()) {
        Some("html") => "text/html",
        // The page's TypeScript was delivered with its types deleted (application/build/page-files.ts).
        Some("js" | "mjs" | "ts") => "text/javascript",
        Some("css") => "text/css",
        Some("json") => "application/json",
        Some("svg") => "image/svg+xml",
        Some("ttf") => "font/ttf",
        _ => BYTES,
    }
}

/// The file `route` names under `panel`: a path of plain names, with no way up or out.
fn file_of(panel: &Path, route: &str) -> Option<PathBuf> {
    let relative = Path::new(route.trim_start_matches('/'));
    let plain = relative.components().all(|component| matches!(component, Component::Normal(_)));
    (plain && !route.contains(['\\', ':', '%'])).then(|| panel.join(relative))
}

pub fn file(panel: &Path, route: &str) -> Response<Vec<u8>> {
    match file_of(panel, route).map(|file| (fs::read(&file), file)) {
        Some((Ok(bytes), file)) => answer(200, media_type(&file), bytes),
        _ => answer(404, PLAIN_TEXT, Vec::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_route_names_a_file_of_the_folder_and_nothing_outside_it() {
        let panel = Path::new("/application/panel");
        assert_eq!(file_of(panel, "/core/model/types.ts"), Some(panel.join("core/model/types.ts")));
        for route in ["/../application.json", "/a/../../b", "//etc/passwd/../x", "/C:/Windows/win.ini", "/a\\..\\b", "/%2e%2e/x", "/./x/.."] {
            assert_eq!(file_of(panel, route), None, "{route}");
        }
    }
}
