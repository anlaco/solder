// One splitter of the docked window (DT-101 §5): holds the pointer while dragging and tells the main process where it
// is, which resizes the parts; the strip itself moves under it, so the position is the screen's, not the page's.

const splitter = window.solder.layout.splitter;
const divider = location.hash.slice(1);

document.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  // The capture keeps the moves coming when the pointer leaves this thin view, and after the strip has moved under it.
  document.body.setPointerCapture(event.pointerId);
  document.body.classList.add("dragging");
  splitter.begin(divider, event.screenX);
});

document.addEventListener("pointermove", (event) => {
  if (document.body.hasPointerCapture(event.pointerId)) splitter.drag(event.screenX);
});

function finish(event) {
  if (!document.body.hasPointerCapture(event.pointerId)) return;
  document.body.releasePointerCapture(event.pointerId);
  document.body.classList.remove("dragging");
  splitter.end();
}
document.addEventListener("pointerup", finish);
document.addEventListener("pointercancel", finish);

/** Solder's choice: a double click puts the division back to its first size. */
document.addEventListener("dblclick", () => splitter.reset(divider));
