import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const UNSTAMPED_VERSION = 'unstamped';

export function hashAssetVersion(content) {
  return createHash('sha256').update(content).digest('hex').slice(0, 10);
}

export async function stampAssetVersions(pages, versionsByAddress) {
  for (const { outputPath, content } of pages) {
    let stampedContent = content;
    for (const [address, version] of Object.entries(versionsByAddress)) {
      stampedContent = stampedContent.replaceAll(`${address}?v=${UNSTAMPED_VERSION}`, `${address}?v=${version}`);
    }
    if (stampedContent.includes(`?v=${UNSTAMPED_VERSION}`)) {
      throw new Error(`Asset versions: ${outputPath} still loads a script at ?v=${UNSTAMPED_VERSION}. Its address in site/_includes/base.njk should be /assets/icons.js or /assets/webawesome.js.`);
    }
    if (stampedContent !== content) await writeFile(outputPath, stampedContent);
  }
}
