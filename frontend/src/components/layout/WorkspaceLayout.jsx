import LeftRail from "./LeftRail";
import RightRail from "./RightRail";
import TopNav from "./TopNav";

export default function WorkspaceLayout({
  readerSections,
  activeTopLevelPage,
  currentReaderSection,
  expandedMenus,
  onToggleReader,
  onSelectReaderSection,
  onSelectVideoPreview,
  datasetState,
  recordMode,
  children,
}) {
  return (
    <div className="editorial-app">
      <TopNav />
      <main className="editorial-shell">
        <LeftRail
          readerSections={readerSections}
          activeTopLevelPage={activeTopLevelPage}
          currentReaderSection={currentReaderSection}
          expandedMenus={expandedMenus}
          onToggleReader={onToggleReader}
          onSelectReaderSection={onSelectReaderSection}
          onSelectVideoPreview={onSelectVideoPreview}
        />

        <section className="editorial-main">{children}</section>

        <RightRail
          query={datasetState.query}
          setQuery={datasetState.setQuery}
          suggestions={datasetState.suggestions}
          setSuggestions={datasetState.setSuggestions}
          bootstrap={datasetState.bootstrap}
          loadDataset={datasetState.loadDataset}
          isLoading={datasetState.isLoading}
          isBootstrapping={datasetState.isBootstrapping}
          status={datasetState.status}
          error={datasetState.error || recordMode.error}
          dashboard={datasetState.dashboard}
          recordMode={recordMode}
        />
      </main>
    </div>
  );
}
