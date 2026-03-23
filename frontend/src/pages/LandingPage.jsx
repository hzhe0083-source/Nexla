import { useEffect, useRef, useState } from "react";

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
  const [isPointerActive, setIsPointerActive] = useState(false);
  const rootRef = useRef(null);
  const pointerFrameRef = useRef(0);

  function applyPointerPosition(x, y) {
    if (!rootRef.current) {
      return;
    }

    rootRef.current.style.setProperty("--pointer-x", `${x}px`);
    rootRef.current.style.setProperty("--pointer-y", `${y}px`);
  }

  function queuePointerPosition(x, y) {
    if (pointerFrameRef.current) {
      window.cancelAnimationFrame(pointerFrameRef.current);
    }

    pointerFrameRef.current = window.requestAnimationFrame(() => {
      applyPointerPosition(x, y);
      pointerFrameRef.current = 0;
    });
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setEntryMode("focus-search");
      setIsFocusedSearch(true);
    }, 1500);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    applyPointerPosition(window.innerWidth / 2, window.innerHeight / 2);

    return () => {
      if (pointerFrameRef.current) {
        window.cancelAnimationFrame(pointerFrameRef.current);
      }
    };
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    void onLoadDataset(query);
  }

  function handlePointerUpdate(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeX = event.clientX - bounds.left;
    const relativeY = event.clientY - bounds.top;

    if (!isPointerActive) {
      setIsPointerActive(true);
    }

    queuePointerPosition(relativeX, relativeY);
  }

  return (
    <div
      ref={rootRef}
      className={`minimal-app ${entryMode}`}
      data-pointer-active={isPointerActive ? "true" : "false"}
      onPointerEnter={handlePointerUpdate}
      onPointerMove={handlePointerUpdate}
      onPointerLeave={() => {
        setIsPointerActive(false);
      }}
    >
      <div className="minimal-fallback" aria-hidden="true" />
      <div className="minimal-overlay" />
      <div className="minimal-pointer-glow" />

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
                  setSuggestions([]);
                  setIsFocusedSearch(true);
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
