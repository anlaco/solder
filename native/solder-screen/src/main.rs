//! The screen of a built application (DT-145 §4): one window with the system's web engine, WebView2 on Windows and
//! WebKitGTK on Linux, showing the application's `panel` folder. It is a process of its own so that a fault here never
//! stops the Run, which started it, holds its pipes and opens another if it dies.
//!
//! The web engine reaches nothing but this process: the files of that folder and the link with the Run, over a scheme of
//! the application's own. No other page, window or download, no developer tools, and this process runs no code in the page.

#![cfg_attr(windows, windows_subsystem = "windows")]

mod dialogs;
mod files;
mod link;

use std::env;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::process::{self, ExitCode};
use std::thread;
use std::time::Duration;

use link::Link;
use serde_json::Value;
use solder_link::{Message, to_run, to_screen};
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy};
use tao::window::{Window, WindowBuilder};
use wry::http::Request;
use wry::{NewWindowResponse, RequestAsyncResponder, WebContext, WebView, WebViewBuilder};

const SCHEME: &str = "solder";
const FIRST_PAGE: &str = "solder://application/index.html";
/// How the web engine names the application's own pages: WebView2 has no schemes of a program's own, and `wry` gives it
/// a host for each.
const OWN_PAGES: &str = if cfg!(windows) { "http://solder.application/" } else { "solder://application/" };
/// What an application needs of the system, by the name its administrator knows it by.
const WEB_ENGINE: &str = if cfg!(windows) { "the Microsoft Edge WebView2 Runtime, which this computer needs," } else { "WebKitGTK 4.1, which this computer needs," };
/// The exit code of a screen whose web engine died: the Run opens another.
const ENGINE_DIED: u8 = 3;

/// How long the window may take to close once the Run is gone.
const CLOSING_PATIENCE: Duration = Duration::from_secs(2);

/// What other threads tell the window's.
enum Told {
    /// The page asks for one of the system's dialogs, which only the window's thread may show.
    Dialog(Vec<u8>, RequestAsyncResponder),
    /// The page says that the window the user asked to close may close.
    MayClose,
    RunGone,
    EngineDied,
}

fn main() -> ExitCode {
    let Some(folder) = env::args_os().nth(1).map(PathBuf::from) else {
        eprintln!("This is the screen of a Solder application: start the application instead.");
        return ExitCode::FAILURE;
    };
    match show(&folder) {
        Ok(()) => ExitCode::SUCCESS,
        Err(problem) => {
            eprintln!("The screen cannot open: {problem}.");
            // The program that runs the application tells the user.
            let _ = Message::new(to_run::CANNOT_OPEN, problem).write_to(&mut io::stdout());
            ExitCode::FAILURE
        }
    }
}

fn show(folder: &Path) -> Result<(), String> {
    let panel = folder.join("panel");
    let document: Value = serde_json::from_slice(&fs::read(panel.join("panel.json")).map_err(|error| format!("panel.json: {error}"))?).map_err(|error| format!("panel.json: {error}"))?;
    let events = EventLoopBuilder::<Told>::with_user_event().build();
    let window = open_window(&events, &document)?;
    let asks_before_closing = asks_before_closing(&document);
    let run_gone = events.create_proxy();
    let link = Link::new(io::stdin(), io::stdout(), move || {
        let _ = run_gone.send_event(Told::RunGone);
        // A window that does not answer is not left behind by the application.
        thread::sleep(CLOSING_PATIENCE);
        process::exit(0);
    });
    let mut context = WebContext::new(Some(engine_folder(&document)));
    let view = open_page(&window, &mut context, panel, &link, events.create_proxy())?;
    tell_when_the_engine_dies(&view, events.create_proxy())?;
    events.run(move |event, _, flow| {
        // The page is dropped with the window, never before.
        let _ = &view;
        *flow = ControlFlow::Wait;
        match event {
            Event::UserEvent(Told::Dialog(asked, page)) => {
                let asked = serde_json::from_slice(&asked).unwrap_or_default();
                dialogs::show(&window, &asked, |chosen| page.respond(chosen.map_or_else(|| files::answer(400, "text/plain", Vec::new()), |chosen| files::answer(200, "application/json", chosen.to_string().into_bytes()))));
            }
            Event::UserEvent(Told::RunGone) => *flow = ControlFlow::Exit,
            Event::UserEvent(Told::EngineDied) => *flow = ControlFlow::ExitWithCode(ENGINE_DIED.into()),
            // The OVI may keep its window open: its page asks it, in its turn among what the user does (DT-146).
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } if asks_before_closing && link.tell_page(Message::new(to_screen::CLOSE_ASKED, [])) => {}
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } | Event::UserEvent(Told::MayClose) => {
                // The Run may be gone already, and then there is no one to tell.
                let _ = link.say(&Message::new(to_run::CLOSED, []));
                *flow = ControlFlow::Exit;
            }
            _ => {}
        }
    })
}

