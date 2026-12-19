// A window's Web Worker started from a .ts file, as a Run's pool threads in a window are (DT-135 step 4.1).

const side: number = 5;
postMessage(side * side);
