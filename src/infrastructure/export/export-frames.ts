import { groupExportFrames } from '../../core/export/grouping';
import { gifSequence } from '../../core/export/gif-sequence';
import {
  MAX_EXPORT_BYTES,
  MAX_EXPORT_WORK_PIXELS,
  throwIfAborted,
  validateSettings,
  type ExportAdapter,
  type ExportOptions,
  type ExportRequest,
  type ExportResult,
} from '../../core/export/export-settings';
import {
  calculateLayout,
  frameSize,
  scaledSize,
  textureSize,
  validateFrames,
} from '../../core/export/layout';
import { exportMetadata } from '../../core/export/metadata';
import { exportBasename, frameFilename } from '../../core/export/naming';
import { validateImageDimensions } from '../../core/image/image-validation';
import type { Frame } from '../../core/models/frame';
import { createPixelJobs } from '../workers/pixel-jobs';
import { createWorkerCodec } from './worker-codec';

function validateRequest(request: ExportRequest) {
  const { settings, frames, assets, animation } = request;
  validateSettings(settings);
  validateFrames(frames);
  const sources = new Set(assets.map((asset) => asset.id));
  if (frames.some((frame) => !sources.has(frame.sourceAssetId)))
    throw new Error('A selected frame references a missing source image.');
  for (const frame of frames) scaledSize(frameSize(frame), settings.scale);
  if (isAnimated(settings.format)) {
    if (
      !animation ||
      !Number.isFinite(animation.fps) ||
      animation.fps < 1 ||
      animation.fps > 60 ||
      !['loop', 'once', 'ping-pong'].includes(animation.loopMode)
    )
      throw new Error(
        'Choose a saved animation with valid playback settings for animated export.',
      );
    if (
      animation.frameDurationsMs &&
      (animation.frameDurationsMs.length !== animation.frameIds.length ||
        animation.frameDurationsMs.some(
          (duration) =>
            !Number.isInteger(duration) || duration < 1 || duration > 60000,
        ))
    )
      throw new Error('Invalid animation frame durations.');
    if (
      animation.frameIds.length !== frames.length ||
      animation.frameIds.some((id, i) => frames[i]!.id !== id)
    )
      throw new Error(
        'Animation frames must match the saved animation sequence.',
      );
  }
}
function isAnimated(format: string) {
  return format === 'gif' || format === 'apng' || format === 'animated-webp';
}
function prepareRequest(request: ExportRequest): ExportRequest {
  return { ...request, frames: groupExportFrames(request).frames };
}
/** Format-specific output dimensions, independent of display DPI. */
export function describeExport(request: ExportRequest) {
  request = prepareRequest(request);
  validateRequest(request);
  const { frames, settings, animation } = request;
  if (settings.format === 'sheet' || settings.format === 'json') {
    const layout = calculateLayout(
      frames,
      settings,
      groupExportFrames(request).groups,
    );
    return {
      width: layout.width,
      height: layout.height,
      frameCount: frames.length,
      files: 1,
    };
  }
  const sizes = frames.map((frame) =>
    scaledSize(frameSize(frame), settings.scale),
  );
  const size =
    settings.format === 'png' || settings.format === 'webp'
      ? sizes[0]!
      : {
          width: Math.max(...sizes.map((s) => s.width)),
          height: Math.max(...sizes.map((s) => s.height)),
        };
  const output = textureSize(size, settings);
  validateImageDimensions(output.width, output.height);
  const sequenceCount =
    isAnimated(settings.format) && animation
      ? gifSequence(frames.length, animation.loopMode).length
      : frames.length;
  const work = isAnimated(settings.format)
    ? output.width * output.height * sequenceCount
    : sizes.reduce((sum, s) => {
        const padded = textureSize(s, settings);
        return sum + padded.width * padded.height;
      }, 0);
  if (work > MAX_EXPORT_WORK_PIXELS)
    throw new Error(
      'The scaled export exceeds the 128 million pixel work limit. Reduce scale or select fewer frames.',
    );
  return {
    ...output,
    frameCount:
      settings.format === 'png' || settings.format === 'webp'
        ? 1
        : sequenceCount,
    files: settings.format === 'zip' ? frames.length + 1 : 1,
  };
}

