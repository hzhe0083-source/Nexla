import ChartCard from "../components/charts/ChartCard";
import SectionCard from "../components/common/SectionCard";
import { compactList, formatDate, formatNumber } from "../utils/format";

function OverviewSection({ dashboard, chartBlocks, recordMode }) {
  const summary = dashboard.summary;
  const recordSummary = recordMode.detailPayload?.summary || null;
  const compactMetrics = [
    ["Record", recordMode.selectedRecordKey || "-"],
    ["Frames", formatNumber(recordSummary?.frame_count ?? summary.total_frames)],
    ["Start", formatNumber(recordSummary?.start_frame)],
    ["End", formatNumber(recordSummary?.end_frame)],
    ["Robot", summary.robot_type || "-"],
  ];
  const rows = [
    ["dataset", dashboard.dataset],
    ["record_key_field", recordMode.indexPayload?.record_key_field || "-"],
    ["record_key", recordMode.selectedRecordKey || "-"],
    ["author", summary.author || "-"],
    ["robot_type", summary.robot_type || "-"],
    ["codebase_version", summary.codebase_version || "-"],
    ["last_modified", formatDate(summary.last_modified)],
    ["created_at", formatDate(summary.created_at)],
    ["task_index", formatNumber(recordSummary?.task_index)],
    ["start_timestamp", formatNumber(recordSummary?.start_timestamp)],
    ["end_timestamp", formatNumber(recordSummary?.end_timestamp)],
    ["action_dims", formatNumber(recordSummary?.action_dims)],
    ["state_dims", formatNumber(recordSummary?.state_dims)],
    ["video_count", formatNumber(recordSummary?.video_count)],
  ];

  return (
    <div className="stack-grid">
      <section className="compact-stats-bar">
        {compactMetrics.map(([label, value]) => (
          <div key={label} className="compact-stat">
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </section>

      <SectionCard title="Overview" description="">
        <div className="overview-grid dense-overview-grid">
          {rows.map(([key, value]) => (
            <div key={key} className="overview-row">
              <div className="overview-key">{key}</div>
              <div className="overview-value">{value}</div>
            </div>
          ))}
        </div>
      </SectionCard>

      <ChartCard
        title="Core Metrics"
        subtitle="Horizontal comparison for the current dataset"
        option={chartBlocks.coreMetrics}
      />
    </div>
  );
}

function StructureSection({ dashboard, chartBlocks }) {
  const storageSummary = [
    ["Total Files", formatNumber(dashboard.files.total_files)],
    ["Data MB", formatNumber(dashboard.storage.data_files_size_in_mb)],
    ["Video MB", formatNumber(dashboard.storage.video_files_size_in_mb)],
  ];

  return (
    <div className="stack-grid">
      <SectionCard title="Structure" description="">
        <div className="storage-summary-grid">
          {storageSummary.map(([label, value]) => (
            <div key={label} className="overview-row">
              <div className="overview-key">{label}</div>
              <div className="overview-value">{value}</div>
            </div>
          ))}
        </div>
      </SectionCard>

      <div className="chart-grid triple">
        <ChartCard
          title="File Composition"
          subtitle="Parquet / video / meta / other"
          option={chartBlocks.fileComposition}
        />
        <ChartCard
          title="Storage Composition"
          subtitle="MB-level estimate"
          option={chartBlocks.storage}
        />
        <ChartCard
          title="Feature Type Mix"
          subtitle="Video / float / int and related dtypes"
          option={chartBlocks.featureType}
        />
      </div>

      <SectionCard title="Features" description="">
        <div className="tag-grid">
          {compactList(dashboard.feature_names).map((item) => (
            <span key={item} className="tag">
              {item}
            </span>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Files" description="">
        <div className="file-list">
          {compactList(dashboard.files.sample_files, "No sample files").map((item) => (
            <div key={item} className="file-item">
              {item}
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

function ResourcesSection({ dashboard }) {
  return (
    <div className="stack-grid">
      <SectionCard title="Links" description="">
        <div className="link-list">
          {Object.entries(dashboard.links).map(([key, value]) => (
            <a key={key} href={value} className="link-item" target="_blank" rel="noreferrer">
              <span className="link-key">{key}</span>
              <span className="link-value">{value}</span>
            </a>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="README Excerpt" description="">
        <pre className="readme-block">{dashboard.readme_excerpt || "No README excerpt"}</pre>
      </SectionCard>
    </div>
  );
}

export default function DataReaderPage({ currentSection, dashboard, chartBlocks, recordMode }) {
  let content = (
    <OverviewSection dashboard={dashboard} chartBlocks={chartBlocks} recordMode={recordMode} />
  );

  if (currentSection.id === "structure") {
    content = <StructureSection dashboard={dashboard} chartBlocks={chartBlocks} />;
  } else if (currentSection.id === "resources") {
    content = <ResourcesSection dashboard={dashboard} />;
  }

  return (
    <div className="stack-grid">
      <div className="compact-page-head">
        <h2>{currentSection.label}</h2>
      </div>
      {content}
    </div>
  );
}
