// The pages of an application's build specification, in LabVIEW's order (DT-145 step 9;
// labview-captures/reports/2026-12-22-build-specification-dialog.md Q3). Three work; the rest are listed, greyed, and say why (DT-035).

export type PageId = "information" | "source-files" | "destinations" | "source-file-settings" | "icon" | "advanced" | "additional-exclusions" | "version-information" | "run-time-languages" | "build-actions" | "preview";

interface SpecificationPage {
  id: PageId;
  label: string;
  /** Why the page is greyed; none for one that works. */
  reason?: string;
}

const SOLDER_DECIDES = "Solder decides what goes in the application's folder, and its diagrams are never in it.";
const NOT_YET = "Not available in Solder yet.";

export const PAGES: readonly SpecificationPage[] = Object.freeze([
  { id: "information", label: "Information" },
  { id: "source-files", label: "Source Files" },
  { id: "destinations", label: "Destinations", reason: SOLDER_DECIDES },
  { id: "source-file-settings", label: "Source File Settings", reason: SOLDER_DECIDES },
  { id: "icon", label: "Icon", reason: "An application built in Solder has no icon of its own yet." },
  { id: "advanced", label: "Advanced", reason: "Debugging is always off in an application, which Solder cannot debug yet; the other options are not available yet." },
  { id: "additional-exclusions", label: "Additional Exclusions", reason: SOLDER_DECIDES },
  { id: "version-information", label: "Version Information" },
  { id: "run-time-languages", label: "Run-Time Languages", reason: NOT_YET },
  { id: "build-actions", label: "Pre/Post Build Actions", reason: NOT_YET },
  { id: "preview", label: "Preview", reason: NOT_YET },
]);

/** Why the Always Included list is greyed. */
export const ALWAYS_INCLUDED_REASON = "For OVIs loaded while the application runs, which Solder cannot do yet.";
export const NO_HELP_REASON = NOT_YET;

export const pageOf = (id: PageId): SpecificationPage => PAGES.find((page) => page.id === id)!;
