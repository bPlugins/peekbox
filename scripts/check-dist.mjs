// Release checks for bundling Peekbox in WordPress plugins (run after `npm run build`):
// license line in every file, readable + minified builds, matching version,
// and no remote code, fonts or unexpected external hosts.
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const pkg = JSON.parse(read('package.json'));
const errors = [];
const fail = (message) => errors.push(message);

const files = [
	'dist/peekbox.js',
	'dist/peekbox.umd.js',
	'dist/peekbox.umd.cjs',
	'dist/peekbox.min.js',
	'dist/peekbox.css',
	'dist/peekbox.min.css',
];

// Hosts the code may mention: the documented embed services, the SVG namespace,
// the URL parser's dummy base and the source link in the license line.
const ALLOWED_HOSTS = new Set([
	'www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'www.google.com', 'maps.google.com',
	'x.invalid', 'github.com',
]);

if (!existsSync(new URL('LICENSE', root))) fail('LICENSE file is missing');

for (const file of files) {
	if (!existsSync(new URL(file, root))) {
		fail(`${file} is missing`);
		continue;
	}
	const code = read(file);
	const head = code.slice(0, 300);
	if (!/MIT License/.test(head) || !/github\.com\/bPlugins\/peekbox/.test(head)) fail(`${file}: license line missing at the top`);
	if (file.endsWith('.js') && !head.includes(`Peekbox v${pkg.version}`)) fail(`${file}: version in the license line is not ${pkg.version}`);
	if (/fonts\.googleapis|fonts\.gstatic|@import\s+url\(\s*['"]?https?:/i.test(code)) fail(`${file}: loads remote fonts or stylesheets`);
	if (/\bcdn\.jsdelivr\.net|\bunpkg\.com|\bcdnjs\.cloudflare\.com/i.test(code)) fail(`${file}: references a CDN`);
	if (/\beval\s*\(|new Function\s*\(/.test(code)) fail(`${file}: uses eval / new Function`);
	for (const [, host] of code.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
		if (!ALLOWED_HOSTS.has(host.toLowerCase())) fail(`${file}: unexpected external host ${host}`);
	}
}

// Human-readable builds (WordPress.org guideline 4) next to the minified copy.
for (const file of ['dist/peekbox.js', 'dist/peekbox.umd.js', 'dist/peekbox.css']) {
	if (existsSync(new URL(file, root)) && read(file).split('\n').length < 500) fail(`${file} looks minified; it must stay readable`);
}

if (errors.length) {
	console.error(`Release check failed:\n- ${errors.join('\n- ')}`);
	process.exit(1);
}
console.log(`Release check passed: ${files.length} files, v${pkg.version}.`);
