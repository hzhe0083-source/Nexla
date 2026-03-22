import { useEffect, useState } from "react";

import Suggestions from "../components/common/Suggestions";

export default function LandingPage({
  query,
  setQuery,
  suggestions,
  setSuggestions,
  bootstrap,
  onLoadDataset,
  isLoading,
  isBootstrapping,
}) {
  const [entryMode, setEntryMode] = useState("intro");
  const [isFocusedSearch, setIsFocusedSearch] = useState(false);
  const [pointerGlow, setPointerGlow] = useState({
    x: "50%",
    y: "50%",
    opacity: 0.18,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setEntryMode("focus-search");
      setIsFocusedSearch(true);
    }, 1500);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    void onLoadDataset(query);
  }

  return (
    <div
      className={`minimal-app ${entryMode}`}
      style={{
        "--pointer-x": pointerGlow.x,
        "--pointer-y": pointerGlow.y,
        "--pointer-opacity": String(pointerGlow.opacity),
      }}
      onPointerMove={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const relativeX = ((event.clientX - bounds.left) / bounds.width) * 100;
        const relativeY = ((event.clientY - bounds.top) / bounds.height) * 100;

        setPointerGlow({
          x: `${relativeX}%`,
          y: `${relativeY}%`,
          opacity: entryMode === "focus-search" ? 0.24 : 0.18,
        });
      }}
      onPointerLeave={() => {
        setPointerGlow({
          x: "50%",
          y: "50%",
          opacity: entryMode === "focus-search" ? 0.18 : 0.12,
        });
      }}
    >
      <div className="minimal-fallback" aria-hidden="true">
        <span className="particle particle-a" />
        <span className="particle particle-b" />
        <span className="particle particle-c" />
        <span className="particle particle-d" />
      </div>
      <div className="minimal-overlay" />
      <div className="minimal-pointer-glow" />
      <div className="minimal-focus-haze" />

      <header className="minimal-topbar">
        <div className="minimal-brand">Nexla</div>
      </header>

      <main className="minimal-stage">
        <form className="minimal-form" onSubmit={handleSubmit}>
          <div
            className={
              isFocusedSearch
                ? "input-shell minimal-input-shell is-focused is-typing"
                : "input-shell minimal-input-shell"
            }
          >
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Input dataset id..."
              autoComplete="off"
              onFocus={() => setIsFocusedSearch(true)}
            />
            <Suggestions
              items={suggestions}
              onSelect={(item) => {
                setQuery(item);
                setSuggestions([]);
                void onLoadDataset(item);
              }}
            />
          </div>

          <button
            type="submit"
            className="minimal-action"
            disabled={isLoading || isBootstrapping}
          >
            {isLoading ? "Loading..." : "Load Dataset"}
          </button>
        </form>

        {bootstrap.exampleDatasets.length ? (
          <div className="minimal-examples">
            {bootstrap.exampleDatasets.map((item) => (
              <button
                key={item}
                type="button"
                className="minimal-example"
                onClick={() => {
                  setQuery(item);
                  void onLoadDataset(item);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        ) : null}
      </main>
    </div>
  );
}
