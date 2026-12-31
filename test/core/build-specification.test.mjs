// The build specifications of a project (DT-145 step 9): their file, their defaults as measured in LabVIEW 2026 Q3
// (reports/2026-12-22-build-specification-dialog.md), and how they follow the tree's edits.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Project from "../../core/model/project.ts";
import * as Tree from "../../core/model/project-tree.ts";
import { defaultDestination, newSpecificationName, nextVersion } from "../../core/model/build-specification.ts";
import { addSpecification, changeSpecification, followedBySpecifications, specificationsOf } from "../../core/model/project-specifications.ts";

const application = (changes = {}) => ({ targetFilename: "Application", destination: "../builds/Bench/My Application", startup: "main.ovi", version: [1, 0, 0, 0], autoIncrement: true, ...changes });
const projectWith = (...specifications) => specifications.reduce((project, [name, changes]) => addSpecification(project, name, application(changes)), Project.addFiles(Project.blankProject(), ["main.ovi", "other.ovi"]).project);
const startups = (project) => specificationsOf(project).map((item) => item.application.startup);

test("a specification is written under Build Specifications, with only what it has, and reads back the same", () => {
  const project = projectWith(["My Application", { startup: undefined }], ["Bench", { description: "for the lab", version: [2, 1, 0, 37], autoIncrement: false }]);
  const text = Project.writeProject(project);
  assert.deepEqual(JSON.parse(text).items[0].items.at(-1), {
    name: "Build Specifications", kind: "build", items: [
      { name: "Bench", kind: "exe", application: { "target-filename": "Application", destination: "../builds/Bench/My Application", description: "for the lab", startup: "main.ovi", version: "2.1.0.37", "auto-increment-version": false } },
      { name: "My Application", kind: "exe", application: { "target-filename": "Application", destination: "../builds/Bench/My Application", version: "1.0.0.0", "auto-increment-version": true } },
    ],
  });
  assert.equal(Project.writeProject(Project.readProject(text)), text);
});

test("the schema refuses a specification anywhere else, with no application or with a malformed version", () => {
  const file = (change) => {
    const read = JSON.parse(Project.writeProject(projectWith(["My Application"])));
    change(read.items[0].items);
    return read;
  };
  const refused = (change) => assert.throws(() => Project.readProject(file(change)), Project.ProjectFileError);
  refused((items) => items.unshift(items.at(-1).items[0]));
  refused((items) => delete items.at(-1).items[0].application);
  refused((items) => (items.at(-1).items[0].application.version = "1.0"));
  refused((items) => items.at(-1).items.push({ name: "main.ovi", kind: "ovi", path: "main.ovi" }));
  Project.readProject(file(() => {}));
});

test("the names, the destination and the version of LabVIEW's defaults", () => {
  assert.equal(newSpecificationName([]), "My Application");
  assert.equal(newSpecificationName(["my application", "My Application2"]), "My Application3");
  assert.equal(defaultDestination("Bench.sdproj", "My Application"), "../builds/Bench/My Application");
  assert.deepEqual([[1, 0, 0, 0], [1, 2, 3, 65535]].map(nextVersion), [[1, 0, 0, 1], [1, 2, 3, 65535]]);
});

test("a specification is changed by its name, and stays under Build Specifications", () => {
  const project = projectWith(["One"], ["Two"]);
  const changed = changeSpecification(project, "One", "Zeta", application({ targetFilename: "Oven" }));
  assert.deepEqual(specificationsOf(changed).map((item) => [item.name, item.application.targetFilename]), [["Two", "Application"], ["Zeta", "Oven"]]);
  assert.equal(changeSpecification(project, "None", "X", application()), project);
  const place = [0, Project.myComputer(project).items.length - 1, 0];
  assert.equal(Tree.itemAt(project, place).name, "One");
  assert.equal(Tree.moveItem(project, place, [0]), project, "it is not dragged out");
  assert.deepEqual(specificationsOf(Tree.removeItem(project, place)).map((item) => item.name), ["Two"]);
});

test("a specification starts the same OVI when it is renamed, and none once it leaves the project", () => {
  const project = projectWith(["One"], ["Two", { startup: "other.ovi" }]);
  const main = [0, 0];
  const renamed = followedBySpecifications(project, Tree.renameFileItem(project, main, "oven.ovi"), { from: "main.ovi", to: "oven.ovi" });
  assert.deepEqual(startups(renamed), ["oven.ovi", "other.ovi"]);
  const removed = followedBySpecifications(project, Tree.removeItem(project, main));
  assert.deepEqual(startups(removed), [undefined, "other.ovi"]);
  assert.ok(!("startup" in JSON.parse(Project.writeProject(removed)).items[0].items.at(-1).items[0].application));
  // A folder takes the OVIs in it with it.
  const inFolder = addSpecification(Project.addFiles(Project.blankProject(), ["a.ovi"], "Folder").project, "One", application({ startup: "a.ovi" }));
  assert.deepEqual(startups(followedBySpecifications(inFolder, Tree.removeItem(inFolder, [0, 0]))), [undefined]);
});
