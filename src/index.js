import './peekbox.css';
import Peekbox, { VERSION } from './lightbox/Peekbox.js';
import { bind, unbind, isBound } from './lightbox/bind.js';
import Slider from './slider/Slider.js';
import { sanitizeHtml } from './core/sanitize.js';
import { icons } from './core/icons.js';

const open = (list, options) => new Peekbox(list, options);

Peekbox.bind = (...args) => bind(open, ...args);
Peekbox.unbind = unbind;
Peekbox.isBound = isBound;
Peekbox.Slider = Slider;
Peekbox.sanitizeHtml = sanitizeHtml;
Peekbox.icons = icons;

export default Peekbox;
export { Peekbox, Slider, sanitizeHtml, icons, VERSION };
