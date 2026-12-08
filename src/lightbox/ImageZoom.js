/**
 * Zoom, pan, rotate and flip for one image inside a box.
 *
 * The image is laid out at its "fit" size (as large as fits the box, never
 * upscaled) and centred; zoom and pan are a CSS transform on top:
 *   translate(x, y) scale(s · flipX, s · flipY) rotate(r)
 * s = 1 is the fit size. Pan is limited so the image never leaves a gap
 * at an edge it could cover.
 */
import { clamp } from '../core/dom.js';

export default class ImageZoom {
	constructor(box, img, { onChange } = {}) {
		this.box = box;
		this.img = img;
		this.onChange = onChange || (() => {});
		this.x = 0;
		this.y = 0;
		this.scale = 1;
		this.rotation = 0;
		this.flipX = 1;
		this.flipY = 1;
		this.fitW = 0;
		this.fitH = 0;
		this.layout();
	}

	get naturalWidth() {
		return this.img.naturalWidth || Number(this.img.getAttribute('width')) || this.box.clientWidth || 1;
	}

	get naturalHeight() {
		return this.img.naturalHeight || Number(this.img.getAttribute('height')) || this.box.clientHeight || 1;
	}

	/** Is the image turned on its side? */
	get sideways() {
		return Math.abs(this.rotation / 90) % 2 === 1;
	}

	/** Scale at which the image shows at its real pixel size. */
	get actualScale() {
		return this.fitW ? this.naturalWidth / this.fitW : 1;
	}

	/** Largest zoom allowed. */
	get maxScale() {
		return Math.max(this.actualScale, 1) * 2;
	}

	get isZoomed() {
		return this.scale > 1.01;
	}

	/** Can the image be shown larger than it is now? */
	get canZoomIn() {
		return this.scale < this.maxScale - 0.01;
	}

	/** Size the image to fit the box. Call after the box changes size. */
	layout() {
		const boxW = this.box.clientWidth;
		const boxH = this.box.clientHeight;
		if (!boxW || !boxH) return;
		const w = this.naturalWidth;
		const h = this.naturalHeight;
		// Turned sideways, the image's width runs along the box's height.
		const [roomW, roomH] = this.sideways ? [boxH, boxW] : [boxW, boxH];
		const fit = Math.min(roomW / w, roomH / h, 1);
		this.fitW = w * fit;
		this.fitH = h * fit;
		Object.assign(this.img.style, {
			width: `${this.fitW}px`,
			height: `${this.fitH}px`,
			left: `${(boxW - this.fitW) / 2}px`,
			top: `${(boxH - this.fitH) / 2}px`,
		});
		this.set({});
	}

	/** Pan limits for a given scale. */
	limits(scale = this.scale) {
		const [w, h] = this.sideways ? [this.fitH, this.fitW] : [this.fitW, this.fitH];
		return {
			x: Math.max(0, (w * scale - this.box.clientWidth) / 2),
			y: Math.max(0, (h * scale - this.box.clientHeight) / 2),
		};
	}

	/** Change the state and redraw. Pan is kept inside the limits. */
	set({ x = this.x, y = this.y, scale = this.scale, rotation = this.rotation, flipX = this.flipX, flipY = this.flipY }, animate = false) {
		this.scale = clamp(scale, 1, this.maxScale);
		this.rotation = rotation;
		this.flipX = flipX;
		this.flipY = flipY;
		const lim = this.limits();
		this.x = clamp(x, -lim.x, lim.x);
		this.y = clamp(y, -lim.y, lim.y);
		this.img.classList.toggle('is-animated', !!animate);
		// Flip after rotating, so "flip horizontally" always flips along the screen's axis.
		this.img.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.scale * this.flipX}, ${this.scale * this.flipY}) rotate(${this.rotation}deg)`;
		this.box.classList.toggle('is-zoomed', this.isZoomed);
		this.box.classList.toggle('can-zoom', !this.isZoomed && this.actualScale > 1.05);
		this.onChange(this);
	}

	/**
	 * Zoom to `scale`, keeping the point under (px, py) in place.
	 * px / py are client coordinates; without them the centre is kept.
	 */
	zoomTo(scale, px, py, animate = true) {
		const target = clamp(scale, 1, this.maxScale);
		const rect = this.box.getBoundingClientRect();
		const dx = px === undefined ? 0 : px - (rect.left + rect.width / 2);
		const dy = py === undefined ? 0 : py - (rect.top + rect.height / 2);
		const ratio = target / this.scale;
		this.set({ scale: target, x: dx - (dx - this.x) * ratio, y: dy - (dy - this.y) * ratio }, animate);
	}

	zoomBy(factor, px, py, animate = true) {
		this.zoomTo(this.scale * factor, px, py, animate);
	}

	/** Click / double-tap: fit ↔ real size (or 2× when the image is small). */
	toggle(px, py) {
		if (this.isZoomed) this.reset();
		else this.zoomTo(this.actualScale > 1.05 ? this.actualScale : 2, px, py);
	}

	/** Show at real pixel size (1:1), or back to fit. */
	toggleActualSize() {
		if (Math.abs(this.scale - this.actualScale) < 0.01 || this.actualScale <= 1) this.reset();
		else this.zoomTo(this.actualScale);
	}

	panBy(dx, dy) {
		this.set({ x: this.x + dx, y: this.y + dy });
	}

	rotate(degrees) {
		this.rotation += degrees;
		this.scale = 1;
		this.x = 0;
		this.y = 0;
		this.layout();
		this.set({}, true);
	}

	flip(axis) {
		if (axis === 'y') this.set({ flipY: -this.flipY }, true);
		else this.set({ flipX: -this.flipX }, true);
	}

	/** Next zoom level, one step per call: fit → real size (when larger) → largest → fit. */
	step(px, py) {
		const next = [this.actualScale, this.maxScale].find((s) => s > 1.05 && s > this.scale + 0.01);
		if (next) this.zoomTo(next, px, py);
		else this.reset();
	}

	/** Has the image been zoomed, rotated or flipped? */
	get isChanged() {
		return this.isZoomed || this.rotation % 360 !== 0 || this.flipX !== 1 || this.flipY !== 1;
	}

	/** Back to fit: zoom and pan only. */
	reset(animate = true) {
		this.set({ scale: 1, x: 0, y: 0 }, animate);
	}

	/** Back to how the image first appeared: zoom, pan, rotation and flips. */
	restore(animate = true) {
		const turned = this.sideways;
		this.rotation = 0;
		this.flipX = 1;
		this.flipY = 1;
		this.scale = 1;
		this.x = 0;
		this.y = 0;
		if (turned) this.layout();
		this.set({}, animate);
	}
}
