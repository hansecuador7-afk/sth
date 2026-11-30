import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Film, MoveHorizontal, TimerReset } from 'lucide-react';
import { buildAudioPlan } from '../lib/audio';
import { trimFromEnd, trimFromStart } from '../lib/projects';
import { MAX_STICKER_DURATION, MIN_STICKER_DURATION } from '../lib/constants';
import { clamp, formatOffset, formatTime } from '../lib/format';
import type { Project, TrimRange } from '../types/project';

interface TimelineProps {
  project: Project;
  time: number;
  disabled?: boolean;
  onSeek: (relativeSeconds: number) => void;
  onTrimChange: (trim: TrimRange) => void;
  onInteractStart?: () => void;
}

type Edge = 'start' | 'end';

function rulerStep(duration: number): number {
  if (duration <= 12) return 1;
  if (duration <= 30) return 2;
  if (duration <= 60) return 5;
  return 10;
}

export function Timeline({
  project,
  time,
  disabled = false,
  onSeek,
  onTrimChange,
  onInteractStart,
}: TimelineProps) {
  const source = project.video.duration;
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Edge | null>(null);
  const [dragging, setDragging] = useState<Edge | null>(null);

  const duration = Math.max(0, project.trim.end - project.trim.start);
  const startPercent = source > 0 ? (project.trim.start / source) * 100 : 0;
  const endPercent = source > 0 ? (project.trim.end / source) * 100 : 0;
  const widthPercent = Math.max(0, endPercent - startPercent);
  const playheadPercent =
    source > 0 ? (clamp(project.trim.start + time, 0, source) / source) * 100 : 0;
  const plan = buildAudioPlan(project);
  const audioLeftPercent =
    plan && duration > 0 ? (plan.delay / duration) * 100 : 0;
  const audioWidthPercent =
    plan && duration > 0 ? Math.min(100, (plan.playLength / duration) * 100) : 0;

  const contentWidth = Math.max(100, Math.min(800, source * 8));

  const secondsFromClientX = (clientX: number): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return ratio * source;
  };

  const applyTrim = (edge: Edge, rawSeconds: number) => {
    if (edge === 'start') {
      onTrimChange(trimFromStart(rawSeconds, project.trim.end, source));
    } else {
      onTrimChange(trimFromEnd(project.trim.start, rawSeconds, source));
    }
  };

  const onHandleDown = (edge: Edge) => (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    event.preventDefault();
    event.stopPropagation();
    onInteractStart?.();
    dragRef.current = edge;
    setDragging(edge);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onHandleMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || disabled) return;
    applyTrim(dragRef.current, secondsFromClientX(event.clientX));
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onHandleKey = (edge: Edge) => (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const step = event.shiftKey ? 0.5 : 0.1;
    let delta = 0;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') delta = -step;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') delta = step;
    if (!delta) return;
    event.preventDefault();
    onInteractStart?.();
    applyTrim(edge, edge === 'start' ? project.trim.start + delta : project.trim.end + delta);
  };

  const seekFromClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (disabled || dragRef.current) return;
    const target = secondsFromClientX(event.clientX) - project.trim.start;
    onSeek(clamp(target, 0, duration));
  };

  const step = rulerStep(source);
  const ticks: number[] = [];
  for (let second = 0; second <= source + 0.001; second += step) {
    ticks.push(Math.min(second, source));
    if (second + step > source) break;
  }
  if (ticks[ticks.length - 1] < source - 0.01) ticks.push(source);

  const thumbnails = project.thumbnails.length > 0
    ? project.thumbnails
    : project.thumbnail
      ? [project.thumbnail]
      : [];

  return (
    <div className="timeline-card">
      <div className="timeline-head">
        <span className="timeline-title">
          <Film size={15} />
          Línea de tiempo
        </span>
        <div className="timeline-tools">
          <button
            type="button"
            className="timeline-tool"
            title="Seleccionar 6 segundos desde el inicio"
            aria-label="Seleccionar 6 segundos desde el inicio"
            disabled={disabled || source < MIN_STICKER_DURATION}
            onClick={() => {
              onInteractStart?.();
              const end = Math.min(source, project.trim.start + 6);
              const start = Math.max(0, end - Math.min(6, source));
              onTrimChange({ start, end });
            }}
          >
            <TimerReset size={14} />
          </button>
          <button
            type="button"
            className="timeline-tool"
            title="Usar el clip completo"
            aria-label="Usar el clip completo"
            disabled={disabled || source < MIN_STICKER_DURATION}
            onClick={() => {
              onInteractStart?.();
              onTrimChange({ start: 0, end: Math.min(source, MAX_STICKER_DURATION) });
            }}
          >
            <MoveHorizontal size={14} />
          </button>
        </div>
      </div>

      <div className="timeline-scroll">
        <div className="timeline-content" style={{ width: `${contentWidth}%` }}>
          <div className="timeline-ruler" aria-hidden="true">
            {ticks.map((second, index) => (
              <span
                className="ruler-tick"
                key={`${second}-${index}`}
                style={{ left: `${source > 0 ? (second / source) * 100 : 0}%` }}
              >
                <span>{formatTime(second, 0)}</span>
              </span>
            ))}
          </div>

          <div
            className="timeline-track"
            ref={trackRef}
            onClick={seekFromClick}
            role="group"
            aria-label="Recorte del video. Arrastra los tiradores para cambiar el inicio y el final."
          >
            {thumbnails.map((thumb, index) => (
              <span
                className="timeline-thumb"
                key={index}
                style={{
                  left: `${(index / thumbnails.length) * 100}%`,
                  width: `${100 / thumbnails.length}%`,
                  backgroundImage: `url("${thumb}")`,
                }}
                aria-hidden="true"
              />
            ))}
            <span className="timeline-dim" style={{ left: 0, width: `${startPercent}%` }} aria-hidden="true" />
            <span
              className="timeline-dim"
              style={{ left: `${endPercent}%`, right: 0 }}
              aria-hidden="true"
            />
            <span
              className="timeline-selection"
              style={{ left: `${startPercent}%`, width: `${widthPercent}%` }}
              aria-hidden="true"
            />
            <div
              className="timeline-handle"
              style={{ left: `${startPercent}%` }}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label="Inicio del recorte"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, project.trim.end - MIN_STICKER_DURATION)}
              aria-valuenow={Number(project.trim.start.toFixed(2))}
              aria-valuetext={formatTime(project.trim.start, 1)}
              onPointerDown={onHandleDown('start')}
              onPointerMove={onHandleMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={onHandleKey('start')}
              onClick={(event) => event.stopPropagation()}
            />
            <div
              className="timeline-handle"
              style={{ left: `${endPercent}%` }}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label="Final del recorte"
              aria-valuemin={project.trim.start + MIN_STICKER_DURATION}
              aria-valuemax={source}
              aria-valuenow={Number(project.trim.end.toFixed(2))}
              aria-valuetext={formatTime(project.trim.end, 1)}
              onPointerDown={onHandleDown('end')}
              onPointerMove={onHandleMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={onHandleKey('end')}
              onClick={(event) => event.stopPropagation()}
            />
          </div>

          <div
            className="timeline-audio-frame"
            style={{ left: `${startPercent}%`, width: `${widthPercent}%` }}
            aria-hidden="true"
          >
            {plan ? (
              <div
                className="timeline-audio-clip"
                style={{ left: `${audioLeftPercent}%`, width: `${Math.max(2, audioWidthPercent)}%` }}
              >
                <span className="timeline-audio-label">
                  {project.audio.kind === 'original' ? 'Audio original' : 'Audio'}
                </span>
              </div>
            ) : null}
            {project.audio.kind !== 'none' && project.audio.offset !== 0 ? (
              <span className="timeline-offset" style={{ left: `${audioLeftPercent}%` }}>
                {formatOffset(project.audio.offset)}
              </span>
            ) : null}
          </div>

          <span className="timeline-playhead" style={{ left: `${playheadPercent}%` }} aria-hidden="true" />
        </div>
      </div>

      <div className="timeline-legend">
        <span>
          <i className="legend-dot" aria-hidden="true" />
          Recorte · {formatTime(duration, 1)}
        </span>
        <span>
          <i className="legend-dot audio" aria-hidden="true" />
          Audio {project.audio.kind === 'none' ? 'desactivado' : 'sincronizado'}
        </span>
        {dragging ? <span>Arrastrando {dragging === 'start' ? 'inicio' : 'final'}…</span> : null}
      </div>
    </div>
  );
}
