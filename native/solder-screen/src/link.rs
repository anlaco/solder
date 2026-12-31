//! The bytes between the page and the Run (DT-145 §3), which this process carries without reading them: the Run's
//! messages wait here until the page asks for the next one, and what the page says goes out as it came.

use std::collections::VecDeque;
use std::io::{self, BufReader, Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

use solder_link::{Message, to_run};
use wry::RequestAsyncResponder;

use crate::files::{BYTES, answer};

/// The longest message the Run may send: a panel with every value of its arrays and charts.
const MOST_RUN_BYTES: usize = 1024 * 1024 * 1024;
/// The last kind of message a page may say to the Run; the window's closing is this process' to say.
const PAGE_MAY_SAY: [u8; 5] = [to_run::HELLO, to_run::WANT, to_run::WRITE, to_run::ANSWER, to_run::ABORT];

#[derive(Default)]
struct Waiting {
    messages: VecDeque<Message>,
    /// The page's request for a message there was not yet.
    page: Option<RequestAsyncResponder>,
}

#[derive(Clone)]
pub struct Link {
    waiting: Arc<Mutex<Waiting>>,
    run: Arc<Mutex<Box<dyn Write + Send>>>,
    /// The page has greeted the Run, and hears what it is told.
    page_hears: Arc<AtomicBool>,
}

fn locked<T: ?Sized>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl Link {
    /// The link over the pipes the Run gave this process; `on_end` is called when the Run is gone.
    pub fn new(from_run: impl Read + Send + 'static, to_run: impl Write + Send + 'static, on_end: impl FnOnce() + Send + 'static) -> Link {
        let link = Link { waiting: Arc::default(), run: Arc::new(Mutex::new(Box::new(to_run))), page_hears: Arc::default() };
        let heard = link.clone();
        std::thread::spawn(move || {
            let mut from_run = BufReader::new(from_run);
            while let Ok(Some(message)) = Message::read_from(&mut from_run, MOST_RUN_BYTES) {
                heard.give(Some(message), None);
            }
            on_end();
        });
        link
    }

    /// The page asks for the Run's next message, answered when there is one.
    pub fn next(&self, page: RequestAsyncResponder) {
        self.give(None, Some(page));
    }

    /// Tells the page something of this process' own. Whether there is a page that hears it.
    pub fn tell_page(&self, message: Message) -> bool {
        let hears = self.page_hears.load(Ordering::Relaxed);
        if hears {
            self.give(Some(message), None);
        }
        hears
    }

    fn give(&self, message: Option<Message>, page: Option<RequestAsyncResponder>) {
        let mut waiting = locked(&self.waiting);
        waiting.messages.extend(message);
        if page.is_some() {
            waiting.page = page;
        }
        if waiting.messages.is_empty() {
            return;
        }
        let Some(page) = waiting.page.take() else { return };
        let Message { kind, mut body } = waiting.messages.pop_front().expect("there is one");
        body.insert(0, kind);
        page.respond(answer(200, BYTES, body));
    }

    /// What the page says to the Run: a kind and a body. Whether it was one of those a page may say.
    pub fn say_for_page(&self, message: &[u8]) -> bool {
        let Some((&kind, body)) = message.split_first() else { return false };
        if kind == to_run::HELLO {
            self.page_hears.store(true, Ordering::Relaxed);
        }
        PAGE_MAY_SAY.contains(&kind) && self.say(&Message::new(kind, body)).is_ok()
    }

    pub fn say(&self, message: &Message) -> io::Result<()> {
        message.write_to(&mut *locked(&self.run))
    }
}
