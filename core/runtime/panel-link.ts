// The messages between the Run and the screen of a built application (DT-145 §3), in JavaScript: the numbers of
// native/solder-link/src/lib.rs, which says what each one is, and the bytes of a message.

export const PROTOCOL_VERSION = 1;

/** What the Run says to the screen. */
export const TO_SCREEN = Object.freeze({ HELLO: 1, PANEL: 2, QUESTION: 3, ENDED: 4, CLOSE_ASKED: 5, QUESTION_CLOSED: 6 });
/** What the screen says to the Run. */
export const TO_RUN = Object.freeze({ HELLO: 1, WANT: 2, WRITE: 3, ANSWER: 4, CLOSED: 5, ABORT: 6 });

/** A message without its length, which the pipe adds: its kind and its body, a JSON value or bytes. */
export function messageBytes(kind: number, body: Uint8Array | object = new Uint8Array()): Uint8Array {
  const bytes = body instanceof Uint8Array ? body : new TextEncoder().encode(JSON.stringify(body));
  const message = new Uint8Array(1 + bytes.length);
  message[0] = kind;
  message.set(bytes, 1);
  return message;
}

/** The kind and the body of a message. */
export const readMessage = (message: Uint8Array): { kind: number; body: Uint8Array } => ({ kind: message[0], body: message.subarray(1) });

/** The JSON value of a message's body. */
export const jsonBody = (body: Uint8Array): any => JSON.parse(new TextDecoder().decode(body));
