/**
 * Event handling shared by Peekbox and Slider.
 * Listeners receive the instance first: on('change', (viewer, item) => …).
 */
export default class Emitter {
	#listeners = new Map();

	/** Listen to one event or several ('open close') or '*' for every event. Returns an "off" function. */
	on(names, listener) {
		if (typeof listener !== 'function') return () => {};
		for (const name of String(names).split(/\s+/).filter(Boolean)) {
			if (!this.#listeners.has(name)) this.#listeners.set(name, new Set());
			this.#listeners.get(name).add(listener);
		}
		return () => this.off(names, listener);
	}

	/** Listen once. */
	once(names, listener) {
		const off = this.on(names, (...args) => {
			off();
			listener(...args);
		});
		return off;
	}

	/** Remove a listener; without one, remove every listener for those events. */
	off(names, listener) {
		for (const name of String(names).split(/\s+/).filter(Boolean)) {
			if (listener) this.#listeners.get(name)?.delete(listener);
			else this.#listeners.delete(name);
		}
	}

	/** Remove every listener. */
	clear() {
		this.#listeners.clear();
	}

	/** Call the listeners. A listener that throws is reported and does not stop the others. */
	emit(name, ...args) {
		const run = (set, withName) => {
			for (const listener of [...(set || [])]) {
				try {
					if (withName) listener(this, name, ...args);
					else listener(this, ...args);
				} catch (error) {
					setTimeout(() => {
						throw error;
					});
				}
			}
		};
		run(this.#listeners.get(name), false);
		run(this.#listeners.get('*'), true);
	}

	/** Add listeners from an { event: fn } object (the `on` option). */
	listen(map) {
		if (!map || typeof map !== 'object') return;
		for (const [name, listener] of Object.entries(map)) this.on(name, listener);
	}
}
