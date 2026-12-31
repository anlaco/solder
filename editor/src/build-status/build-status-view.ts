// The windows of a build (DT-145 step 9), drawn as HTML: "Build status", with what it is doing and where the application is,
// and "Build Errors", as LabVIEW's (labview-captures/reports/2026-12-22-build-specification-dialog.md Q8).

import { escapeHtml } from "../common/escape-html.ts";

/** A build as its window shows it. */
export type BuildStatus =
  | { phase: "building"; name: string; message: string }
  | { phase: "done"; name: string; folder: string; warnings: string[] }
  | { phase: "failed"; name: string; reasons: string[] };

const NO_HELP = "Not available in Solder yet.";

function button(action: string, label: string, { enabled = true, isDefault = false, reason = "" } = {}): string {
  return `<button type="button" class="pv-boton od-button${isDefault ? " defecto" : ""}${enabled ? "" : " desactivado"}" data-action="${action}"${enabled ? "" : " disabled"}${reason ? ` title="${reason}"` : ""}>${label}</button>`;
}
const help = button("help", "Help", { enabled: false, reason: NO_HELP });

function errorsWindow({ reasons }: Extract<BuildStatus, { phase: "failed" }>): string {
  return `<p>The build was unsuccessful.</p><span>Possible reasons:</span>
<pre class="st-text st-reasons" tabindex="0">${escapeHtml(reasons.join("\n\n"))}</pre>
<div class="st-buttons">${button("close", "Close", { isDefault: true })}</div>`;
}

/** The whole window for `status`. */
export function buildStatusWindow(status: BuildStatus): string {
  if (status.phase === "failed") return errorsWindow(status);
  const done = status.phase === "done";
  const message = done ? `The build is complete. The application is in ${status.folder}` : status.message;
  const warnings = done && status.warnings.length ? `<span>Warnings</span><pre class="st-text st-warnings" tabindex="0">${escapeHtml(status.warnings.join("\n"))}</pre>` : "";
  return `<strong>${escapeHtml(status.name)}</strong><div class="st-text st-message">${escapeHtml(message)}</div>
<div class="st-progress${done ? " completo" : ""}"><div></div></div>${warnings}
<div class="st-buttons">${button("explore", "Explore", { enabled: done, isDefault: done })}${button("close", "Done", { enabled: done })}${button("cancel", "Cancel", { enabled: !done })}${help}</div>`;
}
