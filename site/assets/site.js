import Peekbox, { Slider } from '../../src/index.js';
import './site.css';

// Handy for trying things in the console.
Object.assign(window, { Peekbox, Slider });

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Remove common leading indentation and blank edge lines. */
function dedent(text) {
	const lines = text.replace(/\t/g, '  ').split('\n');
	while (lines.length && !lines[0].trim()) lines.shift();
	while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
	const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
	return lines.map((l) => l.slice(indent)).join('\n');
}

function highlight(code, lang) {
	const wrap = (cls, text) => `<span class="tok-${cls}">${escapeHtml(text)}</span>`;
	let out = '';
	let last = 0;
	const re =
		lang === 'html'
			? /(<!--[\s\S]*?-->)|(<\/?[a-zA-Z][\w-]*)|(\s)([\w:@.-]+)(=)("[^"]*"|'[^']*')|(\/?>)/g
			: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|\b(const|let|var|function|return|new|import|from|export|default|if|else|for|of|await|async|true|false|null|undefined|this)\b|\b(\d+(?:\.\d+)?)\b/g;
	for (const m of code.matchAll(re)) {
		out += escapeHtml(code.slice(last, m.index));
		if (lang === 'html') {
			if (m[1]) out += wrap('c', m[1]);
			else if (m[2]) out += wrap('t', m[2]);
			else if (m[4]) out += escapeHtml(m[3]) + wrap('a', m[4]) + wrap('p', m[5]) + wrap('s', m[6]);
			else if (m[7]) out += wrap('t', m[7]);
		} else if (m[1]) out += wrap('c', m[1]);
		else if (m[2]) out += wrap('s', m[2]);
		else if (m[3]) out += wrap('k', m[3]);
		else if (m[4]) out += wrap('n', m[4]);
		last = m.index + m[0].length;
	}
	return out + escapeHtml(code.slice(last));
}

async function copyText(text, button) {
	try {
		await navigator.clipboard.writeText(text);
		const label = button.textContent;
		button.textContent = 'Copied';
		setTimeout(() => (button.textContent = label), 1400);
	} catch {
		button.textContent = 'Press ⌘C';
	}
}

/* ------------------------------------------------------------------ */
/* Demos: show the exact code that runs                                */
/* ------------------------------------------------------------------ */

let tabId = 0;

function buildCodePanel(demo, sources) {
	const panel = document.createElement('div');
	panel.className = 'code';
	const bar = document.createElement('div');
	bar.className = 'code__bar';
	bar.setAttribute('role', 'tablist');
	panel.append(bar);

	const pres = [];
	sources.forEach(({ label, lang, code }, index) => {
		const id = `code-${++tabId}`;
		const tab = document.createElement('button');
		tab.type = 'button';
		tab.className = 'code__tab';
		tab.textContent = label;
		tab.setAttribute('role', 'tab');
		tab.setAttribute('aria-controls', id);
		tab.setAttribute('aria-selected', String(index === 0));
		bar.append(tab);

		const pre = document.createElement('pre');
		pre.id = id;
		pre.setAttribute('role', 'tabpanel');
		pre.tabIndex = 0;
		pre.hidden = index !== 0;
		pre.innerHTML = `<code>${highlight(code, lang)}</code>`;
		pre.dataset.raw = code;
		panel.append(pre);
		pres.push(pre);

		tab.addEventListener('click', () => {
			bar.querySelectorAll('.code__tab').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
			pres.forEach((p) => (p.hidden = p !== pre));
		});
	});

	const copy = document.createElement('button');
	copy.type = 'button';
	copy.className = 'copy-btn';
	copy.textContent = 'Copy';
	copy.addEventListener('click', () => copyText(pres.find((p) => !p.hidden).dataset.raw, copy));
	bar.append(copy);
	return panel;
}

/** Strip runtime noise from captured markup so the snippet reads like source. */
function cleanHtml(html) {
	return dedent(html.replace(/\s+data-peekbox-ignore/g, ''));
}

function runDemos() {
	for (const demo of document.querySelectorAll('[data-demo]')) {
		const stage = demo.querySelector('.stage');
		const script = demo.querySelector('script[type="text/plain"]');
		const css = demo.querySelector('style[data-show]');
		const sources = [];
		if (stage && !demo.hasAttribute('data-no-html')) sources.push({ label: 'HTML', lang: 'html', code: cleanHtml(stage.innerHTML) });
		if (script) sources.push({ label: 'JavaScript', lang: 'js', code: dedent(script.textContent) });
		if (css) sources.push({ label: 'CSS', lang: 'js', code: dedent(css.textContent) });

		if (script) {
			try {
				new Function('Peekbox', 'Slider', script.textContent)(Peekbox, Slider);
			} catch (error) {
				console.error(`Demo "${demo.id}" failed`, error);
			}
		}
		if (sources.length && !demo.hasAttribute('data-no-code')) stage.after(buildCodePanel(demo, sources));
	}
}

/* ------------------------------------------------------------------ */
/* Page chrome                                                         */
/* ------------------------------------------------------------------ */

function initNav() {
	const toggle = document.querySelector('.nav-toggle');
	const nav = document.querySelector('.site-nav');
	toggle?.addEventListener('click', () => {
		const open = nav.classList.toggle('is-open');
		toggle.setAttribute('aria-expanded', String(open));
	});
}

function initCopyButtons() {
	document.querySelectorAll('[data-copy]').forEach((button) => {
		button.addEventListener('click', () => copyText(button.dataset.copy, button));
	});
}

function initToc() {
	const links = [...document.querySelectorAll('.toc a[href^="#"]')];
	if (!links.length || !('IntersectionObserver' in window)) return;
	const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
	const observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				links.forEach((a) => a.classList.remove('is-active'));
				byId.get(entry.target.id)?.classList.add('is-active');
			}
		},
		{ rootMargin: '-90px 0px -65% 0px' }
	);
	byId.forEach((_, id) => {
		const el = document.getElementById(id);
		if (el) observer.observe(el);
	});
}

initNav();
initCopyButtons();
runDemos();
initToc();