/// Whether the OVI has to be asked before its window closes: one of the events it takes is that question.
fn asks_before_closing(document: &Value) -> bool {
    document["operatorEvents"].as_array().is_some_and(|events| events.iter().any(|event| event["asks"] == true))
}

fn open_window(events: &tao::event_loop::EventLoop<Told>, document: &Value) -> Result<Window, String> {
    let size = &document["window"];
    let side = |name: &str, usual: f64| size[name].as_f64().unwrap_or(usual);
    WindowBuilder::new()
        .with_title(document["title"].as_str().unwrap_or_default())
        .with_inner_size(LogicalSize::new(side("width", 640.0), side("height", 480.0)))
        .build(events)
        .map_err(|error| error.to_string())
}

/// Where the web engine keeps what it needs of its own: a folder of the user's for each application, since the
/// application's own may not be writable.
fn engine_folder(document: &Value) -> PathBuf {
    let title: String = document["title"].as_str().unwrap_or_default().chars().map(|letter| if letter.is_alphanumeric() { letter } else { '-' }).collect();
    let base = env::var_os(if cfg!(windows) { "LOCALAPPDATA" } else { "XDG_CACHE_HOME" }).map(PathBuf::from);
    base.or_else(|| env::var_os("HOME").map(|home| Path::new(&home).join(".cache"))).unwrap_or_else(env::temp_dir).join("Solder applications").join(title)
}

fn open_page(window: &Window, context: &mut WebContext, panel: PathBuf, link: &Link, dialogs: EventLoopProxy<Told>) -> Result<WebView, String> {
    let link = link.clone();
    let builder = WebViewBuilder::new_with_web_context(context)
        .with_asynchronous_custom_protocol(SCHEME.into(), move |_, request, page| serve(&panel, &link, &dialogs, request, page))
        .with_url(FIRST_PAGE)
        .with_navigation_handler(|page| page.starts_with(OWN_PAGES) || page.starts_with(FIRST_PAGE))
        .with_new_window_req_handler(|_, _| NewWindowResponse::Deny)
        .with_download_started_handler(|_, _| false)
        .with_devtools(false)
        .with_incognito(true);
    #[cfg(target_os = "linux")]
    let built = {
        use tao::platform::unix::WindowExtUnix;
        use wry::WebViewBuilderExtUnix;
        builder.build_gtk(window.default_vbox().ok_or("the window has no place for its page")?)
    };
    #[cfg(not(target_os = "linux"))]
    let built = builder.build(window);
    built.map_err(|error| format!("{WEB_ENGINE} does not start: {error}"))
}

/// What the page asks for: the link with the Run, one of the system's dialogs, or a file of the application.
fn serve(panel: &Path, link: &Link, window: &EventLoopProxy<Told>, request: Request<Vec<u8>>, page: RequestAsyncResponder) {
    match request.uri().path() {
        "/link/next" => link.next(page),
        "/link/send" => page.respond(files::answer(if link.say_for_page(request.body()) { 200 } else { 400 }, "text/plain", Vec::new())),
        "/link/dialog" => drop(window.send_event(Told::Dialog(request.into_body(), page))),
        "/link/close" => {
            page.respond(files::answer(200, "text/plain", Vec::new()));
            let _ = window.send_event(Told::MayClose);
        }
        // The page names its document as a file of the application's folder.
        "/panel/panel.json" => page.respond(files::file(panel, "/panel.json")),
        route => page.respond(files::file(panel, route)),
    }
}

/// The page's process may die while this one goes on, with a dead page in its window: then the whole screen goes.
#[cfg(windows)]
fn tell_when_the_engine_dies(view: &WebView, events: EventLoopProxy<Told>) -> Result<(), String> {
    use webview2_com::ProcessFailedEventHandler;
    use wry::WebViewExtWindows;
    let died = ProcessFailedEventHandler::create(Box::new(move |_, _| {
        let _ = events.send_event(Told::EngineDied);
        Ok(())
    }));
    let mut token = 0;
    unsafe { view.webview().add_ProcessFailed(&died, &mut token) }.map_err(|error| error.to_string())
}

#[cfg(target_os = "linux")]
fn tell_when_the_engine_dies(view: &WebView, events: EventLoopProxy<Told>) -> Result<(), String> {
    use webkit2gtk::WebViewExt;
    use wry::WebViewExtUnix;
    view.webview().connect_web_process_terminated(move |_, _| drop(events.send_event(Told::EngineDied)));
    Ok(())
}
