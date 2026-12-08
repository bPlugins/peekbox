/**
 * Slider: an in-page row of slides built on native scrolling with CSS
 * scroll snap, plus arrows, dots and thumbnails.
 *
 *   <div class="peekbox-slider">            (or any element)
 *     <div class="peekbox-slider__rail">    (optional; created if missing)
 *       <div>slide</div> <div>slide</div> …
 *
 *   const slider = new Slider(el, { thumbnails: 'strip' });
 */
import Emitter from '../core/Emitter.js';
import { icons } from '../core/icons.js';
import { isSafeUrl } from '../core/url.js';
import { clamp, directionOf, format, h, hasDOM, merge, reducedMotion } from '../core/dom.js';

export const SLIDER_DEFAULTS = {
	/** Slide to show first. */
	start: 0,
	/** Previous / next buttons. */
	arrows: true,
	/** A dot per slide. */
	dots: false,
	/** Thumbnails under the slider: false | 'strip' | 'compact'. */
	thumbnails: false,
	/** From the last slide, "next" goes back to the first (and the other way round). */
	loop: false,
	/** 'auto' | 'ltr' | 'rtl'. */
	dir: 'auto',
	/** Let a mouse drag the slides (touch always can). */
	mouseDrag: true,
	labels: {
		slider: 'Slider',
		carousel: 'carousel',
		slideRole: 'slide',
		slide: 'Slide {current} of {total}',
		prev: 'Previous slide',
		next: 'Next slide',
		goTo: 'Show slide {n}',
		thumbnails: 'Slide thumbnails',
	},
	/** Event listeners: { change, destroy }. */
	on: {},
};

