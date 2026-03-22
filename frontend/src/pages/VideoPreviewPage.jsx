import { useEffect, useMemo, useRef, useState } from "react";

import AnnotationWorkspaceCard from "../components/annotations/AnnotationWorkspaceCard";
import ChartCard from "../components/charts/ChartCard";
import SectionCard from "../components/common/SectionCard";
import { useVideoPreview } from "../hooks/useVideoPreview";
import { buildJointComparisonOption } from "../utils/charts";
import { formatNumber } from "../utils/format";

const VIDEO_VIEW_MODES = [
  { id: "overview", label: "Overview", description: "Show all videos on the current page." },
  { id: "switch", label: "Switch", description: "Switch one focused player between videos." },
];
const ANNOTATION_SEED_COLORS = [
  "#44d7ff",
  "#ff8a5b",
  "#b7ff5c",
  "#ffd84d",
  "#ff6ba8",
  "#8c9bff",
];
const EMPTY_ITEMS = [];
const CLIP_TIME_EPSILON = 0.05;

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function clampAnnotationTime(value, maxValue) {
  return Math.min(Math.max(value, 0), Math.max(maxValue, 0));
}

function clampToClipWindow(videoItem, absoluteTime, duration = Number.POSITIVE_INFINITY) {
  const clipStart = getClipStart(videoItem);
  const clipEnd = getClipEnd(videoItem);
  let nextTime = Number.isFinite(absoluteTime) ? absoluteTime : clipStart;

  nextTime = Math.max(nextTime, clipStart);
  if (isFiniteNumber(clipEnd)) {
    nextTime = Math.min(nextTime, clipEnd);
  }
  if (Number.isFinite(duration)) {
    nextTime = Math.min(nextTime, duration);
  }

  return nextTime;
}

function buildDefaultAnnotationText(summary, selectedTaskValue, selectedRecordKey, taskOptions) {
  const matchedTaskOption =
    taskOptions.find((option) => String(option.value) === String(summary?.task_value ?? selectedTaskValue))
    || taskOptions.find((option) => String(option.value) === String(summary?.task_id ?? ""))
    || taskOptions.find((option) => String(option.value) === String(selectedTaskValue));

  const taskDescription = [
    summary?.task_description,
    matchedTaskOption?.description,
    summary?.task_label,
    matchedTaskOption?.label,
    summary?.task_value,
    selectedTaskValue,
  ]
    .map((value) => (value === null || value === undefined ? "" : String(value).trim()))
    .find(Boolean);

  if (taskDescription) {
    return taskDescription;
  }

  const descriptionLines = [];
  if (summary?.episode_value || selectedRecordKey) {
    descriptionLines.push(`Episode: ${summary?.episode_value || selectedRecordKey}`);
  }
  if (summary?.record_key || selectedRecordKey) {
    descriptionLines.push(`Record Key: ${summary?.record_key || selectedRecordKey}`);
  }

  return descriptionLines.join("\n") || "Add an annotation for the current task.";
}

function findClosestPlaybackIndex(timeValues, currentTime) {
  if (!timeValues.length) {
    return 0;
  }

  let closestIndex = 0;
  let smallestDiff = Number.POSITIVE_INFINITY;

  timeValues.forEach((timeValue, index) => {
    const diff = Math.abs(timeValue - currentTime);
    if (diff < smallestDiff) {
      smallestDiff = diff;
      closestIndex = index;
    }
  });

  return closestIndex;
}

function getClipStart(videoItem) {
  return typeof videoItem?.from_timestamp === "number" ? videoItem.from_timestamp : 0;
}

function getClipEnd(videoItem) {
  return typeof videoItem?.to_timestamp === "number" ? videoItem.to_timestamp : null;
}

function getRelativePlaybackTime(videoItem, absoluteTime) {
  return Math.max(absoluteTime - getClipStart(videoItem), 0);
}

