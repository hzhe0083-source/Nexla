import { useEffect, useMemo, useRef, useState } from "react";

const LANE_DEFINITIONS = [
  {
    id: "movement",
    laneLabel: "Movement",
    cardLabel: "Movement Event",
    color: "#ff8a5b",
    tags: ["Motion", "Velocity"],
  },
  {
    id: "camera",
    laneLabel: "Camera",
    cardLabel: "Camera Action",
    color: "#c8ff7a",
    tags: ["Camera", "Stabilized"],
  },
  {
    id: "ai-audit",
    laneLabel: "AI Audit",
    cardLabel: "System Flag",
    color: "#89e4ff",
    tags: ["Auto-Detect", "Multi-Object"],
  },
  {
    id: "context",
    laneLabel: "Context",
    cardLabel: "Reference Note",
    color: "#a997ff",
    tags: ["Dataset", "Description"],
  },
];
const BASE_PIXELS_PER_SECOND = 120;
const MIN_PIXELS_PER_SECOND = 36;
const MAX_PIXELS_PER_SECOND = 360;
const TIMELINE_PADDING = 56;
const FOLLOW_PADDING = 180;

function clampValue(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function trimText(value, maxLength = 132) {
  const normalized = (value || "").trim();
  if (!normalized) {
    return "No description yet.";
  }
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength).trimEnd()}...`;
}

function formatClock(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) {
    return "00:00";
  }

  const roundedSeconds = Math.max(totalSeconds, 0);
  const wholeSeconds = Math.floor(roundedSeconds);
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const seconds = wholeSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatTimecode(totalSeconds, fps = 30) {
  const safeFps = Number.isFinite(fps) && fps > 0 ? fps : 30;
  const boundedSeconds = Math.max(totalSeconds || 0, 0);
  const wholeSeconds = Math.floor(boundedSeconds);
  const frame = Math.floor((boundedSeconds - wholeSeconds) * safeFps);
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const seconds = wholeSeconds % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}:${String(frame).padStart(2, "0")}`;
}

function formatRangeField(value) {
  if (!Number.isFinite(value)) {
    return "0.00";
  }
  return Math.max(value, 0).toFixed(2);
}

function getTickSteps(pixelsPerSecond) {
  if (pixelsPerSecond >= 280) {
    return { major: 0.5, minor: 0.1 };
  }
  if (pixelsPerSecond >= 160) {
    return { major: 1, minor: 0.2 };
  }
  if (pixelsPerSecond >= 96) {
    return { major: 1, minor: 0.5 };
  }
  if (pixelsPerSecond >= 60) {
    return { major: 2, minor: 0.5 };
  }
  return { major: 5, minor: 1 };
}

function buildTicks(duration, majorStep, minorStep) {
  const safeDuration = Math.max(duration, 0);
  const ticks = [];
  const totalSteps = Math.floor(safeDuration / minorStep);

  for (let step = 0; step <= totalSteps; step += 1) {
    const time = Number((step * minorStep).toFixed(6));
    const isMajor = Math.abs((time / majorStep) - Math.round(time / majorStep)) < 0.0001;
    ticks.push({ time, isMajor });
  }

  if (!ticks.length || ticks[ticks.length - 1].time < safeDuration) {
    ticks.push({ time: safeDuration, isMajor: true });
  }

  return ticks;
}

function formatRulerLabel(time, mode, fps) {
  if (mode === "frames") {
    return `${Math.round(time * (Number.isFinite(fps) && fps > 0 ? fps : 30))}f`;
  }
  return formatClock(time);
}

function parseNumericInput(rawValue, fallbackValue, minValue, maxValue) {
  const parsedValue = Number(rawValue);
  if (!Number.isFinite(parsedValue)) {
    return clampValue(fallbackValue, minValue, maxValue);
  }
  return clampValue(parsedValue, minValue, maxValue);
}

function getLaneDefinition(category) {
  return LANE_DEFINITIONS.find((definition) => definition.id === category) || LANE_DEFINITIONS[0];
}

