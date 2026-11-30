import { registerIconLibrary } from '@awesome.me/webawesome/dist/components/icon/library.js';
import defaultLibrary, { getIconFolder } from '@awesome.me/webawesome/dist/components/icon/library.default.js';
import { getDefaultIconFamily, getDefaultIconVariant } from '@awesome.me/webawesome/dist/components/icon/library.config.js';
import icons from '/assets/icons.js';

registerIconLibrary('default', {
  resolver: (name, family, variant) => {
    const folder = getIconFolder(name, family || getDefaultIconFamily(), variant || getDefaultIconVariant());
    const svg = icons[`${folder}/${name}`];
    return svg ? `data:image/svg+xml,${encodeURIComponent(svg)}` : '';
  },
  mutator: defaultLibrary.mutator,
});
