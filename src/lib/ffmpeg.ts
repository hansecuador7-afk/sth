import { STICKER_SIZE, WEBP_MAX_BYTES } from './constants';
import { clamp, extensionFromFormat, safeFileName } from './format';
import { effectiveDuration } from './projects';
import { buildAudioPlan } from './audio';
import type { AudioPlan, ExportFormat, Project } from '../types/project';

export interface ExportProgress {
  stage: string;
  ratio: number;
  detail?: string;
}

export interface RenderOptions {
  project: Project;
  videoBlob: Blob;
  audioBlob?: Blob | null;
  format: ExportFormat;
  onProgress: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}

export interface RenderResult {
  blob: Blob;
  mime: string;
  size: number;
  warning: string | null;
  fileName: string;
}

type FFmpegInstance = import('@ffmpeg/ffmpeg').FFmpeg;

let engine: FFmpegInstance | null = null;
let loadingPromise: Promise<FFmpegInstance> | null = null;
let activeJob = false;
let lastLogs: string[] = [];

function rememberLog(message: string): void {
  const trimmed = message.trim();
  if (!trimmed) return;
  if (/^(frame=|size=|video:|audio:|Stream mapping|Press \[q\]|libav)/i.test(trimmed)) return;
  lastLogs.push(trimmed);
  if (lastLogs.length > 60) lastLogs.shift();
}

function engineBaseUrl(): string {
  return new URL('ffmpeg/', document.baseURI).href;
}

async function getEngine(onProgress?: (stage: string) => void): Promise<FFmpegInstance> {
  if (engine) return engine;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    onProgress?.('Cargando motor de video');
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const instance = new FFmpeg();
    instance.on('log', ({ message }) => rememberLog(message));

    const base = engineBaseUrl();
    await instance.load({
      coreURL: `${base}ffmpeg-core.js`,
      wasmURL: `${base}ffmpeg-core.wasm`,
    });
    engine = instance;
    return instance;
  })();

  try {
    return await loadingPromise;
  } catch (error) {
    loadingPromise = null;
    console.error('[StH] No se pudo cargar FFmpeg', error);
    throw new Error(
      'No se pudo iniciar el motor de video. Comprueba tu conexión, recarga la página y vuelve a intentarlo.',
    );
  }
}

export function isEngineLoaded(): boolean {
  return Boolean(engine);
}

export async function resetEngine(): Promise<void> {
  if (engine) {
    try {
      engine.terminate();
    } catch {
      // El motor ya estaba detenido.
    }
  }
  engine = null;
  loadingPromise = null;
  activeJob = false;
}

function abortIfNeeded(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Exportación cancelada', 'AbortError');
  }
}

function extensionFor(blob: Blob, fallback: string): string {
  const type = blob.type.toLowerCase();
  if (type.includes('quicktime')) return 'mov';
  if (type.includes('webm')) return 'webm';
  if (type.includes('3gpp')) return '3gp';
  if (type.includes('mpeg') || type.includes('mp3')) return 'mp3';
  if (type.includes('wav')) return 'wav';
  if (type.includes('ogg') || type.includes('opus')) return 'ogg';
  if (type.includes('m4a') || type.includes('mp4') || type.includes('aac')) return 'm4a';
  return fallback;
}

function colorForFfmpeg(hex: string): string {
  const clean = hex.replace('#', '').trim();
  return /^[0-9a-f]{6}$/i.test(clean) ? `0x${clean}` : '0x000000';
}

function videoFilter(project: Project, fps: number): string {
  const fit =
    project.fit === 'contain'
      ? `scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=decrease,pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=${colorForFfmpeg(project.background)}`
      : `scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=increase,crop=${STICKER_SIZE}:${STICKER_SIZE}`;
  return `${fit},setsar=1,fps=${fps}`;
}

