// The message a reader gives when a file does not validate against its schema (DT-132 §4): one sentence that
// names the object — its `name`, or the item, node, structure, frame or wire that holds the failing path — with
// what was expected and the schema path. Never a JavaScript stack. The four readers share this module, so the
// message is the same everywhere: `validateOrThrow(file, validate, ErrorType)` runs a generated validator from
// core/model/schema/ and throws the reader's own error class with the sentence.

/** The JSON Pointer segments of an instancePath ("~1" is "/", "~0" is "~"). */
const segmentsOf = (instancePath: string): string[] => (instancePath ? instancePath.slice(1).split("/").map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~")) : []);

/** What the array named by a path segment holds, so the message can say what the failing object is. */
const COLLECTION: Record<string, string> = {
  "front-panel": "front-panel item",
  nodes: "node",
  structures: "structure",
  frames: "frame",
  wires: "wire",
  tunnels: "tunnel",
  "shift-registers": "shift register",
  inputs: "connector terminal",
  outputs: "connector terminal",
  instances: "instance",
  objects: "object",
  items: "item",
  elements: "element",
  cluster: "field",
};

/** The sections of a file, named when the error sits on the section itself. */
const SECTION: Record<string, string> = {
  "block-diagram": "block-diagram",
  layout: "layout",
  connector: "connector",
  capabilities: "capabilities",
  execution: "execution",
  meta: "meta",
  "type-definition": "type definition",
  objects: "objects",
  instances: "instances",
  items: "items",
  window: "window",
};

/** An error a generated validator reports, as Ajv's ErrorObject has it. */
export interface SchemaError {
  keyword: string;
  instancePath: string;
  schemaPath: string;
  params?: Record<string, unknown>;
  message?: string;
}

/** A generated validator: whether the file conforms, and the errors of its last run. */
export interface Validator {
  (file: unknown): boolean;
  errors?: SchemaError[] | null;
}

/** An object that holds the failing value: what it is, its name, its position in its array. */
interface ChainEntry {
  thing: string;
  name: string | null;
  index?: number;
}

const isIndex = (segment: string): boolean => /^\d+$/.test(segment);

/** The name an array element carries, if any: its `name`, an instance's `ovi`, a wire's two ends. */
function nameOf(item: unknown, thing: string): string | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const named = item as { name?: unknown; ovi?: unknown; from?: unknown; to?: unknown };
  if (typeof named.name === "string") return named.name;
  if (typeof named.ovi === "string") return named.ovi;
  if (thing === "wire" && typeof named.from === "string" && typeof named.to === "string") return `${named.from} → ${named.to}`;
  return null;
}

/**
 * Walks an instancePath and returns the chain of objects that hold the failing value, outermost first: each
 * entry is what the object is (`thing`), its name when it has one, and its position in its array.
 */
function holderChain(file: unknown, segments: string[]): ChainEntry[] {
  const chain: ChainEntry[] = [];
  let value = file;
  let collection: string | null = null;
  for (const segment of segments) {
    const parent = value;
    value = (parent as Record<string, unknown> | null | undefined)?.[segment];
    if (Array.isArray(parent) && isIndex(segment)) {
      const thing = collection ?? "item";
      chain.push({ thing, name: nameOf(value, thing), index: Number(segment) });
    } else if (!isIndex(segment)) {
      if (chain.length === 0 && SECTION[segment] !== undefined && value && typeof value === "object") chain.push({ thing: SECTION[segment], name: null });
      if (Array.isArray(value)) collection = COLLECTION[segment] ?? "item";
    }
  }
  return chain;
}

/** One entry of the chain as words: `the node "k"`, `frame 2`, `the block-diagram`. */
const describeEntry = (entry: ChainEntry): string => (entry.name !== null ? `the ${entry.thing} "${entry.name}"` : entry.index !== undefined ? `${entry.thing} ${entry.index + 1}` : `the ${entry.thing}`);

/** The chain as one noun phrase: the innermost object, with the nearest named one it sits in. */
function describeChain(chain: ChainEntry[]): string {
  if (!chain.length) return "the file";
  let named = 0;
  for (let i = chain.length - 1; i >= 0; i--) if (chain[i].name !== null) { named = i; break; }
  return chain
    .slice(named)
    .reverse()
    .map(describeEntry)
    .join(" of ");
}

/** What the schema expected at the failing value, in words. */
function expectedOf(error: SchemaError, segments: string[]): string {
  const property = segments.at(-1);
  // Each keyword has params of its own (Ajv's ErrorObject): read here by the keyword just matched.
  const params: Record<string, any> = error.params ?? {};
  switch (error.keyword) {
    case "required":
      return `must have a "${params.missingProperty}"`;
    case "additionalProperties":
      return `must not have the unknown property "${params.additionalProperty}"`;
    case "pattern":
      return `${property !== undefined && !isIndex(property) ? `its "${property}" ` : ""}must match the pattern ${JSON.stringify(params.pattern)}`;
    case "enum":
      return `must be one of ${params.allowedValues.map((value: unknown) => JSON.stringify(value)).join(", ")}`;
    case "const":
      return `must be ${JSON.stringify(params.allowedValue)}`;
    case "type":
      return `must be ${Array.isArray(params.type) ? params.type.join(" or ") : params.type}`;
    case "minimum":
    case "maximum":
    case "exclusiveMinimum":
    case "exclusiveMaximum":
      return `must be ${params.comparison} ${params.limit}`;
    case "contains":
      return `must contain between ${params.minContains} and ${params.maxContains} matching items`;
    case "oneOf":
    case "anyOf":
      return "must match exactly one of the allowed forms";
    case "not":
      return "must not take the forbidden form";
    default:
      return error.message ?? "does not conform to the schema";
  }
}

/**
 * The error to report: Ajv reports a failing oneOf/anyOf as a group whose entries are the branches tried, so among
 * the reported errors the deepest one (the longest instancePath) says the most — and among those at the same
 * place, a branch's bare "must be string" on an object says the least, so a sibling error is preferred.
 */
const deepestError = (errors: SchemaError[]): SchemaError => {
  const deepest = Math.max(...errors.map((error) => error.instancePath.length));
  const at = errors.filter((error) => error.instancePath.length === deepest);
  return at.find((error) => error.keyword !== "type") ?? at[0];
};

/** The sentence for one Ajv error: the object that holds the failing path, what was expected, the schema path. */
export function schemaErrorMessage(file: unknown, error: SchemaError): string {
  const segments = segmentsOf(error.instancePath);
  return `${describeChain(holderChain(file, segments))}: ${expectedOf(error, segments)} (schema ${error.schemaPath})`;
}

/**
 * Validates `file` with a generated validator and throws `ErrorType` with the named message when it does not
 * conform. `validate.errors` holds the errors of the last run.
 */
export function validateOrThrow(file: unknown, validate: Validator, ErrorType: new (message: string) => Error): void {
  if (validate(file)) return;
  const errors = validate.errors ?? [];
  if (!errors.length) throw new ErrorType("the file does not conform to its schema");
  throw new ErrorType(schemaErrorMessage(file, deepestError(errors)));
}
