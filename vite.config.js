import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Kept in every file (also the minified one): name, version, license, source.
const banner = `/*! Peekbox v${pkg.version} | MIT License | (c) bPlugins | Source: https://github.com/bPlugins/peekbox */`;

// Browser (UMD) builds: remember a Peekbox that another plugin loaded first,
// so the newer of the two stays on window.Peekbox (see the footer).
const umdIntro =
	"(function (w) { if (w) w.__peekboxPrevious = w.Peekbox; })(typeof window !== 'undefined' ? window : null);";

// Make window.Peekbox the class itself (with Carousel, Panzoom… on it), keep
// an already-loaded newer copy, and offer Peekbox.noConflict().
const umdOutro = `(function (w) {
	if (!w || !w.Peekbox) return;
	var mine = w.Peekbox.default || w.Peekbox;
	var previous = w.__peekboxPrevious;
	try { delete w.__peekboxPrevious; } catch (e) { w.__peekboxPrevious = undefined; }
	var newer = function (a, b) {
		a = String(a || '0').split('.'); b = String(b || '0').split('.');
		for (var i = 0; i < 3; i++) { var d = (parseInt(a[i], 10) || 0) - (parseInt(b[i], 10) || 0); if (d) return d > 0; }
		return false;
	};
	mine.noConflict = function () { if (w.Peekbox === mine) w.Peekbox = previous; return mine; };
	// Only a real Peekbox counts (a function with bind), not an element named "Peekbox".
	var real = typeof previous === 'function' && typeof previous.bind === 'function' && typeof previous.version === 'string';
	w.Peekbox = real && !newer(mine.version, previous.version) ? previous : mine;
})(typeof window !== 'undefined' ? window : null);`;

/**
 * `vite build`             → dist/peekbox.js (ES) + dist/peekbox.umd.js + dist/peekbox.css, readable
 * `vite build --mode min`  → dist/peekbox.min.js + dist/peekbox.min.css (+ source map)
 * `vite build --mode development` → readable builds with source maps, rebuilt on change with --watch
 */
export default defineConfig(({ mode }) => {
	const min = mode === 'min';
	return {
		define: { __PEEKBOX_VERSION__: JSON.stringify(pkg.version) },
		build: {
			lib: {
				entry: 'src/index.js',
				name: 'Peekbox',
				formats: min ? ['umd'] : ['es', 'umd'],
				fileName: (format) => (min ? 'peekbox.min.js' : format === 'es' ? 'peekbox.js' : 'peekbox.umd.js'),
				cssFileName: min ? 'peekbox.min' : 'peekbox',
			},
			rollupOptions: {
				output: {
					exports: 'named',
					// The ES module only gets the license line; the UMD files also get
					// the intro / outro that run before and after the UMD wrapper.
					banner: (chunk) => (chunk.fileName === 'peekbox.js' ? banner : `${banner}\n${umdIntro}`),
					// Added after minification, so the license line survives in peekbox.min.js.
					...(min ? { postBanner: banner } : {}),
					footer: (chunk) => (chunk.fileName === 'peekbox.js' ? '' : umdOutro),
				},
			},
			outDir: 'dist',
			emptyOutDir: !min,
			// Readable release files (WordPress.org asks for human-readable code), plus a minified copy.
			minify: min,
			sourcemap: min || mode === 'development',
		},
	};
});
