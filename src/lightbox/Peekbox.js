/**
 * Peekbox: a modal viewer for images, video, YouTube / Vimeo, iframes, PDFs
 * and HTML, built on the native <dialog> element.
 *
 *   Peekbox.bind('[data-peekbox]')            // links on the page
 *   Peekbox.open([{ src: 'a.jpg' }, …], opts) // from code
 */
import Emitter from '../core/Emitter.js';
import { icons } from '../core/icons.js';
import { DEFAULT_FRAME_HOSTS, isSafeDownloadUrl, isSafeUrl, pauseEmbeddedPlayer } from '../core/url.js';
import { cleanHtml } from '../core/sanitize.js';
import {
	afterTransition,
	clamp,
	directionOf,
	format,
	h,
	hasDOM,
	lockScroll,
	merge,
	reducedMotion,
	setInert,
	unlockScroll,
} from '../core/dom.js';
import { normalizeItems } from './items.js';
import { activateContent, buildContent, deactivateContent, restoreContent, typeIcon } from './content.js';

/* global __PEEKBOX_VERSION__ */
export const VERSION = typeof __PEEKBOX_VERSION__ !== 'undefined' ? __PEEKBOX_VERSION__ : '1.0.0';

export const DEFAULTS = {
	/** Attribute whose value groups links into one gallery (used by bind()). */
	groupAttr: 'data-peekbox',
	/** Item to show first. */
	start: 0,
	/** 'dark' | 'light' | 'auto' (follows the system setting). */
	theme: 'dark',
	/** Extra class names for the viewer. */
	className: '',
	/**
	 * Where the viewer is placed: an element, a shadow root, or a function
	 * returning one. Default: the page's <body>.
	 */
	parent: null,
	/**
	 * Give the open item its own address (#name-2), so it can be linked to and
	 * the Back button closes the viewer. With bind(), true uses the gallery
	 * name from the link's attribute; with open(), pass the name as a string.
	 */
	hash: false,
	/** 'auto' (from the link or the page), 'ltr' or 'rtl'. */
	dir: 'auto',
	/** How items change: 'slide' | 'fade' | 'none'. */
	transition: 'slide',
	/** Go from the last item to the first and back. */
	loop: true,
	/** Items on each side of the current one to load ahead. */
	preload: 1,
	/** Previous / next buttons at the sides. */
	arrows: true,
	/** Buttons in the top bar, by name, in three groups. */
	toolbar: {
		start: ['counter'],
		center: [],
		end: ['zoomIn', 'zoomOut', 'fullscreen', 'slideshow', 'thumbnails', 'close'],
	},
	/** Your own toolbar buttons: { name: { label, icon, onClick(viewer, event), className } }. */
	buttons: {},
	/** Thumbnail bar, or false. style: 'strip' | 'compact'. */
	thumbnails: { style: 'strip', open: true, minItems: 2 },
	/** Slideshow: time per item (ms) and whether it starts on open. */
	slideshow: { interval: 4000, autostart: false },
	/** Show captions: true, false, or function(item, viewer) returning HTML. */
	captions: true,
	/** Click on an image: 'zoom' | 'close' | 'next' | false | function(viewer, item, event). */
	imageClick: 'zoom',
	/** Click outside the content: 'close' | false | function(viewer, event). */
	backdropClick: 'close',
	/** Mouse wheel: 'zoom' (images) | 'navigate' | false. */
	wheel: 'zoom',
	/** Swipe sideways to move between items. */
	swipe: true,
	/** Swipe up or down to close. */
	swipeToClose: true,
	/** Arrow keys, Home / End and +/- zoom. */
	keyboard: true,
	/** Stop the page scrolling while open. */
	lockScroll: true,
	/** Put focus back on the link that opened the viewer. */
	returnFocus: true,
	/**
	 * Clean HTML before showing it: 'markup' (default) cleans captions and HTML
	 * items that come from data-* attributes, true cleans all of them, false
	 * trusts everything, or function(html, { item, field }).
	 */
	sanitize: 'markup',
	/** Iframes from page markup may load only these "host" or "host/path" entries ('*' for any). */
	frameHosts: DEFAULT_FRAME_HOSTS,
	/** Attributes for iframes. */
	iframe: { allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media', referrerpolicy: 'strict-origin-when-cross-origin' },
	/** Type for links whose type can't be told from the address. */
	defaultType: 'image',
	/** CSS display for a hidden page element shown in the viewer. */
	inlineDisplay: 'block',
	/** Start videos when they are shown. */
	autoplay: true,
	/** Text, for translation. {current}, {total} and {n} are filled in. */
	labels: {
		dialog: 'Gallery',
		hint: 'Use the arrow keys to move between items. Press Escape to close.',
		position: 'Item {current} of {total}',
		counter: '{current} / {total}',
		close: 'Close',
		prev: 'Previous',
		next: 'Next',
		zoomIn: 'Zoom in',
		zoomOut: 'Zoom out',
		zoom: 'Zoom',
		reset: 'Reset',
		actualSize: 'Actual size',
		rotateLeft: 'Rotate left',
		rotateRight: 'Rotate right',
		flipH: 'Flip horizontally',
		flipV: 'Flip vertically',
		fullscreen: 'Full screen',
		exitFullscreen: 'Exit full screen',
		download: 'Download',
		play: 'Play slideshow',
		pause: 'Pause slideshow',
		thumbnails: 'Thumbnails',
		goTo: 'Show item {n}',
		loading: 'Loading',
		video: 'Video',
		page: 'Embedded page',
		imageError: 'This image could not be loaded.',
		contentError: 'This item could not be shown.',
		elementMissing: 'The content for this item was not found on the page.',
		frameBlocked: 'This page cannot be shown here.',
		openInTab: 'Open in a new tab',
	},
	/** Event listeners: { open, change, load, close, destroy }. */
	on: {},
};

const BUILT_IN = ['counter', 'zoomIn', 'zoomOut', 'zoom', 'reset', 'actualSize', 'rotateLeft', 'rotateRight', 'flipH', 'flipV', 'fullscreen', 'download', 'slideshow', 'thumbnails', 'close'];
const ZOOM_BUTTONS = new Set(['zoomIn', 'zoomOut', 'zoom', 'reset', 'actualSize', 'rotateLeft', 'rotateRight', 'flipH', 'flipV']);
const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), video, audio';
// Mark your own content with data-peekbox-no-drag to keep its drags (e.g. a scrolling strip) from moving the gallery.
const NO_DRAG = 'input, textarea, select, button, [contenteditable]:not([contenteditable="false"]), video, audio, iframe, .peekbox-caption, [data-peekbox-no-drag]';
const HASH = /^#(.+)-(\d+)$/;

