// The contract between a compiled module and the host that runs it (DT-126 §4): the version of `HOST_IMPORTS` a module
// was compiled against, and whether a host's imports answer all of it. Every host checks both before it runs a module,
// so that a module and a host of different versions, or a host that forgot an import, fail at once with a reason
// instead of in the middle of a Run.

import { CAPABILITIES, HOST_CONTRACT_SECTION, HOST_CONTRACT_VERSION, HOST_IMPORTS } from "../compiler/host-imports.mjs";

/** The magic number and the version of the binary format come before the first section (the specification, §5.5.16). */
const MODULE_PREAMBLE_BYTES = 8;
const CUSTOM_SECTION_ID = 0;
const VERSION_BYTES = 4;
const LEB128_PAYLOAD_BITS = 7;
const LEB128_PAYLOAD_MASK = 0x7f;
const LEB128_CONTINUATION = 0x80;

/** The unsigned LEB128 number at `offset` of `bytes`, and the offset just past it. */
function readUnsignedLeb128(bytes, offset) {
  let value = 0;
  let shift = 0;
  let next = offset;
  for (;;) {
    const byte = bytes[next++];
    value += (byte & LEB128_PAYLOAD_MASK) * 2 ** shift;
    if (!(byte & LEB128_CONTINUATION)) return { value, next };
    shift += LEB128_PAYLOAD_BITS;
  }
}

/** The bytes of the custom section named `name` in the module `bytes`, or null when it has none. */
function customSectionBytes(bytes, name) {
  const wanted = new TextEncoder().encode(name);
  for (let offset = MODULE_PREAMBLE_BYTES; offset < bytes.length; ) {
    const id = bytes[offset];
    const { value: size, next: contentStart } = readUnsignedLeb128(bytes, offset + 1);
    offset = contentStart + size;
    if (id !== CUSTOM_SECTION_ID) continue;
    const { value: nameLength, next: nameStart } = readUnsignedLeb128(bytes, contentStart);
    const sectionName = bytes.subarray(nameStart, nameStart + nameLength);
    if (sectionName.length === wanted.length && sectionName.every((byte, index) => byte === wanted[index])) return bytes.subarray(nameStart + nameLength, offset);
  }
  return null;
}

/** The host contract's version the module `bytes` was compiled against, or null when it carries none. */
export function moduleContractVersion(bytes) {
  const section = customSectionBytes(bytes, HOST_CONTRACT_SECTION);
  if (section?.length !== VERSION_BYTES) return null;
  return new DataView(section.buffer, section.byteOffset, VERSION_BYTES).getUint32(0, true);
}

/** Throws unless the module `bytes` was compiled against the contract this host answers. */
export function checkModuleContract(bytes) {
  const version = moduleContractVersion(bytes);
  if (version === HOST_CONTRACT_VERSION) return;
  if (version === null) throw new Error("This module carries no host contract: it was not compiled by this version of Solder (DT-126 §4).");
  throw new Error(`This module was compiled for host contract ${version}, and this host answers contract ${HOST_CONTRACT_VERSION}: compile it again with this version of Solder (DT-126 §4).`);
}

/** What answers an import of a capability the host declared absent: it stops the Run with the reason. */
const absentCapabilityImport = ({ modulo, nombre, capability }) => () => {
  throw new Error(`This target has no ${CAPABILITIES[capability]}: ${modulo}.${nombre} cannot run here (DT-126 §4).`);
};

/** Throws if `answers` holds a function the contract does not name: a renamed or misspelt import. */
function refuseImportsOutsideTheContract(answers) {
  for (const [modulo, functions] of Object.entries(answers)) {
    for (const nombre of Object.keys(functions)) {
      if (!HOST_IMPORTS.some((hostImport) => hostImport.modulo === modulo && hostImport.nombre === nombre)) {
        throw new Error(`The host answers ${modulo}.${nombre}, which is not in the host contract (DT-126 §4).`);
      }
    }
  }
}

/**
 * The functions a host gives a module, `answers` (`{ module: { name: function } }`, the memory apart), checked against
 * the contract and completed (DT-126 §4): every import of a capability the host has must be answered, an import of a
 * capability in `absent` must not be and gets a function that stops the Run with the reason, and nothing outside the
 * contract may be given. Throws, naming the import, when any of that fails.
 */
export function answerContract(answers, { absent = [] } = {}) {
  for (const capability of absent) {
    if (!(capability in CAPABILITIES)) throw new Error(`There is no capability "${capability}": they are ${Object.keys(CAPABILITIES).join(", ")}.`);
  }
  refuseImportsOutsideTheContract(answers);
  const complete = Object.fromEntries(Object.entries(answers).map(([modulo, functions]) => [modulo, { ...functions }]));
  for (const hostImport of HOST_IMPORTS) {
    const { modulo, nombre, capability } = hostImport;
    const given = answers[modulo]?.[nombre];
    if (absent.includes(capability)) {
      if (given) throw new Error(`The host answers ${modulo}.${nombre} but declares "${capability}" absent (DT-126 §4).`);
      (complete[modulo] ??= {})[nombre] = absentCapabilityImport(hostImport);
    } else if (typeof given !== "function") {
      throw new Error(`The host does not answer ${modulo}.${nombre} (${CAPABILITIES[capability]}) and does not declare "${capability}" absent (DT-126 §4).`);
    }
  }
  return complete;
}
