import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { mkdir, readdir, copyFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const source = dirname(require.resolve('@mediapipe/selfie_segmentation/package.json'));
const target = new URL('../public/segmentation/0.1.1675465747/', import.meta.url);
await mkdir(target, { recursive: true });
for (const file of await readdir(source)) {
  if (/\.(js|wasm|data|tflite|binarypb)$/.test(file)) await copyFile(join(source, file), new URL(file, target));
}
console.log('Camera effects runtime and models copied for same-origin serving.');
