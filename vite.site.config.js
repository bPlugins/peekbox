import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Demo site (GitHub Pages). Pages import the library straight from src/.
const page = (name) => resolve(import.meta.dirname, 'site', name);

export default defineConfig({
	root: 'site',
	base: './',
	build: {
		outDir: resolve(import.meta.dirname, 'site-dist'),
		emptyOutDir: true,
		rollupOptions: {
			input: {
				index: page('index.html'),
				lightbox: page('lightbox.html'),
				slider: page('slider.html'),
				docs: page('docs.html'),
				react: page('react.html'),
				vue: page('vue.html'),
			},
		},
	},
});
