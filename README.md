# Peekbox

A dependency-free lightbox and slider for the web. Images, video files, YouTube, Vimeo, PDFs, web pages and HTML open in one accessible viewer built on the browser's own `<dialog>` element.

**Demos and docs:** https://bplugins.github.io/peekbox/

- Zoom, pan, rotate and flip images; pinch, swipe and pull to close on touch screens
- Thumbnails, a configurable toolbar, slideshow and full screen
- Keyboard support, focus kept in the dialog and returned on close, screen reader announcements
- Right-to-left layouts, translatable labels, light and dark themes, CSS variables
- HTML from page markup is cleaned, and iframes from markup are limited to known embeds
- An in-page slider built on native scrolling with snap points
- About 16 kB of JavaScript and 3.5 kB of CSS, gzipped; no dependencies

## Install

```sh
npm install github:bPlugins/peekbox
```

```js
import Peekbox, { Slider } from 'peekbox';
import 'peekbox/style.css';

Peekbox.bind('[data-peekbox]');
```

Without a build step, load `dist/peekbox.css` and `dist/peekbox.umd.js`; that sets `window.Peekbox` (the slider is `Peekbox.Slider`).

| File | Use it for |
| --- | --- |
| `dist/peekbox.js` | ES module, for bundlers |
| `dist/peekbox.umd.js` | Readable browser build; ship this one in WordPress plugins |
| `dist/peekbox.min.js` | The same, minified, with a source map |
| `dist/peekbox.css`, `dist/peekbox.min.css` | Styles |

## Usage

```html
<a href="photo-1.jpg" data-peekbox="trip" data-caption="Day one">
  <img src="photo-1-small.jpg" alt="Beach at sunrise">
</a>
<a href="https://www.youtube.com/watch?v=aqz-KE-bpKQ" data-peekbox="trip">Video</a>
<a href="#" data-src="#details" data-peekbox="trip">Details</a>
```

```js
// Links on the page; returns a function that removes the binding
const unbind = Peekbox.bind('[data-peekbox]', { transition: 'fade' });

// From code
Peekbox.open([{ src: 'a.jpg', caption: 'A' }, { src: 'b.jpg' }], { start: 1 });

// A slider: the element's children become the slides
new Slider('#photos', { thumbnails: 'strip' });
```

### Link attributes

`href` / `data-src`, `data-type` (`image`, `video`, `iframe`, `pdf`, `html`), `data-caption`, `data-thumb`, `data-alt`, `data-download`, `data-download-name`, `data-width`, `data-height`, `data-poster`, `data-srcset`, `data-sizes`.

Inside HTML shown in the viewer, `data-peekbox-no-drag` keeps drags on that element (a scrolling strip, a map) from changing items or closing the viewer.

### Main options

| Option | Default | |
| --- | --- | --- |
| `theme` | `'dark'` | `'dark'`, `'light'` or `'auto'` |
| `transition` | `'slide'` | `'slide'`, `'fade'` or `'none'` |
| `toolbar` | `{ start: ['counter'], center: [], end: ['zoomIn', 'zoomOut', 'fullscreen', 'slideshow', 'thumbnails', 'close'] }` | Button names per group; also `zoom`, `reset`, `actualSize`, `rotateLeft`, `rotateRight`, `flipH`, `flipV`, `download` |
| `buttons` | `{}` | Your own buttons: `{ name: { label, icon, onClick } }` |
| `thumbnails` | `{ style: 'strip', open: true, minItems: 2 }` | `false` to turn off |
| `slideshow` | `{ interval: 4000, autostart: false }` | |
| `imageClick` / `wheel` | `'zoom'` / `'zoom'` | What a click and the wheel do |
| `dir` | `'auto'` | `'ltr'`, `'rtl'` or follow the page |
| `hash` | `false` | Give the open item an address (`#trip-2`) that can be linked to; Back closes the viewer |
| `parent` | `<body>` | Where the viewer is placed: an element, a shadow root or a function |
| `sanitize` | `'markup'` | Which HTML is cleaned: from markup, all (`true`), none (`false`) or your function |
| `frameHosts` | YouTube, Vimeo, Google Maps embeds | What iframes from markup may load; `'*'` for any |
| `labels` | English | Every word the viewer uses |
| `on` | `{}` | `open`, `change`, `load`, `close`, `destroy` |

The full list, events, methods and CSS variables are in the [docs](https://bplugins.github.io/peekbox/docs.html).

## Security

Peekbox treats page markup as untrusted and JavaScript as trusted. HTML from `data-*` attributes is cleaned with an allowlist (no scripts, event handlers, styles, forms or frames; only `http(s)`, `mailto:` and `tel:` links). Iframes from markup may load the YouTube, Vimeo and Google Maps embed addresses and PDFs from your own site; other pages must be listed in `frameHosts`. Unsafe schemes such as `javascript:` are refused for every address, after parsing. Player messages go only to the player's exact origin.

## WordPress

Peekbox loads nothing from other sites and ships readable source next to the minified files. Copy `dist/peekbox.umd.js` and `dist/peekbox.css` into your plugin and register them under the shared handle `peekbox`:

```php
wp_register_style( 'peekbox', plugins_url( 'vendor/peekbox/peekbox.css', __FILE__ ), array(), '1.1.1' );
wp_register_script( 'peekbox', plugins_url( 'vendor/peekbox/peekbox.umd.js', __FILE__ ), array(), '1.1.1', array( 'in_footer' => true ) );
```

If two plugins bundle different versions, the newer one stays on `window.Peekbox`; `Peekbox.noConflict()` returns the other. Escape attributes in PHP (`esc_url()`, `esc_attr()`).

When several plugins ship Peekbox, register the handle only if it is free (`if ( ! wp_script_is( 'peekbox', 'registered' ) )`), so one copy serves them all. In blocks built with `@wordpress/scripts`, map the `peekbox` import to the `Peekbox` global with `DependencyExtractionWebpackPlugin` and add `"peekbox"` to `style` in `block.json`.

Give your lightbox its own `className` and `groupAttr`, and write your CSS overrides under that class, so you never restyle or capture another plugin's lightbox. To show HTML your plugin rendered itself (a player, a card) from a `data-*` attribute, pass a `sanitize` function that lets through only the exact HTML you rendered for that link; hand-written links stay cleaned. The [docs](https://bplugins.github.io/peekbox/docs.html#wordpress) have the code for each, and for placing the lightbox in a shadow root.

### External services

Peekbox contacts a service only when a visitor opens an item that points to it: YouTube (privacy-enhanced mode, `youtube-nocookie.com`), Vimeo (with Do Not Track) or Google Maps. Plugins that can show such items should list them in their readme. See the [docs](https://bplugins.github.io/peekbox/docs.html#services) for terms and privacy links.

## Browser support

Current Chrome, Edge, Firefox and Safari 16 or later.

## Development

```sh
npm install
npm run build        # dist/
npm run check        # release checks (license line, no remote code, readable builds)
npm run site:dev     # demo site with live reload
```

## License

MIT © bPlugins
