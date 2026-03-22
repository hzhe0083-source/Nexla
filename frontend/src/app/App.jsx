import { useMemo } from "react";
import { BrowserRouter } from "react-router-dom";

import { useDatasetDashboard } from "../hooks/useDatasetDashboard";
import { useRecordMode } from "../hooks/useRecordMode";
import AppRouter from "../routes/AppRouter";
import { buildBarOption, buildPieOption } from "../utils/charts";

export default function App() {
  const datasetState = useDatasetDashboard();
  const recordMode = useRecordMode(datasetState.dashboard?.dataset || "");

  const chartBlocks = useMemo(() => {
    if (!datasetState.dashboard) {
      return null;
    }

    return {
      fileComposition: buildPieOption([
        { value: datasetState.dashboard.files.parquet_files, name: "Parquet" },
        { value: datasetState.dashboard.files.video_files, name: "Video" },
        { value: datasetState.dashboard.files.meta_files, name: "Meta" },
        { value: datasetState.dashboard.files.other_files, name: "Other" },
      ]),
      storage: buildPieOption([
        { value: datasetState.dashboard.storage.data_files_size_in_mb, name: "Data MB" },
        { value: datasetState.dashboard.storage.video_files_size_in_mb, name: "Video MB" },
      ]),
      featureType: buildPieOption(
        datasetState.dashboard.feature_type_distribution.map((item) => ({
          value: item.value,
          name: item.name,
        })),
      ),
      coreMetrics: buildBarOption(
        datasetState.dashboard.metric_bars.map((item) => item.name),
        datasetState.dashboard.metric_bars.map((item) => item.value),
      ),
    };
  }, [datasetState.dashboard]);

  return (
    <BrowserRouter>
      <AppRouter datasetState={datasetState} recordMode={recordMode} chartBlocks={chartBlocks} />
    </BrowserRouter>
  );
}