/** "#name-3" → { name, index: 2 }, or null. */
export function parseHash(hash) {
	const match = HASH.exec(hash || '');
	if (!match) return null;
	try {
		return { name: decodeURIComponent(match[1]), index: Number(match[2]) - 1 };
	} catch {
		return null;
	}
}

const hashFor = (name, index) => `#${encodeURIComponent(name)}-${index + 1}`;

const open = new Set();
let uid = 0;

/** Disabled, but still focusable, so keyboard focus never drops out of the dialog. */
function setDisabled(button, disabled) {
	if (disabled) button.setAttribute('aria-disabled', 'true');
	else button.removeAttribute('aria-disabled');
}

export default class Peekbox extends Emitter {
	static defaults = DEFAULTS;
	static version = VERSION;

	/**
	 * @param {Array<Element|object|string>} list  links, item objects or URLs
	 * @param {object} options
	 */
	constructor(list = [], options = {}) {
		super();
		this.options = merge({}, Peekbox.defaults, options);
		this.id = `peekbox-${++uid}`;
		this.state = 'idle';
		this.index = 0;
		this.items = normalizeItems(Array.isArray(list) ? list : [list], this.options);
		this.listen(this.options.on);
		if (!hasDOM || !this.items.length) {
			this.state = 'closed';
			return;
		}
		this.trigger = this.options.trigger || this.items[clamp(this.options.start | 0, 0, this.items.length - 1)]?.trigger || null;
		this.returnTo = this.trigger || (document.activeElement !== document.body ? document.activeElement : null);
		try {
			this.#build();
			this.#show();
		} catch (error) {
			this.destroy();
			throw error;
		}
	}

	/* ---------------------------------------------------------------- */
	/* Static API                                                        */
	/* ---------------------------------------------------------------- */

	/** Open a viewer. Returns the instance. */
	static open(list, options = {}) {
		return new Peekbox(list, options);
	}

	/** The viewer on top, if one is open. */
	static current() {
		// A viewer whose dialog was taken out of the page by other code is
		// cleaned up, so it can't hold the scroll lock or block new viewers.
		for (const viewer of [...open]) {
			if (!viewer.root?.isConnected) viewer.destroy();
		}
		return [...open].pop() || null;
	}

	/** Close every open viewer. */
	static closeAll() {
		for (const viewer of [...open]) {
			if (viewer.root?.isConnected) viewer.close();
			else viewer.destroy();
		}
	}

	/* ---------------------------------------------------------------- */
	/* Getters                                                           */
	/* ---------------------------------------------------------------- */

	get current() {
		return this.items[this.index] || null;
	}

	get isOpen() {
		return this.state === 'open' || this.state === 'opening';
	}

	get isRtl() {
		return this.dir === 'rtl';
	}

	/** A label from options.labels, with placeholders filled in. */
	label(key, values) {
		return format(this.options.labels[key] ?? DEFAULTS.labels[key] ?? key, values);
	}

	/* ---------------------------------------------------------------- */
	/* Building                                                          */
	/* ---------------------------------------------------------------- */

	#build() {
		const o = this.options;
		const dir = o.dir === 'rtl' || o.dir === 'ltr' ? o.dir : directionOf(this.trigger);
		this.dir = dir;
		const hintId = `${this.id}-hint`;

		this.root = h('dialog', {
			class: ['peekbox', `peekbox--${o.theme}`, `peekbox--${o.transition}`, o.className].filter(Boolean).join(' '),
			id: this.id,
			dir,
			'aria-label': this.label('dialog'),
			'aria-describedby': hintId,
			// Focus the dialog itself on open, not the first button.
			autofocus: true,
			tabindex: '-1',
		});
		this.root.classList.add('is-entering');
		// Browsers refuse full screen on a <dialog>, so everything sits in a
		// box inside it, and that box is what goes full screen.
		this.shell = h('div', { class: 'peekbox-shell' });
		this.root.append(this.shell);

