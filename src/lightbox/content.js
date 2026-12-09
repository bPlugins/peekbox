/**
 * Building what an item shows: one function per type. Each fills
 * `item.media` (the element inside the item's area) and calls `done` when
 * the content is ready, or `fail` with a message.
 */
import { h } from '../core/dom.js';
import { icons } from '../core/icons.js';
import { isSafeUrl, isFrameAllowed, videoService, videoEmbedUrl, parseUrl } from '../core/url.js';
import ImageZoom from './ImageZoom.js';

const ELEMENT_ID = /^#([A-Za-z_][\w:.-]*)$/;

function media(type) {
	return h('div', { class: `peekbox-media peekbox-media--${type}` });
}

function setSize(el, item) {
	const w = Number(item.width);
	const hgt = Number(item.height);
	if (w > 0) el.style.width = `${w}px`;
	if (hgt > 0) el.style.height = `${hgt}px`;
}

/**
 * `allowfullscreen` only when `allow` doesn't already grant full screen: with
 * both, Chrome warns that `allow` takes precedence.
 */
function fullscreenAttr(allow) {
	return /(^|[\s;])fullscreen\b/.test(String(allow || '')) ? {} : { allowfullscreen: true };
}

/** A srcset whose every address is safe, or ''. */
function safeSrcset(value) {
	if (typeof value !== 'string' || !value.trim()) return '';
	const parts = value.split(',').map((part) => part.trim()).filter(Boolean);
	return parts.every((part) => isSafeUrl(part.split(/\s+/)[0])) ? parts.join(', ') : '';
}

/** An error panel in place of the content. */
export function errorPanel(message, link) {
	const box = media('error');
	box.setAttribute('role', 'status');
	box.append(h('p', { class: 'peekbox-error', text: message }));
	if (link) {
		box.append(h('a', { class: 'peekbox-error__link', href: link.href, target: '_blank', rel: 'noopener noreferrer', text: link.text }));
	}
	return box;
}

const builders = {
	image(item, viewer, done, fail) {
		const box = media('image');
		const img = h('img', { class: 'peekbox-image', alt: item.alt || '', draggable: 'false', decoding: 'async' });
		const spinner = h('span', { class: 'peekbox-spinner', role: 'status', 'aria-label': viewer.label('loading') });
		box.append(img, spinner);
		item.media = box;

		if (!isSafeUrl(item.src)) {
			fail(viewer.label('imageError'));
			return;
		}
		img.addEventListener(
			'load',
			() => {
				if (!viewer.root) return;
				spinner.remove();
				item.zoom = new ImageZoom(box, img, { onChange: () => viewer.refreshControls() });
				done();
			},
			{ once: true },
		);
		img.addEventListener('error', () => viewer.root && fail(viewer.label('imageError')), { once: true });
		const srcset = safeSrcset(item.srcset);
		if (srcset) {
			img.srcset = srcset;
			if (item.sizes) img.sizes = item.sizes;
		}
		img.src = item.src;
	},

	video(item, viewer, done, fail) {
		const box = media('video');
		const video = h('video', { class: 'peekbox-video', controls: true, playsinline: true, preload: 'metadata' });
		if (item.poster && isSafeUrl(item.poster)) video.poster = item.poster;
		setSize(video, item);
		box.append(video);
		item.media = box;
		if (!isSafeUrl(item.src)) {
			fail(viewer.label('contentError'));
			return;
		}
		video.addEventListener('error', () => fail(viewer.label('contentError')), { once: true });
		video.src = item.src;
		done();
	},

	embed(item, viewer, done, fail) {
		const video = videoService(item.src);
		const box = media('embed');
		item.media = box;
		if (!video) {
			fail(viewer.label('contentError'));
			return;
		}
		box.classList.add(`peekbox-media--${video.service}`);
		const frame = h('iframe', {
			class: 'peekbox-frame',
			title: item.alt || viewer.label('video'),
			allow: viewer.options.iframe.allow,
			...fullscreenAttr(viewer.options.iframe.allow),
			referrerpolicy: viewer.options.iframe.referrerpolicy,
		});
		// The address is set when the item is shown, so nothing loads (or plays) early.
		frame.dataset.src = videoEmbedUrl(video, { autoplay: viewer.options.autoplay });
		item.service = video.service;
		box.append(frame);
		done();
	},

	iframe(item, viewer, done, fail) {
		const box = media(item.type === 'pdf' ? 'pdf' : 'iframe');
		item.media = box;
		// From markup, pages must be on the frameHosts list (your own site included),
		// so an author can't frame e.g. admin screens; PDFs from your own site are fine.
		const allowed =
			isSafeUrl(item.src) &&
			(!item.fromMarkup || isFrameAllowed(item.src, viewer.options.frameHosts, { sameOrigin: item.type === 'pdf' }));
		if (!allowed) {
			const parsed = parseUrl(item.src);
			const web = parsed && /^https?:$/.test(parsed.url.protocol);
			fail(viewer.label('frameBlocked'), web ? { href: item.src, text: viewer.label('openInTab') } : null);
			return;
		}
		const frame = h('iframe', {
			class: 'peekbox-frame',
			title: item.alt || viewer.label('page'),
			allow: viewer.options.iframe.allow,
			...fullscreenAttr(viewer.options.iframe.allow),
			referrerpolicy: viewer.options.iframe.referrerpolicy,
		});
		frame.dataset.src = item.src;
		setSize(box, item);
		box.append(frame);
		done();
	},

	html(item, viewer, done) {
		const box = media('html');
		box.innerHTML = item.html || '';
		setSize(box, item);
		item.media = box;
		done();
	},

	element(item, viewer, done, fail) {
		const id = ELEMENT_ID.exec(item.src || '')?.[1];
		const doc = item.trigger?.ownerDocument;
		const source = (id && (doc?.getElementById(id) || document.getElementById(id))) || null;
		const box = media('element');
		item.media = box;
		if (!source || source.closest('.peekbox')) {
			fail(viewer.label('elementMissing'));
			return;
		}
		// Hidden on the page (usually it is): show it while it's in the viewer.
		const view = source.ownerDocument?.defaultView || window;
		const hidden = source.style.display === 'none' || view.getComputedStyle(source).display === 'none';
		// Move the element in and remember where it came from; it goes back on close.
		const marker = (source.ownerDocument || document).createComment('peekbox');
		source.before(marker);
		item.restore = { el: source, marker, style: source.getAttribute('style') };
		box.append(source);
		if (hidden) source.style.setProperty('display', viewer.options.inlineDisplay || 'block');
		setSize(box, item);
		done();
	},
};
builders.pdf = builders.iframe;

