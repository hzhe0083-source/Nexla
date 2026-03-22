import { useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import WorkspaceLayout from "../components/layout/WorkspaceLayout";
import LandingPage from "../pages/LandingPage";
import DataReaderPage from "../pages/DataReaderPage";
import VideoPreviewPage from "../pages/VideoPreviewPage";
import { READER_SECTIONS, resolveReaderSection } from "./readerSections";

function ReaderScreen({
  dashboard,
  chartBlocks,
  recordMode,
  datasetState,
  expandedMenus,
  onToggleReader,
  onSelectReaderSection,
  onSelectVideoPreview,
}) {
  const { sectionId } = useParams();
  const currentSection = resolveReaderSection(sectionId);

  if (!dashboard) {
    return <Navigate to="/" replace />;
  }

  if (sectionId !== currentSection.id) {
    return <Navigate to={`/reader/${currentSection.id}`} replace />;
  }

  return (
    <WorkspaceLayout
      readerSections={READER_SECTIONS}
      activeTopLevelPage="data-reader"
      currentReaderSection={currentSection}
      expandedMenus={expandedMenus}
      onToggleReader={onToggleReader}
      onSelectReaderSection={onSelectReaderSection}
      onSelectVideoPreview={onSelectVideoPreview}
      datasetState={datasetState}
      recordMode={recordMode}
    >
      <DataReaderPage
        currentSection={currentSection}
        dashboard={dashboard}
        chartBlocks={chartBlocks}
        recordMode={recordMode}
      />
    </WorkspaceLayout>
  );
}

function VideoScreen({
  dashboard,
  recordMode,
  datasetState,
  expandedMenus,
  onToggleReader,
  onSelectReaderSection,
  onSelectVideoPreview,
}) {
  if (!dashboard) {
    return <Navigate to="/" replace />;
  }

  return (
    <WorkspaceLayout
      readerSections={READER_SECTIONS}
      activeTopLevelPage="video-preview"
      currentReaderSection={READER_SECTIONS[0]}
      expandedMenus={expandedMenus}
      onToggleReader={onToggleReader}
      onSelectReaderSection={onSelectReaderSection}
      onSelectVideoPreview={onSelectVideoPreview}
      datasetState={datasetState}
      recordMode={recordMode}
    >
      <VideoPreviewPage dataset={dashboard.dataset} dashboard={dashboard} recordMode={recordMode} />
    </WorkspaceLayout>
  );
}

export default function AppRouter({ datasetState, recordMode, chartBlocks }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [expandedMenus, setExpandedMenus] = useState({ dataReader: true });
  const dashboard = datasetState.dashboard;
  const currentReaderSection = resolveReaderSection(
    location.pathname.startsWith("/reader/") ? location.pathname.replace("/reader/", "") : undefined,
  );

  async function loadDatasetAndOpenReader(datasetName) {
    const payload = await datasetState.loadDataset(datasetName);
    if (payload) {
      navigate("/reader/overview");
    }
  }

  function handleToggleReader() {
    setExpandedMenus((previousValue) => ({
      ...previousValue,
      dataReader: !previousValue.dataReader,
    }));
    navigate(`/reader/${currentReaderSection.id}`);
  }

  function handleSelectReaderSection(sectionId) {
    setExpandedMenus((previousValue) => ({
      ...previousValue,
      dataReader: true,
    }));
    navigate(`/reader/${sectionId}`);
  }

  function handleSelectVideoPreview() {
    navigate("/videos");
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          dashboard ? (
            <Navigate to="/reader/overview" replace />
          ) : (
            <LandingPage
              query={datasetState.query}
              setQuery={datasetState.setQuery}
              suggestions={datasetState.suggestions}
              setSuggestions={datasetState.setSuggestions}
              bootstrap={datasetState.bootstrap}
              onLoadDataset={loadDatasetAndOpenReader}
              isLoading={datasetState.isLoading}
              isBootstrapping={datasetState.isBootstrapping}
            />
          )
        }
      />
      <Route
        path="/reader/:sectionId"
        element={
          <ReaderScreen
            dashboard={dashboard}
            chartBlocks={chartBlocks}
            recordMode={recordMode}
            datasetState={datasetState}
            expandedMenus={expandedMenus}
            onToggleReader={handleToggleReader}
            onSelectReaderSection={handleSelectReaderSection}
            onSelectVideoPreview={handleSelectVideoPreview}
          />
        }
      />
      <Route
        path="/videos"
        element={
          <VideoScreen
            dashboard={dashboard}
            recordMode={recordMode}
            datasetState={datasetState}
            expandedMenus={expandedMenus}
            onToggleReader={handleToggleReader}
            onSelectReaderSection={handleSelectReaderSection}
            onSelectVideoPreview={handleSelectVideoPreview}
          />
        }
      />
      <Route path="*" element={<Navigate to={dashboard ? "/reader/overview" : "/"} replace />} />
    </Routes>
  );
}
