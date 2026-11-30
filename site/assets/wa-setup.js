import { getDefaultIconFamily, getDefaultIconVariant, getIconFolder, registerIconLibrary } from 'webawesome';
import icons from './icons.js';

registerIconLibrary('default', {
  resolver: (name, family, variant) => {
    const folder = getIconFolder(name, family || getDefaultIconFamily(), variant || getDefaultIconVariant());
    const svg = icons[`${folder}/${name}`];
    return svg ? `data:image/svg+xml,${encodeURIComponent(svg)}` : '';
  },
});

// Loaded only once the library above is in place, so no icon asks the old one first.
await import('webawesome/loader');