/** Build the content for `item` into `area`. */
export function buildContent(item, area, viewer) {
	if (item.state !== 'idle') return;
	item.state = 'loading';
	const builder = builders[item.type];
	const finish = () => {
		if (item.state !== 'loading') return;
		item.state = 'ready';
		// In the page before anyone hears about it.
		if (item.media && !item.media.parentNode) area.append(item.media);
		viewer.contentReady(item);
	};
	const fail = (message, link) => {
		if (item.state === 'error') return;
		item.state = 'error';
		const panel = errorPanel(message, link);
		if (item.media?.parentNode) item.media.replaceWith(panel);
		else area.append(panel);
		item.media = panel;
		item.zoom = null;
		viewer.contentReady(item);
	};
	if (!builder) {
		fail(viewer.label('contentError'));
		return;
	}
	try {
		builder(item, viewer, finish, fail);
	} catch {
		fail(viewer.label('contentError'));
		return;
	}
	if (item.media && !item.media.parentNode) area.append(item.media);
}

/** Start what should run only while the item is on screen. */
export function activateContent(item, viewer) {
	const frame = item.media?.querySelector('iframe.peekbox-frame');
	if (frame && !frame.getAttribute('src') && frame.dataset.src) frame.src = frame.dataset.src;
	const video = item.media?.querySelector('video.peekbox-video');
	if (video && viewer.options.autoplay) video.play?.()?.catch?.(() => {});
}

/** Pause audio / video when the item leaves the screen. */
export function deactivateContent(item, pausePlayer) {
	if (!item.media) return;
	for (const el of item.media.querySelectorAll('video, audio')) {
		try {
			el.pause();
		} catch {
			/* not playing */
		}
	}
	if (item.service) pausePlayer(item.media.querySelector('iframe.peekbox-frame'), item.service);
	if (item.zoom?.isZoomed) item.zoom.reset(false);
}

/** Put moved page elements back where they were. */
export function restoreContent(item) {
	const r = item.restore;
	if (!r) return;
	if (r.style === null) r.el.removeAttribute('style');
	else r.el.setAttribute('style', r.style);
	if (r.marker.parentNode) r.marker.replaceWith(r.el);
	else r.el.remove();
	item.restore = null;
}

/** An icon for items without a thumbnail. */
export function typeIcon(type) {
	if (type === 'video' || type === 'embed') return icons.video;
	if (type === 'pdf') return icons.document;
	return icons.page;
}
