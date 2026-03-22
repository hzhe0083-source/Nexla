export default function LeftRail({
  readerSections,
  activeTopLevelPage,
  currentReaderSection,
  expandedMenus,
  onToggleReader,
  onSelectReaderSection,
  onSelectVideoPreview,
}) {
  return (
    <aside className="left-rail">
      <div className="left-rail-group">
        <p className="rail-label">Data Reader</p>
        <div className="rail-status">
          <span className="rail-dot" />
          <span>System Active</span>
        </div>
        <div className="rail-terminal">
          <div>FETCHING...</div>
          <div>DB_01 CONNECTED</div>
          <div className="rail-line">
            <div className="rail-line-fill" />
          </div>
        </div>
      </div>

      <nav className="rail-nav">
        <button
          type="button"
          className={
            activeTopLevelPage === "data-reader" ? "rail-item is-active" : "rail-item"
          }
          aria-expanded={expandedMenus.dataReader}
          onClick={onToggleReader}
        >
          <span>01</span>
          <strong>Data Reader</strong>
        </button>

        {expandedMenus.dataReader ? (
          <div className="rail-subnav">
            {readerSections.map((item, index) => {
              const isActive =
                activeTopLevelPage === "data-reader" && currentReaderSection?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={isActive ? "rail-item rail-subitem is-active" : "rail-item rail-subitem"}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onSelectReaderSection(item.id)}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{item.label}</strong>
                </button>
              );
            })}
          </div>
        ) : null}

        <button
          type="button"
          className={
            activeTopLevelPage === "video-preview" ? "rail-item is-active" : "rail-item"
          }
          aria-current={activeTopLevelPage === "video-preview" ? "page" : undefined}
          onClick={onSelectVideoPreview}
        >
          <span>02</span>
          <strong>Video Preview</strong>
        </button>
      </nav>

      <div className="left-rail-footer">
        <div>Interconnecting the modern data stack.</div>
      </div>
    </aside>
  );
}
