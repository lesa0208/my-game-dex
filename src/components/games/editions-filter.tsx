"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

// V5.4 Editions: the platform and region filters (the approved V5.2b behaviour). Every edition is
// rendered by the server in its platform and region groups; the filter only hides what doesn't
// match, and the groups (and platform notes) left empty, so with "All" every edition is on the
// page, and without script nothing is hidden. It's the tab's own state: it never changes the
// address, the hero's platform or its edition. Platform: chips up to six platforms, a labelled
// native select beyond.

export type FilterItem = { id: string; platform: string; region: string };
export type FilterOption = { value: string; label: string };

const CHIP_LIMIT = 6;

export function EditionsFilter({ items, platforms, regions, children }: { items: FilterItem[]; platforms: FilterOption[]; regions: FilterOption[]; children: ReactNode }) {
  const [platform, setPlatform] = useState("all");
  const [region, setRegion] = useState("all");
  const root = useRef<HTMLDivElement>(null);
  const matches = (item: FilterItem, p = platform, r = region) => (p === "all" || item.platform === p) && (r === "all" || item.region === r);
  const shown = items.filter((i) => matches(i)).length;
  const onPlatform = items.filter((i) => matches(i, platform, "all")).length;
  const regionCount = useMemo(() => new Map(regions.map((r) => [r.value, items.filter((i) => (platform === "all" || i.platform === platform) && i.region === r.value).length])), [items, regions, platform]);
  const platformCount = useMemo(() => new Map(platforms.map((p) => [p.value, items.filter((i) => i.platform === p.value).length])), [items, platforms]);
  const clear = () => {
    setPlatform("all");
    setRegion("all");
    // The button that cleared goes away with the filter: keep focus in the filters, on the first control.
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-ed-filters] select, [data-ed-filters] button")?.focus());
  };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    for (const node of el.querySelectorAll<HTMLElement>("[data-ed-item]")) {
      node.hidden = !((platform === "all" || node.dataset.platform === platform) && (region === "all" || node.dataset.region === region));
    }
    // A platform's note (copies not linked to a release) only while one of its editions is shown.
    for (const note of el.querySelectorAll<HTMLElement>("[data-ed-note]")) {
      note.hidden = !el.querySelector(`[data-ed-item][data-platform="${note.dataset.platform}"]:not([hidden])`);
    }
    // Deepest groups first: a region row, then its platform section.
    for (const group of [...el.querySelectorAll<HTMLElement>("[data-ed-group]")].reverse()) {
      group.hidden = !group.querySelector("[data-ed-item]:not([hidden])");
    }
  }, [platform, region]);

  const filters = platforms.length > 1 || regions.length > 1;
  const filtered = shown !== items.length;
  return (
    <div ref={root} className="ged-filtered">
      {filters ? (
        <div className="ged-filters" role="group" aria-label="Filter editions" data-ed-filters="">
          {platforms.length > 1 ? (
            platforms.length > CHIP_LIMIT ? (
              <label className="ged-select" data-ed-filter="platform">
                <span className="ged-filter-label">Platform</span>
                <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
                  <option value="all">All platforms ({items.length})</option>
                  {platforms.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label} ({platformCount.get(p.value) ?? 0})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="ged-chips" role="group" aria-label="Platform" data-ed-filter="platform">
                <span aria-hidden="true" className="ged-filter-label">
                  Platform
                </span>
                {[{ value: "all", label: "All" }, ...platforms].map((p) => (
                  <button key={p.value} type="button" className="ged-chip" aria-pressed={platform === p.value} onClick={() => setPlatform(p.value)}>
                    {p.label}
                    <span className="ged-chip-count">
                      <span className="text-[0px]">(</span>
                      {p.value === "all" ? items.length : (platformCount.get(p.value) ?? 0)}
                      <span className="text-[0px]">)</span>
                    </span>
                  </button>
                ))}
              </div>
            )
          ) : null}
          {regions.length > 1 ? (
            <div className="ged-chips" role="group" aria-label="Region" data-ed-filter="region">
              <span aria-hidden="true" className="ged-filter-label">
                Region
              </span>
              {[{ value: "all", label: "All" }, ...regions].map((r) => (
                <button key={r.value} type="button" className="ged-chip" aria-pressed={region === r.value} onClick={() => setRegion(r.value)}>
                  {r.label}
                  <span className="ged-chip-count">
                    <span className="text-[0px]">(</span>
                    {r.value === "all" ? onPlatform : (regionCount.get(r.value) ?? 0)}
                    <span className="text-[0px]">)</span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          <p className="ged-showing" aria-live="polite" data-ed-showing="">
            <span>{filtered ? `Showing ${shown} of ${items.length} editions` : `All ${items.length} editions`}</span>
            {filtered && shown > 0 ? (
              <button type="button" className="ged-clear" onClick={clear}>
                Show all
              </button>
            ) : null}
          </p>
        </div>
      ) : null}
      {children}
      {shown === 0 ? (
        <div className="ged-none" data-ed-none="">
          <p>No edition matches this platform and region.</p>
          <button type="button" className="ged-clear" onClick={clear}>
            Show all editions
          </button>
        </div>
      ) : null}
    </div>
  );
}
