import { useMemo, useState } from "react";

import Suggestions from "../common/Suggestions";

function SelectorDropdown({
  id,
  value,
  onChange,
  onSubmit,
  options,
  placeholder,
  disabled,
}) {
  const [isOpen, setIsOpen] = useState(false);

  const filteredOptions = useMemo(() => {
    const normalized = value.trim().toLowerCase();
    const hasExactMatch = options.some(
      (option) =>
        option.label.toLowerCase() === normalized || option.value.toLowerCase() === normalized,
    );

    if (!normalized || hasExactMatch) {
      return options.slice(0, 60);
    }

    return options
      .filter(
        (option) =>
          option.label.toLowerCase().includes(normalized) ||
          option.value.toLowerCase().includes(normalized),
      )
      .slice(0, 60);
  }, [options, value]);

  return (
    <div className="input-shell selector-shell">
      <input
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onSubmit) {
            event.preventDefault();
            onSubmit();
            setIsOpen(false);
          }
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => {
          window.setTimeout(() => {
            setIsOpen(false);
          }, 120);
        }}
        placeholder={placeholder}
        autoComplete="off"
        disabled={disabled}
      />
      {isOpen && filteredOptions.length ? (
        <div className="selector-options">
          {filteredOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              className="selector-option"
              onMouseDown={(event) => {
                event.preventDefault();
                onChange(option.label);
                setIsOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function RightRail({
  query,
  setQuery,
  suggestions,
  setSuggestions,
  bootstrap,
  loadDataset,
  isLoading,
  isBootstrapping,
  status,
  error,
  dashboard,
  recordMode,
}) {
  function handleSubmit(event) {
    event.preventDefault();
    void loadDataset(query);
  }

  return (
    <aside className="right-rail">
      <section className="right-card">
        <p className="rail-label">Dataset</p>
        <form className="control-form" onSubmit={handleSubmit}>
          <div className="input-shell">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Input dataset id..."
              autoComplete="off"
            />
            <Suggestions
              items={suggestions}
              onSelect={(item) => {
                setQuery(item);
                setSuggestions([]);
                void loadDataset(item);
              }}
            />
          </div>
          <button
            type="submit"
            className="primary-action"
            disabled={isLoading || isBootstrapping}
          >
            Load Dataset
          </button>
        </form>
      </section>

      {dashboard ? (
        <section className="right-card">
          <p className="rail-label">Task & Episode</p>
          <div className="record-selector-group">
            {error || recordMode.isIndexLoading ? (
              <div className={error ? "selector-status is-error" : "selector-status"}>
                {error || "Loading task and episode options..."}
              </div>
            ) : null}

            <div className="selector-group">
              <label className="selector-label" htmlFor="task-selector">
                Task ID
              </label>
              <SelectorDropdown
                id="task-selector"
                value={recordMode.taskQuery}
                onChange={recordMode.setTaskQuery}
                onSubmit={undefined}
                options={recordMode.taskOptions}
                placeholder={recordMode.isIndexLoading ? "Loading tasks..." : "Search task id..."}
                disabled={recordMode.isIndexLoading}
              />
            </div>

            <div className="selector-group">
              <label className="selector-label" htmlFor="episode-selector">
                Episode ID
              </label>
              <SelectorDropdown
                id="episode-selector"
                value={recordMode.episodeQuery}
                onChange={recordMode.setEpisodeQuery}
                onSubmit={recordMode.applyEpisodeSelection}
                options={recordMode.episodeOptions}
                placeholder={recordMode.isIndexLoading ? "Loading episodes..." : "Search episode id..."}
                disabled={recordMode.isIndexLoading}
              />
              <div className="selector-actions">
                <button
                  type="button"
                  className="secondary-button selector-jump"
                  onClick={() => recordMode.applyEpisodeSelection()}
                  disabled={recordMode.isIndexLoading || !recordMode.episodeQuery.trim()}
                >
                  Jump
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </aside>
  );
}
