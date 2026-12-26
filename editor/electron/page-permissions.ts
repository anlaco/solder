// What a page may ask of the computer through Chromium: nothing. Solder's pages reach files, instruments and dialogs by
// the preload's bridge, and Electron grants a page the camera, the microphone, the location, notifications and the rest
// unless a handler refuses them (Electron's security checklist).

import type { App, Session } from "electron";

/** Refuses every permission, asked for or looked up, and every device, in `session`. `warn` hears what was refused. */
export function refusePermissions(session: Session, warn: (message: string) => void = console.warn): void {
  session.setPermissionRequestHandler((_contents, permission, answer) => {
    warn(`A page's request refused: ${permission}`);
    answer(false);
  });
  session.setPermissionCheckHandler(() => false);
  session.setDevicePermissionHandler(() => false);
}

/** Refuses them in every session the application makes: call it before the application is ready. */
export function refuseEveryPermission(app: App, warn?: (message: string) => void): void {
  app.on("session-created", (session) => refusePermissions(session, warn));
}
