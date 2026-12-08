// Copy the browser build to peekbox.umd.cjs for `require('peekbox')`: the
// package is "type": "module", so Node needs the .cjs extension there, while
// browsers and wp_enqueue_script get the .js file (served as JavaScript).
import { copyFileSync } from 'node:fs';

copyFileSync(new URL('../dist/peekbox.umd.js', import.meta.url), new URL('../dist/peekbox.umd.cjs', import.meta.url));
