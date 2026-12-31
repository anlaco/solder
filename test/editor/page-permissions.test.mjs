// No page of the editor is granted anything by Chromium (page-permissions.ts), and the packed Solder's fuses are set.

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { refuseEveryPermission } from "../../editor/electron/page-permissions.ts";

const textOf = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");

test("every session refuses what a page asks for, and every device", () => {
  const app = new EventEmitter();
  const refused = [];
  refuseEveryPermission(app, (message) => refused.push(message));
  const handlers = {};
  app.emit("session-created", {
    setPermissionRequestHandler: (handler) => (handlers.request = handler),
    setPermissionCheckHandler: (handler) => (handlers.check = handler),
    setDevicePermissionHandler: (handler) => (handlers.device = handler),
  });
  handlers.request(null, "media", (granted) => assert.equal(granted, false));
  assert.match(refused[0], /media/);
  assert.deepEqual([handlers.check(null, "geolocation"), handlers.device({ deviceType: "usb" })], [false, false]);
});

test("the main process refuses them before its first session, which is made when the application is ready", () => {
  const main = textOf("editor/electron/main.mjs");
  const call = main.indexOf("\nrefuseEveryPermission(app);");
  assert.ok(call > 0 && call < main.indexOf("app.whenReady()"));
});

test("the packed Solder is no Node for whoever starts it, and loads its code only from its archive", () => {
  assert.deepEqual(JSON.parse(textOf("package.json")).build.electronFuses, {
    runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true, onlyLoadAppFromAsar: true, grantFileProtocolExtraPrivileges: false,
  });
});