function audioFilter(plan: AudioPlan, inputLabel: string): string {
  const start = plan.sourceStart.toFixed(4);
  const length = Math.max(0.02, plan.sourceLength).toFixed(4);
  let filter = `[${inputLabel}]atrim=start=${start}:duration=${length},asetpts=PTS-STARTPTS,aresample=48000,volume=${plan.volume.toFixed(3)}`;
  if (plan.loop) {
    filter += `,aloop=loop=-1:size=${Math.max(1, Math.ceil(plan.sourceLength * 48000))}`;
  }
  if (plan.delay > 0.005) {
    const delayMs = Math.round(plan.delay * 1000);
    filter += `,adelay=${delayMs}|${delayMs}`;
  }
  filter += `,apad,atrim=0:${plan.duration.toFixed(4)}[a]`;
  return filter;
}

interface RunContext {
  ffmpeg: FFmpegInstance;
  runId: string;
  files: string[];
  videoName: string;
  audioName: string | null;
  onProgress: (progress: ExportProgress) => void;
  signal?: AbortSignal;
  project: Project;
}

async function prepareContext(options: RenderOptions): Promise<RunContext> {
  const { project, videoBlob, audioBlob, format, onProgress, signal } = options;
  abortIfNeeded(signal);
  const ffmpeg = await getEngine((stage) => onProgress({ stage, ratio: 0 }));
  abortIfNeeded(signal);

  const runId = Math.random().toString(36).slice(2, 8);
  const files: string[] = [];
  const videoName = `video-${runId}.${extensionFor(videoBlob, 'mp4')}`;
  await ffmpeg.writeFile(videoName, await fetchFileBlob(videoBlob));
  files.push(videoName);

  let audioName: string | null = null;
  const plan = buildAudioPlan(project);
  if (format !== 'webp' && plan && plan.kind !== 'original') {
    if (!audioBlob) {
      throw new Error('Falta el archivo de audio. Vuelve al editor y elige el audio otra vez.');
    }
    audioName = `audio-${runId}.${extensionFor(audioBlob, 'mp3')}`;
    await ffmpeg.writeFile(audioName, await fetchFileBlob(audioBlob));
    files.push(audioName);
  }

  return { ffmpeg, runId, files, videoName, audioName, onProgress, signal, project };
}

async function fetchFileBlob(blob: Blob): Promise<Uint8Array> {
  const { fetchFile } = await import('@ffmpeg/util');
  return fetchFile(blob);
}

async function runExec(
  context: RunContext,
  args: string[],
  outputName: string,
  stage: string,
): Promise<Blob> {
  const { ffmpeg, onProgress } = context;
  abortIfNeeded(context.signal);
  lastLogs = [];
  const progressHandler = ({ progress }: { progress: number }) => {
    onProgress({ stage, ratio: clamp(progress, 0, 1) });
  };
  ffmpeg.on('progress', progressHandler);
  try {
    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(buildErrorMessage());
    }
    const data = await ffmpeg.readFile(outputName);
    if (typeof data === 'string') {
      throw new Error('El motor de video devolvió un resultado inesperado.');
    }
    // Copiamos fuera de la memoria de WebAssembly antes de liberar el archivo.
    const bytes = new Uint8Array(data.byteLength);
    bytes.set(data);
    return new Blob([bytes], { type: outputMime(outputName) });
  } finally {
    ffmpeg.off('progress', progressHandler);
  }
}

function outputMime(name: string): string {
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.mp3')) return 'audio/mpeg';
  return 'video/mp4';
}

function buildErrorMessage(): string {
  const last = lastLogs.slice(-8).join(' | ');
  console.error('[StH] FFmpeg:', last);
  if (/matches no streams|does not contain any stream/i.test(last)) {
    return 'El video no tiene una pista de audio compatible. Se puede exportar sin sonido.';
  }
  if (/memory|OOM|out of memory/i.test(last)) {
    return 'El iPhone se quedó sin memoria al procesar el video. Prueba con un video más corto.';
  }
  if (/Invalid data|could not find codec|decoder/i.test(last)) {
    return 'El códec del video no es compatible. Prueba a convertirlo a MP4 desde Fotos.';
  }
  return 'No se pudo procesar el video. Prueba con un clip más corto o vuelve a importarlo.';
}

async function cleanup(context: RunContext, extra: string[] = []): Promise<void> {
  const names = [...context.files, ...extra];
  await Promise.allSettled(
    names.map((name) => context.ffmpeg.deleteFile(name).catch(() => undefined)),
  );
}

