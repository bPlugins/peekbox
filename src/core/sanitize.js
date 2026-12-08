/**
 * A small allowlist HTML cleaner for HTML that comes from page markup
 * (data-caption, data-src with data-type="html"). In WordPress, authors who
 * may not post scripts can still write data-* attributes, so their HTML is
 * cleaned before it is shown. HTML passed in from JavaScript is trusted
 * unless the `sanitize` option says otherwise.
 *
 * Keeps text formatting, links, images and tables; drops scripts, event
 * handlers, inline styles, ids, forms, frames and unsafe URLs.
 */
import { parseUrl } from './url.js';

/** Removed together with everything inside them. */
const DROP = new Set([
	'script', 'style', 'template', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'form',
	'input', 'button', 'textarea', 'select', 'option', 'svg', 'math', 'base', 'link', 'meta', 'noscript',
	'title', 'head', 'portal', 'audio', 'video',
]);

/** Kept with the listed attributes (plus SHARED). Any other tag is unwrapped: its text stays. */
const KEEP = {
	a: ['href', 'target', 'rel'], abbr: [], b: [], bdi: [], bdo: [], blockquote: ['cite'], br: [], caption: [],
	cite: [], code: [], dd: [], del: [], div: [], dl: [], dt: [], em: [], figcaption: [], figure: [], h1: [],
	h2: [], h3: [], h4: [], h5: [], h6: [], hr: [], i: [], img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
	ins: [], kbd: [], li: [], mark: [], ol: ['start', 'reversed'], p: [], pre: [], q: ['cite'], s: [], small: [],
	span: [], strong: [], sub: [], sup: [], table: [], tbody: [], td: ['colspan', 'rowspan'], tfoot: [],
	th: ['colspan', 'rowspan', 'scope'], thead: [], time: ['datetime'], tr: [], u: [], ul: [], wbr: [],
};
const SHARED = new Set(['class', 'title', 'lang', 'dir', 'aria-label', 'aria-hidden', 'aria-describedby']);
const URL_ATTRS = new Set(['href', 'src', 'cite']);

function urlAllowed(value, tag, name) {
	const parsed = parseUrl(value);
	if (!parsed) return false;
	const { protocol } = parsed.url;
	if (protocol === 'http:' || protocol === 'https:') return true;
	if (name === 'href' && (protocol === 'mailto:' || protocol === 'tel:')) return true;
	return tag === 'img' && name === 'src' && /^data:image\/(?:png|jpe?g|gif|webp|avif)[;,]/i.test(parsed.value);
}

function clean(parent) {
	for (const node of [...parent.childNodes]) {
		if (node.nodeType === 3) continue;
		if (node.nodeType !== 1) {
			node.remove();
			continue;
		}
		const tag = node.localName;
		if (DROP.has(tag)) {
			node.remove();
			continue;
		}
		clean(node);
		// Own keys only: a tag called "constructor" must not find Object's.
		const allowed = Object.prototype.hasOwnProperty.call(KEEP, tag) ? KEEP[tag] : null;
		if (!allowed) {
			node.replaceWith(...node.childNodes);
			continue;
		}
		for (const { name, value } of [...node.attributes]) {
			const ok = (SHARED.has(name) || allowed.includes(name)) && (!URL_ATTRS.has(name) || urlAllowed(value, tag, name));
			if (!ok) node.removeAttribute(name);
		}
		if (tag === 'a' && node.hasAttribute('target')) {
			const rel = new Set((node.getAttribute('rel') || '').split(/\s+/).filter(Boolean));
			rel.add('noopener');
			rel.add('noreferrer');
			node.setAttribute('rel', [...rel].join(' '));
		}
	}
}

/** Return a cleaned copy of the HTML string. */
export function sanitizeHtml(html) {
	if (html === null || html === undefined || html === '' || typeof document === 'undefined') return '';
	const holder = document.createElement('template');
	holder.innerHTML = String(html);
	clean(holder.content);
	return holder.innerHTML;
}

/**
 * Apply the `sanitize` option: 'markup' (default) cleans HTML that came from
 * page markup, true cleans all HTML, false trusts everything, and a function
 * (html, { item, field }) does its own cleaning.
 */
export function cleanHtml(option, html, { item = null, field = '', fromMarkup = false } = {}) {
	if (typeof html !== 'string' || html === '') return html;
	if (typeof option === 'function') return String(option(html, { item, field }) ?? '');
	if (option === false) return html;
	if (option === true || fromMarkup) return sanitizeHtml(html);
	return html;
}
