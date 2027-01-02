// What the page can ask of the main process: saving and opening OVIs with the
// system dialogs, telling it that the OVI changed (for the asterisk in the title
// and rule 41), reading the files of an OVI's subOVIs and opening other OVIs. The
// page never touches the disk: it only passes text.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("solder", {
  /**
   * The OVI these windows belong to: `{ id, text, key, name, untitledNumber, windowStyle }`; `text` is null for a new
   * OVI, and `windowStyle` is the text of the `.css` next to its file, or "" (DT-058 §2).
   */
  iniciar: () => ipcRenderer.invoke("ovi:init"),
  /** The page has painted itself for the first time: its window is shown now, not blank before (first-paint.mjs). */
  pagePainted: () => ipcRenderer.send("page:painted"),
  /** Saves the text of the OVI; `como`, Save As. Returns `{ ruta, nombre, texto }` (the text as written), or nothing if cancelled. */
  guardar: (texto, como) => ipcRenderer.invoke("ovi:guardar", texto, como),
  /** File ▸ Open: another OVI, in its own windows. */
  abrir: () => ipcRenderer.invoke("ovi:abrir"),
  /** Opens the windows of the OVI at an absolute path (a subOVI), or brings them forward if it is already open. */
  abrirRuta: (ruta) => ipcRenderer.invoke("ovi:open-path", ruta),
  makeTypeDefinition: (text) => ipcRenderer.invoke("typedef:make", text),
  /** Create SubOVI (DT-164): `make` keeps the new OVI in memory and gives the key it is called by; `undone` and `returns` are what Undo and Redo do to it; `openApart` opens one that nothing calls. */
  subOVI: {
    make: (text, proposedName) => ipcRenderer.invoke("subovi:make", text, proposedName),
    undone: (key) => ipcRenderer.invoke("subovi:undone", key),
    returns: (key) => ipcRenderer.invoke("subovi:returns", key),
    openApart: (text) => ipcRenderer.send("subovi:open-apart", text),
  },
  newGlobalForNode: (text) => ipcRenderer.invoke("global:new-for-node", text),
  /** File ▸ Apply Changes of the control editor: its `.octl` text is published, and the OVIs that follow it apply it. */
  applyControl: (text) => ipcRenderer.send("typedef:apply", text),
  /** The name of the type definition at a key ("Control N" for an untitled one), or null when it is not in memory. */
  typeDefinitionName: (key) => ipcRenderer.invoke("typedef:name", key),
  /** A question `{ message, detail }` with OK (the default) and Cancel, as a Run's confirmation: whether OK was pressed. */
  confirm: (question) => ipcRenderer.invoke("run:confirm", question),
  /** The file dialog of Select an OVI...: the absolute path chosen, or nothing. */
  elegirOVI: () => ipcRenderer.invoke("ovi:choose-subovi"),
  /** The file dialog of a File Path Control's browse button: the absolute path chosen, or nothing. */
  elegirRuta: () => ipcRenderer.invoke("path:choose"),
  /** The file dialog of the Call Library Function Node's browse button: the absolute path of the library chosen, or nothing. */
  elegirBiblioteca: () => ipcRenderer.invoke("library:choose"),
  /** A Run's file dialog `{ title, mode }` (DT-067, amendment of 2026-10-29): the system's name of the file chosen, or nothing. */
  chooseRunFile: (request) => ipcRenderer.invoke("run:choose-file", request),
  /** File Dialog's request (DT-069): `{ paths, exists }`, or nothing for Cancel. */
  fileDialogRun: (request) => ipcRenderer.invoke("run:file-dialog", request),
  /** A Run's confirmation `{ message, detail }`: whether OK was pressed. */
  confirmRun: (question) => ipcRenderer.invoke("run:confirm", question),
  /** A Run's error dialog `{ id, pregunta, status, code, source }` (DT-137): the button pressed, or nothing if it went unanswered. */
  errorDialogRun: (question) => ipcRenderer.invoke("run:error-dialog", question),
  /** The Run takes back the question `id`, one of those (DT-189): its dialog goes, unanswered. */
  closeErrorDialogRun: (id) => ipcRenderer.send("run:close-error-dialog", id),
  /** The text of every OVI reached from this one, by absolute path: `{ texts, missing }`. */
  textosDeSubOVIs: (texto) => ipcRenderer.invoke("ovi:subovi-texts", texto),
  /** The same for the OVI at an absolute path, which is included. */
  textosDeOVI: (ruta) => ipcRenderer.invoke("ovi:subovi-texts-of", ruta),
  /** This window's canvas was scrolled to `{ x, y }`: saved with the OVI, without making it modified (DT-078). */
  scrolled: (origin) => ipcRenderer.send("ovi:scrolled", origin),
  /** The OVI has become this: the main process decides whether there are unsaved changes. */
  cambio: (texto) => ipcRenderer.send("ovi:cambio", texto),
  /** A file that could not be opened, with the reason. */
  error: (mensaje) => ipcRenderer.send("ovi:error", mensaje),
  /** A notice with its detail: why the OVI cannot run, for example. */
  avisar: (mensaje, detalle) => ipcRenderer.send("ovi:avisar", mensaje, detalle),
  /** Closes the windows of this OVI without asking (it could not be read). */
  cerrar: () => ipcRenderer.send("ovi:close"),
  /** Customize Control... (DT-107): opens an unlinked copy of `object` (as an `.octl` holds one) in a control editor. */
  customizeControl: (object) => ipcRenderer.send("control:customize", object),
  /** The file dialog of Controls ▸ Select a Control...: `{ path, text }` of the `.octl` chosen (the path absolute), or nothing. */
  chooseControl: () => ipcRenderer.invoke("control:choose"),
  /** File ▸ New OVI: a blank OVI in its own windows. */
  nuevoOVI: () => ipcRenderer.send("ovi:new"),
  /** File ▸ New...: the New dialog, over this window; its OK opens a blank OVI or a polymorphic OVI. */
  nuevo: () => ipcRenderer.send("ovi:new-dialog"),
  /** The New dialog's own buttons: OK with what was chosen (and whether Add to project is ticked), or Cancel; `start` names the project it was opened from, or null. */
  dialogoNuevo: {
    start: () => ipcRenderer.invoke("new-dialog:init"),
    aceptar: (creation, addToProject) => ipcRenderer.send("new-dialog:accept", creation, addToProject),
    cancelar: () => ipcRenderer.send("new-dialog:cancel"),
  },
  /** The Polymorphic OVI window's Add...: the file dialog "Select the OVI to Open"; the absolute path chosen, or nothing. */
  elegirInstancia: () => ipcRenderer.invoke("polymorphic:choose-instance"),
  /** Its Edit Icon...: the file dialog for an SVG icon; the text of the file, or nothing (a Solder deviation: LabVIEW opens its Icon Editor). */
  elegirIcono: () => ipcRenderer.invoke("polymorphic:choose-icon"),
  /** File ▸ Close: the whole OVI from its Front Panel, only the window from its Block Diagram. */
  cerrarVentana: () => ipcRenderer.send("ovi:close-window"),
  /** Whether the Run of this window's OVI has to be asked before the window closes (DT-146): the main process then calls back instead of closing it. */
  asksBeforeClosing: (asks) => ipcRenderer.send("ovi:asks-before-closing", asks),
  onCloseAsked: (callback) => ipcRenderer.on("ovi:close-asked", () => callback()),
  /** The Run lets the window close. */
  mayClose: () => ipcRenderer.send("ovi:may-close"),
  /** File ▸ Close All. */
  cerrarTodos: () => ipcRenderer.send("ovi:close-all"),
  /** File ▸ Exit. */
  salir: () => ipcRenderer.send("ovi:salir"),
  /** Ctrl+E: brings forward the other window of this OVI (Front Panel or Block Diagram). */
  alternarVentana: () => ipcRenderer.send("ovi:toggle-window"),
  /** The Block Diagram of this OVI, if it is closed, opens: something in it was undone from the panel (DT-165). */
  revealDiagram: () => ipcRenderer.send("ovi:reveal-diagram"),
  /** Ctrl+T, Window ▸ Tile Left and Right: the two windows of this OVI side by side. */
  teselar: () => ipcRenderer.send("ovi:tile"),
  /** What was copied in any OVI, as text: one clipboard for all the open OVIs (spec/05 rule 73). */
  portapapeles: {
    guardar: (texto) => ipcRenderer.send("clipboard:write", texto),
    leer: () => ipcRenderer.invoke("clipboard:read"),
    /** Something was copied or cut in some window: `callback(text)`. */
    alCambiar: (callback) => ipcRenderer.on("clipboard:changed", (_event, texto) => callback(texto)),
  },
  /** The Error list's Show Warnings: one setting for the session, shared by every OVI. */
  listaDeErrores: {
    mostrarAvisos: () => ipcRenderer.invoke("error-list:show-warnings"),
    fijarMostrarAvisos: (on) => ipcRenderer.send("error-list:set-show-warnings", on),
    /** Some window changed it: `callback(on)`. */
    alCambiar: (callback) => ipcRenderer.on("error-list:show-warnings-changed", (_event, on) => callback(on)),
  },
  /** The Getting Started window (DT-052). */
  inicio: {
    /** What it remembers and Solder's version: `{ recentFiles, carouselPage, version }`. */
    iniciar: () => ipcRenderer.invoke("start:init"),
    /** Opens a file of the recent list. */
    abrirReciente: (ruta) => ipcRenderer.invoke("start:open-recent", ruta),
    /** View ▸ Getting Started Window...: shows it, from any OVI. */
    mostrar: () => ipcRenderer.send("start:show"),
    /** The recent files or the carousel page changed: `callback(state)`. */
    alCambiar: (callback) => ipcRenderer.on("start:state", (_event, state) => callback(state)),
  },
  /** This OVI's window style changed on disk, or the OVI was saved next to another one: `callback(text)`. */
  alCambiarEstiloVentana: (callback) => ipcRenderer.on("ovi:window-style", (_event, text) => callback(text)),
  /**
   * Solder's VISA for a Run (DT-065 §3). A port cannot cross the context bridge, so it reaches the page as a
   * window message `{ solderIoPort: true }` with the port in its `ports`.
   */
  io: {
    /** Asks for a port to the instrument I/O process. */
    conectar: () => ipcRenderer.send("io:connect"),
    /** The I/O process ended: `callback()`. A Run waiting for an instrument must fail. */
    alTerminar: (callback) => ipcRenderer.on("io:exited", () => callback()),
  },
  /**
   * The Run of this window's OVI in the run service (DT-134 stage c): `attach()` asks for a viewer's port to it, which
   * reaches the page as a window message `{ solderRunPort: true }`, since a port cannot cross the context bridge.
   */
  run: {
    attach: () => ipcRenderer.send("run:attach"),
  },
  /** Projects (DT-099): the Project Explorer window, and File ▸ Create Project... and Open Project... of any window. */
  project: {
    /** The project this window shows: `{ name, text }`; `text` is the `.sdproj`'s text, or null for a blank project. */
    start: () => ipcRenderer.invoke("project:init"),
    /** File ▸ Close Project, Ctrl+W: closes this window, asking first if the project has unsaved changes. */
    close: () => ipcRenderer.send("project:close"),
    /** The project could not be read: the main process says why and closes the window. */
    error: (message) => ipcRenderer.send("project:error", message),
    /** File ▸ Save Project: asks where for a project never saved ("Name the Project"); true when it was saved. */
    save: () => ipcRenderer.invoke("project:save"),
    /** The project has become this text: the main process decides whether it has unsaved changes. */
    changed: (text) => ipcRenderer.send("project:changed", text),
    /** File ▸ Create Project...: the Create Project dialog, over this window. */
    create: () => ipcRenderer.send("project:create"),
    /** File ▸ Open Project...: "Select the Project to Open", then its Project Explorer. */
    open: () => ipcRenderer.send("project:open"),
    /** The rows of the Window menu's list, `{ key, kind, number, label, startsGroup }` (s3 Q6). */
    windowList: () => ipcRenderer.invoke("project:window-list"),
    /** A row of that list: its window comes to the front. */
    activateWindow: (key) => ipcRenderer.send("project:activate-window", key),
    /** The project was saved under a new name: `callback(name)`. */
    onRenamed: (callback) => ipcRenderer.on("project:renamed", (_event, name) => callback(name)),
    /** The project's stored paths were rebased to the folder it was first saved in: `callback(text)` with the project's new text. */
    onRebased: (callback) => ipcRenderer.on("project:rebased", (_event, text) => callback(text)),
    /** A double click on an OVI of the tree, or its Open: `{ storedPath }` opens its file in this project, `{ unsavedOvi }` brings a new OVI's windows forward. */
    openItem: (request) => ipcRenderer.send("project:open-item", request),
    /** Rename... on an OVI item: "Save the OVI (…) As" renames its file; the path to store now, or null if cancelled or refused. */
    renameOvi: (storedPath) => ipcRenderer.invoke("project:rename-ovi", storedPath),
    /** New ▸ OVI and File ▸ New OVI: a new OVI opened in this project, `{ entryId, name }` ("Untitled N"). */
    newOvi: () => ipcRenderer.invoke("project:new-ovi"),
    /** New ▸ Type Definition (DT-107): an empty control editor in this project; `{ entryId, name }` of its item. */
    newTypeDefinition: () => ipcRenderer.invoke("project:new-type-definition"),
    /** A new control made outside the explorer joined this project (File ▸ New... Add to project, Customize Control...). */
    onNewControl: (callback) => ipcRenderer.on("project:new-control", (_event, created) => callback(created)),
    /** A new OVI of this project was saved: `callback({ entryId, storedPath })`. */
    onNewOviSaved: (callback) => ipcRenderer.on("project:new-ovi-saved", (_event, saved) => callback(saved)),
    /** A new OVI of this project left memory unsaved: `callback(entryId)`. */
    onNewOviClosed: (callback) => ipcRenderer.on("project:new-ovi-closed", (_event, entryId) => callback(entryId)),
    /** Add ▸ File...: the dialog "Select a File to Insert"; the paths to store, or null if cancelled. */
    chooseFiles: () => ipcRenderer.invoke("project:choose-files"),
    /** Add ▸ Folder (Snapshot)...: `{ folderName, storedPaths }` of the folder's top-level files, or null. */
    chooseSnapshotFolder: () => ipcRenderer.invoke("project:choose-snapshot-folder"),
    /** Add ▸ Folder (Auto-populating)...: the path to store, or null. */
    chooseAutoPopulatingFolder: () => ipcRenderer.invoke("project:choose-auto-populating-folder"),
    /** "Unable to Add Items": the stored paths of the files that were refused. */
    unableToAdd: (storedPaths) => ipcRenderer.send("project:unable-to-add", storedPaths),
    /** Convert to Auto-populating Folder...: the folder chosen in "Select Folder to Connect", as the project stores it, or null. */
    chooseFolderToConnect: () => ipcRenderer.invoke("project:choose-folder-to-connect"),
    /** What the project shows from the disk, read now: `{ dependencies: { library, others, missing }, folders }` (project-disk-requests.mjs). */
    readDisk: () => ipcRenderer.invoke("project:read-disk"),
    /** Before a new build specification: a project never saved is saved first; whether it is saved now. */
    saveForSpecification: () => ipcRenderer.invoke("project:save-for-specification"),
    /** The Properties of the build specification `name`, or of a new one for null, with the OVIs of `rows` to choose from: `{ name, application, build }`, or null if cancelled (DT-145 step 9). */
    editSpecification: (name, rows) => ipcRenderer.invoke("project:edit-specification", name, rows),
    /** Builds the application of the specification `name`: the version it is left with, or null if it was not built. */
    build: (name) => ipcRenderer.invoke("project:build", name),
    /** Runs what the specification `name` built, or opens its folder. */
    runApplication: (name) => ipcRenderer.send("project:run-application", name),
    exploreApplication: (name) => ipcRenderer.send("project:explore-application", name),
    /** Files changed (an OVI was saved, a watched folder changed): `callback()`, which reads the disk again. */
    onDiskChanged: (callback) => ipcRenderer.on("project:disk-changed", () => callback()),
  },
  /** The page of a Run's error dialog (DT-137): its question, the size it drew at, and the button pressed. */
  runErrorDialog: {
    question: () => ipcRenderer.invoke("error-dialog:question"),
    shown: (size) => ipcRenderer.send("error-dialog:shown", size),
    answer: (value) => ipcRenderer.send("error-dialog:answer", value),
  },
  /** The Properties dialog of a build specification (DT-145 step 9), for its own page. */
  buildSpecification: {
    /** What the dialog shows: `{ name, application, otherNames, rows }` (specification-state.ts). */
    request: () => ipcRenderer.invoke("build-specification:request"),
    chooseFolder: (folder) => ipcRenderer.invoke("build-specification:choose-folder", folder),
    /** Closes it: `{ name, application, build }`, or null for Cancel. */
    close: (answer) => ipcRenderer.send("build-specification:close", answer),
  },
  /** A build's window (DT-145 step 9), for its own page: what the build is doing, and the window's buttons. */
  buildStatus: {
    current: () => ipcRenderer.invoke("build-status:current"),
    onChanged: (callback) => ipcRenderer.on("build-status:changed", (_event, status) => callback(status)),
    press: (action) => ipcRenderer.send("build-status:press", action),
  },
  /** The Context Help window (DT-162): what every page asks of it, and what its own page does. */
  contextHelp: {
    /** `{ isOpen, isLocked, isFull }`. */
    state: () => ipcRenderer.invoke("context-help:state"),
    onStateChanged: (callback) => ipcRenderer.on("context-help:state-changed", (_event, state) => callback(state)),
    /** Shows the help of what the pointer is over in this page (help-content.ts). */
    show: (content) => ipcRenderer.send("context-help:show", content),
    /** Another page has had its help shown after this one. */
    onShown: (callback) => ipcRenderer.on("context-help:shown", () => callback()),
    toggle: () => ipcRenderer.send("context-help:toggle"),
    toggleLock: () => ipcRenderer.send("context-help:toggle-lock"),
    toggleFull: () => ipcRenderer.send("context-help:toggle-full"),
    content: () => ipcRenderer.invoke("context-help:content"),
    onContentChanged: (callback) => ipcRenderer.on("context-help:content-changed", (_event, content) => callback(content)),
    fit: (size) => ipcRenderer.send("context-help:fit", size),
  },
  /** The Explain Error window (DT-163): `open` with an error `{ status, code, source }`, or with null from the Help menu; the rest, for its own page. */
  explainError: {
    open: (error) => ipcRenderer.send("explain-error:open", error),
    current: () => ipcRenderer.invoke("explain-error:current"),
    onChanged: (callback) => ipcRenderer.on("explain-error:changed", (_event, error) => callback(error)),
    close: () => ipcRenderer.send("explain-error:close"),
  },
  /** Tools ▸ Options...: the Options dialog, over this window; `close` is what its OK and Cancel do at the end. */
  options: {
    open: () => ipcRenderer.send("options:open"),
    close: () => ipcRenderer.send("options:close"),
  },
  /** The panel style of the editor (DT-058), chosen in Tools ▸ Options ▸ Front Panel. */
  panelStyle: {
    /** `{ current, choices: [{ name, label }] }`. */
    get: () => ipcRenderer.invoke("panel-style:get"),
    /** Applies a style to every window at once and keeps it in the preferences; whether `name` is a style. */
    choose: (name) => ipcRenderer.invoke("panel-style:choose", name),
    /** The style was changed, from any window: `callback(name)`. */
    onChanged: (callback) => ipcRenderer.on("panel-style:changed", (_event, name) => callback(name)),
  },
  /** Solder's docked view (DT-101): the switch on the Project Explorer and the docked window's bar of tabs. */
  layout: {
    /** "floating" or "docked". */
    get: () => ipcRenderer.invoke("layout:get"),
    set: (layout) => ipcRenderer.send("layout:set", layout),
    /** The layout was switched, from any window: `callback(layout)`. */
    onChanged: (callback) => ipcRenderer.on("layout:changed", (_event, layout) => callback(layout)),
    /** Whether this page is in the docked window now: a window that stays floating (the control editor) never is. */
    isPageDocked: () => ipcRenderer.invoke("layout:page-docked"),
    /** The bar of tabs: its state `{ tabs: [{ id, label, active }], shown, split }`, and what it asks for. */
    onState: (callback) => ipcRenderer.on("dock:state", (_event, state) => callback(state)),
    requestState: () => ipcRenderer.send("dock:request-state"),
    activateTab: (id) => ipcRenderer.send("dock:activate", id),
    closeTab: (id) => ipcRenderer.send("dock:close-tab", id),
    toggleShown: () => ipcRenderer.send("dock:toggle-shown"),
    toggleSplit: () => ipcRenderer.send("dock:toggle-split"),
    /** A docked page: its menus and toolbar `{ menus, toolbar }` for the docked window's own (DT-101 §7). */
    sendModel: (model) => ipcRenderer.send("dock:page-model", model),
    /** A docked page: a row or button chosen in the docked window's menus or toolbar, `{ id, from, at? }`. */
    onRun: (callback) => ipcRenderer.on("dock:run", (_event, command) => callback(command)),
    /** The toolbar row: the active page's toolbar to show, and a click on it. */
    onToolbar: (callback) => ipcRenderer.on("dock:toolbar", (_event, toolbar) => callback(toolbar)),
    requestToolbar: () => ipcRenderer.send("dock:request-toolbar"),
    /** `at`: where in the button the click fell, as fractions of its size (the connector pane's cells). */
    toolbarClick: (id, from, at) => ipcRenderer.send("dock:toolbar-click", id, from, at),
    /** A splitter's page (DT-101 §5): a drag of `divider` began at `screenX`, moved to another, ended; or a double click reset it. */
    splitter: {
      begin: (divider, screenX) => ipcRenderer.send("dock:splitter-begin", divider, screenX),
      drag: (screenX) => ipcRenderer.send("dock:splitter-drag", screenX),
      end: () => ipcRenderer.send("dock:splitter-end"),
      reset: (divider) => ipcRenderer.send("dock:splitter-reset", divider),
    },
  },
  /** The Create Project dialog's own page. */
  createProject: {
    /** What it needs to know: `{ oviOpen }`, whether OVIs are open outside a project (the Open Items question). */
    start: () => ipcRenderer.invoke("create-project:init"),
    /** Finish with what was chosen ("blank-project" or "blank-ovi"). */
    finish: (creation) => ipcRenderer.send("create-project:finish", creation),
    cancel: () => ipcRenderer.send("create-project:cancel"),
  },
  /** Some OVI was saved, at this absolute path: `callback({ id, key })`. The callers of a saved subOVI must see its new connector. */
  alGuardar: (callback) => ipcRenderer.on("ovi:saved", (_event, saved) => callback(saved)),
  /** The OVI joined or left a project, or its project was renamed: `callback(instance)`, "P.sdproj/My Computer" or null. */
  onInProject: (callback) => ipcRenderer.on("ovi:in-project", (_event, inProject) => callback(inProject)),
  /** A row of the File, Project or Window menu that acts on the OVI's project: "show", "save" or "close". */
  projectCommand: (command) => ipcRenderer.send("ovi:project-command", command),
  /** The keys this OVI's hierarchy calls (`keys`): a subOVI closed with Defer Decision stays in memory while a caller is open. */
  reportCallees: (keys) => ipcRenderer.send("ovi:callees", keys),
  /** This page's Run started, calling the OVIs at `keys`, or stopped (`null`): the OVIs it calls are reserved meanwhile. */
  runState: (keys) => ipcRenderer.send("ovi:run-state", keys),
  /** The keys of the OVIs reserved by a running caller, now and whenever they change (`callback(keys)`). */
  reservedKeys: () => ipcRenderer.invoke("ovi:reserved-keys"),
  onReserved: (callback) => ipcRenderer.on("ovi:reserved", (_event, keys) => callback(keys)),
  // Another open OVI changed in memory or was closed (issue #20): `{ id, key }`.
  onOVIEdited: (callback) => ipcRenderer.on("ovi:edited", (_event, edited) => callback(edited)),
});

ipcRenderer.on("io:port", (event) => window.postMessage({ solderIoPort: true }, "*", event.ports));
ipcRenderer.on("run:port", (event) => window.postMessage({ solderRunPort: true }, "*", event.ports));
