// What the Error List says of a value that Flatten To JSON or Flatten To XML does not take (DT-157).

import assert from "node:assert/strict";
import { test } from "node:test";

import { tipos } from "../../core/model/graph.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const reasonOf = (steps) => [...tipos(buildOVI(CAT, steps).g, CAT).cables.values()].map(({ roto }) => roto).filter(Boolean);

test("the broken wire says what the function takes, also after a Bundle, whose elements have no names", () => {
  const number = reasonOf((b) => { b.node("n", "control"); b.node("json", "flatten-to-json"); b.wire("n.result", "json.anything"); });
  assert.match(number[0], /^This input takes a cluster whose elements have different names, or an array, .*: the wire carries DBL\.$/);
  const bundled = reasonOf((b) => {
    b.node("one", "control");
    b.node("two", "str-control");
    b.node("bundle", "bundle");
    b.node("json", "flatten-to-json");
    b.wire("one.result", "bundle.campo-0");
    b.wire("two.result", "bundle.campo-1");
    b.wire("bundle.result", "json.anything");
  });
  assert.match(bundled[0], /different names/);
});