export default function AnnotationWorkspaceCard({
  videoRef,
  videoSource,
  videoTitle,
  fps,
  streamLabel,
  chunkLabel,
  currentFrame,
  isPaused,
  videoCurrentTime,
  actionCurrentTime,
  timelineDuration,
  taskContext,
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  onCreateAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onJumpToTime,
  onSeekRelative,
  onTogglePlayback,
}) {
  const [timelineMode, setTimelineMode] = useState("seconds");
  const [pixelsPerSecond, setPixelsPerSecond] = useState(BASE_PIXELS_PER_SECOND);
  const [followPlayback, setFollowPlayback] = useState(true);
  const [draggingAnnotationId, setDraggingAnnotationId] = useState(null);
  const scrollRef = useRef(null);
  const canvasRef = useRef(null);
  const dragStateRef = useRef(null);
  const safeDuration = Math.max(timelineDuration, 1);
  const videoCursorTime = Number.isFinite(videoCurrentTime) ? videoCurrentTime : 0;
  const actionCursorTime = Number.isFinite(actionCurrentTime) ? actionCurrentTime : videoCursorTime;
  const currentTime = videoCursorTime;
  const sortedAnnotations = useMemo(
    () =>
      [...annotations]
        .filter((annotation) => annotation.source !== "default" || annotation.category !== "context")
        .sort((left, right) => left.startTime - right.startTime),
    [annotations],
  );
  const selectedAnnotation = sortedAnnotations.find((annotation) => annotation.id === selectedAnnotationId) || null;
  const tickSteps = useMemo(() => getTickSteps(pixelsPerSecond), [pixelsPerSecond]);
  const ticks = useMemo(
    () => buildTicks(safeDuration, tickSteps.major, tickSteps.minor),
    [safeDuration, tickSteps.major, tickSteps.minor],
  );
  const timelineWidth = Math.max(safeDuration * pixelsPerSecond + TIMELINE_PADDING * 2, 1120);
  const lanes = useMemo(
    () =>
      LANE_DEFINITIONS.map((definition) => ({
        ...definition,
        annotations: sortedAnnotations.filter((annotation) => annotation.category === definition.id),
      })),
    [sortedAnnotations],
  );

  useEffect(() => {
    if (!followPlayback || !scrollRef.current) {
      return;
    }

    const scrollElement = scrollRef.current;
    const cursorLeft = TIMELINE_PADDING + clampValue(currentTime, 0, safeDuration) * pixelsPerSecond;
    const minVisible = scrollElement.scrollLeft + FOLLOW_PADDING;
    const maxVisible = scrollElement.scrollLeft + scrollElement.clientWidth - FOLLOW_PADDING;

    if (cursorLeft < minVisible || cursorLeft > maxVisible) {
      scrollElement.scrollLeft = clampValue(
        cursorLeft - scrollElement.clientWidth / 2,
        0,
        Math.max(timelineWidth - scrollElement.clientWidth, 0),
      );
    }
  }, [currentTime, followPlayback, pixelsPerSecond, safeDuration, timelineWidth]);

  useEffect(() => {
    function handlePointerMove(event) {
      const dragState = dragStateRef.current;
      if (!dragState) {
        return;
      }

      const duration = dragState.originalEndTime - dragState.originalStartTime;
      const deltaSeconds = (event.clientX - dragState.startClientX) / dragState.pixelsPerSecond;
      const nextStartTime = clampValue(
        dragState.originalStartTime + deltaSeconds,
        0,
        Math.max(dragState.safeDuration - duration, 0),
      );
      const nextEndTime = clampValue(nextStartTime + duration, nextStartTime, dragState.safeDuration);
      let nextCategory = dragState.originalCategory;

      if (canvasRef.current) {
        const canvasRect = canvasRef.current.getBoundingClientRect();
        const laneTop = canvasRect.top + 66;
        const laneIndex = Math.floor((event.clientY - laneTop) / 56);
        if (laneIndex >= 0 && laneIndex < LANE_DEFINITIONS.length) {
          nextCategory = LANE_DEFINITIONS[laneIndex].id;
        }
      }

      onUpdateAnnotation(dragState.annotationId, {
        startTime: nextStartTime,
        endTime: nextEndTime,
        category: nextCategory,
      });
    }

    function handlePointerUp() {
      if (!dragStateRef.current) {
        return;
      }

      dragStateRef.current = null;
      setDraggingAnnotationId(null);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [onUpdateAnnotation]);

  function handleTimelineBlockPointerDown(event, annotation) {
    const endTime = annotation.endTime ?? annotation.startTime;
    dragStateRef.current = {
      annotationId: annotation.id,
      startClientX: event.clientX,
      originalStartTime: annotation.startTime,
      originalEndTime: endTime,
      originalCategory: annotation.category,
      pixelsPerSecond,
      safeDuration,
    };
    setDraggingAnnotationId(annotation.id);
    onSelectAnnotation(annotation.id);
  }

  return (
    <section className="review-console">
      <header className="review-console-head">
        <div>
          <span className="review-console-kicker">Annotation Workspace</span>
          <h3>Video Review Console</h3>
          <p>Focused playback, active annotation queue, and a lane-based timeline in one synchronized surface.</p>
        </div>
      </header>

      <div className="review-console-shell">
        <div className="review-top">
          <aside className="review-tool-rail" aria-label="Review tools">
            <button
              type="button"
              className="review-tool-button"
              onClick={() => onCreateAnnotation(currentTime)}
            >
              <strong>Mark</strong>
              <span>Create note</span>
            </button>
            <button
              type="button"
              className={followPlayback ? "review-tool-button is-active" : "review-tool-button"}
              aria-pressed={followPlayback}
              onClick={() => setFollowPlayback((currentValue) => !currentValue)}
            >
              <strong>Track</strong>
              <span>Follow cursor</span>
            </button>
            <button
              type="button"
              className="review-tool-button"
              onClick={() => setPixelsPerSecond(BASE_PIXELS_PER_SECOND)}
            >
              <strong>Fit</strong>
              <span>Reset zoom</span>
            </button>
          </aside>

          <div className="review-stage">
            <div className="review-stage-viewport">
              {videoSource ? (
                <video
                  ref={videoRef}
                  className="review-stage-player"
                  preload="metadata"
                  playsInline
                  src={videoSource}
                />
              ) : (
                <div className="review-stage-empty">No playable video for the current stream.</div>
              )}

              <div className="review-stage-overlay review-stage-overlay-top">
                <div className="review-timecode-badge">{formatTimecode(videoCursorTime, fps)}</div>
                <div className="review-stage-badges">
                  <span>Live Review</span>
                  <span>{streamLabel || "Unknown Stream"}</span>
                  <span>{Number.isFinite(fps) ? `${fps} FPS` : "Video Feed"}</span>
                </div>
              </div>

              <div className="review-stage-overlay review-stage-overlay-center">
                <button
                  type="button"
                  className="review-stage-skip"
                  onClick={() => onSeekRelative(-10)}
                >
                  -10
                </button>
                <button
                  type="button"
                  className="review-stage-play"
                  onClick={onTogglePlayback}
                >
                  {isPaused ? "Play" : "Pause"}
                </button>
                <button
                  type="button"
                  className="review-stage-skip"
                  onClick={() => onSeekRelative(10)}
                >
                  +10
                </button>
              </div>
            </div>

            <div className="review-stage-footer">
              <div className="review-stage-meta">
                <span>Stream</span>
                <strong>{streamLabel || "-"}</strong>
              </div>
              <div className="review-stage-meta">
                <span>File</span>
                <strong>{videoTitle || "-"}</strong>
              </div>
              <div className="review-stage-meta">
                <span>Chunk</span>
                <strong>{chunkLabel || "-"}</strong>
              </div>
              <div className="review-stage-meta">
                <span>Frame</span>
                <strong>{Number.isFinite(currentFrame) ? currentFrame : "-"}</strong>
              </div>
            </div>
          </div>

          <aside className="review-sidebar">
            <header className="review-sidebar-head">
              <div>
                <h3>Active Annotations</h3>
                <p>Compact event cards linked to the shared playback cursor.</p>
              </div>
              <button
                type="button"
                className="secondary-button"
                onClick={() => onCreateAnnotation(currentTime)}
              >
                Create New
              </button>
            </header>

            <div className="review-sidebar-list">
              {taskContext?.text ? (
                <article className="annotation-context-card">
                  <div className="annotation-context-head">
                    <span className="annotation-context-kicker">Task Context</span>
                    <span className="annotation-context-meta">{taskContext.label || "Task Description"}</span>
                  </div>
                  <p className="annotation-context-copy">{taskContext.text}</p>
                </article>
              ) : null}

              {sortedAnnotations.length ? (
                sortedAnnotations.map((annotation) => {
                  const laneDefinition = getLaneDefinition(annotation.category);
                  const isSelected = annotation.id === selectedAnnotationId;
                  const annotationEnd = annotation.endTime ?? annotation.startTime;
                  const tags = annotation.tags?.length ? annotation.tags : laneDefinition.tags;

                  return (
                    <article
                      key={annotation.id}
                      className={isSelected ? "annotation-rail-card is-selected" : "annotation-rail-card"}
                      style={{ "--annotation-accent": laneDefinition.color }}
                    >
                      <button
                        type="button"
                        className="annotation-rail-main"
                        onClick={() => onSelectAnnotation(annotation.id)}
                      >
                        <div className="annotation-rail-head">
                          <span className="annotation-rail-type">{laneDefinition.cardLabel}</span>
                          <span className="annotation-rail-time">{formatTimecode(annotation.startTime, fps)}</span>
                        </div>
                        <strong className="annotation-rail-title">{annotation.label}</strong>
                        <p className="annotation-rail-copy">{trimText(annotation.text)}</p>
                        <div className="annotation-rail-tags">
                          {tags.map((tag) => (
                            <span key={`${annotation.id}-${tag}`} className="annotation-rail-tag">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </button>

                      {isSelected ? (
                        <div className="annotation-rail-editor">
                          <div className="annotation-rail-edit-grid">
                            <label className="annotation-edit-field">
                              <span>Label</span>
                              <input
                                type="text"
                                value={annotation.label}
                                onChange={(event) => onUpdateAnnotation(annotation.id, { label: event.target.value })}
                              />
                            </label>

                            <label className="annotation-edit-field">
                              <span>Lane</span>
                              <select
                                value={annotation.category}
                                onChange={(event) => onUpdateAnnotation(annotation.id, { category: event.target.value })}
                              >
                                {LANE_DEFINITIONS.map((definition) => (
                                  <option key={definition.id} value={definition.id}>
                                    {definition.laneLabel}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="annotation-edit-field">
                              <span>Start</span>
                              <input
                                type="number"
                                step="0.1"
                                min="0"
                                max={safeDuration}
                                value={formatRangeField(annotation.startTime)}
                                onChange={(event) =>
                                  onUpdateAnnotation(annotation.id, {
                                    startTime: parseNumericInput(event.target.value, annotation.startTime, 0, safeDuration),
                                  })
                                }
                              />
                            </label>

                            <label className="annotation-edit-field">
                              <span>End</span>
                              <input
                                type="number"
                                step="0.1"
                                min={annotation.startTime}
                                max={safeDuration}
                                value={formatRangeField(annotationEnd)}
                                onChange={(event) =>
                                  onUpdateAnnotation(annotation.id, {
                                    endTime: parseNumericInput(event.target.value, annotationEnd, annotation.startTime, safeDuration),
                                  })
                                }
                              />
                            </label>
                          </div>

                          <label className="annotation-edit-textarea">
                            <span>Description</span>
                            <textarea
                              rows={4}
                              value={annotation.text}
                              onChange={(event) => onUpdateAnnotation(annotation.id, { text: event.target.value })}
                            />
                          </label>

                          <div className="annotation-rail-actions">
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => onJumpToTime(annotation.startTime)}
                            >
                              Jump To
                            </button>
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() =>
                                onUpdateAnnotation(annotation.id, {
                                  startTime: currentTime,
                                  endTime: clampValue(currentTime + 1.25, currentTime, safeDuration),
                                })
                              }
                            >
                              Use Cursor
                            </button>
                            {annotation.source === "user" ? (
                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => onDeleteAnnotation(annotation.id)}
                              >
                                Delete
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </article>
                  );
                })
              ) : (
                <div className="review-sidebar-empty">
                  No active annotations yet. Use Create New to mark the current playback window.
                </div>
              )}
            </div>
          </aside>
        </div>

        <div className="timeline-dock">
          <div className="timeline-toolbar">
            <div className="timeline-toolbar-left">
              <span className="timeline-toolbar-title">Main Timeline</span>
              <button
                type="button"
                className={timelineMode === "frames" ? "timeline-tab is-active" : "timeline-tab"}
                aria-pressed={timelineMode === "frames"}
                onClick={() => setTimelineMode("frames")}
              >
                Frames
              </button>
              <button
                type="button"
                className={timelineMode === "seconds" ? "timeline-tab is-active" : "timeline-tab"}
                aria-pressed={timelineMode === "seconds"}
                onClick={() => setTimelineMode("seconds")}
              >
                Seconds
              </button>
            </div>

            <div className="timeline-toolbar-center">
              <span>Video {formatTimecode(videoCursorTime, fps)}</span>
              <span>Action {formatTimecode(actionCursorTime, fps)}</span>
            </div>

            <div className="timeline-toolbar-right">
              <button
                type="button"
                className="secondary-button"
                onClick={() =>
                  setPixelsPerSecond((currentValue) =>
                    clampValue(Math.round(currentValue / 1.28), MIN_PIXELS_PER_SECOND, MAX_PIXELS_PER_SECOND),
                  )
                }
              >
                -
              </button>
              <input
                className="timeline-zoom-slider"
                type="range"
                min={MIN_PIXELS_PER_SECOND}
                max={MAX_PIXELS_PER_SECOND}
                value={pixelsPerSecond}
                onChange={(event) => setPixelsPerSecond(Number(event.target.value))}
              />
              <button
                type="button"
                className="secondary-button"
                onClick={() =>
                  setPixelsPerSecond((currentValue) =>
                    clampValue(Math.round(currentValue * 1.28), MIN_PIXELS_PER_SECOND, MAX_PIXELS_PER_SECOND),
                  )
                }
              >
                +
              </button>
            </div>
          </div>

          <div className="timeline-frame">
            <div className="timeline-labels-column">
              <div className="timeline-label-spacer" />
              {lanes.map((lane) => (
                <div key={lane.id} className="timeline-lane-label">
                  {lane.laneLabel}
                </div>
              ))}
            </div>

            <div ref={scrollRef} className="timeline-scroll">
              <div ref={canvasRef} className="timeline-canvas" style={{ width: `${timelineWidth}px` }}>
                <div className="timeline-ruler-strip">
                  {ticks.map((tick) => {
                    const left = TIMELINE_PADDING + tick.time * pixelsPerSecond;
                    return (
                      <div
                        key={`ruler-${tick.time}`}
                        className={tick.isMajor ? "timeline-ruler-tick is-major" : "timeline-ruler-tick"}
                        style={{ left: `${left}px` }}
                      >
                        {tick.isMajor ? (
                          <span>{formatRulerLabel(tick.time, timelineMode, fps)}</span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                <div
                  className="timeline-playhead"
                  style={{
                    left: `${TIMELINE_PADDING + clampValue(currentTime, 0, safeDuration) * pixelsPerSecond}px`,
                  }}
                >
                  <div className="timeline-playhead-head" />
                </div>

                <div className="timeline-lanes">
                  {lanes.map((lane) => (
                    <div key={lane.id} className="timeline-lane-row">
                      {ticks
                        .filter((tick) => tick.isMajor)
                        .map((tick) => {
                          const left = TIMELINE_PADDING + tick.time * pixelsPerSecond;
                          return (
                            <div
                              key={`${lane.id}-${tick.time}`}
                              className="timeline-gridline"
                              style={{ left: `${left}px` }}
                            />
                          );
                        })}

                      {lane.annotations.map((annotation) => {
                        const laneDefinition = getLaneDefinition(annotation.category);
                        const startTime = clampValue(annotation.startTime, 0, safeDuration);
                        const endTime = clampValue(
                          annotation.endTime ?? Math.min(annotation.startTime + 0.25, safeDuration),
                          startTime,
                          safeDuration,
                        );
                        const left = TIMELINE_PADDING + startTime * pixelsPerSecond;
                        const width = Math.max((endTime - startTime) * pixelsPerSecond, 18);
                        const isSelected = annotation.id === selectedAnnotationId;

                        return (
                          <button
                            key={annotation.id}
                            type="button"
                            className={
                              draggingAnnotationId === annotation.id
                                ? "timeline-block is-selected is-dragging"
                                : isSelected
                                  ? "timeline-block is-selected"
                                  : "timeline-block"
                            }
                            style={{
                              left: `${left}px`,
                              width: `${width}px`,
                              "--timeline-block-color": laneDefinition.color,
                            }}
                            onPointerDown={(event) => handleTimelineBlockPointerDown(event, annotation)}
                            onClick={() => {
                              onSelectAnnotation(annotation.id);
                              onJumpToTime(annotation.startTime);
                            }}
                          >
                            <span>{annotation.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
