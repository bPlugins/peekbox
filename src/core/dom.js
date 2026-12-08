/** Small DOM helpers shared by the lightbox and the slider. */

export const hasDOM = typeof window !== 'undefined' && typeof document !== 'undefined';

/** Create an element: h('button', { class: 'x', type: 'button' }, child, 'text'). */
export function h(tag, attrs = {}, ...children) {
	const el = document.createElement(tag);
	for (const [name, value] of Object.entries(attrs)) {
		if (value === false || value === null || value === undefined) continue;
		if (name === 'html') el.innerHTML = value;
		else if (name === 'text') el.textContent = value;
		else el.setAttribute(name, value === true ? '' : String(value));
	}
	for (const child of children) {
		if (child === null || child === undefined || child === false) continue;
		el.append(child);
	}
	return el;
}

/** Deep-merge plain objects; arrays and everything else are replaced. */
export function merge(target, ...sources) {
	for (const source of sources) {
		if (!isPlainObject(source)) continue;
		for (const [key, value] of Object.entries(source)) {
			if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
			if (isPlainObject(value)) {
				target[key] = merge(isPlainObject(target[key]) ? { ...target[key] } : {}, value);
			} else if (value !== undefined) {
				target[key] = value;
			}
		}
	}
	return target;
}

export function isPlainObject(value) {
	if (!value || typeof value !== 'object') return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

/** Fill {name} placeholders. */
export function format(text, values = {}) {
	return String(text ?? '').replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}

export function clamp(value, min, max) {
	return Math.min(Math.max(value, min), max);
}

export const reducedMotion = () => hasDOM && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const FOCUSABLE =
	'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"])';

/** Take everything inside `root` out of (or back into) the tab order. */
export function setInert(root, inert) {
	if (!root) return;
	if ('inert' in root) {
		root.inert = inert;
		return;
	}
	// Older browsers: adjust tabindex by hand.
	for (const el of root.querySelectorAll(FOCUSABLE)) {
		if (inert) {
			if (!el.hasAttribute('data-peekbox-tabindex')) el.setAttribute('data-peekbox-tabindex', el.getAttribute('tabindex') ?? '');
			el.setAttribute('tabindex', '-1');
		} else if (el.hasAttribute('data-peekbox-tabindex')) {
			const before = el.getAttribute('data-peekbox-tabindex');
			if (before === '') el.removeAttribute('tabindex');
			else el.setAttribute('tabindex', before);
			el.removeAttribute('data-peekbox-tabindex');
		}
	}
}

/* Page scroll lock, shared by every open lightbox. */
let locks = 0;
let saved = null;

export function lockScroll() {
	if (!hasDOM) return;
	if (locks++ > 0) return;
	const root = document.documentElement;
	const gap = window.innerWidth - root.clientWidth;
	saved = { overflow: root.style.overflow, paddingRight: document.body.style.paddingRight };
	root.style.overflow = 'hidden';
	if (gap > 0) {
		const current = parseFloat(getComputedStyle(document.body).paddingRight) || 0;
		document.body.style.paddingRight = `${current + gap}px`;
	}
	root.classList.add('peekbox-locked');
}

export function unlockScroll() {
	if (!hasDOM || locks === 0) return;
	if (--locks > 0) return;
	const root = document.documentElement;
	root.style.overflow = saved?.overflow || '';
	document.body.style.paddingRight = saved?.paddingRight || '';
	root.classList.remove('peekbox-locked');
	saved = null;
}

/** Wait for a CSS transition on `el` (or `fallback` ms, whichever comes first). */
export function afterTransition(el, fallback, done) {
	let finished = false;
	const finish = () => {
		if (finished) return;
		finished = true;
		el.removeEventListener('transitionend', onEnd);
		clearTimeout(timer);
		done();
	};
	const onEnd = (event) => {
		if (event.target === el) finish();
	};
	el.addEventListener('transitionend', onEnd);
	const timer = setTimeout(finish, fallback);
}

/** Text direction for an element: its own dir, the closest ancestor's, or the page's. */
export function directionOf(el) {
	const node = el?.closest?.('[dir]') || el?.ownerDocument?.documentElement || (hasDOM ? document.documentElement : null);
	const dir = node?.getAttribute?.('dir');
	if (dir === 'rtl' || dir === 'ltr') return dir;
	if (el && hasDOM && el.ownerDocument?.defaultView) {
		try {
			return el.ownerDocument.defaultView.getComputedStyle(el).direction === 'rtl' ? 'rtl' : 'ltr';
		} catch {
			/* detached */
		}
	}
	return 'ltr';
}