function canvas(width: number, height: number, background: string | null) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d', { willReadFrequently: true });
  if (!context) {
    element.width = 0;
    element.height = 0;
    throw new Error('2D canvas is unavailable.');
  }
  context.imageSmoothingEnabled = false;
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  return { element, context };
}
function toImage(
  element: HTMLCanvasElement,
  signal?: AbortSignal,
  type = 'image/png',
): Promise<Blob> {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const cancel = () => {
      signal?.removeEventListener('abort', cancel);
      reject(new DOMException('Export cancelled.', 'AbortError'));
    };
    signal?.addEventListener('abort', cancel, { once: true });
    element.toBlob(
      (blob) => {
        signal?.removeEventListener('abort', cancel);
        if (signal?.aborted) {
          cancel();
          return;
        }
        if (!blob)
          reject(
            new Error(
              'The browser could not encode this image. Reduce output dimensions.',
            ),
          );
        else if (blob.type !== type)
          reject(
            new Error(
              `This browser does not support ${type} encoding. Choose PNG or APNG instead.`,
            ),
          );
        else if (blob.size > MAX_EXPORT_BYTES)
          reject(
            new Error(
              'Image exceeds the 128 MB export limit. Reduce output dimensions.',
            ),
          );
        else resolve(blob);
      },
      type,
      1,
    );
  });
}
function createRenderer(request: ExportRequest, signal?: AbortSignal) {
  const jobs = createPixelJobs();
  const assets = new Map(request.assets.map((asset) => [asset.id, asset]));
  const dispose = () => jobs.dispose();
  signal?.addEventListener('abort', dispose, { once: true });
  return {
    async frame(frame: Frame) {
      throwIfAborted(signal);
      const source = assets.get(frame.sourceAssetId);
      if (!source) throw new Error('The source image is no longer available.');
      const result = await jobs.renderFrame(frame, source.blob, { signal });
      throwIfAborted(signal);
      if (result.status === 'failed') throw new Error(result.error.message);
      if (result.status !== 'done')
        throw new DOMException('Export cancelled.', 'AbortError');
      const expected = frameSize(frame);
      if (
        result.output.width !== expected.width ||
        result.output.height !== expected.height
      )
        throw new Error(
          'Rendered frame dimensions do not match the saved configuration.',
        );
      return result.output;
    },
    dispose() {
      signal?.removeEventListener('abort', dispose);
      dispose();
    },
  };
}
async function renderPng(
  request: ExportRequest,
  options: ExportOptions,
  preview: boolean,
): Promise<Blob> {
  const summary = describeExport(request);
  const sheet =
    request.settings.format === 'sheet' || request.settings.format === 'json'
      ? calculateLayout(
          request.frames,
          request.settings,
          groupExportFrames(request).groups,
        )
      : null;
  const previewScale = preview
    ? Math.min(1, 1024 / Math.max(summary.width, summary.height))
    : 1;
  const target = canvas(
    Math.max(1, Math.round(summary.width * previewScale)),
    Math.max(1, Math.round(summary.height * previewScale)),
    request.settings.background,
  );
  let renderer: ReturnType<typeof createRenderer> | undefined;
  try {
    renderer = createRenderer(request, options.signal);
    const frames = sheet ? request.frames : request.frames.slice(0, 1);
    for (const [index, frame] of frames.entries()) {
      const bitmap = await renderer.frame(frame);
      const size = scaledSize(frameSize(frame), request.settings.scale);
      const position = sheet?.positions[index] ?? {
        x: Math.floor((summary.width - size.width) / 2),
        y: Math.floor((summary.height - size.height) / 2),
        ...size,
      };
      target.context.drawImage(
        bitmap,
        position.x * previewScale,
        position.y * previewScale,
        position.width * previewScale,
        position.height * previewScale,
      );
      options.onProgress?.((index + 1) / (frames.length + 1));
    }
    const blob = await toImage(
      target.element,
      options.signal,
      !preview && request.settings.format === 'webp'
        ? 'image/webp'
        : 'image/png',
    );
    options.onProgress?.(1);
    return blob;
  } finally {
    renderer?.dispose();
    target.element.width = 0;
    target.element.height = 0;
  }
}
export function renderSheetPreview(
  request: ExportRequest,
  options: ExportOptions = {},
): Promise<Blob> {
  request = prepareRequest(request);
  return renderPng(
    request.settings.format === 'zip'
      ? {
          ...request,
          frames: request.frames.slice(0, 1),
          settings: { ...request.settings, format: 'png' },
        }
      : request,
    options,
    true,
  );
}
export interface AnimatedPreviewData {
  width: number;
  height: number;
  frames: ImageBitmap[];
  dispose(): void;
}
export async function renderAnimatedPreview(
  request: ExportRequest,
  options: ExportOptions = {},
): Promise<AnimatedPreviewData> {
  request = prepareRequest(request);
  const summary = describeExport(request);
  const previewScale = Math.min(
    1,
    512 / Math.max(summary.width, summary.height),
  );
  const width = Math.max(1, Math.round(summary.width * previewScale));
  const height = Math.max(1, Math.round(summary.height * previewScale));
  const target = canvas(width, height, request.settings.background);
  const unique = new Map<string, ImageBitmap>();
  const disposeUnique = () => {
    for (const bitmap of unique.values()) bitmap.close();
    unique.clear();
  };
  let renderer: ReturnType<typeof createRenderer> | undefined;
  try {
    renderer = createRenderer(request, options.signal);
    const frames: ImageBitmap[] = [];
    for (const frame of request.frames) {
      let cached = unique.get(frame.id);
      if (!cached) {
        const bitmap = await renderer.frame(frame);
        throwIfAborted(options.signal);
        const size = scaledSize(frameSize(frame), request.settings.scale);
        target.context.clearRect(0, 0, width, height);
        if (request.settings.background) {
          target.context.fillStyle = request.settings.background;
          target.context.fillRect(0, 0, width, height);
        }
        target.context.drawImage(
          bitmap,
          Math.floor((summary.width - size.width) / 2) * previewScale,
          Math.floor((summary.height - size.height) / 2) * previewScale,
          size.width * previewScale,
          size.height * previewScale,
        );
        cached = await createImageBitmap(target.element);
        if (options.signal?.aborted) {
          cached.close();
          throw new DOMException('Export cancelled.', 'AbortError');
        }
        unique.set(frame.id, cached);
      }
      frames.push(cached);
    }
    return { width, height, frames, dispose: disposeUnique };
  } catch (error) {
    disposeUnique();
    throw error;
  } finally {
    renderer?.dispose();
    target.element.width = 0;
    target.element.height = 0;
  }
}
async function pngExport(
  request: ExportRequest,
  options: ExportOptions,
): Promise<ExportResult> {
  const blob = await renderPng(request, options, false);
  return {
    blob,
    filename:
      request.settings.format === 'png'
        ? frameFilename(request.settings, 0)
        : request.settings.format === 'webp'
          ? frameFilename(request.settings, 0).replace(/\.png$/, '.webp')
          : `${exportBasename(request.settings.name)}.png`,
  };
}
async function gifExport(
  request: ExportRequest,
  options: ExportOptions,
): Promise<ExportResult> {
  const summary = describeExport(request);
  const animation = request.animation!;
  const target = canvas(
    summary.width,
    summary.height,
    request.settings.background,
  );
  let renderer: ReturnType<typeof createRenderer> | undefined;
  let codec: ReturnType<typeof createWorkerCodec> | undefined;
  try {
    renderer = createRenderer(request, options.signal);
    codec = createWorkerCodec(options.signal);
    await codec.send({
      kind: 'gif-start',
      width: summary.width,
      height: summary.height,
      fps: animation.fps,
      once: animation.loopMode === 'once',
    });
    const sequence = gifSequence(request.frames.length, animation.loopMode);
    for (const [index, frameIndex] of sequence.entries()) {
      const frame = request.frames[frameIndex]!;
      const bitmap = await renderer.frame(frame);
      target.context.clearRect(0, 0, summary.width, summary.height);
      if (request.settings.background) {
        target.context.fillStyle = request.settings.background;
        target.context.fillRect(0, 0, summary.width, summary.height);
      }
      const size = scaledSize(frameSize(frame), request.settings.scale);
      target.context.drawImage(
        bitmap,
        Math.floor((summary.width - size.width) / 2),
        Math.floor((summary.height - size.height) / 2),
        size.width,
        size.height,
      );
      const pixels = target.context.getImageData(
        0,
        0,
        summary.width,
        summary.height,
      ).data;
      const durationMs = animation.frameDurationsMs?.[frameIndex];
      await codec.send({ kind: 'gif-frame', data: pixels, durationMs }, [
        pixels.buffer,
      ]);
      options.onProgress?.((index + 1) / (sequence.length + 1));
    }
    const bytes = await codec.send({ kind: 'gif-finish' });
    if (!bytes) throw new Error('GIF encoder returned no output.');
    options.onProgress?.(1);
    return {
      blob: new Blob([bytes], { type: 'image/gif' }),
      filename: `${exportBasename(request.settings.name)}.gif`,
    };
  } finally {
    renderer?.dispose();
    codec?.dispose();
    target.element.width = 0;
    target.element.height = 0;
  }
}
async function animatedExport(
  request: ExportRequest,
  options: ExportOptions,
): Promise<ExportResult> {
  const summary = describeExport(request),
    animation = request.animation!;
  const sequence = gifSequence(request.frames.length, animation.loopMode);
  const format = request.settings.format;
  if (format !== 'apng' && format !== 'animated-webp')
    throw new Error('Invalid animated export format.');
  const target = canvas(
    summary.width,
    summary.height,
    request.settings.background,
  );
  let renderer: ReturnType<typeof createRenderer> | undefined;
  let codec: ReturnType<typeof createWorkerCodec> | undefined;
  try {
    renderer = createRenderer(request, options.signal);
    codec = createWorkerCodec(options.signal);
    await codec.send({
      kind: 'animation-start',
      format,
      width: summary.width,
      height: summary.height,
      count: sequence.length,
      once: animation.loopMode === 'once',
    });
    for (const [index, frameIndex] of sequence.entries()) {
      const frame = request.frames[frameIndex]!,
        bitmap = await renderer.frame(frame);
      target.context.clearRect(0, 0, summary.width, summary.height);
      if (request.settings.background) {
        target.context.fillStyle = request.settings.background;
        target.context.fillRect(0, 0, summary.width, summary.height);
      }
      const size = scaledSize(frameSize(frame), request.settings.scale);
      target.context.drawImage(
        bitmap,
        Math.floor((summary.width - size.width) / 2),
        Math.floor((summary.height - size.height) / 2),
        size.width,
        size.height,
      );
      const data =
        format === 'apng'
          ? target.context.getImageData(0, 0, summary.width, summary.height)
              .data
          : new Uint8Array(
              await (
                await toImage(target.element, options.signal, 'image/webp')
              ).arrayBuffer(),
            );
      throwIfAborted(options.signal);
      await codec.send(
        {
          kind: 'animation-frame',
          data,
          durationMs:
            animation.frameDurationsMs?.[frameIndex] ?? 1000 / animation.fps,
        },
        [data.buffer],
      );
      options.onProgress?.((index + 1) / (sequence.length + 1));
    }
    const bytes = await codec.send({ kind: 'animation-finish' });
    if (!bytes) throw new Error('Animation encoder returned no output.');
    options.onProgress?.(1);
    return {
      blob: new Blob([bytes], {
        type: format === 'apng' ? 'image/apng' : 'image/webp',
      }),
      filename: `${exportBasename(request.settings.name)}.${format === 'apng' ? 'apng' : 'webp'}`,
    };
  } finally {
    renderer?.dispose();
    codec?.dispose();
    target.element.width = 0;
    target.element.height = 0;
  }
}
async function zipExport(
  request: ExportRequest,
  options: ExportOptions,
): Promise<ExportResult> {
  const files: Record<string, Uint8Array<ArrayBuffer>> = Object.create(null);
  const target = canvas(1, 1, null);
  let renderer: ReturnType<typeof createRenderer> | undefined;
  let codec: ReturnType<typeof createWorkerCodec> | undefined;
  try {
    renderer = createRenderer(request, options.signal);
    let bytes = 0;
    for (const [index, frame] of request.frames.entries()) {
      throwIfAborted(options.signal);
      const bitmap = await renderer.frame(frame);
      const size = scaledSize(frameSize(frame), request.settings.scale);
      const output = textureSize(size, request.settings);
      target.element.width = output.width;
      target.element.height = output.height;
      target.context.imageSmoothingEnabled = false;
      if (request.settings.background) {
        target.context.fillStyle = request.settings.background;
        target.context.fillRect(0, 0, output.width, output.height);
      }
      target.context.drawImage(
        bitmap,
        Math.floor((output.width - size.width) / 2),
        Math.floor((output.height - size.height) / 2),
        size.width,
        size.height,
      );
      const blob = await toImage(target.element, options.signal);
      const buffer = new Uint8Array(await blob.arrayBuffer());
      bytes += buffer.byteLength;
      if (bytes > MAX_EXPORT_BYTES)
        throw new Error('ZIP input exceeds 128 MB. Export fewer frames.');
      files[frameFilename(request.settings, index)] = buffer;
      options.onProgress?.((index + 1) / (request.frames.length + 1));
    }
    files['metadata.json'] = new TextEncoder().encode(
      JSON.stringify(exportMetadata(request), null, 2),
    );
    bytes += files['metadata.json']!.byteLength;
    if (bytes > MAX_EXPORT_BYTES)
      throw new Error('ZIP input exceeds 128 MB. Export fewer frames.');
    renderer.dispose();
    codec = createWorkerCodec(options.signal);
    const output = await codec.send(
      { kind: 'zip', files },
      Object.values(files).map((file) => file.buffer),
    );
    if (!output || output.byteLength > MAX_EXPORT_BYTES)
      throw new Error('ZIP exceeds the 128 MB output limit.');
    options.onProgress?.(1);
    return {
      blob: new Blob([output], { type: 'application/zip' }),
      filename: `${exportBasename(request.settings.name)}.zip`,
    };
  } finally {
    renderer?.dispose();
    codec?.dispose();
    target.element.width = 0;
    target.element.height = 0;
  }
}
const adapters: ExportAdapter[] = [
  { format: 'png', export: pngExport },
  { format: 'sheet', export: pngExport },
  { format: 'webp', export: pngExport },
  { format: 'apng', export: animatedExport },
  { format: 'animated-webp', export: animatedExport },
  { format: 'gif', export: gifExport },
  { format: 'zip', export: zipExport },
  {
    format: 'json',
    async export(request, options) {
      throwIfAborted(options?.signal);
      const blob = new Blob(
        [JSON.stringify(exportMetadata(request), null, 2)],
        { type: 'application/json' },
      );
      if (blob.size > MAX_EXPORT_BYTES)
        throw new Error('JSON exceeds the 128 MB output limit.');
      options?.onProgress?.(1);
      return {
        blob,
        filename: `${exportBasename(request.settings.name)}.json`,
      };
    },
  },
];
export async function exportFrames(
  request: ExportRequest,
  options: ExportOptions = {},
): Promise<ExportResult> {
  throwIfAborted(options.signal);
  request = prepareRequest(request);
  describeExport(request);
  options.onProgress?.(0);
  const adapter = adapters.find(
    (candidate) => candidate.format === request.settings.format,
  );
  if (!adapter) throw new Error('Unsupported export format.');
  return adapter.export(request, options);
}
