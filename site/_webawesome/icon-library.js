import { getDefaultIconFamily, getDefaultIconVariant, getIconFolder, registerIconLibrary } from '@awesome.me/webawesome';
import icons from '/assets/icons.js';

registerIconLibrary('default', {
  resolver: (name, family, variant) => {
    const folder = getIconFolder(name, family || getDefaultIconFamily(), variant || getDefaultIconVariant());
    const svg = icons[`${folder}/${name}`];
    return svg ? `data:image/svg+xml,${encodeURIComponent(svg)}` : '';
  },
});
