import type { CSSProperties, ReactNode } from "react";

import { ConsoleArt } from "@/components/shelf/console-art";
import { regionLabel } from "@/features/catalog/format";
import type { PickerRelease } from "@/features/catalog/types";
import { consoleFor } from "@/features/shelf/copies";

import type { PrototypeGame } from "./data";
import { EditionsFilter } from "./editions-filter";
import { EditionCard } from "./parts";

// V5.2b (prototype only): the Editions display grouped by platform, then by region within the
// platform, then the physical editions. Groups of one edition take no space of their own: a
// platform with a single region has no region rows (each card carries its region chip), and the
// platforms with one edition share one closing group, each card naming its platform. The cards,
// their approved-label rule and their actions are the V5.2 ones (EditionCard).

const REGION_ORDER = ["ntsc-uc", "pal", "ntsc-j", "ntsc-k", "ntsc-c", "unknown"];
const regionRank = (code: string) => {
  const i = REGION_ORDER.indexOf(code);
  return i < 0 ? 99 : i;
};

type Render = (release: PickerRelease) => ReactNode;

export function EditionsRefined({ game, renderOwned, renderAction }: { game: PrototypeGame; renderOwned: Render; renderAction: Render }) {
  const releases = game.all.releases;
  const order = game.overview.platforms.map((p) => p.slug);
  // The selected platform first, then the catalog's platform order.
  const platformRank = (slug: string) => (slug === game.platformSlug ? -1 : order.indexOf(slug));
  const byPlatform = [...new Map(releases.map((r) => [r.platform.slug, r.platform])).values()]
    .sort((a, b) => platformRank(a.slug) - platformRank(b.slug))
    .map((platform) => {
      const list = releases.filter((r) => r.platform.slug === platform.slug).sort((a, b) => regionRank(a.region.code) - regionRank(b.region.code));
      const regions = [...new Map(list.map((r) => [r.region.code, r.region])).values()].map((region) => ({ region, list: list.filter((r) => r.region.code === region.code) }));
      return { platform, list, regions };
    });
  // The selected platform keeps its own section even with one edition; it comes first.
  // A shared group only pays off from two single-edition platforms; one alone keeps its own section.
  const singleCount = byPlatform.filter((p) => p.list.length === 1 && p.platform.slug !== game.platformSlug).length;
  const own = (p: (typeof byPlatform)[number]) => p.list.length > 1 || p.platform.slug === game.platformSlug || singleCount < 2;
  const groups = byPlatform.filter(own);
  const singles = byPlatform.filter((p) => !own(p)).map((p) => p.list[0]);
  const regionOptions = [...new Map(releases.map((r) => [r.region.code, r.region])).values()].sort((a, b) => regionRank(a.code) - regionRank(b.code)).map((r) => ({ value: r.code, label: regionLabel(r) }));
  const platformOptions = byPlatform.map((p) => ({ value: p.platform.slug, label: p.platform.shortName }));
  const items = releases.map((r) => ({ id: r.id, platform: r.platform.slug, region: r.region.code }));
  const card = (release: PickerRelease, heading: "h4" | "h5", show: { platform: boolean; region: boolean }) => (
    <li key={release.id} data-ed-item="" data-platform={release.platform.slug} data-region={release.region.code}>
      <EditionCard game={game} release={release} renderOwned={renderOwned} renderAction={renderAction} heading={heading} platform={show.platform} region={show.region} />
    </li>
  );

  return (
    <div className="gdx-editions gde" data-editions={releases.length} data-grouping="platform-region">
      <div className="gde-head">
        <h2 className="gdx-panel-title">Editions</h2>
        <p className="gde-summary">
          {releases.length} {releases.length === 1 ? "edition" : "editions"} · {byPlatform.length} {byPlatform.length === 1 ? "platform" : "platforms"} · {regionOptions.length} {regionOptions.length === 1 ? "region" : "regions"}
        </p>
      </div>
      <EditionsFilter items={items} platforms={platformOptions} regions={regionOptions}>
        <div className="gde-sections">
        {groups.map(({ platform, list, regions }) => {
          const kind = consoleFor(platform.slug);
          const id = `gde-p-${platform.slug}`;
          const single = regions.length === 1;
          // Region rows only for regions with two or more editions; the rest share one grid, each card naming its region.
          const rows = regions.filter((r) => r.list.length > 1);
          const loose = regions.filter((r) => r.list.length === 1).map((r) => r.list[0]);
          return (
            <section
              key={platform.slug}
              aria-labelledby={id}
              className="gde-platform"
              data-ed-group=""
              data-rows={rows.length && !single ? "" : undefined}
              style={{ "--n": Math.min(list.length, 3) } as CSSProperties} data-current-platform={platform.slug === game.platformSlug ? "" : undefined}>
              <h3 id={id} className="gde-platform-title">
                {kind ? <ConsoleArt kind={kind} sizes="40px" className="gde-platform-art" /> : null}
                <span className="gde-platform-name">{platform.name}</span>
                <span className="gde-platform-count">
                  {list.length} {list.length === 1 ? "edition" : "editions"}
                  {single ? ` · ${regionLabel(regions[0].region)}` : ` · ${regions.length} regions`}
                </span>
              </h3>
              {single || !rows.length ? (
                <ul className="gde-grid">{list.map((r) => card(r, "h4", { platform: false, region: !single }))}</ul>
              ) : (
                <>
                {rows.map(({ region, list: inRegion }) => (
                  <div key={region.code} className="gde-region" data-ed-group="" data-count={inRegion.length}>
                    <h4 className="gde-region-label">
                      {regionLabel(region)}
                      <span className="sr-only">, {platform.shortName}</span>
                      <span className="gde-region-count">{inRegion.length}</span>
                    </h4>
                    <ul className="gde-grid">{inRegion.map((r) => card(r, "h5", { platform: false, region: false }))}</ul>
                  </div>
                ))}
                {loose.length ? (
                  <div className="gde-region" data-ed-group="" data-count={loose.length}>
                    <h4 className="gde-region-label">
                      Other regions<span className="sr-only">, {platform.shortName}</span>
                    </h4>
                    <ul className="gde-grid">{loose.map((r) => card(r, "h5", { platform: false, region: true }))}</ul>
                  </div>
                ) : null}
                </>
              )}
            </section>
          );
        })}
        {singles.length ? (
          <section aria-labelledby="gde-singles" className="gde-platform gde-singles" data-ed-group="">
            <h3 id="gde-singles" className="gde-platform-title">
              <span className="gde-platform-name">{groups.length ? "Other platforms" : "Platforms"}</span>
              <span className="gde-platform-count">one edition each</span>
            </h3>
            <ul className="gde-grid">{singles.map((r) => card(r, "h4", { platform: true, region: true }))}</ul>
          </section>
        ) : null}
        </div>
      </EditionsFilter>
      <p className="gdx-source">Every edition is drawn in its own shell. A label is shown only where this exact edition has approved artwork; game artwork is never used here.</p>
    </div>
  );
}
