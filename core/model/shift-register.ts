// The elements of a shift register's left terminal (DT-149): stacked, the first gives the value of one turn ago, the
// second that of two turns ago, and so on; each has its own initial value outside the loop. In the graph it is one node
// with a pair of ports per element; the ports of the first keep the names they had when there was only one.

import type { Port } from "./catalog-shapes.ts";
import type { DiagramNode, Direction } from "./graph-shapes.ts";

export const SHIFT_REGISTER_LEFT = "shift-register-left";
export const SHIFT_REGISTER_RIGHT = "shift-register-right";

const INITIAL_PORT = "init";
const VALUE_PORT = "value";

/** How many elements the left terminal has: one unless `config.stack` says more. */
export const registerElements = (left: DiagramNode): number => Math.max(1, Math.trunc(Number(left.config?.stack ?? 1)) || 1);

const portOfElement = (port: string, element: number): string => (element === 0 ? port : `${port}-${element}`);

/** The input of an element's initial value, outside the loop; elements count from 0, the top one. */
export const initialPort = (element: number): string => portOfElement(INITIAL_PORT, element);

/** The output an element gives its value by, inside the loop. */
export const valuePort = (element: number): string => portOfElement(VALUE_PORT, element);

/** The element a port of the left terminal belongs to. */
export const elementOfPort = (port: string): number => Number(port.split("-")[1] ?? 0);

/** The same port on another element. */
export const portOnElement = (port: string, element: number): string => portOfElement(port.split("-")[0], element);

/** The ports of a left terminal: one a side for each element, all of the register's type. */
export function leftRegisterPorts(left: DiagramNode, dir: Direction): Port[] {
  return Array.from({ length: registerElements(left) }, (_, element): Port =>
    dir === "in"
      ? { name: initialPort(element), label: "", type: { var: "T" }, lado: "fuera", default: 0, dir }
      : { name: valuePort(element), label: "", type: { var: "T" }, lado: "dentro", dir });
}

/** The left terminal with `count` elements; `config.stack` is left out with one, as an OVI saved before there were more. */
export function withRegisterElements(left: DiagramNode, count: number): DiagramNode {
  const { stack, ...config } = left.config ?? {};
  return { ...left, config: count > 1 ? { ...config, stack: count } : config };
}
