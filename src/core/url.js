/**
 * URL checks. Everything is decided on the parsed URL, never on the raw
 * string, so tricks like "java\tscript:" or "//evil.example" can't slip past.
 */

const DUMMY_BASE = 'https://x.invalid/';

/** Parse `value` (relative URLs allowed). Returns { url, value } or null. */
export function parseUrl(value) {
	if (typeof value !== 'string') return null;
	// Browsers drop control characters and spaces at the edges before parsing.
	const clean = value.replace(/^[\u0000- ]+|[\u0000- ]+$/g, '');
	if (!clean) return null;
	try {
		return { url: new URL(clean, DUMMY_BASE), value: clean };
	} catch {
		return null;
	}
}

const RASTER_DATA = /^data:image\/(?:png|jpe?g|gif|webp|avif)[;,]/i;

/** A URL that is fine to load as media: http(s), relative, blob: or a raster data: image. */
export function isSafeUrl(value) {
	const parsed = parseUrl(value);
	if (!parsed) return false;
	const { protocol } = parsed.url;
	if (protocol === 'http:' || protocol === 'https:' || protocol === 'blob:') return true;
	return protocol === 'data:' && RASTER_DATA.test(parsed.value);
}

/** A URL that is fine for a download link: http(s), relative or a raster data: image. */
export function isSafeDownloadUrl(value) {
	const parsed = parseUrl(value);
	if (!parsed) return false;
	const { protocol } = parsed.url;
	if (protocol === 'http:' || protocol === 'https:') return true;
	return protocol === 'data:' && RASTER_DATA.test(parsed.value);
}

/** Resolve `value` against the page (or `base`). Returns '' for unparsable input. */
export function resolveUrl(value, base) {
	try {
		return new URL(value, base || (typeof document !== 'undefined' ? document.baseURI : DUMMY_BASE)).href;
	} catch {
		return '';
	}
}

/** True when `value` points at the page's own origin. */
export function isSameOrigin(value, base) {
	if (typeof location === 'undefined') return false;
	const href = resolveUrl(value, base);
	if (!href) return false;
	try {
		return new URL(href).origin === location.origin;
	} catch {
		return false;
	}
}

/**
 * Frames that items from page markup may load, as "host" or "host/path"
 * entries. Path entries match that path and anything below it.
 */
export const DEFAULT_FRAME_HOSTS = [
	'www.youtube-nocookie.com/embed',
	'www.youtube.com/embed',
	'player.vimeo.com/video',
	'www.google.com/maps/embed',
	'maps.google.com/maps',
];

/**
 * May `value` be shown in an iframe? http(s) only; `hosts` is a list of
 * "host" / "host/path" entries or '*'. The page's own origin counts only with
 * `sameOrigin: true` or when it is listed (e.g. location.host).
 */
export function isFrameAllowed(value, hosts = DEFAULT_FRAME_HOSTS, { sameOrigin = false } = {}) {
	const href = resolveUrl(value);
	if (!href) return false;
	let url;
	try {
		url = new URL(href);
	} catch {
		return false;
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
	if (hosts === '*' || (sameOrigin && isSameOrigin(href))) return true;
	const list = Array.isArray(hosts) ? hosts : [hosts];
	const host = url.hostname.toLowerCase();
	const hostWithPort = url.host.toLowerCase();
	return list.some((entry) => {
		if (entry === '*') return true;
		if (typeof entry !== 'string' || !entry) return false;
		const slash = entry.indexOf('/');
		const entryHost = (slash === -1 ? entry : entry.slice(0, slash)).toLowerCase();
		if (entryHost !== host && entryHost !== hostWithPort) return false;
		if (slash === -1) return true;
		const path = entry.slice(slash).replace(/\/+$/, '');
		return url.pathname === path || url.pathname.startsWith(`${path}/`);
	});
}

/* ------------------------------------------------------------------ */
/* Video services                                                      */
/* ------------------------------------------------------------------ */

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be']);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
const ID = /^[\w-]{6,20}$/;

/** Work out the YouTube or Vimeo video behind a link: { service, id, start } or null. */
export function videoService(value) {
	const parsed = parseUrl(value);
	if (!parsed || !/^https?:$/.test(parsed.url.protocol)) return null;
	const { url } = parsed;
	const host = url.hostname.toLowerCase();
	const hostWithPort = url.host.toLowerCase();
	const parts = url.pathname.split('/').filter(Boolean);

	if (YT_HOSTS.has(host)) {
		let id = '';
		if (host === 'youtu.be') id = parts[0];
		else if (parts[0] === 'watch') id = url.searchParams.get('v');
		else if (['embed', 'shorts', 'live', 'v'].includes(parts[0])) id = parts[1];
		if (!id || !ID.test(id)) return null;
		const t = url.searchParams.get('t') || url.searchParams.get('start') || '';
		const start = /^\d+$/.test(t) ? Number(t) : timeToSeconds(t);
		return { service: 'youtube', id, start };
	}

	if (VIMEO_HOSTS.has(host)) {
		const numeric = parts.filter((p) => /^\d+$/.test(p));
		if (!numeric.length) return null;
		// vimeo.com/123/abcdef (unlisted) carries a hash after the id.
		const at = parts.indexOf(numeric[0]);
		const hash = url.searchParams.get('h') || (/^[\da-f]{6,}$/i.test(parts[at + 1] || '') ? parts[at + 1] : '');
		return { service: 'vimeo', id: numeric[0], hash, start: 0 };
	}
	return null;
}

function timeToSeconds(text) {
	const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(text || '');
	if (!m || !text) return 0;
	return (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0);
}

/** The embed address for a YouTube / Vimeo video (privacy-friendly hosts). */
export function videoEmbedUrl(video, { autoplay = true } = {}) {
	if (!video) return '';
	if (video.service === 'youtube') {
		const q = new URLSearchParams({ rel: '0', playsinline: '1', enablejsapi: '1' });
		if (autoplay) q.set('autoplay', '1');
		if (video.start) q.set('start', String(video.start));
		return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}?${q}`;
	}
	if (video.service === 'vimeo') {
		const q = new URLSearchParams({ dnt: '1' });
		if (video.hash) q.set('h', video.hash);
		if (autoplay) q.set('autoplay', '1');
		return `https://player.vimeo.com/video/${encodeURIComponent(video.id)}?${q}`;
	}
	return '';
}

const PLAYER_ORIGINS = {
	youtube: 'https://www.youtube-nocookie.com',
	vimeo: 'https://player.vimeo.com',
};

/** Pause a YouTube / Vimeo player in `frame`; the message goes only to that player's origin. */
export function pauseEmbeddedPlayer(frame, service) {
	const origin = PLAYER_ORIGINS[service];
	if (!origin || !frame?.contentWindow) return;
	const message =
		service === 'youtube'
			? JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] })
			: JSON.stringify({ method: 'pause' });
	try {
		frame.contentWindow.postMessage(message, origin);
	} catch {
		/* the frame went away */
	}
}
