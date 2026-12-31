// The functions of one value over arrays and clusters (DT-155): the node's own emitter inside a loop over the elements, or once for each field, however deep they go (core/model/lifted-types.ts
// gives the types). An input that is neither gives the same value every time, and an output is as large as the smallest of the arrays in each dimension.

import { typesOnValues } from "../../model/graph.ts";
import { isContainer } from "../../model/lifted-types.ts";
import { dimensionsOf, esArray, esCluster, inMemory } from "../../model/types.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { arrayElement, copyValueTo, dimensionSize, isByReference, loadElement, reserveArrayAt, storeElement } from "../memory-ops.ts";
import { callMemory } from "../runtime-functions.ts";
import { arrayTypeOf, clusterLayout, coercion, valueTypeOf } from "../wasm-types.ts";
import type { ClusterType, DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const get = (local: number): Instruction => ins("local.get", local);
const set = (local: number): Instruction => ins("local.set", local);
/** An array of one dimension goes as a table of one row. */
const TABLE_DIMENSIONS = 2;
/** A size before any array has said its own. */
const NO_LIMIT = 0x7fffffff;

/** A value that goes in: its type in the diagram and what leaves it, a scalar or the address of its place. */
interface Input {
  type: DataType;
  read: Instruction[];
}

/** Where a result goes: its type, what leaves the address of its place and what stores there the value of a local. */
interface Output {
  type: DataType;
  address: Instruction[];
  store(value: number): Instruction[];
}

/** An array while the loop goes over it: its element, where its data is and how many columns it has. */
interface Table {
  element: DataType;
  data: number;
  columns: number;
}

/** The instructions of `body` for each value of the local `index` from 0 to that of `count`. */
const loop = (index: number, count: number, body: Instruction[]): Instruction[] => [
  i32Const(0), set(index), ins("block"), ins("loop"), get(index), get(count), ins("i32.ge_s"), ins("br_if", 1),
  ...body, get(index), i32Const(1), ins("i32.add"), set(index), ins("br", 0), ins("end"), ins("end"),
];

/** Leaves the smaller of the local `size` and the local `other` in the first. */
const keepSmaller = (size: number, other: number): Instruction[] => [get(size), get(other), get(size), get(other), ins("i32.lt_s"), ins("select"), set(size)];

/** Whether the node has an array or a cluster where its function takes one value. */
export const isLifted = (node: NodeEmission): boolean => !!node.cat.bloque(node.nodo.tipo).elementwise && node.cat.puertos(node.nodo).in.some((_, input) => isContainer(node.logicalTIn(input)));

/** The type, in the diagram, of the field at `place` of a cluster. */
const fieldType = (type: DataType, place: number): DataType => (type as ClusterType).cluster[place].type;

/** One node over its containers. */
class LiftedFunction {
  private readonly node: NodeEmission;
  private readonly emit: NodeEmitter;

  constructor(node: NodeEmission, emit: NodeEmitter) {
    this.node = node;
    this.emit = emit;
  }

  private local(): number {
    return this.node.temporal("i32");
  }

  /** The function on `inputs`, its results in `outputs`. */
  on(inputs: Input[], outputs: Output[]): Instruction[] {
    if (inputs.some(({ type }) => esArray(type))) return this.onArrays(inputs, outputs);
    if (inputs.some(({ type }) => esCluster(type))) return this.onClusters(inputs, outputs);
    return this.onValues(inputs, outputs);
  }

  /** The node's own emitter, with these values as its inputs. */
  private onValues(inputs: Input[], outputs: Output[]): Instruction[] {
    const { node } = this;
    const types = typesOnValues(node.cat, node.nodo, inputs.map(({ type }) => type));
    if (!types) throw new Error("The types of an array or a cluster do not go into this function.");
    const expected = types.ins.map((type) => type as DataType);
    const own: NodeEmission = {
      ...node,
      tIn: (input) => inMemory(expected[input]), logicalTIn: (input) => expected[input],
      tOut: (output) => inMemory(outputs[output].type), logicalTOut: (output) => outputs[output].type,
      entrada: (input) => [...inputs[input].read, ...coercion(inMemory(inputs[input].type), inMemory(expected[input]))],
    };
    const results = outputs.map(({ type }) => node.temporal(valueTypeOf(inMemory(type))));
    return [...this.emit(own), ...results.map(set).reverse(), ...outputs.flatMap((output, index) => output.store(results[index]))];
  }

  private onClusters(inputs: Input[], outputs: Output[]): Instruction[] {
    const before: Instruction[] = [];
    const addressOf = (address: Instruction[]): number => {
      const local = this.local();
      before.push(...address, set(local));
      return local;
    };
    const readers = inputs.map((input) => (esCluster(input.type) ? this.fieldReader(input.type, addressOf(input.read)) : () => input));
    const writers = outputs.map(({ type, address }) => this.fieldWriter(type, addressOf(address)));
    const count = clusterLayout(inMemory(outputs[0].type)).campos.length;
    const fields = Array.from({ length: count }, (_, place) => this.on(readers.map((read) => read(place)), writers.map((write) => write(place))));
    return [...before, ...fields.flat()];
  }

  private fieldReader(type: DataType, base: number): (place: number) => Input {
    return (place) => {
      const { off, tipo: layout } = clusterLayout(inMemory(type)).campos[place];
      return { type: fieldType(type, place), read: isByReference(layout) ? [get(base), i32Const(off), ins("i32.add")] : [get(base), ins(opcode(`${valueTypeOf(layout)}.load`), off)] };
    };
  }

  private fieldWriter(type: DataType, base: number): (place: number) => Output {
    return (place) => {
      const { off, tipo: layout } = clusterLayout(inMemory(type)).campos[place];
      const address = [get(base), i32Const(off), ins("i32.add")];
      const store = (value: number) => (isByReference(layout) ? copyValueTo(layout, [get(value)], address, this.node.temporal) : [get(base), get(value), ins(opcode(`${valueTypeOf(layout)}.store`), off)]);
      return { type: fieldType(type, place), address, store };
    };
  }

  private onArrays(inputs: Input[], outputs: Output[]): Instruction[] {
    const isTable = inputs.some(({ type }) => esArray(type) && dimensionsOf(type) === TABLE_DIMENSIONS);
    const [row, column, rows, columns] = [this.local(), this.local(), this.local(), this.local()];
    const before = [i32Const(isTable ? NO_LIMIT : 1), set(rows), i32Const(NO_LIMIT), set(columns)];
    const place = ({ element, data, columns: own }: Table): Instruction[] => [
      get(data), get(row), get(own), ins("i32.mul"), get(column), ins("i32.add"), i32Const(arrayElement(inMemory(element)).tam), ins("i32.mul"), ins("i32.add"),
    ];
    const elements = inputs.map((input): Input => {
      if (!esArray(input.type)) return input;
      const { table, code } = this.openArray(input, isTable, rows, columns);
      before.push(...code);
      return { type: table.element, read: loadElement(inMemory(table.element), place(table)) };
    });
    // A table with no columns has no rows either, as every empty array of Solder.
    before.push(...[[columns, rows], [rows, columns]].flatMap(([size, other]) => [get(size), i32Const(0), get(other), ins("select"), set(size)]));
    const results = outputs.map((output): Output => {
      const type = arrayTypeOf(output.type);
      const table: Table = { element: type.array, data: this.local(), columns };
      before.push(...reserveArrayAt(arrayTypeOf(inMemory(type)), output.address, isTable ? [rows, columns] : [columns], this.node.temporal), set(table.data));
      return { type: type.array, address: place(table), store: (value) => storeElement(inMemory(type.array), place(table), [get(value)], this.node.temporal) };
    });
    return [...before, ...loop(row, rows, loop(column, columns, this.on(elements, results)))];
  }

  /** An array ready to be gone over, the sizes of the loop kept to its own. */
  private openArray({ type, read }: Input, isTable: boolean, rows: number, columns: number): { table: Table; code: Instruction[] } {
    const [handle, ownRows] = [this.local(), this.local()];
    const table: Table = { element: arrayTypeOf(type).array, data: this.local(), columns: this.local() };
    const code = [...read, set(handle), get(handle), callMemory("datos8"), set(table.data)];
    if (isTable) code.push(...dimensionSize(handle, 0, this.node.temporal), set(ownRows), ...keepSmaller(rows, ownRows));
    code.push(...dimensionSize(handle, isTable ? 1 : 0, this.node.temporal), set(table.columns), ...keepSmaller(columns, table.columns));
    return { table, code };
  }
}

/** The emitter of a function of one value, made one of arrays and clusters. */
export const liftedFunction = (emit: NodeEmitter): NodeEmitter => (node) => {
  const { in: inputs, out: outputs } = node.cat.puertos(node.nodo);
  const values = inputs.map((_, input) => node.temporal(valueTypeOf(node.tIn(input))));
  const read = values.flatMap((value, input) => [...node.entrada(input), set(value)]);
  const places = outputs.map((_, output) => i32Const(esCluster(node.tOut(output)) ? node.bufer(clusterLayout(node.tOut(output)).tam) : node.celda()));
  const results = outputs.map((_, output): Output => ({
    type: node.logicalTOut(output), address: [places[output]],
    store: () => { throw new Error("The result of a function over an array or a cluster is one."); },
  }));
  return [...read, ...new LiftedFunction(node, emit).on(values.map((value, input) => ({ type: node.logicalTIn(input), read: [get(value)] })), results), ...places];
};