		this.bar = h('div', { class: 'peekbox-bar' });
		this.stage = h('div', { class: 'peekbox-stage' });
		this.live = h('div', { class: 'peekbox-sr', 'aria-live': 'polite', 'aria-atomic': 'true' });
		this.shell.append(h('p', { class: 'peekbox-sr', id: hintId, text: this.label('hint') }), this.bar, this.stage, this.live);

		for (const item of this.items) {
			const area = h('div', { class: 'peekbox-item__area' });
			const el = h('div', {
				class: `peekbox-item peekbox-item--${item.type} is-far`,
				role: 'group',
				'aria-label': this.label('position', { current: item.index + 1, total: this.items.length }),
				'data-index': item.index,
			}, area);
			const caption = this.#captionFor(item);
			if (caption) el.append(h('div', { class: 'peekbox-caption', html: caption }));
			item.el = el;
			item.area = area;
			this.stage.append(el);
		}

		if (o.arrows && this.items.length > 1) {
			this.prevButton = this.#button('prev', 'peekbox-arrow peekbox-arrow--prev', () => this.prev());
			this.nextButton = this.#button('next', 'peekbox-arrow peekbox-arrow--next', () => this.next());
			this.shell.append(this.prevButton, this.nextButton);
		}

		this.#buildToolbar();
		this.#buildThumbnails();
		this.progress = h('div', { class: 'peekbox-progress', 'aria-hidden': 'true' });
		this.shell.append(this.progress);
	}

	#captionFor(item) {
		const o = this.options;
		if (!o.captions) return '';
		if (typeof o.captions === 'function') {
			const html = o.captions(item, this);
			return typeof html === 'string' ? cleanHtml(o.sanitize, html, { item, field: 'caption', fromMarkup: !!item.fromMarkup }) : '';
		}
		return typeof item.caption === 'string' ? item.caption : '';
	}

	#button(name, className, onClick, icon = icons[name], label = this.label(name)) {
		const button = h('button', { type: 'button', class: className, 'aria-label': label, title: label, html: icon || '' });
		button.dataset.peekboxButton = name;
		button.addEventListener('click', (event) => {
			if (button.getAttribute('aria-disabled') !== 'true') onClick(event);
		});
		return button;
	}

	#buildToolbar() {
		const groups = this.options.toolbar || {};
		this.controls = new Map();
		for (const group of ['start', 'center', 'end']) {
			const wrap = h('div', { class: `peekbox-bar__${group}` });
			for (const name of groups[group] || []) {
				const control = this.#control(name);
				if (control) {
					wrap.append(control);
					this.controls.set(name, control);
				}
			}
			this.bar.append(wrap);
		}
	}

	#control(name) {
		const custom = this.options.buttons?.[name];
		if (custom && typeof custom === 'object') {
			const label = custom.label || name;
			const button = this.#button(name, `peekbox-button ${custom.className || ''}`.trim(), (event) => custom.onClick?.(this, event), custom.icon || '', label);
			return button;
		}
		if (!BUILT_IN.includes(name)) return null;
		const cls = `peekbox-button peekbox-button--${name}`;
		switch (name) {
			case 'counter':
				return h('span', { class: 'peekbox-counter', 'aria-hidden': 'true' });
			case 'download': {
				const link = h('a', { class: cls, 'aria-label': this.label('download'), title: this.label('download'), html: icons.download, download: '' });
				link.dataset.peekboxButton = name;
				return link;
			}
			case 'zoomIn':
				return this.#button(name, cls, () => this.zoomIn());
			case 'zoomOut':
				return this.#button(name, cls, () => this.zoomOut());
			case 'zoom':
				return this.#button(name, cls, () => this.current?.zoom?.step());
			case 'reset':
				return this.#button(name, cls, () => this.current?.zoom?.restore());
			case 'actualSize':
				return this.#button(name, cls, () => this.current?.zoom?.toggleActualSize());
			case 'rotateLeft':
				return this.#button(name, cls, () => this.current?.zoom?.rotate(this.isRtl ? 90 : -90));
			case 'rotateRight':
				return this.#button(name, cls, () => this.current?.zoom?.rotate(this.isRtl ? -90 : 90));
			case 'flipH':
				return this.#button(name, cls, () => this.current?.zoom?.flip('x'));
			case 'flipV':
				return this.#button(name, cls, () => this.current?.zoom?.flip('y'));
			case 'fullscreen':
				if (!document.fullscreenEnabled) return null;
				return this.#button(name, cls, () => this.toggleFullscreen());
			case 'slideshow':
				return this.#button(name, cls, () => this.toggleSlideshow(), icons.play, this.label('play'));
			case 'thumbnails':
				return this.#button(name, cls, () => this.toggleThumbnails());
			case 'close':
				return this.#button(name, cls, () => this.close());
			default:
				return null;
		}
	}

	#buildThumbnails() {
		const t = this.options.thumbnails;
		if (!t || this.items.length < (t.minItems ?? 2)) {
			this.thumbs = null;
			return;
		}
		this.thumbs = h('nav', { class: `peekbox-thumbs peekbox-thumbs--${t.style === 'compact' ? 'compact' : 'strip'}`, 'aria-label': this.label('thumbnails') });
		this.thumbsTrack = h('div', { class: 'peekbox-thumbs__track' });
		this.thumbs.append(this.thumbsTrack);
		for (const item of this.items) {
			const button = h('button', { type: 'button', class: 'peekbox-thumb', 'aria-label': this.label('goTo', { n: item.index + 1 }) });
			const src = item.thumb || (item.type === 'image' && isSafeUrl(item.src) ? item.src : '');
			if (src) button.append(h('img', { src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }));
			else button.insertAdjacentHTML('beforeend', typeIcon(item.type));
			button.addEventListener('click', () => this.goTo(item.index));
			item.thumbButton = button;
			this.thumbsTrack.append(button);
		}
		this.shell.append(this.thumbs);
		this.root.classList.toggle('has-thumbs', t.open !== false);
	}

	/* ---------------------------------------------------------------- */
	/* Opening and closing                                              */
	/* ---------------------------------------------------------------- */

	#show() {
		const o = this.options;
		this.state = 'opening';
		open.add(this);
		this.#mountPoint().append(this.root);
		this.index = clamp(o.start | 0, 0, this.items.length - 1);
		this.#startHistory();
		this.#attach();
		if (o.lockScroll) {
			lockScroll();
			this.locked = true;
		}
		if (typeof this.root.showModal === 'function') this.root.showModal();
		else this.root.setAttribute('open', '');
		try {
			this.root.focus({ preventScroll: true });
		} catch {
			/* not focusable */
		}
		this.openedAt = performance.now();
		this.emit('open');
		this.goTo(this.index, { animate: false });
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				if (this.state !== 'opening') return;
				this.root.classList.remove('is-entering');
				this.state = 'open';
			});
		});
		if (o.slideshow?.autostart && this.items.length > 1 && !reducedMotion()) this.startSlideshow();
	}

	/** The element (or shadow root) the viewer goes in. */
	#mountPoint() {
		let target = this.options.parent;
		if (typeof target === 'function') target = target(this);
		if (target && typeof target.append === 'function' && target.isConnected !== false) return target;
		return document.body;
	}

	/* ---------------------------------------------------------------- */
	/* Address (hash) and the Back button                               */
	/* ---------------------------------------------------------------- */

	#startHistory() {
		const name = typeof this.options.hash === 'string' ? this.options.hash : '';
		if (!name || typeof history === 'undefined') return;
		this.hashName = name;
		const hash = hashFor(name, this.index);
		// Opened from a link to this item: the address is already right, and
		// Back should leave as it came. Otherwise add an entry that Back removes.
		if (location.hash === hash) {
			this.history = 'replace';
		} else {
			this.history = 'push';
			history.pushState({ ...(history.state || {}), peekbox: this.id }, '', hash);
		}
	}

	#updateHistory() {
		if (!this.history) return;
		history.replaceState(history.state, '', hashFor(this.hashName, this.index));
	}

	#endHistory() {
		const mode = this.history;
		if (!mode) return;
		this.history = null;
		if (mode === 'push' && history.state?.peekbox === this.id) history.back();
		else if (parseHash(location.hash)?.name === this.hashName) history.replaceState(history.state, '', location.pathname + location.search);
	}

	/** Close with the closing animation. */
	close() {
		if (this.state === 'closing' || this.state === 'closed') return;
		this.state = 'closing';
		this.stopSlideshow();
		this.#endHistory();
		this.emit('close');
		for (const item of this.items) deactivateContent(item, pauseEmbeddedPlayer);
		if (this.#isFullscreen()) document.exitFullscreen?.().catch(() => {});
		this.root.classList.add('is-leaving');
		const speed = reducedMotion() ? 0 : 400;
		if (!speed) this.destroy();
		else afterTransition(this.root, speed, () => this.destroy());
	}

	/** Remove at once, without an animation. */
	destroy() {
		if (this.state === 'closed' && !this.root) return;
		const wasOpen = !!this.root;
		this.state = 'closed';
		this.stopSlideshow();
		this.#endHistory();
		this.#detach();
		for (const item of this.items) {
			restoreContent(item);
			item.zoom = null;
		}
		if (this.#isFullscreen()) document.exitFullscreen?.().catch(() => {});
		if (this.root) {
			try {
				if (this.root.open && typeof this.root.close === 'function') this.root.close();
			} catch {
				/* already closed */
			}
			this.root.remove();
		}
		if (this.locked) {
			unlockScroll();
			this.locked = false;
		}
		open.delete(this);
		if (wasOpen && this.options.returnFocus && this.returnTo?.isConnected) {
			try {
				this.returnTo.focus({ preventScroll: true });
			} catch {
				/* not focusable */
			}
		}
		this.root = null;
		this.shell = null;
		if (wasOpen) this.emit('destroy');
		this.clear();
	}

	/* ---------------------------------------------------------------- */
	/* Moving between items                                              */
	/* ---------------------------------------------------------------- */

	next() {
		this.goTo(this.index + 1, { direction: 1 });
	}

	prev() {
		this.goTo(this.index - 1, { direction: -1 });
	}

	/** Show item `index`. */
	goTo(index, { animate = true, direction } = {}) {
		if (!this.root || this.state === 'closing') return;
		const count = this.items.length;
		let target = Number(index) || 0;
		if (this.options.loop && count > 1) target = ((target % count) + count) % count;
		else target = clamp(target, 0, count - 1);

		const previous = this.shown ? this.current : null;
		if (previous && previous.index === target) {
			this.#settleDrag();
			return;
		}
		const dir = direction || (previous ? Math.sign(target - previous.index) : 1);
		// Focus on something in the item that is leaving would fall out of the dialog.
		if (previous?.el.contains(this.#activeElement())) this.#focusRoot();
		this.index = target;
		this.shown = true;
		this.#position(animate && this.options.transition !== 'none' && !reducedMotion(), dir);

		for (let d = -this.options.preload; d <= this.options.preload; d++) {
			const item = this.#itemAt(target + d);
			if (item) buildContent(item, item.area, this);
		}
		if (previous) deactivateContent(previous, pauseEmbeddedPlayer);
		const item = this.current;
		if (item.state === 'ready') activateContent(item, this);

		this.live.textContent = this.label('position', { current: target + 1, total: count });
		if (previous) this.#updateHistory();
		this.refreshControls();
		this.#restartSlideshowTimer();
		this.emit('change', item, previous);
	}

	#itemAt(index) {
		const count = this.items.length;
		if (this.options.loop && count > 1) return this.items[((index % count) + count) % count];
		return this.items[index] || null;
	}

	/** The focused element, also when the viewer sits in a shadow root. */
	#activeElement() {
		return this.root?.getRootNode?.().activeElement ?? document.activeElement;
	}

	/** Is the viewer full screen? (In a shadow root, document.fullscreenElement is the host.) */
	#isFullscreen() {
		return !!this.shell && this.shell.getRootNode?.().fullscreenElement === this.shell;
	}

	#focusRoot() {
		try {
			this.root?.focus({ preventScroll: true });
		} catch {
			/* not focusable */
		}
	}

	/**
	 * With two items in a loop, the other item can be on either side. Put it
	 * (without animating) on `side`: +1 after, -1 before.
	 */
	#placeOther(side) {
		const other = this.items.find((item) => item.index !== this.index);
		if (!other || other.offset === side) return;
		other.el.classList.add('is-instant');
		other.el.style.setProperty('--peekbox-offset', String(side));
		other.offset = side;
		void other.el.offsetWidth;
	}

	/** Place every item relative to the current one: -1 left, 0 centre, 1 right. */
	#position(animate, direction) {
		const count = this.items.length;
		const current = this.index;
		const pair = this.options.loop && count === 2;
		// Two items: the incoming one enters from the side it comes from.
		if (pair && animate) {
			const incoming = this.items[current];
			if (incoming.offset !== direction) {
				incoming.el.classList.add('is-instant');
				incoming.el.style.setProperty('--peekbox-offset', String(direction));
				incoming.offset = direction;
				void incoming.el.offsetWidth;
			}
		}
		for (const item of this.items) {
			let offset = item.index - current;
			if (this.options.loop && count > 1) {
				if (pair && offset !== 0) offset = direction >= 0 ? -1 : 1;
				else if (offset > count / 2) offset -= count;
				else if (offset < -count / 2) offset += count;
			}
			const before = item.offset;
			item.offset = offset;
			const far = Math.abs(offset) > 1;
			const jump = before === undefined || Math.abs(before - offset) > 1 || far;
			item.el.classList.toggle('is-instant', !animate || jump);
			item.el.classList.toggle('is-far', far);
			item.el.classList.toggle('is-current', offset === 0);
			item.el.style.setProperty('--peekbox-offset', String(offset));
			const hidden = offset !== 0;
			item.el.setAttribute('aria-hidden', hidden ? 'true' : 'false');
			setInert(item.el, hidden);
		}
		this.stage.style.setProperty('--peekbox-drag', '0px');
	}

	/** Called by the content builders when an item is ready (or failed). */
	contentReady(item) {
		if (!this.root) return;
		item.el.classList.toggle('is-error', item.state === 'error');
		item.el.classList.add('is-loaded');
		if (item === this.current) {
			activateContent(item, this);
			this.refreshControls();
		}
		this.emit('load', item);
	}

	/* ---------------------------------------------------------------- */
	/* Controls                                                          */
	/* ---------------------------------------------------------------- */

	/** Update buttons, counter and thumbnails for the current item. */
	refreshControls() {
		if (!this.root) return;
		const item = this.current;
		const count = this.items.length;
		const zoom = item?.zoom;
		const single = count < 2;

		const counter = this.controls.get('counter');
		if (counter) {
			counter.textContent = this.label('counter', { current: this.index + 1, total: count });
			counter.hidden = single;
		}
		for (const name of ZOOM_BUTTONS) {
			const button = this.controls.get(name);
			if (!button) continue;
			button.hidden = !zoom;
			if (!zoom) continue;
			if (name === 'zoomIn') setDisabled(button, !zoom.canZoomIn);
			if (name === 'zoomOut') setDisabled(button, !zoom.isZoomed);
			if (name === 'reset') setDisabled(button, !zoom.isChanged);
			if (name === 'zoom') {
				const out = !zoom.canZoomIn;
				if (button.dataset.state !== String(out)) {
					button.dataset.state = String(out);
					button.innerHTML = out ? icons.zoomOut : icons.zoom;
				}
			}
		}
		const download = this.controls.get('download');
		if (download) {
			const href = item?.download || (item?.type === 'image' ? item.src : '');
			if (href && isSafeDownloadUrl(href)) {
				download.href = href;
				download.setAttribute('download', item.downloadName || '');
				download.hidden = false;
			} else {
				download.removeAttribute('href');
				download.hidden = true;
			}
		}
		const slideshow = this.controls.get('slideshow');
		if (slideshow) slideshow.hidden = single;
		const thumbsButton = this.controls.get('thumbnails');
		if (thumbsButton) {
			thumbsButton.hidden = !this.thumbs;
			thumbsButton.setAttribute('aria-pressed', String(!!this.thumbs && this.root.classList.contains('has-thumbs')));
		}
		if (this.prevButton) {
			const loop = this.options.loop;
			setDisabled(this.prevButton, !loop && this.index === 0);
			setDisabled(this.nextButton, !loop && this.index === count - 1);
		}
		if (this.thumbs) {
			for (const it of this.items) {
				const on = it.index === this.index;
				it.thumbButton.classList.toggle('is-current', on);
				if (on) it.thumbButton.setAttribute('aria-current', 'true');
				else it.thumbButton.removeAttribute('aria-current');
			}
			this.#centerThumb();
		}
		this.root.classList.toggle('is-zoomed', !!zoom?.isZoomed);
	}

	#centerThumb() {
		const button = this.current?.thumbButton;
		const track = this.thumbsTrack;
		if (!button || !track || !track.clientWidth) return;
		const b = button.getBoundingClientRect();
		const t = track.getBoundingClientRect();
		const delta = b.left + b.width / 2 - (t.left + t.width / 2);
		if (Math.abs(delta) > 1) track.scrollBy({ left: delta, behavior: reducedMotion() ? 'auto' : 'smooth' });
	}

	zoomIn() {
		this.current?.zoom?.zoomBy(1.5);
	}

	zoomOut() {
		const zoom = this.current?.zoom;
		if (zoom) zoom.zoomTo(zoom.scale / 1.5 < 1.05 ? 1 : zoom.scale / 1.5);
	}

	toggleThumbnails(force) {
		if (!this.thumbs) return;
		const on = force ?? !this.root.classList.contains('has-thumbs');
		this.root.classList.toggle('has-thumbs', on);
		this.refreshControls();
		this.#relayout();
	}

	toggleFullscreen() {
		if (!document.fullscreenEnabled) return;
		if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
		else this.shell?.requestFullscreen?.().catch(() => {});
	}

	/* ---------------------------------------------------------------- */
	/* Slideshow                                                         */
	/* ---------------------------------------------------------------- */

	get isPlaying() {
		return !!this.playing;
	}

	startSlideshow() {
		if (!this.root || this.items.length < 2) return;
		this.playing = true;
		this.root.classList.add('is-playing');
		// Don't announce every automatic change.
		this.live.setAttribute('aria-live', 'off');
		this.#setPlayButton();
		this.#restartSlideshowTimer();
	}

	stopSlideshow() {
		this.playing = false;
		clearTimeout(this.timer);
		this.root?.classList.remove('is-playing');
		this.live?.setAttribute('aria-live', 'polite');
		this.#setPlayButton();
	}

	/** Without a play/pause button, any key or touch stops the slideshow (so it can always be paused). */
	#userActed() {
		if (this.playing && !this.controls?.get('slideshow')) this.stopSlideshow();
	}

	toggleSlideshow() {
		if (this.playing) this.stopSlideshow();
		else this.startSlideshow();
	}

	#setPlayButton() {
		const button = this.controls?.get('slideshow');
		if (!button) return;
		const key = this.playing ? 'pause' : 'play';
		button.innerHTML = icons[key];
		button.setAttribute('aria-label', this.label(key));
		button.title = this.label(key);
		button.setAttribute('aria-pressed', String(!!this.playing));
	}

	#restartSlideshowTimer() {
		clearTimeout(this.timer);
		if (!this.playing || !this.root) return;
		const interval = Math.max(500, Number(this.options.slideshow?.interval) || 4000);
		this.root.style.setProperty('--peekbox-interval', `${interval}ms`);
		// Restart the progress bar's animation.
		this.progress.classList.remove('is-running');
		void this.progress.offsetWidth;
		this.progress.classList.add('is-running');
		this.timer = setTimeout(() => {
			if (!this.options.loop && this.index >= this.items.length - 1) this.stopSlideshow();
			else this.next();
		}, interval);
	}

	/* ---------------------------------------------------------------- */
	/* Events                                                            */
	/* ---------------------------------------------------------------- */

	#attach() {
		const on = (target, type, fn, opts) => {
			target.addEventListener(type, fn, opts);
			this.cleanups.push(() => target.removeEventListener(type, fn, opts));
		};
		this.cleanups = [];
		on(this.root, 'cancel', (event) => {
			event.preventDefault();
			this.close();
		});
		// Keys are read on the document, so they keep working if focus ever lands outside.
		on(this.root.ownerDocument, 'keydown', (event) => {
			if (Peekbox.current() !== this) return;
			this.#userActed();
			this.#onKey(event);
		});
		on(this.root, 'pointerdown', () => this.#userActed());
		// Closed natively (e.g. a <form method="dialog"> in trusted HTML): clean up.
		on(this.root, 'close', () => {
			if (this.state !== 'closing' && this.state !== 'closed') this.destroy();
		});
		if (this.history) {
			// Back (or Forward to another address) closes the viewer.
			on(window, 'popstate', () => {
				if (history.state?.peekbox === this.id || this.state === 'closing' || this.state === 'closed') return;
				this.history = null;
				this.close();
			});
		}
		on(this.stage, 'click', (event) => this.#onClick(event));
		on(this.stage, 'pointerdown', (event) => this.#onPointerDown(event));
		on(this.stage, 'wheel', (event) => this.#onWheel(event), { passive: false });
		on(document, 'fullscreenchange', () => {
			const button = this.controls?.get('fullscreen');
			if (!button) return;
			const full = this.#isFullscreen();
			button.innerHTML = full ? icons.exitFullscreen : icons.fullscreen;
			button.setAttribute('aria-label', this.label(full ? 'exitFullscreen' : 'fullscreen'));
			button.title = this.label(full ? 'exitFullscreen' : 'fullscreen');
		});
		if (typeof ResizeObserver !== 'undefined') {
			const observer = new ResizeObserver(() => this.#relayout());
			observer.observe(this.stage);
			this.cleanups.push(() => observer.disconnect());
		} else {
			on(window, 'resize', () => this.#relayout());
		}
	}

	#detach() {
		for (const cleanup of this.cleanups || []) cleanup();
		this.cleanups = [];
		this.#endGesture();
	}

	#relayout() {
		for (const item of this.items) item.zoom?.layout();
		this.#centerThumb();
	}

	#onKey(event) {
		if (!this.options.keyboard || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
		const target = event.composedPath?.()[0] || event.target;
		if (target.closest?.(TYPING)) return;
		const back = this.isRtl ? 'ArrowRight' : 'ArrowLeft';
		const zoom = this.current?.zoom;
		let handled = true;
		switch (event.key) {
			case 'ArrowLeft':
			case 'ArrowRight':
				// A zoomed image pans the way the arrow points; otherwise move between items.
				if (zoom?.isZoomed) zoom.panBy(event.key === 'ArrowLeft' ? 80 : -80, 0);
				else if (event.key === back) this.prev();
				else this.next();
				break;
			case 'ArrowUp':
				if (zoom?.isZoomed) zoom.panBy(0, 80);
				else handled = false;
				break;
			case 'ArrowDown':
				if (zoom?.isZoomed) zoom.panBy(0, -80);
				else handled = false;
				break;
			case 'Home':
				this.goTo(0);
				break;
			case 'End':
				this.goTo(this.items.length - 1);
				break;
			case '+':
			case '=':
				if (zoom) this.zoomIn();
				else handled = false;
				break;
			case '-':
				if (zoom) this.zoomOut();
				else handled = false;
				break;
			case '0':
				if (zoom) zoom.reset();
				else handled = false;
				break;
			default:
				handled = false;
		}
		if (handled) event.preventDefault();
	}

	#onClick(event) {
		if (this.state === 'opening' || performance.now() - (this.openedAt || 0) < 350) return;
		if (this.suppressClick) {
			this.suppressClick = false;
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		const item = this.current;
		if (!item) return;
		const target = event.target;
		if (target.classList?.contains('peekbox-image')) {
			this.#run(this.options.imageClick, event, item);
			return;
		}
		// Outside the content: the stage, the item, its area or an image's empty margin.
		const outside =
			target === this.stage ||
			target.classList?.contains('peekbox-item') ||
			target.classList?.contains('peekbox-item__area') ||
			target.classList?.contains('peekbox-media--image');
		if (outside) this.#run(this.options.backdropClick, event, item);
	}

	#run(action, event, item) {
		if (typeof action === 'function') {
			action(this, item, event);
			return;
		}
		if (action === 'close') this.close();
		else if (action === 'next') this.next();
		else if (action === 'prev') this.prev();
		else if (action === 'zoom' && item.zoom) item.zoom.toggle(event.clientX, event.clientY);
	}

	#onWheel(event) {
		const mode = this.options.wheel;
		if (!mode) return;
		const item = this.current;
		if (event.target.closest?.('.peekbox-media--html, .peekbox-media--element, .peekbox-caption')) return;
		if ((mode === 'zoom' || event.ctrlKey) && item?.zoom) {
			event.preventDefault();
			const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
			item.zoom.zoomBy(Math.exp(-clamp(delta, -100, 100) * 0.004), event.clientX, event.clientY, false);
			return;
		}
		if (mode === 'navigate') {
			event.preventDefault();
			const now = Date.now();
			if (now - (this.lastWheel || 0) < 450) return;
			const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
			if (Math.abs(delta) < 4) return;
			this.lastWheel = now;
			if (delta > 0) this.next();
			else this.prev();
		}
	}

	/* Pointer gestures: swipe between items, pull to close, pan and pinch. */

	#onPointerDown(event) {
		if (event.button !== 0 && event.pointerType === 'mouse') return;
		if (event.target.closest?.(NO_DRAG)) return;
		// Mouse drags on HTML content select text instead.
		if (event.pointerType === 'mouse' && event.target.closest?.('.peekbox-media--html, .peekbox-media--element')) return;
		const g = this.gesture || (this.gesture = { pointers: new Map(), mode: null });
		g.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (g.pointers.size === 1) {
			g.startX = event.clientX;
			g.startY = event.clientY;
			g.lastX = event.clientX;
			g.lastY = event.clientY;
			g.time = performance.now();
			g.mode = null;
			g.moved = false;
			const move = (e) => this.#onPointerMove(e);
			const up = (e) => this.#onPointerUp(e);
			const cancel = (e) => this.#onPointerCancel(e);
			window.addEventListener('pointermove', move);
			window.addEventListener('pointerup', up);
			window.addEventListener('pointercancel', cancel);
			g.remove = () => {
				window.removeEventListener('pointermove', move);
				window.removeEventListener('pointerup', up);
				window.removeEventListener('pointercancel', cancel);
			};
		} else if (g.pointers.size === 2 && this.current?.zoom) {
			const [a, b] = [...g.pointers.values()];
			g.mode = 'pinch';
			g.moved = true;
			this.root.style.removeProperty('--peekbox-pull');
			this.root.style.removeProperty('--peekbox-fade');
			g.startDistance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
			g.startScale = this.current.zoom.scale;
			this.stage.style.setProperty('--peekbox-drag', '0px');
		}
		if (event.pointerType === 'mouse') event.preventDefault();
	}

	#onPointerMove(event) {
		const g = this.gesture;
		if (!g || !g.pointers.has(event.pointerId)) return;
		g.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		const zoom = this.current?.zoom;

		if (g.mode === 'pinch' && zoom && g.pointers.size >= 2) {
			const [a, b] = [...g.pointers.values()];
			const distance = Math.hypot(a.x - b.x, a.y - b.y);
			zoom.zoomTo(g.startScale * (distance / g.startDistance), (a.x + b.x) / 2, (a.y + b.y) / 2, false);
			return;
		}

		const dx = event.clientX - g.startX;
		const dy = event.clientY - g.startY;
		if (!g.mode) {
			if (Math.hypot(dx, dy) < 8) return;
			g.moved = true;
			if (zoom?.isZoomed) g.mode = 'pan';
			else if (Math.abs(dx) > Math.abs(dy)) g.mode = this.options.swipe && this.items.length > 1 ? 'swipe' : 'none';
			else g.mode = this.options.swipeToClose ? 'pull' : 'none';
			this.root.classList.add('is-dragging');
			try {
				this.stage.setPointerCapture?.(event.pointerId);
			} catch {
				/* pointer already gone */
			}
		}
		if (g.mode === 'pan' && zoom) {
			zoom.panBy(event.clientX - g.lastX, event.clientY - g.lastY);
		} else if (g.mode === 'swipe') {
			if (this.options.loop && this.items.length === 2) {
				const forward = this.isRtl ? dx > 0 : dx < 0;
				this.#placeOther((forward ? 1 : -1) * 1);
			}
			let offset = dx;
			const atStart = this.index === 0 && (this.isRtl ? dx < 0 : dx > 0);
			const atEnd = this.index === this.items.length - 1 && (this.isRtl ? dx > 0 : dx < 0);
			if (!this.options.loop && (atStart || atEnd)) offset = dx / 3;
			this.stage.style.setProperty('--peekbox-drag', `${offset}px`);
		} else if (g.mode === 'pull') {
			this.root.style.setProperty('--peekbox-pull', `${dy}px`);
			this.root.style.setProperty('--peekbox-fade', String(clamp(1 - Math.abs(dy) / 500, 0.3, 1)));
		}
		g.lastX = event.clientX;
		g.lastY = event.clientY;
	}

	#onPointerUp(event) {
		const g = this.gesture;
		if (!g) return;
		g.pointers.delete(event.pointerId);
		if (g.pointers.size > 0) {
			// Lifting one finger of a pinch: keep going as a pan with the other.
			if (g.mode === 'pinch') {
				const [p] = [...g.pointers.values()];
				g.mode = 'pan';
				g.lastX = p.x;
				g.lastY = p.y;
			}
			return;
		}
		const dx = event.clientX - g.startX;
		const dy = event.clientY - g.startY;
		const elapsed = Math.max(1, performance.now() - g.time);
		if (g.moved) this.suppressClick = true;
		// Drop the flag if no click follows (e.g. the pointer left the stage).
		setTimeout(() => (this.suppressClick = false), 0);

		const mode = g.mode;
		// End the drag first, so the move that follows is animated.
		this.#endGesture();
		if (mode === 'swipe') {
			const fast = Math.abs(dx) / elapsed > 0.45;
			if (Math.abs(dx) > 60 || (fast && Math.abs(dx) > 20)) {
				const forward = this.isRtl ? dx > 0 : dx < 0;
				if (forward) this.next();
				else this.prev();
			}
			this.#settleDrag();
		} else if (mode === 'pull') {
			const fast = Math.abs(dy) / elapsed > 0.5;
			if (Math.abs(dy) > 110 || (fast && Math.abs(dy) > 40)) {
				this.root.classList.add(dy > 0 ? 'is-pulled-down' : 'is-pulled-up');
				this.close();
			} else {
				this.root.style.removeProperty('--peekbox-pull');
				this.root.style.removeProperty('--peekbox-fade');
			}
		}
	}

	/** The browser took the pointer over (scrolling, a system gesture): undo, commit nothing. */
	#onPointerCancel(event) {
		const g = this.gesture;
		if (!g) return;
		g.pointers.delete(event.pointerId);
		if (g.pointers.size > 0) return;
		this.#endGesture();
		this.#settleDrag();
		this.root?.style.removeProperty('--peekbox-pull');
		this.root?.style.removeProperty('--peekbox-fade');
	}

	#settleDrag() {
		this.stage?.style.setProperty('--peekbox-drag', '0px');
	}

	#endGesture() {
		this.gesture?.remove?.();
		this.gesture = null;
		this.root?.classList.remove('is-dragging');
	}
}
