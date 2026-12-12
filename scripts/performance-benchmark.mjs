// Node 24+ loader keeps the benchmark on the exact TypeScript kernels used by the app.
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cpus, platform, arch } from 'node:os';
import { execFileSync } from 'node:child_process';
const baseline = process.argv.includes('--baseline');
const playbackUrl = new URL(
  '../src/core/animation/playback.ts',
  import.meta.url,
).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith('.') &&
      context.parentURL &&
      !/\.[a-z]+$/i.test(specifier)
    ) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(candidate)) return nextResolve(candidate.href, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.ts'))
      return {
        format: 'module',
        source: stripTypeScriptTypes(
          baseline && url === playbackUrl
            ? execFileSync(
                'git',
                ['show', 'HEAD:src/core/animation/playback.ts'],
                { encoding: 'utf8' },
              )
            : readFileSync(fileURLToPath(url), 'utf8'),
        ),
        shortCircuit: true,
      };
    return nextLoad(url, context);
  },
});
const { frameAt, createPlaybackSampler } =
  await import('../src/core/animation/playback.ts');
const { autoSlice } = await import('../src/core/sprite/auto-slice.ts');
const { crop, resize } = await import('../src/core/image/transform.ts');
const { removeBackground } =
  await import('../src/core/image/remove-background.ts');
const { createByteLru } =
  await import('../src/infrastructure/workers/byte-lru.ts');
const results = [];
let checksum = 0;
function consume(value) {
  if (typeof value === 'number') checksum = (checksum + value) >>> 0;
}
function measure(name, action, repeats = 5) {
  consume(action());
  const samples = [];
  const before = process.memoryUsage();
  for (let index = 0; index < repeats; index++) {
    const start = performance.now();
    consume(action());
    samples.push(performance.now() - start);
  }
  const after = process.memoryUsage();
  samples.sort((a, b) => a - b);
  results.push({
    name,
    repeats,
    medianMs: +samples[Math.floor(samples.length / 2)].toFixed(3),
    maxMs: +Math.max(...samples).toFixed(3),
    rssDeltaBytes: after.rss - before.rss,
    arrayBufferDeltaBytes: after.arrayBuffers - before.arrayBuffers,
  });
}
const width = 4096,
  height = 4096;
const image = {
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
};
for (let row = 0; row < 32; row++)
  for (let column = 0; column < 32; column++)
    for (let y = 0; y < 64; y++) {
      const offset = ((row * 128 + y + 16) * width + column * 128 + 16) * 4;
      for (let x = 0; x < 64; x++)
        image.data.set([80, 180, 40, 255], offset + x * 4);
    }
measure(
  '4096x4096 auto-slice / 1024 isolated 64x64 sprites',
  () => {
    if (autoSlice(image).length !== 1024) throw new Error('Lost regions');
  },
  3,
);
measure(
  '4096x4096 crop to 2048x2048',
  () => crop(image, { x: 1024, y: 1024, width: 2048, height: 2048 }),
  3,
);
measure(
  '4096x4096 nearest resize to 2048x2048',
  () => resize(image, 2048, 2048, 'nearest'),
  3,
);
measure(
  '4096x4096 global background removal',
  () =>
    removeBackground(image, { color: [0, 0, 0], tolerance: 0, mode: 'global' }),
  3,
);
const durations = Array.from({ length: 4096 }, (_, i) => 30 + (i % 7));
measure(
  '10000 variable-duration samples / 4096 entries',
  () => {
    let sum = 0;
    for (let i = 0; i < 10000; i++)
      sum += frameAt(i * 16.67, 4096, 12, 'ping-pong', durations).index;
    return sum;
  },
  3,
);
if (createPlaybackSampler) {
  const sampler = createPlaybackSampler(4096, 12, 'ping-pong', durations);
  measure(
    '10000 prepared variable-duration samples / 4096 entries',
    () => {
      let sum = 0;
      for (let i = 0; i < 10000; i++) sum += sampler.sample(i * 16.67).index;
      return sum;
    },
    3,
  );
}
let disposed = 0;
const cache = createByteLru({
  maxBytes: 64 * 1024 * 1024,
  sizeOf: (value) => value.bytes,
  dispose: () => disposed++,
});
measure('LRU 10000 frame allocations / simulated 1MiB entries', () => {
  for (let i = 0; i < 10000; i++) cache.set(String(i), { bytes: 1024 * 1024 });
});
const retainedCacheBytes = cache.bytes;
cache.clear();
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      playback: baseline ? 'HEAD baseline' : 'working tree',
      checksum,
      platform: platform(),
      arch: arch(),
      cpu: cpus()[0]?.model,
      fixtureBytes: image.data.byteLength,
      results,
      cache: { retainedCacheBytes, afterDisposeBytes: cache.bytes, disposed },
      notes:
        'Node CPU kernels; RSS deltas include garbage collector timing. No decode/GPU/whole-browser peak-memory claim.',
    },
    null,
    2,
  ),
);
