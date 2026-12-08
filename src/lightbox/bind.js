/**
 * Opening the viewer from links on the page, with one delegated click
 * listener per root (document, or a container you pass).
 *
 *   const unbind = Peekbox.bind('[data-peekbox]', options);
 *   Peekbox.bind(container, 'a.zoom', options);
 */
import { hasDOM } from '../core/dom.js';
import Peekbox, { parseHash } from './Peekbox.js';

const roots = new Map(); // root → { bindings: Set, listener }
let watchingHash = false;

/** The links in `group` for a binding, in page order. */
function groupList(doc, binding, group) {
	const attr = binding.options.groupAttr || 'data-peekbox';
	return [...doc.querySelectorAll(binding.selector)].filter((el) => el.getAttribute(attr) === group);
}

/** With `hash: true`, an address like #gallery-3 opens item 3 of that gallery. */
function openFromHash(open) {
	const target = parseHash(location.hash);
	if (!target || Peekbox.current()) return;
	for (const [root, entry] of roots) {
		for (const binding of entry.bindings) {
			if (binding.options.hash !== true) continue;
			const doc = root.nodeType === 9 ? root : root.ownerDocument || document;
			const list = groupList(doc, binding, target.name).filter((el) => !root.contains || root === doc || root.contains(el));
			const trigger = list[target.index];
			if (!trigger) continue;
			open(list, { ...binding.options, hash: target.name, start: target.index, trigger });
			return;
		}
	}
}

function watchHash(open) {
	const check = () => openFromHash(open);
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check, { once: true });
	else setTimeout(check, 0);
	if (!watchingHash) {
		watchingHash = true;
		window.addEventListener('hashchange', check);
	}
}

function onClick(root, event, open) {
	if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
	const entry = roots.get(root);
	if (!entry) return;
	const start = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
	if (!start) return;
	// The most recent binding wins when several match.
	for (const binding of [...entry.bindings].reverse()) {
		const trigger = start.closest(binding.selector);
		if (!trigger || (root.contains && !root.contains(trigger))) continue;
		if (trigger.closest('.peekbox')) return;
		event.preventDefault();
		const attr = binding.options.groupAttr || 'data-peekbox';
		const group = trigger.getAttribute(attr);
		let list = [trigger];
		if (group) {
			list = groupList(trigger.ownerDocument || document, binding, group);
			if (!list.includes(trigger)) list = [trigger];
		}
		const options = { ...binding.options, start: list.indexOf(trigger), trigger };
		// hash: true names the address after the gallery; links without a group get none.
		if (options.hash === true) options.hash = group || false;
		open(list, options);
		return;
	}
}

/**
 * bind(selector, options) or bind(root, selector, options).
 * Returns a function that removes this binding.
 */
export function bind(open, ...args) {
	if (!hasDOM) return () => {};
	let [root, selector, options] = args;
	if (typeof root === 'string') {
		options = selector;
		selector = root;
		root = document;
	}
	if (!root || typeof root.addEventListener !== 'function' || typeof selector !== 'string' || !selector) return () => {};
	let entry = roots.get(root);
	if (!entry) {
		const listener = (event) => onClick(root, event, open);
		entry = { bindings: new Set(), listener };
		roots.set(root, entry);
		root.addEventListener('click', listener);
	}
	const binding = { selector, options: options || {} };
	entry.bindings.add(binding);
	if (binding.options.hash === true) watchHash(open);
	return () => removeBinding(root, binding);
}

function removeBinding(root, binding) {
	const entry = roots.get(root);
	if (!entry) return;
	entry.bindings.delete(binding);
	if (!entry.bindings.size) {
		root.removeEventListener('click', entry.listener);
		roots.delete(root);
	}
}

/** Remove bindings: all of them, those for a selector, or those for a selector on a root. */
export function unbind(selector, root) {
	for (const [r, entry] of [...roots]) {
		if (root && r !== root) continue;
		for (const binding of [...entry.bindings]) {
			if (!selector || binding.selector === selector) removeBinding(r, binding);
		}
	}
}

/** Is `el` matched by any binding? */
export function isBound(el) {
	for (const [r, entry] of roots) {
		for (const binding of entry.bindings) {
			if (el.matches?.(binding.selector) && (!r.contains || r.contains(el))) return true;
		}
	}
	return false;
}
