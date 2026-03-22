import { useEffect, useMemo, useState } from "react";

import { fetchDatasetRecords, fetchRecordDetail } from "../services/api";

function normalizeSelectorValue(value) {
  return value.trim().toLowerCase().replace(/^episode\s+/, "");
}

export function useRecordMode(dataset) {
  const [indexPayload, setIndexPayload] = useState(null);
  const [detailPayload, setDetailPayload] = useState(null);
  const [selectedTaskValue, setSelectedTaskValue] = useState("");
  const [taskQuery, setTaskQuery] = useState("");
  const [selectedRecordKey, setSelectedRecordKey] = useState("");
  const [episodeQuery, setEpisodeQuery] = useState("");
  const [isIndexLoading, setIsIndexLoading] = useState(false);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setIndexPayload(null);
    setDetailPayload(null);
    setSelectedTaskValue("");
    setTaskQuery("");
    setSelectedRecordKey("");
    setEpisodeQuery("");
    setError("");
  }, [dataset]);

  useEffect(() => {
    if (!dataset) {
      return undefined;
    }

    let active = true;
    setIsIndexLoading(true);

    fetchDatasetRecords(dataset)
      .then((payload) => {
        if (!active) {
          return;
        }
        setIndexPayload(payload);
        setSelectedTaskValue(payload.default_task || "");
        setTaskQuery(payload.default_task || "");
        setSelectedRecordKey(payload.default_record || "");
        const defaultEpisode =
          (payload.episode_options_by_task?.[payload.default_task] || []).find(
            (option) => option.value === payload.default_record,
          ) || null;
        setEpisodeQuery(defaultEpisode?.label || payload.default_record || "");
      })
      .catch((requestError) => {
        if (!active) {
          return;
        }
        setError(requestError.message || "Failed to load record index");
      })
      .finally(() => {
        if (active) {
          setIsIndexLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [dataset]);

  const taskOptions = useMemo(() => indexPayload?.task_options || [], [indexPayload]);
  const episodeOptions = useMemo(() => {
    if (!selectedTaskValue) {
      return [];
    }
    return indexPayload?.episode_options_by_task?.[selectedTaskValue] || [];
  }, [indexPayload, selectedTaskValue]);

  useEffect(() => {
    if (!selectedTaskValue) {
      setSelectedRecordKey("");
      setEpisodeQuery("");
      return;
    }

    const currentEpisode = episodeOptions.find((option) => option.value === selectedRecordKey);
    if (currentEpisode) {
      if (episodeQuery !== currentEpisode.label) {
        setEpisodeQuery(currentEpisode.label);
      }
      return;
    }

    const nextEpisode = episodeOptions[0];
    if (!nextEpisode) {
      setSelectedRecordKey("");
      setEpisodeQuery("");
      return;
    }

    setSelectedRecordKey(nextEpisode.value);
    setEpisodeQuery(nextEpisode.label);
  }, [selectedTaskValue, episodeOptions, selectedRecordKey, episodeQuery]);

  useEffect(() => {
    if (!dataset || !selectedRecordKey) {
      return undefined;
    }

    let active = true;
    setDetailPayload(null);
    setIsDetailLoading(true);

    fetchRecordDetail(dataset, selectedRecordKey)
      .then((payload) => {
        if (!active) {
          return;
        }
        setDetailPayload(payload);
        setError("");
      })
      .catch((requestError) => {
        if (!active) {
          return;
        }
        setDetailPayload(null);
        setError(requestError.message || "Failed to load record detail");
      })
      .finally(() => {
        if (active) {
          setIsDetailLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [dataset, selectedRecordKey]);

  function matchOption(options, input) {
    const normalized = normalizeSelectorValue(input);
    return options.find(
      (option) =>
        normalizeSelectorValue(option.label) === normalized ||
        normalizeSelectorValue(option.value) === normalized,
    );
  }

  function applyTaskSelection(taskInput = taskQuery) {
    const matchedTask = matchOption(taskOptions, taskInput);
    if (!matchedTask) {
      return false;
    }

    setSelectedTaskValue(matchedTask.value);
    setTaskQuery(matchedTask.label);
    return true;
  }

  function selectTask(taskInput) {
    setTaskQuery(taskInput);
    applyTaskSelection(taskInput);
  }

  function applyEpisodeSelection(episodeInput = episodeQuery) {
    const matchedEpisode = matchOption(episodeOptions, episodeInput);
    if (!matchedEpisode) {
      return false;
    }

    setSelectedRecordKey(matchedEpisode.value);
    setEpisodeQuery(matchedEpisode.label);
    return true;
  }

  function selectEpisode(episodeInput) {
    setEpisodeQuery(episodeInput);
    applyEpisodeSelection(episodeInput);
  }

  return {
    indexPayload,
    detailPayload,
    selectedTaskValue,
    setSelectedTaskValue,
    taskQuery,
    setTaskQuery: selectTask,
    selectedRecordKey,
    setSelectedRecordKey,
    episodeQuery,
    setEpisodeQuery: selectEpisode,
    applyEpisodeSelection,
    isIndexLoading,
    isDetailLoading,
    error,
    taskOptions,
    episodeOptions,
  };
}
