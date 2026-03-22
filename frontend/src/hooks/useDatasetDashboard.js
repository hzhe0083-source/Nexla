import { useEffect, useRef, useState } from "react";

import { fetchBootstrap, fetchDataset, fetchSuggestions } from "../services/api";

export function useDatasetDashboard() {
  const [bootstrap, setBootstrap] = useState({
    defaultDataset: "",
    exampleDatasets: [],
  });
  const [activeDataset, setActiveDataset] = useState("");
  const [query, setQuery] = useState("");
  const [dashboard, setDashboard] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [status, setStatus] = useState("正在初始化页面...");
  const [error, setError] = useState("");
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const debounceRef = useRef(null);

  async function loadDataset(datasetName) {
    const normalized = datasetName.trim();
    if (!normalized) {
      setError("请输入 dataset 名称，例如 owner/name");
      setStatus("缺少 dataset 名称");
      return null;
    }

    setQuery(normalized);
    setSuggestions([]);
    setError("");
    setStatus("正在读取 Hugging Face dataset 信息...");
    setIsLoading(true);

    try {
      const payload = await fetchDataset(normalized);
      setDashboard(payload);
      setActiveDataset(payload.dataset || normalized);
      setStatus(`读取完成：${payload.dataset}`);
      return payload;
    } catch (requestError) {
      setError(requestError.message || "读取失败");
      setStatus("读取失败");
      return null;
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function bootstrapApp() {
      try {
        const data = await fetchBootstrap();
        if (!active) {
          return;
        }
        setBootstrap(data);
        setQuery("");
        setStatus("Ready to load a dataset.");
      } catch (requestError) {
        if (!active) {
          return;
        }
        setError(requestError.message || "初始化失败");
        setStatus("初始化失败");
      } finally {
        if (active) {
          setIsBootstrapping(false);
        }
      }
    }

    bootstrapApp();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    window.clearTimeout(debounceRef.current);

    const normalizedQuery = query.trim();

    if (!normalizedQuery || normalizedQuery === activeDataset) {
      setSuggestions([]);
      return undefined;
    }

    debounceRef.current = window.setTimeout(async () => {
      try {
        const data = await fetchSuggestions(normalizedQuery);
        setSuggestions(data.suggestions || []);
      } catch {
        setSuggestions([]);
      }
    }, 240);

    return () => {
      window.clearTimeout(debounceRef.current);
    };
  }, [query, activeDataset]);

  return {
    bootstrap,
    activeDataset,
    dashboard,
    query,
    setQuery,
    suggestions,
    setSuggestions,
    status,
    error,
    isLoading,
    isBootstrapping,
    loadDataset,
  };
}
