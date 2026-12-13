"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

// V5.2b (prototype only): the Editions display's platform and region filters. Every edition is
// rendered by the server, in its platform and region groups; the filter only hides what does not
// match (and the groups left empty), so with "All" every edition is on the page, and without
// script nothing is hidden. Platform: chips up to six platforms, a native select beyond.

export type FilterItem = { id: string; platform: string; region: string };
export type FilterOption = { value: string; label: string };

export function EditionsFilter({ items, platforms, regions, children }: { items: FilterItem[]; platforms: FilterOption[]; regions: FilterOption[]; children: ReactNode }) {
  const [platform, setPlatform] = useState("all");
  const [region, setRegion] = useState("all");
  const root = useRef<HTMLDivElement>(null);
  const matches = (item: FilterItem, p = platform, r = region) => (p === "all" || item.platform === p) && (r === "all" || item.region === r);
  const shown = items.filter((i) => matches(i)).length;
  const regionCount = useMemo(() => new Map(regions.map((r) => [r.value, items.filter((i) => (platform === "all" || i.platform === platform) && i.region === r.value).length])), [items, regions, platform]);
  const platformCount = useMemo(() => new Map(platforms.map((p) => [p.value, items.filter((i) => i.platform === p.value).length])), [items, platforms]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    for (const node of el.querySelectorAll<HTMLElement>("[data-ed-item]")) {
      node.hidden = !((platform === "all" || node.dataset.platform === platform) && (region === "all" || node.dataset.region === region));
    }
    // Deepest groups first: a region row, then its platform section.
    for (const group of [...el.querySelectorAll<HTMLElement>("[data-ed-group]")].reverse()) {
      group.hidden = !group.querySelector("[data-ed-item]:not([hidden])");
    }
  }, [platform, region]);

  const filters = platforms.length > 1 || regions.length > 1;
  return (
    <div ref={root} className="gde-filtered">
      {filters ? (
        <div className="gde-filters" role="group" aria-label="Filter editions">
          {platforms.length > 1 ? (
            platforms.length > 6 ? (
              <label className="gde-select">
                <span className="gde-filter-label">Platform</span>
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
              <div className="gde-chips" role="group" aria-label="Platform">
                <span aria-hidden="true" className="gde-filter-label">
                  Platform
                </span>
                {[{ value: "all", label: "All" }, ...platforms].map((p) => (
                  <button key={p.value} type="button" className="gde-chip" aria-pressed={platform === p.value} onClick={() => setPlatform(p.value)}>
                    {p.label}
                    <span className="gde-chip-count">{p.value === "all" ? items.length : (platformCount.get(p.value) ?? 0)}</span>
                  </button>
                ))}
              </div>
            )
          ) : null}
          {regions.length > 1 ? (
            <div className="gde-chips" role="group" aria-label="Region">
              <span aria-hidden="true" className="gde-filter-label">
                Region
              </span>
              {[{ value: "all", label: "All" }, ...regions].map((r) => (
                <button key={r.value} type="button" className="gde-chip" aria-pressed={region === r.value} onClick={() => setRegion(r.value)}>
                  {r.label}
                  <span className="gde-chip-count">{r.value === "all" ? items.filter((i) => matches(i, platform, "all")).length : (regionCount.get(r.value) ?? 0)}</span>
                </button>
              ))}
            </div>
          ) : null}
          <p className="gde-showing" aria-live="polite">
            {shown === items.length ? `All ${items.length} editions` : `Showing ${shown} of ${items.length} editions`}
            {shown !== items.length ? (
              <button
                type="button"
                className="gde-clear"
                onClick={() => {
                  setPlatform("all");
                  setRegion("all");
                }}
              >
                Show all
              </button>
            ) : null}
          </p>
        </div>
      ) : null}
      {children}
      {shown === 0 ? <p className="gde-none">No edition matches this platform and region.</p> : null}
    </div>
  );
}
