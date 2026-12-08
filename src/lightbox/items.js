/**
 * Turning triggers (links, buttons) and plain objects into gallery items.
 *
 * An item is { type, src, caption, thumb, alt, … }. `type` is one of
 * image, video, embed (YouTube / Vimeo), iframe, pdf, html, element.
 */
import { cleanHtml } from '../core/sanitize.js';
import { videoService, isSafeUrl } from '../core/url.js';
import { isPlainObject } from '../core/dom.js';

const IMAGE = /\.(avif|bmp|gif|ico|jpe?g|png|svg|webp)(?:[?#]|$)/i;
const VIDEO = /\.(mp4|m4v|mov|ogv|webm)(?:[?#]|$)/i;
const PDF = /\.pdf(?:[?#]|$)/i;
const ELEMENT_ID = /^#[A-Za-z_][\w:.-]*$/;
const TYPES = new Set(['image', 'video', 'embed', 'iframe', 'pdf', 'html', 'element']);

/** data-* attributes a trigger may use, mapped to item fields. */
const ATTRS = {
	src: 'src',
	type: 'type',
	caption: 'caption',
	thumb: 'thumb',
	alt: 'alt',
	download: 'download',
	downloadName: 'download-name',
	width: 'width',
	height: 'height',
	poster: 'poster',
	srcset: 'srcset',
	sizes: 'sizes',
};

/** Read an item from a trigger element. */
export function itemFromElement(el) {
	const item = { trigger: el, fromMarkup: true };
	for (const [field, attr] of Object.entries(ATTRS)) {
		const value = el.getAttribute(`data-${attr}`);
		if (value !== null && value !== '') item[field] = value;
	}
	if (!item.src) {
		const href = el.getAttribute('href');
		if (href && href !== '#') item.src = href;
	}
	const img = el.querySelector?.('img');
	if (!item.thumb && img) item.thumb = img.currentSrc || img.getAttribute('src') || undefined;
	if (!item.alt && img?.alt) item.alt = img.alt;
	return item;
}

/** Work out the type of an item. */
export function detectType(item, fallback = 'image') {
	const requested = typeof item.type === 'string' ? item.type.toLowerCase() : '';
	const src = typeof item.src === 'string' ? item.src.trim() : '';

	if (typeof item.html === 'string' && !src) return 'html';
	if (src && ELEMENT_ID.test(src) && (!requested || requested === 'html' || requested === 'element')) return 'element';
	if (requested === 'html') return 'html';
	if ((!requested || requested === 'video' || requested === 'embed') && videoService(src)) return 'embed';
	if (TYPES.has(requested) && requested !== 'element' && requested !== 'embed') return requested;
	if (!src) return 'none';
	if (IMAGE.test(src)) return 'image';
	if (VIDEO.test(src)) return 'video';
	if (PDF.test(src)) return 'pdf';
	return TYPES.has(fallback) ? fallback : 'image';
}

/**
 * Normalise a list of elements and/or objects into items.
 * HTML (captions, html items) from markup is cleaned according to `sanitize`.
 */
export function normalizeItems(list, { sanitize = 'markup', defaultType = 'image' } = {}) {
	const items = [];
	for (const entry of list) {
		let item;
		if (entry && entry.nodeType === 1) item = itemFromElement(entry);
		else if (isPlainObject(entry)) item = { ...entry, fromMarkup: !!entry.fromMarkup };
		else if (typeof entry === 'string') item = { src: entry };
		else continue;

		item.type = detectType(item, defaultType);
		if (item.type === 'html' && typeof item.html !== 'string') {
			item.html = typeof item.src === 'string' ? item.src : '';
			delete item.src;
		}
		if (typeof item.html === 'string') {
			item.html = cleanHtml(sanitize, item.html, { item, field: 'html', fromMarkup: item.fromMarkup });
		}
		if (typeof item.caption === 'string') {
			item.caption = cleanHtml(sanitize, item.caption, { item, field: 'caption', fromMarkup: item.fromMarkup });
		}
		if (item.thumb && !isSafeUrl(item.thumb)) delete item.thumb;
		item.index = items.length;
		item.state = 'idle';
		items.push(item);
	}
	return items;
}
