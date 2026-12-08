/** Line icons on a 24px grid; colour and stroke come from CSS (currentColor). */
const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;

export const icons = {
	close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
	prev: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
	next: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
	zoomIn: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M8 10.5h5M10.5 8v5"/>'),
	zoomOut: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M8 10.5h5"/>'),
	actualSize: svg('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M8 10l1.5-1v6M14.5 10l1.5-1v6M12 11v.01M12 14v.01"/>'),
	rotateLeft: svg('<path d="M4.5 9.5A8 8 0 1 1 6 16.5"/><path d="M4 4.5v5h5"/>'),
	rotateRight: svg('<path d="M19.5 9.5A8 8 0 1 0 18 16.5"/><path d="M20 4.5v5h-5"/>'),
	flipH: svg('<path d="M12 3v18M9 6.5L4 17h5zM15 6.5L20 17h-5z"/>'),
	flipV: svg('<path d="M3 12h18M6.5 9L17 4v5zM6.5 15L17 20v-5z"/>'),
	zoom: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M10.5 7.5v6M8.5 9.5l2-2 2 2"/>'),
	reset: svg('<path d="M4.5 12A7.5 7.5 0 1 0 7 6.4"/><path d="M4.5 4v4.5H9"/><circle cx="12" cy="12" r="1.6"/>'),
	fullscreen: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
	exitFullscreen: svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
	download: svg('<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>'),
	play: svg('<path d="M8 5.5v13l10.5-6.5z"/>'),
	pause: svg('<path d="M8.5 5.5v13M15.5 5.5v13"/>'),
	thumbnails: svg('<rect x="3.5" y="4" width="17" height="10" rx="1.5"/><path d="M4 18.5h3M10.5 18.5h3M17 18.5h3"/>'),
	video: svg('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/>'),
	document: svg('<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3.5V8h4.5M9 12.5h6M9 16h6"/>'),
	page: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 8.5h17"/>'),
};