const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export default class Slider extends Emitter {
	static defaults = SLIDER_DEFAULTS;

	constructor(element, options = {}) {
		super();
		this.options = merge({}, Slider.defaults, options);
		this.root = typeof element === 'string' ? (hasDOM ? document.querySelector(element) : null) : element;
		this.index = 0;
		this.cleanups = [];
		this.added = [];
		this.listen(this.options.on);
		if (!hasDOM || !this.root || this.root.peekboxSlider) {
			this.root = this.root && !this.root.peekboxSlider ? this.root : null;
			return;
		}
		this.root.peekboxSlider = this;
		this.#build();
		this.#attach();
		this.goTo(this.options.start | 0, { animate: false });
	}

	label(key, values) {
		return format(this.options.labels[key] ?? SLIDER_DEFAULTS.labels[key] ?? key, values);
	}

	get isRtl() {
		return this.dir === 'rtl';
	}

	/* ---------------------------------------------------------------- */

	#build() {
		const root = this.root;
		this.dir = this.options.dir === 'rtl' || this.options.dir === 'ltr' ? this.options.dir : directionOf(root);
		this.hadClass = root.classList.contains('peekbox-slider');
		root.classList.add('peekbox-slider');
		root.classList.toggle('is-rtl', this.isRtl);
		this.originalAttrs = ['role', 'aria-roledescription', 'aria-label'].map((name) => [name, root.getAttribute(name)]);
		root.setAttribute('role', 'region');
		root.setAttribute('aria-roledescription', this.label('carousel'));
		if (!root.getAttribute('aria-label')) root.setAttribute('aria-label', this.label('slider'));

		this.rail = root.querySelector(':scope > .peekbox-slider__rail');
		if (!this.rail) {
			this.rail = h('div', { class: 'peekbox-slider__rail' });
			this.createdRail = true;
			this.rail.append(...root.childNodes);
			root.append(this.rail);
		}
		this.rail.setAttribute('tabindex', this.rail.getAttribute('tabindex') ?? '0');
		this.#readSlides();

		if (this.options.arrows) {
			this.prevButton = this.#arrow('prev');
			this.nextButton = this.#arrow('next');
			root.append(this.prevButton, this.nextButton);
			this.added.push(this.prevButton, this.nextButton);
		}
		if (this.options.dots) {
			this.dots = h('div', { class: 'peekbox-slider__dots' });
			root.append(this.dots);
			this.added.push(this.dots);
		}
		if (this.options.thumbnails) {
			const style = this.options.thumbnails === 'compact' ? 'compact' : 'strip';
			this.thumbs = h('div', { class: `peekbox-slider__thumbs peekbox-slider__thumbs--${style}`, role: 'group', 'aria-label': this.label('thumbnails') });
			root.append(this.thumbs);
			this.added.push(this.thumbs);
		}
		this.#buildIndicators();
	}

	#readSlides() {
		this.slides = [...this.rail.children].filter((el) => el.nodeType === 1 && !el.hidden);
		const total = this.slides.length;
		this.slides.forEach((slide, i) => {
			slide.classList.add('peekbox-slider__slide');
			slide.setAttribute('role', 'group');
			slide.setAttribute('aria-roledescription', this.label('slideRole'));
			slide.setAttribute('aria-label', this.label('slide', { current: i + 1, total }));
		});
	}

	#arrow(name) {
		const label = this.label(name);
		const button = h('button', { type: 'button', class: `peekbox-slider__arrow peekbox-slider__arrow--${name}`, 'aria-label': label, title: label, html: icons[name] });
		button.addEventListener('click', () => (name === 'prev' ? this.prev() : this.next()));
		return button;
	}

	#buildIndicators() {
		if (this.dots) {
			this.dots.replaceChildren(
				...this.slides.map((slide, i) => {
					const dot = h('button', { type: 'button', class: 'peekbox-slider__dot', 'aria-label': this.label('goTo', { n: i + 1 }) });
					dot.addEventListener('click', () => this.goTo(i));
					return dot;
				}),
			);
		}
		if (this.thumbs) {
			this.thumbs.replaceChildren(
				...this.slides.map((slide, i) => {
					const button = h('button', { type: 'button', class: 'peekbox-slider__thumb', 'aria-label': this.label('goTo', { n: i + 1 }) });
					const src = slide.getAttribute('data-thumb') || slide.querySelector('img')?.getAttribute('src') || '';
					if (src && isSafeUrl(src)) button.append(h('img', { src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }));
					button.addEventListener('click', () => this.goTo(i));
					return button;
				}),
			);
		}
	}

	/** Re-read the slides after you add or remove some. */
	update() {
		if (!this.rail) return;
		this.#readSlides();
		this.#buildIndicators();
		this.index = clamp(this.index, 0, Math.max(0, this.slides.length - 1));
		this.#sync();
	}

	/* ---------------------------------------------------------------- */

	next() {
		if (!this.rail || !this.slides.length) return;
		if (this.#atEnd()) {
			if (this.options.loop) this.goTo(0);
			return;
		}
		this.goTo(this.index + 1);
	}

	prev() {
		if (!this.rail || !this.slides.length) return;
		if (this.#atStart()) {
			if (this.options.loop) this.goTo(this.slides.length - 1);
			return;
		}
		// With several slides in view the last few can't reach the start edge:
		// step back from the last one that can, so every press moves.
		this.goTo(Math.min(this.index, this.#endIndex()) - 1);
	}

	/** The last slide that scrolling can bring to the start edge. */
	#endIndex() {
		const max = this.rail.scrollWidth - this.rail.clientWidth;
		const edge = this.#railEdge();
		for (let i = 0; i < this.slides.length; i++) {
			const position = Math.abs(this.rail.scrollLeft + (this.#edge(this.slides[i]) - edge));
			if (position >= max - 1) return i;
		}
		return this.slides.length - 1;
	}

	/** Scroll to slide `index`. */
	goTo(index, { animate = true } = {}) {
		if (!this.rail || !this.slides.length) return;
		const target = clamp(Number(index) || 0, 0, this.slides.length - 1);
		const slide = this.slides[Math.min(target, this.#endIndex())];
		const delta = this.#edge(slide) - this.#railEdge();
		const smooth = animate && !reducedMotion();
		if (Math.abs(delta) > 0.5) {
			// While a smooth scroll runs, the passing slides don't count as "current".
			if (smooth) {
				this.scrolling = true;
				clearTimeout(this.scrollTimer);
				this.scrollTimer = setTimeout(() => this.#scrollDone(), 1500);
			}
			this.rail.scrollBy({ left: delta, behavior: smooth ? 'smooth' : 'auto' });
		}
		this.#setIndex(target);
	}

	#edge(el) {
		const r = el.getBoundingClientRect();
		return this.isRtl ? r.right : r.left;
	}

	#railEdge() {
		const r = this.rail.getBoundingClientRect();
		const style = getComputedStyle(this.rail);
		const pad = parseFloat(this.isRtl ? style.scrollPaddingRight : style.scrollPaddingLeft) || 0;
		return this.isRtl ? r.right - pad : r.left + pad;
	}

	#atStart() {
		return Math.abs(this.rail.scrollLeft) < 2;
	}

	#atEnd() {
		return Math.abs(this.rail.scrollLeft) + this.rail.clientWidth >= this.rail.scrollWidth - 2;
	}

	#scrollDone() {
		clearTimeout(this.scrollTimer);
		if (!this.scrolling || !this.rail) return;
		this.scrolling = false;
		this.#updateArrows();
	}

	/** Work out the current slide from the scroll position. */
	#sync() {
		if (!this.rail || !this.slides.length) return;
		if (this.scrolling) {
			this.#updateArrows();
			return;
		}
		const edge = this.#railEdge();
		let best = 0;
		let bestDistance = Infinity;
		this.slides.forEach((slide, i) => {
			const distance = Math.abs(this.#edge(slide) - edge);
			if (distance < bestDistance) {
				bestDistance = distance;
				best = i;
			}
		});
		// Scrolled to the end with several slides in view: the last one counts as reached.
		if (this.#atEnd() && !this.#atStart() && this.scrolledByUser) best = Math.max(best, this.#lastReachable());
		this.#setIndex(best);
	}

	#lastReachable() {
		const edge = this.isRtl ? this.rail.getBoundingClientRect().left : this.rail.getBoundingClientRect().right;
		let last = this.index;
		this.slides.forEach((slide, i) => {
			const r = slide.getBoundingClientRect();
			if (this.isRtl ? r.left >= edge - 2 : r.right <= edge + 2) last = i;
		});
		return last;
	}

	#setIndex(index) {
		const previous = this.index;
		this.index = index;
		this.slides.forEach((slide, i) => slide.classList.toggle('is-current', i === index));
		[...(this.dots?.children || [])].forEach((dot, i) => {
			dot.classList.toggle('is-current', i === index);
			if (i === index) dot.setAttribute('aria-current', 'true');
			else dot.removeAttribute('aria-current');
		});
		const thumbs = [...(this.thumbs?.children || [])];
		thumbs.forEach((thumb, i) => {
			thumb.classList.toggle('is-current', i === index);
			if (i === index) thumb.setAttribute('aria-current', 'true');
			else thumb.removeAttribute('aria-current');
		});
		const current = thumbs[index];
		if (current && this.thumbs.scrollWidth > this.thumbs.clientWidth) {
			const t = this.thumbs.getBoundingClientRect();
			const c = current.getBoundingClientRect();
			this.thumbs.scrollBy({ left: c.left + c.width / 2 - (t.left + t.width / 2), behavior: reducedMotion() ? 'auto' : 'smooth' });
		}
		this.#updateArrows();
		if (previous !== index) this.emit('change', index, previous);
	}

	#updateArrows() {
		if (!this.prevButton || !this.rail) return;
		const loop = this.options.loop && this.slides.length > 1;
		const scrollable = this.rail.scrollWidth > this.rail.clientWidth + 2;
		// aria-disabled, not disabled: a focused arrow keeps focus at the end of the row.
		const set = (button, off) => (off ? button.setAttribute('aria-disabled', 'true') : button.removeAttribute('aria-disabled'));
		set(this.prevButton, !loop && (!scrollable || this.#atStart()));
		set(this.nextButton, !loop && (!scrollable || this.#atEnd()));
		this.root.classList.toggle('is-static', !scrollable);
	}

	/* ---------------------------------------------------------------- */

	#attach() {
		const on = (target, type, fn, opts) => {
			target.addEventListener(type, fn, opts);
			this.cleanups.push(() => target.removeEventListener(type, fn, opts));
		};
		on(this.rail, 'scroll', () => {
			cancelAnimationFrame(this.frame);
			this.frame = requestAnimationFrame(() => this.#sync());
		}, { passive: true });
		on(this.rail, 'scrollend', () => {
			if (this.scrolling) this.#scrollDone();
			else this.#sync();
		});
		// The user taking over ends a scroll started by goTo().
		const userScroll = () => {
			this.scrolledByUser = true;
			this.scrolling = false;
		};
		on(this.rail, 'pointerdown', userScroll, { passive: true });
		on(this.rail, 'wheel', userScroll, { passive: true });
		on(this.rail, 'touchstart', userScroll, { passive: true });
		on(this.root, 'keydown', (event) => {
			if (event.defaultPrevented || event.target.closest?.(TYPING)) return;
			const back = this.isRtl ? 'ArrowRight' : 'ArrowLeft';
			const forward = this.isRtl ? 'ArrowLeft' : 'ArrowRight';
			if (event.key === back) this.prev();
			else if (event.key === forward) this.next();
			else return;
			event.preventDefault();
		});
		if (typeof ResizeObserver !== 'undefined') {
			const observer = new ResizeObserver(() => this.#updateArrows());
			observer.observe(this.rail);
			this.cleanups.push(() => observer.disconnect());
		}
		if (this.options.mouseDrag) this.#mouseDrag(on);
	}

	/** Drag with the mouse; a drag never counts as a click on a link inside. */
	#mouseDrag(on) {
		let drag = null;
		let suppress = false;
		const view = this.root.ownerDocument.defaultView || window;

		const move = (event) => {
			if (!drag || event.pointerId !== drag.id) return;
			const dx = event.clientX - drag.x;
			if (!drag.moved && Math.abs(dx) < 6) return;
			if (!drag.moved) {
				drag.moved = true;
				this.root.classList.add('is-dragging');
			}
			this.rail.scrollLeft = drag.scroll - dx;
		};

		// Window listeners exist only while a drag is going on.
		const stop = () => {
			view.removeEventListener('pointermove', move);
			view.removeEventListener('pointerup', end);
			view.removeEventListener('pointercancel', end);
		};

		const end = (event) => {
			if (!drag || event.pointerId !== drag.id) return;
			stop();
			const { moved, from } = drag;
			const dx = event.clientX - drag.x;
			drag = null;
			if (!moved || !this.rail) return;
			suppress = true;
			setTimeout(() => (suppress = false), 0);
			this.root.classList.remove('is-dragging');
			// Settle on the slide the drag was heading for.
			this.#sync();
			const forward = this.isRtl ? dx > 0 : dx < 0;
			let target = this.index;
			if (Math.abs(dx) > 40 && target === from) target += forward ? 1 : -1;
			this.goTo(target);
		};

		this.cleanups.push(stop);
		on(this.rail, 'pointerdown', (event) => {
			if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest?.(TYPING)) return;
			drag = { x: event.clientX, scroll: this.rail.scrollLeft, moved: false, id: event.pointerId, from: this.index };
			view.addEventListener('pointermove', move);
			view.addEventListener('pointerup', end);
			view.addEventListener('pointercancel', end);
		});
		on(this.rail, 'click', (event) => {
			if (!suppress) return;
			suppress = false;
			event.preventDefault();
			event.stopPropagation();
		}, true);
		on(this.rail, 'dragstart', (event) => {
			if (event.target.closest?.('a, img')) event.preventDefault();
		});
	}

	/** Remove everything the slider added. */
	destroy() {
		if (!this.root) return;
		for (const cleanup of this.cleanups) cleanup();
		this.cleanups = [];
		clearTimeout(this.scrollTimer);
		cancelAnimationFrame(this.frame);
		this.scrolling = false;
		for (const el of this.added) el.remove();
		this.added = [];
		for (const slide of this.slides || []) {
			slide.classList.remove('peekbox-slider__slide', 'is-current');
			for (const name of ['role', 'aria-roledescription', 'aria-label']) slide.removeAttribute(name);
		}
		if (this.createdRail) {
			this.rail.replaceWith(...this.rail.childNodes);
		} else if (this.rail.getAttribute('tabindex') === '0') {
			this.rail.removeAttribute('tabindex');
		}
		for (const [name, value] of this.originalAttrs) {
			if (value === null) this.root.removeAttribute(name);
			else this.root.setAttribute(name, value);
		}
		if (!this.hadClass) this.root.classList.remove('peekbox-slider');
		this.root.classList.remove('is-rtl', 'is-static', 'is-dragging');
		delete this.root.peekboxSlider;
		this.root = null;
		this.rail = null;
		this.emit('destroy');
		this.clear();
	}
}
