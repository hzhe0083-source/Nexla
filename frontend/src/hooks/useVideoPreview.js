import { useEffect, useMemo, useState } from "react";

import { fetchDatasetVideos } from "../services/api";

export function useVideoPreview(dataset, options = {}) {
  const [payload, setPayload] = useState(null);
  const [selectedStream, setSelectedStream] = useState("");
  const [selectedVideoPath, setSelectedVideoPath] = useState("");
  const [offset, setOffset] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const limit = 18;

  useEffect(() => {
    setPayload(null);
    setSelectedStream("");
    setSelectedVideoPath("");
    setOffset(0);
    setError("");
  }, [dataset]);

  useEffect(() => {
    if (!dataset) {
      return undefined;
    }

    let active = true;
    setIsLoading(true);

    fetchDatasetVideos(dataset, {
      stream: selectedStream || undefined,
      offset,
      limit,
      record_key_field: options.recordKeyField,
      record_key: options.recordKey,
    })
      .then((data) => {
        if (!active) {
          return;
        }

        setPayload(data);
        setError("");
        setSelectedVideoPath((previousPath) =>
          data.videos.some((video) => video.path === previousPath)
            ? previousPath
            : data.videos[0]?.path || "",
        );
      })
      .catch((requestError) => {
        if (!active) {
          return;
        }
        setPayload(null);
        setError(requestError.message || "视频预览加载失败");
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [dataset, selectedStream, offset, options.recordKeyField, options.recordKey]);

  const selectedVideo = useMemo(() => {
    const videos = payload?.videos || [];
    return videos.find((video) => video.path === selectedVideoPath) || videos[0] || null;
  }, [payload, selectedVideoPath]);

  return {
    payload,
    isLoading,
    error,
    selectedVideo,
    selectedVideoPath,
    setSelectedVideoPath,
    activeStream: selectedStream || payload?.selected_stream || "",
    setStream: (streamName) => {
      setSelectedStream(streamName);
      setOffset(0);
    },
    offset,
    limit,
    goPreviousPage: () => setOffset((currentOffset) => Math.max(currentOffset - limit, 0)),
    goNextPage: () => setOffset((currentOffset) => currentOffset + limit),
  };
}
