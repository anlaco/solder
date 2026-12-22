// The Properties dialog of a build specification drawn as HTML (DT-145 step 9): the Category list, the page and Build, OK,
// Cancel and Help at the bottom, as LabVIEW's (labview-captures/reports/2026-12-22-build-specification-dialog.md). The
// frame is the Options dialog's (options-dialog.css); the pages are in specification.css.

import { escapeHtml } from "../common/escape-html.ts";
import { ALWAYS_INCLUDED_REASON, NO_HELP_REASON, PAGES, pageOf } from "./specification-pages.ts";
import { NO_STARTUP_QUESTION, canAddStartup } from "./specification-state.ts";
import type { PageId } from "./specification-pages.ts";
import type { SourceRow, SpecificationState, TextField } from "./specification-state.ts";

const INDENT = 16;

const classes = (...names: (string | false | undefined)[]): string => names.filter(Boolean).join(" ");
const tip = (reason: string | undefined): string => (reason ? ` title="${escapeHtml(reason)}"` : "");

function button(action: string, label: string, { reason, enabled = !reason, isDefault = false }: { reason?: string; enabled?: boolean; isDefault?: boolean } = {}): string {
  return `<button type="button" class="${classes("pv-boton", "od-button", isDefault && "defecto", !enabled && "desactivado")}" data-action="${action}"${enabled ? "" : " disabled"}${tip(reason)}>${label}</button>`;
}

const categoryRow = ({ id, label, reason }: (typeof PAGES)[number], page: PageId): string =>
  `<div class="${classes("od-category", id === page && "seleccionada", reason && "desactivado")}" data-page="${id}"${tip(reason)}><span class="od-category-label">${label}</span></div>`;

const textField = (field: TextField, label: string, value: string, after = ""): string =>
  `<label class="bs-label" for="${field}">${label}</label><div class="bs-line"><input class="bs-field" id="${field}" data-field="${field}" value="${escapeHtml(value)}" spellcheck="false" />${after}</div>`;

function informationPage({ name, application }: SpecificationState): string {
  return `${textField("name", "Build specification name", name)}
${textField("targetFilename", "Target filename", application.targetFilename)}
${textField("destination", "Destination directory", application.destination, button("browse", "Browse..."))}
<label class="bs-label" for="description">Build specification description</label><textarea class="bs-field bs-description" id="description" data-field="description" spellcheck="false">${escapeHtml(application.description ?? "")}</textarea>`;
}

function sourceRow({ label, depth, path }: SourceRow, { selectedPath, application }: SpecificationState): string {
  // LabVIEW greys an item that is already in a list; a row with no file is a folder, or an OVI never saved.
  const enabled = path !== undefined && path !== application.startup;
  const selected = path !== undefined && path === selectedPath;
  return `<div class="${classes("bs-row", !enabled && "desactivado", selected && "seleccionada")}"${enabled ? ` data-path="${escapeHtml(path)}"` : ""} style="padding-left:${depth * INDENT + 4}px"><span>${escapeHtml(label)}</span></div>`;
}

const fileName = (path: string): string => path.split("/").pop()!;

function sourceFilesPage(state: SpecificationState): string {
  const { startup } = state.application;
  const startupRow = startup === undefined ? "" : `<div class="${classes("bs-row", state.startupSelected && "seleccionada")}" data-startup title="${escapeHtml(startup)}"><span>${escapeHtml(fileName(startup))}</span></div>`;
  const arrows = (add: boolean, remove: boolean, reason?: string) => `<div class="bs-arrows">${button("add", "→", { enabled: add, reason })}${button("remove", "←", { enabled: remove, reason })}</div>`;
  return `<div class="bs-sources">
  <div class="bs-column"><span class="bs-label">Project Files</span><div class="bs-list">${state.rows.map((row) => sourceRow(row, state)).join("")}</div></div>
  <div class="bs-column">
    <div class="bs-target">${arrows(canAddStartup(state), state.startupSelected)}<div class="bs-column"><span class="bs-label">Startup OVI</span><div class="bs-list">${startupRow}</div></div></div>
    <div class="bs-target desactivado"${tip(ALWAYS_INCLUDED_REASON)}>${arrows(false, false)}<div class="bs-column"><span class="bs-label">Always Included</span><div class="bs-list"></div></div></div>
  </div>
</div>`;
}

const VERSION_PARTS = ["Major", "Minor", "Fix", "Build"];

function versionPage({ application: { version, autoIncrement } }: SpecificationState): string {
  const part = (label: string, index: number) => `<label class="bs-version-part">${label}<input class="bs-field" data-version="${index}" value="${version[index]}" inputmode="numeric"${autoIncrement ? " disabled" : ""} /></label>`;
  return `<fieldset class="bs-version"><legend>Version</legend>${VERSION_PARTS.map(part).join("")}</fieldset>
<label class="bs-check"><input type="checkbox" data-action="auto-increment"${autoIncrement ? " checked" : ""} />Auto-increment version on build</label>`;
}

const PAGE_VIEWS: Partial<Record<PageId, (state: SpecificationState) => string>> = { information: informationPage, "source-files": sourceFilesPage, "version-information": versionPage };

const question = `<div class="bs-backdrop"><div class="bs-question" role="alertdialog"><p>${NO_STARTUP_QUESTION}</p><div class="bs-question-buttons">${button("yes", "Yes", { isDefault: true })}${button("no", "No")}</div></div></div>`;

/** The whole dialog for `state`. */
export function specificationDialog(state: SpecificationState): string {
  return `<div class="od-window bs-window">
  <div class="od-categories"><div class="od-categories-header">Category</div>${PAGES.map((page) => categoryRow(page, state.page)).join("")}</div>
  <div class="od-page"><div class="od-page-header">${pageOf(state.page).label}</div><div class="od-pane bs-pane">${PAGE_VIEWS[state.page]!(state)}</div></div>
  <div class="od-buttons"><span class="bs-problem" role="alert">${escapeHtml(state.problem ?? "")}</span>${button("build", "Build")}${button("ok", "OK", { isDefault: true })}${button("cancel", "Cancel")}${button("help", "Help", { reason: NO_HELP_REASON })}</div>
</div>${state.asksAboutStartup ? question : ""}`;
}
