// Lighter copies of the museum's photos, made while the site is built, so a
// phone never downloads a picture made for a wall. The originals in
// public/images stay as they are; photos added later through the editor get
// their copies on the next build. In `npm run dev` the originals are served.
//
// The site reads the result through `virtual:light-photos`:
//   { 'images/x.jpg': [1600, [480, 960, 1600]] }   (its width, its copies)
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const WIDTHS = [480, 960, 1600];
const LOOK = { quality: 80, smartSubsample: true, effort: 4 };
const KEPT = 'node_modules/.cache/light-photos'; // so only new photos cost a build any time
const NAME = 'virtual:light-photos';
export const copyOf = (name, width) => `images/light/${name.replace(/\.\w+$/, '')}-${width}.webp`;

export default function lightPhotos() {
  let building = false,
    list;
  const read = () =>
    (list ??= (async () => {
      const names = (await readdir('public/images')).filter((n) => /\.(jpe?g|png|webp)$/i.test(n)).sort();
      return Promise.all(
        names.map(async (name) => {
          const { width, height, orientation } = await sharp(`public/images/${name}`).metadata(),
            wide = orientation >= 5 ? height : width;
          // Never larger than the photo itself.
          return { name, wide, sizes: [...new Set(WIDTHS.map((w) => Math.min(w, wide)))] };
        }),
      );
    })());
  return {
    name: 'light-photos',
    config: (_, { command }) => {
      building = command === 'build';
    },
    resolveId: (id) => (id === NAME ? `\0${NAME}` : null),
    async load(id) {
      if (id !== `\0${NAME}`) return null;
      const made = building ? await read() : [];
      return `export default ${JSON.stringify(Object.fromEntries(made.map((p) => [`images/${p.name}`, [p.wide, p.sizes]])))}`;
    },
    async generateBundle() {
      const jobs = (await read()).flatMap((p) => p.sizes.map((width) => ({ ...p, width })));
      await mkdir(KEPT, { recursive: true }).catch(() => {});
      // Encoding is hard work: a few at a time.
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let job = jobs.pop(); job; job = jobs.pop()) {
            const photo = await readFile(`public/images/${job.name}`),
              key = createHash('sha1').update(photo).update(JSON.stringify([job.width, LOOK])).digest('hex'),
              kept = `${KEPT}/${key}.webp`;
            const source = await readFile(kept).catch(async () => {
              const made = await sharp(photo).rotate().resize(job.width).webp(LOOK).toBuffer();
              await writeFile(kept, made).catch(() => {});
              return made;
            });
            this.emitFile({ type: 'asset', fileName: copyOf(job.name, job.width), source });
          }
        }),
      );
    },
  };
}