function outputNameFor(context: RunContext, format: ExportFormat, suffix = ''): string {
  return `sth-${context.runId}${suffix}.${extensionFromFormat(format)}`;
}

function fileNameFor(project: Project, format: ExportFormat): string {
  const suffix = format === 'webp' ? 'sticker' : format === 'mp4' ? 'video' : 'audio';
  return `${safeFileName(project.name)}-${suffix}.${extensionFromFormat(format)}`;
}

export async function renderExport(options: RenderOptions): Promise<RenderResult> {
  if (activeJob) {
    throw new Error('Ya hay una exportación en curso. Espera a que termine.');
  }
  activeJob = true;
  const { project, format, onProgress } = options;
  const duration = effectiveDuration(project);
  if (duration <= 0) {
    activeJob = false;
    throw new Error('El recorte no tiene duración.');
  }

  let context: RunContext | null = null;
  const created: string[] = [];
  try {
    context = await prepareContext(options);
    onProgress({ stage: 'Preparando recorte', ratio: 0.02 });
    const plan = buildAudioPlan(project);

    if (format === 'mp4') {
      const outputName = outputNameFor(context, 'mp4');
      created.push(outputName);
      const args = buildMp4Args(context, project, plan, outputName, duration);
      let warning: string | null = null;
      try {
        const blob = await runExec(context, args, outputName, 'Codificando video');
        return {
          blob,
          mime: 'video/mp4',
          size: blob.size,
          warning,
          fileName: fileNameFor(project, 'mp4'),
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (plan?.kind === 'original' && /pista de audio|matches no streams/i.test(message)) {
          warning = 'El video original no tenía audio. Se exportó sin sonido.';
          const retryOutput = outputNameFor(context, 'mp4', '-silent');
          created.push(retryOutput);
          const retryArgs = buildMp4Args(context, project, null, retryOutput, duration);
          const blob = await runExec(context, retryArgs, retryOutput, 'Codificando sin audio');
          return {
            blob,
            mime: 'video/mp4',
            size: blob.size,
            warning,
            fileName: fileNameFor(project, 'mp4'),
          };
        }
        throw error;
      }
    }

    if (format === 'mp3') {
      if (!plan) {
        throw new Error('No hay audio para exportar. Activa el sonido o elige una pista.');
      }
      const outputName = outputNameFor(context, 'mp3');
      created.push(outputName);
      const args = buildMp3Args(context, plan, outputName, duration);
      const blob = await runExec(context, args, outputName, 'Codificando audio');
      return {
        blob,
        mime: 'audio/mpeg',
        size: blob.size,
        warning: null,
        fileName: fileNameFor(project, 'mp3'),
      };
    }

    const attempts = [
      { quality: 72, fps: 15 },
      { quality: 52, fps: 12 },
      { quality: 36, fps: 10 },
      { quality: 24, fps: 8 },
    ];
    let best: { blob: Blob; size: number } | null = null;
    let previous: string | null = null;
    for (let index = 0; index < attempts.length; index += 1) {
      const attempt = attempts[index];
      const outputName = outputNameFor(context, 'webp', `-${index}`);
      created.push(outputName);
      const args = buildWebpArgs(
        context,
        project,
        outputName,
        duration,
        attempt.quality,
        attempt.fps,
      );
      onProgress({
        stage: 'Optimizando sticker',
        ratio: 0,
        detail: `Intento ${index + 1} de ${attempts.length}`,
      });
      const blob = await runExec(
        context,
        args,
        outputName,
        `Codificando WebP (${index + 1}/${attempts.length})`,
      );
      if (previous) {
        await context.ffmpeg.deleteFile(previous).catch(() => undefined);
      }
      previous = outputName;
      best = { blob, size: blob.size };
      if (blob.size <= WEBP_MAX_BYTES) break;
      if (options.signal?.aborted) break;
    }

    if (!best) throw new Error('No se pudo generar el sticker animado.');
    const warning =
      best.size > WEBP_MAX_BYTES
        ? `El WebP pesa ${Math.round(best.size / 1024)} KB y supera el límite de 500 KB de WhatsApp. Acorta el clip o reduce el movimiento.`
        : null;
    return {
      blob: best.blob,
      mime: 'image/webp',
      size: best.size,
      warning,
      fileName: fileNameFor(project, 'webp'),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    if (error instanceof Error) throw error;
    throw new Error('La exportación falló por un error inesperado.');
  } finally {
    if (context) {
      await cleanup(context, created);
    }
    activeJob = false;
  }
}

function buildMp4Args(
  context: RunContext,
  project: Project,
  plan: AudioPlan | null,
  outputName: string,
  duration: number,
): string[] {
  const args = [
    '-hide_banner',
    '-y',
    '-ss',
    project.trim.start.toFixed(4),
    '-t',
    duration.toFixed(4),
    '-i',
    context.videoName,
  ];
  if (plan && plan.kind !== 'original' && context.audioName) {
    args.push('-i', context.audioName);
  }
  const audioLabel = plan?.kind === 'original' ? '0:a' : '1:a';
  const filter = `[0:v]${videoFilter(project, 30)}[v]${plan ? `;${audioFilter(plan, audioLabel)}` : ''}`;
  args.push('-filter_complex', filter, '-map', '[v]');
  if (plan) args.push('-map', '[a]');
  args.push(
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '22',
    '-pix_fmt',
    'yuv420p',
    '-profile:v',
    'main',
    '-level',
    '3.1',
  );
  if (plan) {
    args.push('-c:a', 'aac', '-b:a', '96k', '-ar', '44100', '-ac', '1');
  } else {
    args.push('-an');
  }
  args.push('-movflags', '+faststart', '-t', duration.toFixed(4), outputName);
  return args;
}

function buildMp3Args(
  context: RunContext,
  plan: AudioPlan,
  outputName: string,
  duration: number,
): string[] {
  const args = ['-hide_banner', '-y'];
  const inputLabel = '0:a';
  if (plan.kind === 'original') {
    args.push(
      '-ss',
      context.project.trim.start.toFixed(4),
      '-t',
      duration.toFixed(4),
      '-i',
      context.videoName,
    );
  } else if (context.audioName) {
    args.push('-i', context.audioName);
  } else {
    throw new Error('Falta el archivo de audio para exportar.');
  }
  const filter = audioFilter(plan, inputLabel);
  args.push(
    '-filter_complex',
    filter,
    '-map',
    '[a]',
    '-vn',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '128k',
    '-ar',
    '44100',
    '-ac',
    '1',
    '-t',
    duration.toFixed(4),
    outputName,
  );
  return args;
}

function buildWebpArgs(
  context: RunContext,
  project: Project,
  outputName: string,
  duration: number,
  quality: number,
  fps: number,
): string[] {
  return [
    '-hide_banner',
    '-y',
    '-ss',
    project.trim.start.toFixed(4),
    '-t',
    duration.toFixed(4),
    '-i',
    context.videoName,
    '-filter_complex',
    `[0:v]${videoFilter(project, fps)}[v]`,
    '-map',
    '[v]',
    '-c:v',
    'libwebp_anim',
    '-quality',
    String(quality),
    '-compression_level',
    '5',
    '-loop',
    '0',
    '-an',
    '-t',
    duration.toFixed(4),
    outputName,
  ];
}

export async function exportSticker(
  project: Project,
  onProgress: (progress: ExportProgress) => void,
  signal?: AbortSignal,
): Promise<{ mp4: RenderResult; mp3: RenderResult | null }> {
  if (!project.videoBlob) throw new Error('El proyecto no tiene video.');
  const mp4 = await renderExport({
    project,
    videoBlob: project.videoBlob,
    audioBlob: project.audioBlob,
    format: 'mp4',
    onProgress,
    signal,
  });
  const plan = buildAudioPlan(project);
  if (!plan) return { mp4, mp3: null };
  const mp3 = await renderExport({
    project,
    videoBlob: project.videoBlob,
    audioBlob: project.audioBlob,
    format: 'mp3',
    onProgress: (progress) =>
      onProgress({ ...progress, stage: `Audio: ${progress.stage.toLowerCase()}` }),
    signal,
  });
  return { mp4, mp3 };
}