function SyncedVideoOverview({ videos, onPlaybackTimeChange }) {
  const videoRefs = useRef([]);
  const isSyncingRef = useRef(false);
  const rafRef = useRef(0);
  const activeSourceRef = useRef(null);
  const onPlaybackTimeChangeRef = useRef(onPlaybackTimeChange);

  useEffect(() => {
    onPlaybackTimeChangeRef.current = onPlaybackTimeChange;
  }, [onPlaybackTimeChange]);

  useEffect(() => {
    videoRefs.current = videoRefs.current.slice(0, videos.length);
  }, [videos]);

  useEffect(() => {
    const elements = videoRefs.current.filter(Boolean);
    if (!elements.length) {
      return undefined;
    }

    function stopPolling() {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    }

    function startPolling(sourceElement) {
      activeSourceRef.current = sourceElement;
      stopPolling();

      const tick = () => {
        if (!activeSourceRef.current) {
          return;
        }
        const sourceIndex = videoRefs.current.indexOf(activeSourceRef.current);
        const sourceVideo = sourceIndex >= 0 ? videos[sourceIndex] : null;
        const boundedTime = clampToClipWindow(
          sourceVideo,
          activeSourceRef.current.currentTime,
          activeSourceRef.current.duration,
        );
        if (Math.abs(activeSourceRef.current.currentTime - boundedTime) > CLIP_TIME_EPSILON) {
          activeSourceRef.current.currentTime = boundedTime;
        }
        const relativeTime = getRelativePlaybackTime(
          sourceVideo,
          boundedTime,
        );

        onPlaybackTimeChangeRef.current?.(relativeTime);
        const clipEnd = getClipEnd(sourceVideo);
        if (isFiniteNumber(clipEnd) && boundedTime >= clipEnd - CLIP_TIME_EPSILON) {
          if (!activeSourceRef.current.paused) {
            activeSourceRef.current.pause();
          }
          rafRef.current = 0;
          return;
        }
        if (!activeSourceRef.current.paused && !activeSourceRef.current.ended) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = 0;
        }
      };

      rafRef.current = window.requestAnimationFrame(tick);
    }

    function withSyncLock(callback) {
      if (isSyncingRef.current) {
        return;
      }

      isSyncingRef.current = true;
      callback();
      window.setTimeout(() => {
        isSyncingRef.current = false;
      }, 0);
    }

    function syncFrom(sourceElement, sourceIndex, syncType) {
      const sourceVideo = videos[sourceIndex] || null;
      const relativeTime = getRelativePlaybackTime(sourceVideo, sourceElement.currentTime);

      withSyncLock(() => {
        elements.forEach((element, elementIndex) => {
          if (element === sourceElement) {
            return;
          }

          const targetVideo = videos[elementIndex] || null;
          const nextTime = clampToClipWindow(
            targetVideo,
            getClipStart(targetVideo) + relativeTime,
            element.duration,
          );

          if (syncType === "time") {
            if (Math.abs(element.currentTime - nextTime) > 0.12) {
              element.currentTime = nextTime;
            }
            return;
          }

          if (syncType === "play") {
            element.currentTime = nextTime;
            element.playbackRate = sourceElement.playbackRate;
            void element.play().catch(() => { });
            return;
          }

          if (syncType === "pause") {
            element.currentTime = nextTime;
            element.pause();
            return;
          }

          if (syncType === "rate") {
            element.playbackRate = sourceElement.playbackRate;
          }
        });
      });
    }

    const cleanups = elements.map((element, index) => {
      const handleLoadedMetadata = () => {
        const clipStart = getClipStart(videos[index]);
        const nextTime = clampToClipWindow(videos[index], clipStart, element.duration);
        if (Math.abs(element.currentTime - nextTime) > 0.1) {
          element.currentTime = nextTime;
        }
        onPlaybackTimeChangeRef.current?.(
          getRelativePlaybackTime(videos[index], element.currentTime),
        );
      };
      const handlePlay = () => {
        syncFrom(element, index, "play");
        startPolling(element);
      };
      const handlePause = () => {
        syncFrom(element, index, "pause");
        onPlaybackTimeChangeRef.current?.(
          getRelativePlaybackTime(videos[index], element.currentTime),
        );
        if (activeSourceRef.current === element) {
          stopPolling();
        }
      };
      const handleSeeking = () => {
        const nextTime = clampToClipWindow(videos[index], element.currentTime, element.duration);
        if (Math.abs(element.currentTime - nextTime) > CLIP_TIME_EPSILON) {
          element.currentTime = nextTime;
        }
        const relativeTime = getRelativePlaybackTime(videos[index], element.currentTime);
        syncFrom(element, index, "time");
        onPlaybackTimeChangeRef.current?.(relativeTime);
      };
      const handleRateChange = () => syncFrom(element, index, "rate");

      element.addEventListener("loadedmetadata", handleLoadedMetadata);
      element.addEventListener("play", handlePlay);
      element.addEventListener("pause", handlePause);
      element.addEventListener("seeking", handleSeeking);
      element.addEventListener("ratechange", handleRateChange);

      return () => {
        element.removeEventListener("loadedmetadata", handleLoadedMetadata);
        element.removeEventListener("play", handlePlay);
        element.removeEventListener("pause", handlePause);
        element.removeEventListener("seeking", handleSeeking);
        element.removeEventListener("ratechange", handleRateChange);
      };
    });

    return () => {
      stopPolling();
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [videos]);

  return (
    <div className="video-overview-grid">
      {videos.map((videoItem, index) => (
        <article key={videoItem.path} className="video-preview-card">
          <header className="video-preview-card-head">
            <div>
              <span className="video-preview-card-label">Stream</span>
              <h3 className="video-preview-card-title">{videoItem.stream}</h3>
            </div>
            <span className="video-preview-card-file">{videoItem.filename}</span>
          </header>

          <video
            ref={(element) => {
              videoRefs.current[index] = element;
            }}
            key={videoItem.path}
            className="video-preview-player"
            controls
            playsInline
            muted
            preload="metadata"
            src={videoItem.url}
          />

          <div className="video-preview-card-meta">
            <span>{videoItem.chunk || "chunk-unknown"}</span>
            <span>{videoItem.path}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function VideoPreviewPage({ dataset, dashboard, recordMode }) {
  const {
    payload,
    isLoading,
    error,
    selectedVideoPath,
    setSelectedVideoPath,
    activeStream,
    offset,
    limit,
    goPreviousPage,
    goNextPage,
  } = useVideoPreview(dataset, {
    recordKeyField: recordMode.indexPayload?.record_key_field,
    recordKey: recordMode.selectedRecordKey,
  });
  const [viewMode, setViewMode] = useState("overview");
  const [playbackState, setPlaybackState] = useState({ index: 0, time: 0 });
  const [areJointChartsCollapsed, setAreJointChartsCollapsed] = useState(false);
  const [isStudioPaused, setIsStudioPaused] = useState(true);
  const [annotations, setAnnotations] = useState([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState(null);
  const annotationIdRef = useRef(0);
  const switchVideoRef = useRef(null);
  const recordDetailVideos = recordMode.detailPayload?.videos ?? EMPTY_ITEMS;
  const visibleVideos = recordDetailVideos.length > 0 ? recordDetailVideos : (payload?.videos ?? EMPTY_ITEMS);
  const effectiveSelectedVideo = visibleVideos.find((v) => v.path === selectedVideoPath) || visibleVideos[0] || null;
  const jointTrajectory = recordMode.detailPayload?.joint_trajectory || null;
  const jointCharts = jointTrajectory?.joint_trajectories ?? EMPTY_ITEMS;
  const timeValues = jointTrajectory?.time_values ?? EMPTY_ITEMS;
  const frameValues = jointTrajectory?.frame_values ?? EMPTY_ITEMS;
  const recordSummary = recordMode.detailPayload?.summary || null;
  const taskOptions = recordMode.taskOptions || EMPTY_ITEMS;
  const clipDuration = useMemo(() => {
    const clipStart = getClipStart(effectiveSelectedVideo);
    const clipEnd = getClipEnd(effectiveSelectedVideo);

    if (isFiniteNumber(clipStart) && isFiniteNumber(clipEnd)) {
      return Math.max(clipEnd - clipStart, 0);
    }

    return 0;
  }, [effectiveSelectedVideo]);
  const relativeTimeValues = useMemo(() => {
    if (!timeValues.length) {
      return [];
    }

    const baseTime = isFiniteNumber(timeValues[0]) ? timeValues[0] : 0;
    return timeValues.map((timeValue) => {
      if (!isFiniteNumber(timeValue)) {
        return 0;
      }
      return Math.max(timeValue - baseTime, 0);
    });
  }, [timeValues]);
  const summaryDuration = useMemo(() => {
    if (!recordSummary) {
      return 0;
    }

    const startTimestamp = recordSummary.start_timestamp;
    const endTimestamp = recordSummary.end_timestamp;
    if (!isFiniteNumber(startTimestamp) || !isFiniteNumber(endTimestamp)) {
      return 0;
    }

    return Math.max(endTimestamp - startTimestamp, 0);
  }, [recordSummary]);
  const videoCurrentTime = playbackState.time ?? 0;
  const actionPlaybackIndex = relativeTimeValues.length
    ? findClosestPlaybackIndex(relativeTimeValues, playbackState.time ?? 0)
    : playbackState.index;
  const actionCurrentTime = relativeTimeValues[actionPlaybackIndex] ?? videoCurrentTime;
  const timelineDuration = Math.max(
    relativeTimeValues.length ? relativeTimeValues[relativeTimeValues.length - 1] : 0,
    summaryDuration,
    clipDuration,
    1,
  );
  const defaultAnnotationText = useMemo(
    () =>
      buildDefaultAnnotationText(
        recordSummary,
        recordMode.selectedTaskValue,
        recordMode.selectedRecordKey,
        taskOptions,
      ),
    [recordSummary, recordMode.selectedTaskValue, recordMode.selectedRecordKey, taskOptions],
  );
  const taskContext = useMemo(
    () => ({
      label: recordSummary?.task_label || recordSummary?.task_value || recordMode.selectedTaskValue || "Task Description",
      text: defaultAnnotationText,
    }),
    [defaultAnnotationText, recordMode.selectedTaskValue, recordSummary],
  );

  useEffect(() => {
    setPlaybackState({ index: 0, time: 0 });
  }, [recordMode.selectedRecordKey, selectedVideoPath, viewMode]);

  useEffect(() => {
    annotationIdRef.current = 0;
    if (!recordMode.selectedRecordKey) {
      setAnnotations([]);
      setSelectedAnnotationId(null);
      return;
    }
    setAnnotations([]);
    setSelectedAnnotationId(null);
  }, [dataset, recordMode.selectedRecordKey]);

  useEffect(() => {
    const activeVideo =
      viewMode === "switch" ? switchVideoRef.current : document.querySelector(".video-preview-player");
    if (activeVideo) {
      if (viewMode === "switch") {
        handlePlaybackTimeChange(
          getRelativePlaybackTime(effectiveSelectedVideo, activeVideo.currentTime || 0),
        );
      } else {
        handlePlaybackTimeChange(
          getRelativePlaybackTime(visibleVideos[0], activeVideo.currentTime || 0),
        );
      }
    }
  }, [viewMode, effectiveSelectedVideo, visibleVideos]);

  function handlePlaybackTimeChange(currentTime) {
    const nextIndex = relativeTimeValues.length ? findClosestPlaybackIndex(relativeTimeValues, currentTime) : 0;
    setPlaybackState((currentState) => {
      if (
        currentState.index === nextIndex &&
        Math.abs(currentState.time - currentTime) < 0.05
      ) {
        return currentState;
      }
      return { index: nextIndex, time: currentTime };
    });
  }

  useEffect(() => {
    if (viewMode !== "switch") {
      return undefined;
    }

    const player = switchVideoRef.current;
    if (!player) {
      return undefined;
    }

    let rafId = 0;

    function stopPolling() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function poll() {
      const boundedTime = clampToClipWindow(effectiveSelectedVideo, player.currentTime, player.duration);
      if (Math.abs(player.currentTime - boundedTime) > CLIP_TIME_EPSILON) {
        player.currentTime = boundedTime;
      }

      const clipEnd = getClipEnd(effectiveSelectedVideo);
      if (isFiniteNumber(clipEnd) && boundedTime >= clipEnd - CLIP_TIME_EPSILON) {
        if (!player.paused) {
          player.pause();
        }
        handlePlaybackTimeChange(getRelativePlaybackTime(effectiveSelectedVideo, boundedTime));
        stopPolling();
        return;
      }

      const relativeTime = getRelativePlaybackTime(effectiveSelectedVideo, boundedTime);

      handlePlaybackTimeChange(relativeTime);
      if (!player.paused && !player.ended) {
        rafId = window.requestAnimationFrame(poll);
      } else {
        rafId = 0;
      }
    }

    function startPolling() {
      stopPolling();
      rafId = window.requestAnimationFrame(poll);
    }

    const handleLoadedMetadata = () => {
      const clipStart = getClipStart(effectiveSelectedVideo);
      const nextTime = clampToClipWindow(effectiveSelectedVideo, clipStart, player.duration);
      if (Math.abs(player.currentTime - nextTime) > 0.1) {
        player.currentTime = nextTime;
      }
      setIsStudioPaused(player.paused);
      handlePlaybackTimeChange(getRelativePlaybackTime(effectiveSelectedVideo, player.currentTime));
    };
    const handlePlay = () => {
      setIsStudioPaused(false);
      startPolling();
    };
    const handlePause = () => {
      setIsStudioPaused(true);
      handlePlaybackTimeChange(getRelativePlaybackTime(effectiveSelectedVideo, player.currentTime));
      stopPolling();
    };
    const handleEnded = () => {
      setIsStudioPaused(true);
      handlePlaybackTimeChange(getRelativePlaybackTime(effectiveSelectedVideo, player.currentTime));
      stopPolling();
    };
    const handleSeeking = () => {
      const nextTime = clampToClipWindow(effectiveSelectedVideo, player.currentTime, player.duration);
      if (Math.abs(player.currentTime - nextTime) > CLIP_TIME_EPSILON) {
        player.currentTime = nextTime;
      }
      const relativeTime = getRelativePlaybackTime(effectiveSelectedVideo, player.currentTime);
      handlePlaybackTimeChange(relativeTime);
    };

    player.addEventListener("loadedmetadata", handleLoadedMetadata);
    player.addEventListener("play", handlePlay);
    player.addEventListener("pause", handlePause);
    player.addEventListener("ended", handleEnded);
    player.addEventListener("seeking", handleSeeking);

    if (player.readyState >= 1) {
      handleLoadedMetadata();
    }

    return () => {
      stopPolling();
      player.removeEventListener("loadedmetadata", handleLoadedMetadata);
      player.removeEventListener("play", handlePlay);
      player.removeEventListener("pause", handlePause);
      player.removeEventListener("ended", handleEnded);
      player.removeEventListener("seeking", handleSeeking);
    };
  }, [viewMode, effectiveSelectedVideo, selectedVideoPath]);

  const playbackPosition = timeValues.length
    ? {
      index: playbackState.index,
      time: playbackState.time ?? 0,
      frame: frameValues[playbackState.index] ?? playbackState.index,
    }
    : null;

  function createAnnotation(annotationTime) {
    const nextId = `${recordMode.selectedRecordKey || "annotation"}-user-${annotationIdRef.current + 1}`;
    annotationIdRef.current += 1;

    const startTime = clampAnnotationTime(annotationTime, timelineDuration);
    const endTime = clampAnnotationTime(startTime + Math.min(Math.max(timelineDuration * 0.08, 0.6), 1.5), timelineDuration);
    const nextAnnotation = {
      id: nextId,
      label: `Annotation ${annotationIdRef.current}`,
      text: "",
      color: ANNOTATION_SEED_COLORS[annotationIdRef.current % ANNOTATION_SEED_COLORS.length],
      startTime,
      endTime: endTime > startTime ? endTime : Math.min(startTime + 0.5, timelineDuration),
      source: "user",
      category: "movement",
      tags: ["Motion", "Manual"],
    };

    setAnnotations((currentAnnotations) => [...currentAnnotations, nextAnnotation]);
    setSelectedAnnotationId(nextId);
  }

  function updateAnnotation(annotationId, patch) {
    setAnnotations((currentAnnotations) =>
      currentAnnotations.map((annotation) => {
        if (annotation.id !== annotationId) {
          return annotation;
        }

        const nextStartTime =
          patch.startTime !== undefined
            ? clampAnnotationTime(patch.startTime, timelineDuration)
            : annotation.startTime;
        const rawEndTime =
          patch.endTime !== undefined
            ? clampAnnotationTime(patch.endTime, timelineDuration)
            : annotation.endTime;
        const nextEndTime =
          rawEndTime === null ? null : Math.max(rawEndTime, nextStartTime);

        return {
          ...annotation,
          ...patch,
          startTime: nextStartTime,
          endTime: nextEndTime,
        };
      }),
    );
  }

  function deleteAnnotation(annotationId) {
    setAnnotations((currentAnnotations) => {
      const remainingAnnotations = currentAnnotations.filter((annotation) => annotation.id !== annotationId);
      if (selectedAnnotationId === annotationId) {
        setSelectedAnnotationId(remainingAnnotations[0]?.id || null);
      }
      return remainingAnnotations;
    });
  }

  function getActiveVideoElement() {
    if (viewMode === "switch") {
      return switchVideoRef.current;
    }
    return document.querySelector(".video-preview-player");
  }

  function getActiveTimelineVideo() {
    if (viewMode === "switch") {
      return effectiveSelectedVideo;
    }
    return visibleVideos[0] || effectiveSelectedVideo;
  }

  function seekToAnnotationTime(nextTime) {
    const activeVideo = getActiveVideoElement();
    const activeTimelineVideo = getActiveTimelineVideo();
    const relativeTime = clampAnnotationTime(nextTime, timelineDuration);

    if (activeVideo && activeTimelineVideo) {
      activeVideo.currentTime = clampToClipWindow(
        activeTimelineVideo,
        getClipStart(activeTimelineVideo) + relativeTime,
        activeVideo.duration,
      );
    }

    handlePlaybackTimeChange(relativeTime);
  }

  function toggleStudioPlayback() {
    const player = switchVideoRef.current;
    if (!player) {
      return;
    }

    if (player.paused) {
      void player.play().catch(() => { });
      return;
    }

    player.pause();
  }

  function seekStudioPlayback(deltaSeconds) {
    const player = switchVideoRef.current;
    if (!player || !effectiveSelectedVideo) {
      return;
    }

    const clipStart = getClipStart(effectiveSelectedVideo);
    const clipEnd = getClipEnd(effectiveSelectedVideo);
    const maxTime = Number.isFinite(player.duration) ? player.duration : player.currentTime + deltaSeconds;
    const boundedTime = clampToClipWindow(
      effectiveSelectedVideo,
      Math.min(
        Math.max(player.currentTime + deltaSeconds, clipStart),
        clipEnd !== null ? Math.min(clipEnd, maxTime) : maxTime,
      ),
      maxTime,
    );

    player.currentTime = boundedTime;
    handlePlaybackTimeChange(getRelativePlaybackTime(effectiveSelectedVideo, boundedTime));
  }

  const statusText =
    error ||
    (isLoading
      ? "Loading video manifest..."
      : `Showing ${formatNumber(offset + 1)} - ${formatNumber(
        Math.min(offset + limit, payload?.total_videos || 0),
      )} / ${formatNumber(payload?.total_videos || 0)} videos`);

  return (
    <div className="stack-grid">
      <div className="compact-page-head">
        <h2>Video Preview</h2>
      </div>

      <SectionCard
        title="Video Preview"
        description="Switch between an overview grid and a single focused player."
      >
        <div className="video-toolbar">
          <div className="video-meta">
            <span>Dataset</span>
            <strong>{payload?.dataset || dataset || "-"}</strong>
          </div>
          <div className="video-meta">
            <span>Selected Stream</span>
            <strong>{effectiveSelectedVideo?.stream || activeStream || "-"}</strong>
          </div>
          <div className="video-meta">
            <span>Total Videos</span>
            <strong>{formatNumber(payload?.total_all_videos)}</strong>
          </div>
        </div>

        <div className="video-view-modes" role="tablist" aria-label="Video preview modes">
          {VIDEO_VIEW_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className={viewMode === mode.id ? "video-mode-button is-active" : "video-mode-button"}
              aria-pressed={viewMode === mode.id}
              onClick={() => setViewMode(mode.id)}
            >
              <span>{mode.label}</span>
              <strong>{mode.description}</strong>
            </button>
          ))}
        </div>

        <div className={error ? "status-panel error" : "status-panel"}>{statusText}</div>

        {viewMode === "overview" ? (
          <SyncedVideoOverview
            videos={visibleVideos}
            onPlaybackTimeChange={handlePlaybackTimeChange}
          />
        ) : (
          <>
            <div className="video-grid">
              {visibleVideos.map((videoItem) => (
                <button
                  key={videoItem.path}
                  type="button"
                  className={selectedVideoPath === videoItem.path ? "video-tile is-active" : "video-tile"}
                  onClick={() => setSelectedVideoPath(videoItem.path)}
                >
                  <span className="video-tile-title">{videoItem.filename}</span>
                  <span className="video-tile-meta">{videoItem.stream}</span>
                  <span className="video-tile-meta">{videoItem.chunk || "chunk-unknown"}</span>
                </button>
              ))}
            </div>
            <div className="status-panel">
              Focused annotation review is available in the workspace below. Select a stream tile to change the active video.
            </div>
          </>
        )}

        <div className="video-pagination">
          <button
            type="button"
            className="secondary-button"
            onClick={goPreviousPage}
            disabled={offset === 0 || isLoading}
          >
            Previous
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={goNextPage}
            disabled={!payload?.has_more || isLoading}
          >
            Next
          </button>
        </div>
      </SectionCard>

      {viewMode === "switch" && effectiveSelectedVideo ? (
        <AnnotationWorkspaceCard
          videoRef={switchVideoRef}
          videoSource={effectiveSelectedVideo.url}
          videoTitle={effectiveSelectedVideo.filename}
          fps={dashboard?.summary?.fps}
          streamLabel={effectiveSelectedVideo.stream || activeStream}
          chunkLabel={effectiveSelectedVideo.chunk}
          currentFrame={playbackPosition?.frame}
          isPaused={isStudioPaused}
          videoCurrentTime={videoCurrentTime}
          actionCurrentTime={actionCurrentTime}
          timelineDuration={timelineDuration}
          taskContext={taskContext}
          annotations={annotations}
          selectedAnnotationId={selectedAnnotationId}
          onSelectAnnotation={setSelectedAnnotationId}
          onCreateAnnotation={createAnnotation}
          onUpdateAnnotation={updateAnnotation}
          onDeleteAnnotation={deleteAnnotation}
          onJumpToTime={seekToAnnotationTime}
          onSeekRelative={seekStudioPlayback}
          onTogglePlayback={toggleStudioPlayback}
        />
      ) : (
        <div className="status-panel">
          Switch to the focused player mode to open the video review console and annotation timeline.
        </div>
      )}

      <SectionCard
        title="Joint Angles"
        description="Action vs state trajectories with a moving playback marker."
        actions={
          jointCharts.length ? (
            <button
              type="button"
              className="secondary-button"
              aria-expanded={!areJointChartsCollapsed}
              onClick={() => setAreJointChartsCollapsed((currentState) => !currentState)}
            >
              {areJointChartsCollapsed ? "Show Charts" : "Hide Charts"}
            </button>
          ) : null
        }
      >
        {recordMode.isDetailLoading ? (
          <div className="status-panel">Loading joint trajectories...</div>
        ) : jointCharts.length ? (
          <>
            <div className="joint-chart-summary">
              <div className="video-meta">
                <span>Episode</span>
                <strong>{recordMode.episodeQuery || recordMode.selectedRecordKey || "-"}</strong>
              </div>
              <div className="video-meta">
                <span>Current Time</span>
                <strong>
                  {playbackPosition ? `${playbackPosition.time.toFixed(2)} s` : "-"}
                </strong>
              </div>
              <div className="video-meta">
                <span>Current Frame</span>
                <strong>{playbackPosition ? formatNumber(playbackPosition.frame) : "-"}</strong>
              </div>
            </div>

            {areJointChartsCollapsed ? (
              <div className="status-panel">
                Joint charts are hidden. Use &quot;Show Charts&quot; to expand {formatNumber(jointCharts.length)} plots.
              </div>
            ) : (
              <div className="joint-chart-grid">
                {jointCharts.map((jointChart) => (
                  <ChartCard
                    key={jointChart.joint_name}
                    title={jointChart.joint_name}
                    subtitle="Action cyan / State rose"
                    option={buildJointComparisonOption(
                      relativeTimeValues,
                      jointChart.action_values,
                      jointChart.state_values,
                      playbackPosition
                        ? {
                          time: playbackPosition.time,
                          actionValue: jointChart.action_values[playbackPosition.index],
                          stateValue: jointChart.state_values[playbackPosition.index],
                        }
                        : null,
                    )}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="status-panel">No joint trajectory data for the selected episode.</div>
        )}
      </SectionCard>
    </div>
  );
}
