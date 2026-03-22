async function readJson(response) {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.detail || "Request failed");
  }
  return data;
}

export async function fetchBootstrap() {
  const response = await fetch("/api/bootstrap");
  return readJson(response);
}

export async function fetchSuggestions(query) {
  const response = await fetch(`/api/suggest?query=${encodeURIComponent(query)}`);
  return readJson(response);
}

export async function fetchDataset(dataset) {
  const response = await fetch(`/api/dataset?dataset=${encodeURIComponent(dataset)}`);
  return readJson(response);
}

export async function fetchDatasetVideos(dataset, options = {}) {
  const params = new URLSearchParams({
    dataset,
    offset: String(options.offset ?? 0),
    limit: String(options.limit ?? 18),
  });

  if (options.stream) {
    params.set("stream", options.stream);
  }
  if (options.record_key_field) {
    params.set("record_key_field", options.record_key_field);
  }
  if (options.record_key) {
    params.set("record_key", options.record_key);
  }

  const response = await fetch(`/api/videos?${params.toString()}`);
  return readJson(response);
}

export async function fetchDatasetRecords(dataset) {
  const response = await fetch(`/api/records?dataset=${encodeURIComponent(dataset)}`);
  return readJson(response);
}

export async function fetchRecordDetail(dataset, recordKey) {
  const params = new URLSearchParams({
    dataset,
    record_key: recordKey,
  });
  const response = await fetch(`/api/record?${params.toString()}`);
  return readJson(response);
}
