//! The screen of the application as the Run sees it (DT-145 §3): a process that shows the panel, which may die and be
//! opened again while the Run goes on. The Run never waits for it: what goes to the screen is queued for a thread of its
//! own, and at most one block of the panel is on its way, asked for by the screen.

use std::collections::BTreeMap;
use std::sync::mpsc::{Sender, channel};
use std::sync::{Arc, Mutex, MutexGuard};
use std::{io::Write, thread};

use serde::Deserialize;
use serde_json::{Value, json};
use solder_engine::run_host::{Answerer, Ended, Ending, Question, Reply, Viewer, Wanted};
use solder_link::{Message, PROTOCOL_VERSION, to_screen};

/// What the Run and whatever screen is open share.
#[derive(Default)]
struct Shared {
    /// The way to the open screen; none while there is none.
    screen: Option<Sender<Message>>,
    wanted: Option<Wanted>,
    /// The questions the user has not answered, by number: a new screen is asked them again.
    questions: BTreeMap<u32, (Message, Answerer)>,
    last_question: u32,
    ended: Option<Message>,
}

/// The Run's viewer: the screen that is open now, if any.
#[derive(Clone, Default)]
pub struct Screen(Arc<Mutex<Shared>>);

/// The answer to a question as the page writes it; the text is hexadecimal.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WrittenAnswer {
    question: u32,
    #[serde(default)]
    stop: bool,
    file: Option<WrittenFileAnswer>,
    /// The place of the button pressed, for a dialog of buttons.
    button: Option<i32>,
}

#[derive(Deserialize)]
struct WrittenFileAnswer {
    error: i32,
    yes: bool,
    text: Option<String>,
}

impl Screen {
    fn shared(&self) -> MutexGuard<'_, Shared> {
        // Every change under the lock is a few plain assignments, so a panic leaves nothing half done.
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// A screen has opened, whose input is `pipe`: it is greeted, and told what it has to know.
    pub fn open(&self, mut pipe: impl Write + Send + 'static) {
        let (sender, messages) = channel::<Message>();
        thread::spawn(move || {
            // The pipe breaks when the screen dies, and dropping the receiver ends what is sent to it.
            while let Ok(message) = messages.recv() {
                if message.write_to(&mut pipe).is_err() {
                    return;
                }
            }
        });
        let mut shared = self.shared();
        let _ = sender.send(json_message(to_screen::HELLO, &json!({ "protocol": PROTOCOL_VERSION })));
        for (question, _) in shared.questions.values() {
            let _ = sender.send(question.clone());
        }
        if let Some(ended) = &shared.ended {
            let _ = sender.send(ended.clone());
        }
        shared.screen = Some(sender);
        shared.wanted = None;
    }

    /// The screen is gone: nothing is sent until another opens.
    pub fn close(&self) {
        let mut shared = self.shared();
        shared.screen = None;
        shared.wanted = None;
    }

    pub fn wants(&self, whole: bool) {
        let mut shared = self.shared();
        // Everything asked for once is not forgotten for the changes asked for after it.
        if shared.wanted != Some(Wanted::Whole) {
            shared.wanted = Some(if whole { Wanted::Whole } else { Wanted::Changes });
        }
    }

    /// The user's answer, as the page wrote it. One that is not understood, or to no open question, is dropped.
    pub fn answered(&self, body: &[u8]) {
        let Ok(answer) = serde_json::from_slice::<WrittenAnswer>(body) else { return };
        let Some((_, answerer)) = self.shared().questions.remove(&answer.question) else { return };
        answerer.answer(match answer {
            WrittenAnswer { stop: true, .. } => Reply::Stop,
            WrittenAnswer { file: Some(file), .. } => Reply::File { error: file.error, yes: file.yes, text: file.text.and_then(|text| crate::application::bytes_of(&text).ok()) },
            WrittenAnswer { button: Some(pressed), .. } => Reply::Button(pressed),
            _ => Reply::GoOn,
        });
    }

    /// The Run is over: the screen, this one or the next, is told how.
    pub fn ended(&self, Ended { ending, .. }: &Ended) {
        let said = match ending {
            Ending::Done => json!({ "how": "done" }),
            Ending::Aborted => json!({ "how": "aborted" }),
            Ending::Deadlock { message, .. } | Ending::Failed(message) => json!({ "how": "failed", "message": message }),
        };
        let mut shared = self.shared();
        shared.questions.clear();
        let message = json_message(to_screen::ENDED, &said);
        shared.send(message.clone());
        shared.ended = Some(message);
    }
}

impl Shared {
    fn send(&self, message: Message) {
        if let Some(screen) = &self.screen {
            let _ = screen.send(message);
        }
    }
}

fn json_message(kind: u8, body: &Value) -> Message {
    Message::new(kind, body.to_string())
}

impl Viewer for Screen {
    fn wants(&mut self) -> Wanted {
        self.shared().wanted.unwrap_or(Wanted::Nothing)
    }

    fn panel(&mut self, outbox: Vec<u8>) {
        let mut shared = self.shared();
        shared.wanted = None;
        shared.send(Message::new(to_screen::PANEL, outbox));
    }

    fn ask(&mut self, question: Question, answerer: Answerer) {
        let mut shared = self.shared();
        shared.last_question += 1;
        let number = shared.last_question;
        let message = json_message(to_screen::QUESTION, &question_json(number, &question));
        shared.send(message.clone());
        shared.questions.insert(number, (message, answerer));
    }

    fn take_back(&mut self, record: u32) -> Option<Answerer> {
        let mut shared = self.shared();
        let number = shared.questions.iter().find(|(_, (_, answerer))| answerer.record() == record).map(|(number, _)| *number)?;
        let (_, answerer) = shared.questions.remove(&number)?;
        shared.send(json_message(to_screen::QUESTION_CLOSED, &json!({ "question": number })));
        Some(answerer)
    }
}

/// A question as the page reads it: numbers and yes or no as they are, texts in hexadecimal.
fn question_json(number: u32, question: &Question) -> Value {
    let hex = |bytes: &Vec<u8>| crate::application::hexadecimal(bytes);
    match question {
        Question::Error { automatic, dialog_type, status, code, source, message, .. } => {
            json!({ "question": number, "error": { "automatic": automatic, "dialogType": dialog_type, "status": status, "code": code, "source": hex(source), "message": hex(message) } })
        }
        Question::Buttons { message, buttons } => json!({ "question": number, "buttons": { "message": hex(message), "buttons": buttons.iter().map(hex).collect::<Vec<_>>() } }),
        Question::File { request, number: first, second_number, multiple, texts, prompt, start } => json!({ "question": number, "file": {
            "request": request, "number": first, "secondNumber": second_number, "multiple": multiple,
            "texts": texts.iter().map(hex).collect::<Vec<_>>(), "prompt": prompt.as_ref().map(hex), "start": hex(start),
        } }),
    }
}
