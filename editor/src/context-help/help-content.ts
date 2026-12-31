// What the Context Help window shows (DT-162), as the page under the pointer sends it: plain data, but for the drawing, which only the page can make.

/** A line of a type's tree: how deep it is, the name of the element and what its type is, with its wire's colour beside it. */
export interface TypeLine {
  depth: number;
  name: string;
  type: string;
  color: string;
}

/** A picture ready to be put in the window, of a known size. */
export interface Drawing {
  html: string;
  width: number;
  height: number;
  /** Where the middle of the function is, over which its name is centred (measured: not the middle of the window). */
  centre: number;
}

export interface HelpContent {
  title?: string;
  /** A function's name is bold and centred; a control's label, plain and at the left (measured). */
  isLabel?: boolean;
  /** The file of an OVI, under its name. */
  path?: string;
  drawing?: Drawing;
  /** The paragraphs. */
  description?: string[];
  /** The title over the types: Terminal Data Type. */
  typesTitle?: string;
  types?: TypeLine[];
  /** A broken wire says what it carries before why it is broken (measured). */
  areTypesFirst?: boolean;
  /** What LabVIEW has more help of, which Solder has not written: the link and its button are drawn greyed. */
  hasDetailedHelp?: boolean;
}

/** What the window is like, which the pages need for their menus and toolbars, and to know whether to send anything. */
export interface HelpWindowState {
  isOpen: boolean;
  isLocked: boolean;
  /** Show Optional Terminals and Full Path. */
  isFull: boolean;
}

/** What it shows until something is pointed at. */
export const NOTHING_POINTED: HelpContent = Object.freeze({ description: ["Move the pointer over a function, a wire, a structure or a control to read what it is and what each of its terminals takes."] });
