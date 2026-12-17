import fs from 'fs';
import path from 'path';
import { generateImageFileString } from 'swipl-wasm/dist/generateImage';

const nm = process.argv.find((name) => name.startsWith('--name='))?.slice(7).split('.')[0] ?? 'eye';

// Fetches the Prolog source of the release named in package.json. A failed
// download stops the build, instead of building an image without the reasoner.
async function source(url: string) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      // eslint-disable-next-line no-await-in-loop
      return await res.text();
    } catch (e) {
      if (attempt === 3) {
        throw new Error(`Could not fetch ${url}: ${e}`);
      }
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => { setTimeout(resolve, 5000 * attempt); });
    }
  }
}

async function main() {
  const { name } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json')).toString()).config[nm];
  const prolog = await source(`https://raw.githubusercontent.com/eyereasoner/${nm}/${name}/${nm.split('-')[0]}.pl`);
  fs.writeFileSync(path.join(__dirname, '..', 'lib', `${nm}.ts`), await generateImageFileString(prolog));
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e.message);
  process.exit(1);
});
