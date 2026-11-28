# Database schema

**Status:** Approved design, including the decisions on D1 to D9, Q1 to Q12, A1 to A3, P1 to P10, R1 to R8 and D13, and the strict physical-only scope. M0 to M8 and M10a to M10e are implemented, with the M10 integration review, in `supabase/migrations/`, and this document describes those tables. A few tables are designed but not built; each is marked **Planned, not built**, with the milestone it waits for. The SQL here illustrates the design and isn't a migration.

This is the table-by-table reference for My Game Dex on Supabase and PostgreSQL.

| Document | Covers |
| --- | --- |
| This document | Every table: columns, keys, indexes, timestamps |
| [relationships.md](relationships.md) | ER diagrams, delete behavior, how the domains connect |
| [security-rls.md](security-rls.md) | Grants, Row Level Security, storage, server-side authorization |
| [architecture-decisions.md](architecture-decisions.md) | Why the design is this way, trade-offs, decisions awaiting approval |

## Product scope

**My Game Dex catalogs, manages, showcases and discusses physical video game editions and physical game collections.** This is a permanent product requirement, not a launch limitation. See [ADR-025](architecture-decisions.md#adr-025-the-product-is-permanently-physical-only).

**The test for a Release:** the physical medium contains actual game data. A box alone doesn't qualify, and neither does a card that only authorizes a download.

**The test for a Collection Item:** the user possesses the physical game medium. A physical game without its box is a valid item, and a box without the game is not. A factory-sealed copy qualifies on its declared edition, so the user doesn't have to open it.

| In scope | Out of scope, permanently |
| --- | --- |
| Cartridges, CD, DVD, Blu-ray, game cards that contain the game, and other genuine physical media containing the game | Download codes in boxes, and boxed digital download products |
| Original box, manual, inserts, maps, artwork and other original materials, as **components of a physical edition** | Game-Key Cards that only authorize downloading a game |
| | Digital-only editions, digital copies and account-bound entitlements |
| | Streaming and cloud gaming products |
| | Digital licenses and access keys |
| | Discs or cards containing only an installer, launcher or access key, or no meaningful game data |
| | Empty boxes, and manuals, inserts, maps or artwork without the game |
| | Standalone consoles, arcade boards and hardware accessories |

No table, column, enum value, filter or workflow in this design represents a digital product. Excluded products are kept out by the catalog review workflow, because a database can't inspect what a card or disc contains. See [relationships.md](relationships.md#submission-and-approval-workflow).

The three core concepts stay separate:

| Concept | Meaning |
| --- | --- |
| **Game** | The abstract video game itself |
| **Release** | A specific physical edition of a game: platform, region code, markets, physical format, packaging and other identifying characteristics |
| **Collection Item** | The actual physical copy owned by a user: condition, completeness, ownership details and personal notes |

## Table inventory

The design has 57 tables: the 26 requested and 31 supporting tables. Each supporting table exists because a requirement can't be met safely without it.

**Built and planned.** Everything below is built except these 21 tables, each marked **Planned, not built** where it's described:

| Planned tables | Waiting for |
| --- | --- |
| `genres`, `game_genres`, `franchises`, `game_franchises` | The Game Details milestone (M10 decision D6) |
| `catalog_images` | The cover-art decision (D15, legal review) |
| `shelves`, `shelf_items` | The Collection Shelves milestone |
| `user_favorite_games` | Profile editing, not scheduled |
| `posts`, `post_images`, `comments`, `likes`, `bookmarks`, `reviews`, `achievements`, `user_achievements` | Social features, not scheduled |
| `conversations`, `conversation_members`, `messages` | Messaging, not scheduled |
| `reports` | Reporting (L4), required before public launch |

The private tables from M7 and M8 (exclusions, merges, the Owner, transfers, recoveries, factor registrations) are built, and described with their milestones.

| Domain | Requested | Supporting |
| --- | --- | --- |
| User system | `profiles`, `user_preferences`, `user_favorite_games`, `follows`, `blocked_users` | `staff_roles`, `handle_holds` |
| Gaming catalog | `platforms`, `games`, `game_platforms`, `releases`, `genres`, `franchises` | `region_codes`, `markets`, `platform_names`, `media_formats`, `platform_media_formats`, `packaging_types`, `hardware_requirements`, `release_markets`, `release_components`, `release_hardware_requirements`, `game_relations`, `game_aliases`, `game_genres`, `game_franchises`, `catalog_images`, `catalog_change_requests` |
| Collection system | `collection_items`, `shelves`, `shelf_items`, `wishlist_items` | `collection_item_private`, `collection_item_components` |
| Social system | `posts`, `post_images`, `comments`, `likes`, `bookmarks`, `reviews`, `notifications` | `achievements`, `user_achievements` |
| Messaging | `conversations`, `conversation_members`, `messages` | None |
| Moderation | `reports` | `private.audit_events` (M4) |
| Metadata providers | None | `private.external_providers`, `private.external_references`, `private.provider_records`, `private.import_runs`, `private.import_run_records`, `private.release_evidence`, `private.catalog_field_locks`, `private.game_title_keys`, `private.catalog_reclassifications` (M5a and M5b) |

Why each supporting table is needed:

| Table | Reason |
| --- | --- |
| `region_codes` | A controlled vocabulary for the collector-facing regional classification of a Release |
| `markets`, `release_markets` | One physical release can be distributed across several countries or territories, recorded independently of its region code |
| `platform_names` | Regional names and common aliases, stored apart from a platform's stable identity |
| `media_formats`, `platform_media_formats` | Separates a general media category from the specific physical format, and enforces valid platform and format pairs |
| `packaging_types` | A controlled packaging vocabulary, so packaging in a release's identity can't vary by wording (M11b-1b) |
| `hardware_requirements`, `release_hardware_requirements` | Some physical releases need, or don't work on, a particular revision or add-on, without creating platforms or a hardware catalog |
| `release_components` | Inserts, maps, artwork and other original materials that came with an edition |
| `collection_item_components` | Which of those materials a user's copy has, and their condition |
| `game_relations` | Explicit links between originals, remakes and remasters, and between compilations and the games they contain |
| `game_aliases` | Other titles a game is known by, regional, romanized, translated or abbreviated, confirmed by an editor, so search finds them (M5c) |
| `game_genres`, `game_franchises` | A game can have several genres and belong to several franchises |
| `catalog_images` | Every image needs a recorded source and license status |
| `catalog_change_requests` | User submissions and corrections need a moderation workflow and history |
| `collection_item_private` | RLS can't hide individual columns, so private purchase data needs its own table ([ADR-003](architecture-decisions.md#adr-003-private-purchase-data-lives-in-its-own-table)) |
| `achievements`, `user_achievements` | Phase 1 has an Achievement post type, and users must not be able to award themselves one |
| `staff_roles` | Staff status must not live anywhere a user can edit |
| `handle_holds` | Reserved names and released handles must be enforced on the server, where no client can read or change them |
| `private.audit_events` | Staff actions need an audit trail that no client can read or change |
| `external_providers`, `external_references`, `provider_records`, `import_runs`, `import_run_records`, `release_evidence`, `catalog_field_locks`, `game_title_keys`, `catalog_reclassifications` | Imports from metadata sources, with provenance for every record and field, and the internal catalog as the source of truth |

## Conventions

**Hosting.** The proposed initial Supabase region is Central EU (Frankfurt), AWS `eu-central-1` (D13). The project hasn't been created, and this isn't a compliance claim. See [security-rls.md](security-rls.md#data-region-and-legal-review).

**Schemas.** Application tables live in `public`. Helper functions and `provider_records` live in `private`, which isn't exposed through the Data API.

**Primary keys.** `uuid` by default. High-volume, time-ordered tables use UUIDv7 for better index locality; see [ADR-007](architecture-decisions.md#adr-007-uuid-strategy). Junction tables use a composite key of their foreign keys. `regions`, `achievements` and `external_providers` use a stable text code.

**Timestamps.** All are `timestamptz` in UTC. `created_at` defaults to `now()`. `updated_at` is set by a trigger, so clients can't forge it. Append-only tables have no `updated_at`.

**Text.** `text` with a `CHECK` on length, never `varchar(n)`. Limits live in the database because a client can call the Data API directly and skip application validation.

**Pagination.** Lists use keyset pagination on `(created_at, id)` or `id`, never `OFFSET`. Indexes below are ordered to support it.

**Foreign key indexes.** PostgreSQL doesn't index foreign keys automatically. Every foreign key below has an index, either listed or as the leading column of a key.

**Soft delete.** Only `posts`, `comments`, `messages` and `reviews` have `deleted_at`, because moderation needs the evidence. Everything else is hard-deleted.

**`staff_only` and `system` columns.** Neither gets a client update grant, so no user can write them directly. `system` columns are written by triggers and functions. `staff_only` columns are written by functions that check the caller's staff role and record an audit row. Staff have no direct write access either, because grants apply per role and staff use the same `authenticated` role as everyone else.

**Composite foreign keys with nullable columns.** PostgreSQL skips a composite foreign key if any of its columns is null. Where a key includes a nullable column whose partner could also be null, a `CHECK` closes the gap.

## Enumerated types

| Type | Values |
| --- | --- |
| `visibility_level` | `public`, `followers`, `private` |
| `follow_status` | `pending`, `accepted`, `rejected`, `cancelled` |
| `theme_preference` | `system`, `dark`, `light` |
| `message_permission` | `everyone`, `followers`, `nobody` |
| `staff_role` | `moderator`, `catalog_editor`, `admin` |
| `account_status` | `active`, `suspended`, `deactivated` |
| `catalog_status` | `unverified`, `under_review`, `published`, `rejected`, `excluded`, `merged` |
| `catalog_request_type` | `new_game`, `new_release`, `correction` |
| `catalog_review_status` | `open`, `in_review`, `approved`, `changes_requested`, `rejected`, `excluded`, `merged` |
| `date_precision` | `day`, `month`, `year`, `unknown` |
| `game_kind` | `game`, `compilation`, `expansion` |
| `platform_kind` | `console`, `handheld`, `hybrid`, `computer`, `other` |
| `media_category` | `cartridge`, `optical_disc`, `solid_state_card`, `magnetic_disk`, `magnetic_tape`. All physical. There's deliberately no `other` |
| `hardware_requirement_kind` | `revision`, `add_on`, `compatibility_mode` |
| `requirement_level` | `required`, `partial`, `not_compatible`, `compatible`. Added in M5 |
| `game_relation_type` | `remake_of`, `remaster_of`, `contains` |
| `game_alias_kind` | `alternate`, `regional`, `romanized`, `translated`, `abbreviation`. Added in M5c |
| `component_kind` | `insert`, `map`, `artwork`, `other`, plus `game_media` for additional media pieces, added in M5. No value for a box or manual |
| `media_playability` | `playable_from_media`, `download_required`, `unknown` |
| `collection_record_status` | `active`, `invalid_preserved` |
| `edition_kind` | `standard`, `limited`, `collector`, `reprint`, `bundle`, `promotional`, `other` |
| `completeness` | `sealed`, `complete`, `incomplete`, `loose`. Every value includes the game medium |
| `condition_grade` | `mint`, `near_mint`, `very_good`, `good`, `fair`, `poor`, `not_included` |
| `post_kind` | `general`, `pickup`, `showcase`, `review`, `discussion`, `achievement` |
| `moderation_status` | `visible`, `hidden`, `removed` |
| `notification_type` | `follow`, `follow_request`, `follow_accepted`, `like`, `comment`, `reply`, `mention`, `message`, `achievement`, `moderation`, `catalog_submission`, `catalog_exclusion` |
| `conversation_kind` | `direct`, `group` |
| `member_role` | `member`, `admin` |
| `report_reason` | `spam`, `harassment`, `hate`, `sexual_content`, `violence`, `illegal`, `counterfeit`, `impersonation`, `other` |
| `report_status` | `open`, `in_review`, `resolved`, `dismissed` |
| `image_kind` | `cover_front`, `cover_back`, `spine`, `media`, `manual`, `screenshot`, `other` |
| `license_status` | `unreviewed`, `licensed`, `user_contributed`, `rejected` |
| `provider_record_status` | `fetched`, `matched`, `needs_review`, `promoted`, `ignored`, `failed` |

Types with attributes or frequent changes use lookup tables instead: region codes, markets, platforms, genres, and franchises.

`edition_kind = 'bundle'` means several physical games sold together. Bundles with a console are out of scope under D4.

---

## User system

### `profiles`

A user's account record. **Only the public card columns can be read by clients**: `id`, `handle`, `display_name`, `avatar_path`, `bio` and `country_code`. RLS works on rows, not columns, so column grants protect the rest. Owners read their own private columns through `public.get_my_account()`. Email stays in Supabase's `auth.users` and is never copied here.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | Same value as `auth.users.id`. Public |
| `handle` | `text` | Yes | Lowercase `a-z`, `0-9` and `_`, 3 to 24 characters. Public. Null until claimed, and set only through `claim_handle()`, which accepts any case and stores lowercase |
| `display_name` | `text` | Yes | 1 to 50 characters. Unicode allowed, in NFKC form, with no control or bidirectional characters. Can't present as the platform. Public |
| `avatar_path` | `text` | Yes | Storage path, not a URL: `{id}/{random uuid}.webp`. Public. Set only by the server workflow |
| `bio` | `text` | Yes | Up to 500 characters. Public |
| `country_code` | `text` | Yes | References `markets`. Optional and user-provided. Public |
| `collection_visibility` | `visibility_level` | No | Default `private` (D2). Master switch for the whole collection. Owner only |
| `follow_approval_required` | `boolean` | No | Default `false`. Owner only |
| `allow_search_indexing` | `boolean` | No | Default `false` (D3). Whether this user's public pages may be indexed. Owner only |
| `account_status` | `account_status` | No | `staff_only`. Default `active`. Means no sanction applies, and doesn't by itself make an account active. See `private.is_active_user()` |
| `handle_changed_at` | `timestamptz` | Yes | `system`. Starts the 30-day change cooldown. Set exactly when `handle` is set |
| `handle_correction_until` | `timestamptz` | Yes | `system`. End of the one correction allowed after a first claim. Cleared when used. Owner only |

- **Primary key:** `id`
- **Foreign keys:** `id` → `auth.users(id)` on delete cascade; `country_code` → `markets(code)` on delete set null
- **Unique:** `handle`, by exact lowercase spelling
- **Indexes:** `country_code`; trigram GIN on `handle` and `display_name` for collector search
- **Timestamps:** `created_at`, `updated_at`
- **Relationships:** owns collection items, shelves, posts and most user content

`cover_path` isn't built: no approved feature uses it. Follower counts aren't stored. They're computed live by `public.get_profile_counts()`. See [Follower lists and counts](security-rls.md#follower-lists-and-counts).

### `user_preferences`

Private settings, one row per user, readable only by that user.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | No | |
| `locale` | `text` | No | BCP 47 tag. Default `en` |
| `timezone` | `text` | Yes | IANA name |
| `theme` | `theme_preference` | No | Default `system` |
| `default_currency` | `text` | Yes | ISO 4217: three uppercase letters |
| `preferred_region_code` | `text` | Yes | Default for catalog browsing |
| `default_item_visibility` | `visibility_level` | No | Default `private` (D2) |
| `default_shelf_visibility` | `visibility_level` | No | Default `private` (D2) |
| `default_post_visibility` | `visibility_level` | No | Default `public`. Pre-fills the composer only |
| `message_permission` | `message_permission` | No | Default `followers` |
| `notification_settings` | `jsonb` | No | In-app toggles (M4-D9): `follow`, `follow_request` and `follow_accepted`, each `true` or `false`. A missing key means on. Nothing else is allowed, so `moderation` can't be turned off. Default `{}` |

- **Primary key:** `user_id`
- **Foreign keys:** `user_id` → `profiles(id)` on delete cascade; `preferred_region_code` → `region_codes(code)` on delete set null
- **Unique:** covered by the primary key
- **Indexes:** `preferred_region_code`
- **Timestamps:** `created_at`, `updated_at`

`jsonb` is acceptable here because this is read one user at a time and never queried across users.

### `user_favorite_games`

**Planned, not built.** Waits for profile editing; not scheduled.

Favorites reference a **Game**, not a Release, since a favorite is about the game.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | No | |
| `game_id` | `uuid` | No | |
| `position` | `smallint` | No | Display order, 1 to 10 |

- **Primary key:** `(user_id, game_id)`
- **Foreign keys:** `user_id` → `profiles(id)` on delete cascade; `game_id` → `games(id)` on delete restrict
- **Unique:** `(user_id, position)`, deferrable so two favorites can swap
- **Indexes:** `game_id`, for "most favorited"
- **Timestamps:** `created_at`
- **Constraints:** `CHECK (position BETWEEN 1 AND 10)` also caps the list at 10. Policy allows published games only

### `follows`

No client role has any access to this table. Everything goes through the functions in [Follow requests](security-rls.md#follow-requests). There's one row per ordered pair, ever, so repeated requests can't build up history.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `follower_id` | `uuid` | No | |
| `followee_id` | `uuid` | No | |
| `status` | `follow_status` | No | `system`. A trigger refuses any transition not in the state machine |
| `rerequest_after` | `timestamptz` | Yes | `system`. End of a rejection or removal cooldown. A retry never changes it |
| `requested_at` | `timestamptz` | No | `system`. Default `now()` |
| `accepted_at` | `timestamptz` | Yes | `system`. Set exactly when `status` is `accepted`. Orders follower lists |

- **Primary key:** `(follower_id, followee_id)`
- **Foreign keys:** both → `profiles(id)` on delete cascade
- **Unique:** covered by the primary key
- **Indexes:** partial on `(followee_id, accepted_at DESC, follower_id DESC)` and `(follower_id, accepted_at DESC, followee_id DESC)` where accepted, for lists and counts; `(followee_id, requested_at DESC, follower_id DESC)` where pending, for the owner's queue; `(follower_id, requested_at DESC, followee_id DESC)` where pending or rejected, for the requester's list and the request limit
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** `CHECK (follower_id <> followee_id)`; `CHECK ((status = 'accepted') = (accepted_at IS NOT NULL))`; `CHECK (status <> 'rejected' OR rerequest_after IS NOT NULL)`; `CHECK (status NOT IN ('pending', 'accepted') OR rerequest_after IS NULL)`

Only `accepted` follows grant access, and only while the follower's own account is active. See [ADR-005](architecture-decisions.md#adr-005-followers-only-means-accepted-followers).

### `blocked_users`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `blocker_id` | `uuid` | No | |
| `blocked_id` | `uuid` | No | |

- **Primary key:** `(blocker_id, blocked_id)`
- **Foreign keys:** both → `profiles(id)` on delete cascade
- **Indexes:** `(blocked_id, blocker_id)`, so blocks can be checked in both directions
- **Timestamps:** `created_at`
- **Constraints:** `CHECK (blocker_id <> blocked_id)`

No client role has any access to this table. Creating a block removes follows, requests and cooldowns in both directions through a trigger, and unblocking restores none of them. See [Blocks](security-rls.md#blocks).

### `staff_roles`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | No | |
| `role` | `staff_role` | No | |
| `granted_by` | `uuid` | Yes | |

- **Primary key:** `(user_id, role)`
- **Foreign keys:** `user_id` → `profiles(id)` on delete cascade; `granted_by` → `profiles(id)` on delete set null
- **Indexes:** `granted_by`
- **Timestamps:** `created_at`

No API role can write to this table, including `service_role`. See [Assigning the first administrator](security-rls.md#assigning-the-first-administrator).

### `handle_holds`

Lives in the `private` schema, with no grants to any API role. Names that can't be claimed: reserved names, permanently, and released handles, for 30 days. Stores a string with no link to any person.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `handle` | `text` | No | The reserved or released name |
| `skeleton` | `text` | No | `system`. Generated by `private.handle_skeleton(handle)`. Compared for reserved names. Released handles compare by exact spelling |
| `kind` | `text` | No | `reserved` or `released` |
| `match` | `text` | No | `exact`, or `contains` for platform brand terms. Default `exact` |
| `expires_at` | `timestamptz` | Yes | Required for `released`, and null for `reserved` |

- **Primary key:** `handle`
- **Foreign keys:** None
- **Indexes:** `skeleton`; `expires_at` where set
- **Timestamps:** `created_at`
- **Constraints:** `CHECK ((kind = 'reserved') = (expires_at IS NULL))`; `CHECK (kind = 'reserved' OR match = 'exact')`

---

## Gaming catalog

### Region codes, markets and physical edition identity

These are three separate concepts, all attached to the platform-specific **Release** and never to the abstract Game:

| Concept | Answers | Stored in |
| --- | --- | --- |
| **Release region code** | How do collectors classify this physical release? | `releases.region_code`, one value |
| **Release markets** | Which countries or territories was this physical package distributed to? | `release_markets`, zero or more |
| **Edition and package identity** | Which exact physical product is this? | `releases`: edition, variant, packaging, languages, rating labels, product code, barcode, medium |

**A region code isn't a hardware region lock.** It classifies the physical release as collectors do. A platform having no lock doesn't make its releases `region-free`.

**No table maps a region code to countries.** A release's region code and its markets are recorded independently, with no constraint between them. Regional conventions differ by platform and generation, so a fixed mapping would be wrong for some releases. For the same reason, there's no region hierarchy: PAL isn't a parent of a fixed country list. See [ADR-002](architecture-decisions.md#adr-002-region-codes-and-markets-are-independent) and the [worked examples](relationships.md#physical-release-examples).

**Unknown stays unknown.** If the classification isn't known, the region code is `unknown`. If the markets aren't known, the release has no `release_markets` rows. Neither is guessed from the other. Markets record known distribution, so the absence of a country isn't proof the release wasn't sold there.

### `region_codes`

The controlled vocabulary, approved under D7:

| Code | Label | Use for |
| --- | --- | --- |
| `ntsc-uc` | NTSC-U/C | Releases collectors classify as North American |
| `ntsc-j` | NTSC-J | Releases collectors classify as Japanese |
| `ntsc-k` | NTSC-K | Releases collectors classify as South Korean |
| `ntsc-c` | NTSC-C | Releases collectors classify as Chinese |
| `pal` | PAL | The broad PAL classification. Specific countries are recorded as markets |
| `asia` | ASIA | Asian releases outside the codes above. Doesn't imply a single release across Asian markets |
| `latam` | LATAM | Latin American releases with their own physical edition |
| `pal-m` | PAL-M | Releases collectors classify as PAL-M, associated with Brazil |
| `pal-n` | PAL-N | Releases collectors classify as PAL-N, associated with Argentina, Paraguay and Uruguay |
| `region-free` | REGION-FREE | Only a physical release genuinely classified as region-free or worldwide (Q11) |
| `unknown` | UNKNOWN | Not known. Reviewers use this rather than guessing |

"Use for" is guidance for reviewers, not a rule about countries. Eleven values were judged sufficient. A generic `other` was left out because it would duplicate `unknown` and encourage imprecise data, and values such as `ntsc-asia` were left out because they'd imply a single universal release. A new value can be added through staff tooling, without a schema change.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `code` | `text` | No | |
| `label` | `text` | No | Shown to users |
| `description` | `text` | No | Guidance for reviewers |
| `position` | `smallint` | No | Display order |

- **Primary key:** `code`
- **Timestamps:** `created_at`, `updated_at`

### `markets`

Countries and territories, identified by ISO 3166-1 alpha-2 codes. M1 seeds the 249 officially assigned codes, with sources in [reference-data-sources.md](reference-data-sources.md). Withdrawn ISO codes can be added for historical markets, and user-assigned codes such as `XK` only if a release needs one. Groupings such as "Benelux" or "Nordics" aren't stored, so a release lists the actual countries.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `code` | `text` | No | For example `DE`, `AU`, `HK`. `CHECK (code ~ '^[A-Z]{2}$')` |
| `name` | `text` | No | |

- **Primary key:** `code`
- **Timestamps:** `created_at`, `updated_at`

Phase 1 values map as `NA` to `ntsc-uc`, `EU` to `pal` and `JP` to `ntsc-j`.

### `platforms`

A software platform, not collectible hardware. **Identity is the slug, which can't change.** Regional names go in `platform_names`, and hardware revisions don't create rows. Add-ons with their own software library, such as Mega-CD, are separate platforms with `base_platform_id` set. M1 seeds 58, and M5a adds Neo Geo MVS.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `slug` | `text` | No | For example `mega-drive`. A trigger blocks changes |
| `name` | `text` | No | Canonical name. Can change without affecting identity |
| `short_name` | `text` | No | Matches `Platform.shortName` |
| `manufacturer` | `text` | Yes | The platform owner or primary brand, not a contract assembler |
| `family` | `text` | No | Product line, for browsing |
| `kind` | `platform_kind` | No | |
| `base_platform_id` | `uuid` | Yes | Set for add-ons. A trigger blocks chains of add-ons |
| `released_year` | `smallint` | Yes | Earliest release anywhere. Null if uncertain |
| `notes` | `text` | Yes | Public. Records uncertainty and physical differences |

- **Primary key:** `id`
- **Foreign keys:** `base_platform_id` → `platforms(id)` on delete restrict
- **Unique:** `slug`, `name`
- **Indexes:** `(family, name)`; `base_platform_id` where not null; trigram GIN on `name`
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** `CHECK (base_platform_id IS DISTINCT FROM id)`

Backward compatibility has no table. A PlayStation disc played on a PlayStation 2 stays one PlayStation Release.

### `platform_names`

Official regional names and common collector aliases. Clones, codenames and unrelated hardware models are excluded. **A shared name never implies that hardware or media are interchangeable**: Famicom and NES cartridges, for example, have different pin counts.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `platform_id` | `uuid` | No | |
| `name` | `text` | No | |
| `region_code` | `text` | Yes | Where this name applies. Null means a general alias. Describes naming only, and never determines a Release's region code |

- **Primary key:** none. Identity is the unique constraint
- **Foreign keys:** `platform_id` → `platforms(id)` on delete cascade; `region_code` → `region_codes(code)` on delete restrict
- **Unique:** `NULLS NOT DISTINCT (platform_id, name, region_code)`
- **Indexes:** `region_code` where not null; trigram GIN on `name`
- **Timestamps:** `created_at`, `updated_at`

### `media_formats`

The controlled list of genuine physical game media. A category is general, and a format is specific. **A specific row exists only when collectors or manufacturers name that format.** Otherwise the generic row applies, and the platform says the rest. Staff can add a format without a schema change. M1 seeds 24, M5a adds the Neo Geo MVS cartridge, and M11b-1a adds four NES and SNES cartridge shells.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `code` | `text` | No | For example `hucard`, `gd-rom`, `wii-u-optical-disc` |
| `category` | `media_category` | No | |
| `name` | `text` | No | |
| `description` | `text` | Yes | |
| `position` | `smallint` | No | Display order |

- **Primary key:** `code`
- **Unique:** `name`
- **Indexes:** `(category, position)`
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** a `CHECK` rejects codes and names suggesting a digital product, as a backstop. Eligibility is still an editorial decision, because a Game-Key Card looks like a game card

Later computer and PC batches add rows such as compact cassette and 3.5-inch floppy disk, with no schema change. Tests confirm this.

**Format codes are stable catalog identifiers.** Once a release uses a code, it is never renamed, reused or removed. A name or description can be corrected.

**NES and SNES cartridge shells (M11b-1a).** Famicom and Super Famicom stay names of the `nes` and `snes` platforms (ADR-031). Their physical differences are formats, so a release's shell is enforced by the platform key and compared by merge and verification. Design: [physical-catalog-m11b.md](physical-catalog-m11b.md#recommendation-d-implemented-in-m11b-1a).

| Code | Name | Platform |
| --- | --- | --- |
| `famicom-cartridge` | Famicom Cartridge | `nes` |
| `nes-game-pak` | NES Game Pak | `nes` |
| `snes-cartridge-jp-pal` | Super Famicom / PAL SNES Cartridge | `snes` |
| `snes-game-pak-na` | North American SNES Game Pak | `snes` |

`rom-cartridge` stays valid on both platforms for records whose shape hasn't been classified. Because each platform now has several formats, the importer holds their release entries for an editor instead of choosing one.

### `platform_media_formats`

Which formats a platform's physical games use. M5 requires a Release's platform and format to appear here, through a composite foreign key. **`accepts_new_publications`** (boolean, default true, M11b-1b) is false for `nes` and `snes` with `rom-cartridge`: existing releases keep that format, but a release newly published on those platforms must name its cartridge shell.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `platform_id` | `uuid` | No | |
| `media_format_code` | `text` | No | |

- **Primary key:** `(platform_id, media_format_code)`
- **Foreign keys:** `platform_id` → `platforms(id)` on delete cascade; `media_format_code` → `media_formats(code)` on delete restrict
- **Indexes:** `media_format_code`
- **Timestamps:** `created_at`

### `packaging_types`

The packaging vocabulary (M11b-1b): how a physical package is built, never how many discs it holds. Read-only for clients, like `media_formats`, and extended by forward migration.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `code` | `text` | No | Primary key. `unclassified`, `unknown`, `cardboard-box`, `jewel-case`, `double-depth-jewel-case`, `plastic-case`, `paper-sleeve` |
| `name` | `text` | No | Unique |
| `description` | `text` | No | The construction |
| `is_type` | `boolean` | No | False for the two states, `unclassified` and `unknown` |
| `position` | `smallint` | No | Display order |

- **Timestamps:** `created_at`, `updated_at`
- **Access:** RLS, `select` for `anon` and `authenticated`, no write grant

### `hardware_requirements`

Definitions of capabilities a physical release can need or be classified by. **These aren't hardware anyone owns:** nothing connects them to collections, and a row is added only when a release needs it. M1 seeds 11.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `code` | `text` | No | For example `new-3ds-family`, `n64-expansion-pak`, `gb-dual-mode` |
| `platform_id` | `uuid` | No | The platform it relates to |
| `label` | `text` | No | |
| `kind` | `hardware_requirement_kind` | No | |
| `description` | `text` | No | One capability can be met in several ways, such as Super CD-ROM² |

- **Primary key:** `code`
- **Foreign keys:** `platform_id` → `platforms(id)` on delete restrict
- **Unique:** `(platform_id, label)`
- **Timestamps:** `created_at`, `updated_at`

### `games`

The underlying video game, with no platform, region or edition.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `slug` | `text` | Yes | Assigned on approval. Required when `published` |
| `title` | `text` | No | Canonical title |
| `sort_title` | `text` | No | "Legend of Zelda, The" |
| `kind` | `game_kind` | No | Default `game` |
| `summary` | `text` | Yes | |
| `first_release_date` | `date` | Yes | |
| `first_release_precision` | `date_precision` | No | Default `unknown` |
| `status` | `catalog_status` | No | `staff_only`. Default `unverified`. Published only with a qualifying physical edition |
| `merged_into_id` | `uuid` | Yes | `staff_only`. Set when `status = 'merged'` |
| `submitted_by` | `uuid` | Yes | `system`. Cleared on approval or merge |
| `verified_at` | `timestamptz` | Yes | `staff_only`. Set by `verify_game`. Required to publish |
| `revision` | `bigint` | No | Default 1. Raised by every content change. Verification and publication require the revision reviewed (M5b) |
| `verified_by` | `uuid` | Yes | `staff_only`. Not readable by clients |
| `search_key` | `text` | Yes | Generated from `title`: the normalized key search compares, keeping letters of every script (M5c). Not readable by clients |
| `search_compact` | `text` | Yes | Generated: the key without word breaks (M5c) |
| `search_words` | `tsvector` | Yes | Generated: the key's words, with the `simple` configuration (M5c) |

- **Primary key:** `id`
- **Foreign keys:** `merged_into_id` → `games(id)` on delete restrict; `submitted_by` and `verified_by` → `profiles(id)` on delete set null
- **Unique:** partial `slug` where not null
- **Indexes:** `search_key` (pattern ops), `search_compact`, GIN on `search_words` and trigram GIN on `search_key`, all where `status = 'published'`; trigram GIN on `search_key` for every status, for the staff search (M10b); `(status, sort_title)`; `merged_into_id` where not null; `submitted_by` where not null
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:**
  - `CHECK ((status = 'merged') = (merged_into_id IS NOT NULL))`
  - `CHECK (status <> 'published' OR slug IS NOT NULL)`
  - `CHECK (status IN ('unverified', 'under_review', 'rejected', 'excluded') OR submitted_by IS NULL)`
  - `CHECK (status <> 'published' OR verified_at IS NOT NULL)`
  - A trigger refuses unpublishing, and any change to a published game's slug

**Verified, then published.** An editor verifies a game's identity, and it's published only together with its first published release (M5 decisions 1 and 5). Its slug is generated from the title then, and never changes after.

**A digital-only game isn't cataloged.** The approval function publishes a game only if it has at least one published physical Release, or is contained in a published compilation that has one. A game that exists only digitally has no record here.

**Identity rules**, from D6 and Q2: ports and straight re-releases share a game. Remakes are separate games. Substantially rebuilt or materially altered remasters may be separate games, decided by a catalog editor rather than by marketing terminology. Compilations have their own record and explicit links to the games they contain. The rules and examples are in [ADR-026](architecture-decisions.md#adr-026-game-classification-is-a-manual-decision-recorded-as-relationships).

### `game_platforms`

Which platforms a game has physical releases on. It records only physical availability and never implies digital availability. Each row exists because a Release needs it, or was submitted with one.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `game_id` | `uuid` | No | |
| `platform_id` | `uuid` | No | |
| `status` | `catalog_status` | No | `staff_only`. Default `unverified` |
| `submitted_by` | `uuid` | Yes | `system`. Cleared on approval |

A submission can create a pairing that isn't in the catalog yet, so this table needs its own status. Otherwise an unverified submission would add to the public catalog through this table.

- **Primary key:** `(game_id, platform_id)`
- **Foreign keys:** `game_id` → `games(id)` on delete cascade; `platform_id` → `platforms(id)` on delete restrict; `submitted_by` → `profiles(id)` on delete set null
- **Indexes:** `(platform_id, game_id)` where `status = 'published'`; `(game_id, status)`; `submitted_by` where not null
- **Constraints:** `CHECK (status IN ('unverified', 'under_review', 'rejected', 'excluded') OR submitted_by IS NULL)`
- **Timestamps:** `created_at`, `updated_at`

### `game_aliases`

Another title a game is known by, which an editor confirmed (M5c). Public when its game is published. Titles that imports found stay private in `private.game_title_keys` until an editor adds them here.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `game_id` | `uuid` | No | |
| `title` | `text` | No | The other title, as written |
| `kind` | `game_alias_kind` | No | |
| `language_code` | `text` | Yes | BCP 47, such as `ja-Latn` for a romanization. Null when unknown |
| `region_code` | `text` | Yes | Where the title is used. Null means everywhere or unknown; never `unknown` |
| `search_key`, `search_compact`, `search_words` | | No | Generated from `title`, as on `games`. Not readable by clients |

- **Primary key:** `id`
- **Foreign keys:** `game_id` → `games(id)` on delete cascade; `region_code` → `region_codes(code)` on delete restrict
- **Unique:** `(game_id, search_key, language_code, region_code)` nulls not distinct
- **Indexes:** `search_key` (pattern ops), `search_compact`, GIN on `search_words`, trigram GIN on `search_key`; `region_code` where not null
- **Timestamps:** `created_at`, `updated_at`

Only `add_game_alias` and `remove_game_alias` write it, for catalog editors, with a reason, and each records an audit row (`catalog_alias_added`, `catalog_alias_removed`).

### `releases`

One specific physical edition: platform, region code, physical format, packaging and other identifying characteristics. Markets are in `release_markets`, and included materials in `release_components`. **Different physical editions, packaging, regions and print variants are separate Releases**, and a product whose medium holds no actual game data isn't a Release at all.

`media_playability` describes a qualifying release. It doesn't decide whether one qualifies, which is the editor's decision on publishing. `unknown` is a valid published value when an editor has confirmed the medium holds actual game data. If that itself is unclear, the record stays in review.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `game_id` | `uuid` | No | |
| `platform_id` | `uuid` | No | |
| `region_code` | `text` | No | Collector-facing classification. `unknown` when not known |
| `region_unknown_confirmed` | `boolean` | No | Default `false`. An editor's confirmation that the region really is unknown. Required to publish with `unknown` |
| `edition_name` | `text` | Yes | "Standard", "Greatest Hits", "Collector's Edition". No default, so an import never invents one. Required to publish (M5 decision 2) |
| `edition_kind` | `edition_kind` | Yes | No default. Required to publish |
| `variant_name` | `text` | Yes | "Gold cartridge", "Black label", "German packaging". Distinguishes packages that would otherwise look identical |
| `product_code` | `text` | Yes | "SLUS-00594" |
| `barcode` | `text` | Yes | UPC or EAN. Not unique: reprints can reuse one |
| `local_title` | `text` | Yes | Title in this market when it differs, such as "Biohazard" |
| `local_title_key` | `text` | Yes | Generated: the search key of `local_title` (M5c). Not readable by clients |
| `publisher_name` | `text` | Yes | Plain text until `companies` exists |
| `media_format_code` | `text` | No | The primary format. Required: a Release is always on a physical medium |
| `media_count` | `smallint` | Yes | No default. Required to publish. Number of pieces of the primary format, such as 3 discs. Additional formats go in `release_components` |
| `media_playability` | `media_playability` | No | Default `unknown`. Whether the game plays from the medium, subject to normal installation, or needs additional downloads for essential gameplay (Q8). `staff_only` once published |
| `packaging` | `text` | Yes | The packaging as originally recorded, such as "Big box". Kept exactly as recorded, as a note; part of the identity only while unclassified (M11b-1b) |
| `packaging_code` | `text` | No | Default `unclassified`. → `packaging_types(code)`. How the package is built, not how many discs it holds. Only a catalog editor sets `unknown`. Never returns to `unclassified`, except on a collector's own open submission (M11b-1b) |
| `languages` | `text[]` | Yes | BCP 47 tags, as printed on the package |
| `rating_labels` | `text[]` | Yes | As printed, such as `USK 12` or `PEGI 16`. Often distinguishes packages |
| `release_date` | `date` | Yes | |
| `release_date_precision` | `date_precision` | No | Default `unknown` |
| `status` | `catalog_status` | No | `staff_only`. Default `unverified` |
| `merged_into_id` | `uuid` | Yes | `staff_only` |
| `merged_publicly` | `boolean` | No | Whether it was published when merged, which makes it readable as merged (M7b-2c D3). Only when `status = 'merged'`. Default `false` |
| `submitted_by` | `uuid` | Yes | `system`. Cleared on approval or merge, so a public row never shows who owns a copy |
| `verified_at` | `timestamptz` | Yes | `staff_only`. Set by `verify_release`. Required to publish |
| `revision` | `bigint` | No | Default 1. Raised by every content change, and by changes to its markets, components and hardware requirements (M5b) |
| `verified_by` | `uuid` | Yes | `staff_only`. Not readable by clients |

- **Primary key:** `id`
- **Foreign keys:**
  - `(game_id, platform_id)` → `game_platforms(game_id, platform_id)`, so a release can't exist for a pairing that isn't recorded
  - `(platform_id, media_format_code)` → `platform_media_formats(platform_id, media_format_code)`, so a release can't use a format its platform doesn't have
  - `region_code` → `region_codes(code)` on delete restrict
  - `merged_into_id` → `releases(id)` on delete restrict
  - `submitted_by` and `verified_by` → `profiles(id)` on delete set null
- **Unique:**
  - `(id, game_id)`, so other tables can use a composite foreign key that keeps game and release consistent
  - `releases_published_identity_key`: partial unique index, `NULLS NOT DISTINCT`, where `status = 'published'`, on `(game_id, platform_id, media_format_code, region_code, private.release_label_key(edition_name), private.release_label_key(variant_name), private.release_packaging_key(packaging_code, packaging), private.release_code_key(product_code))` (M11b-1b). Packaging is part of the identity under D6
  - `releases_pending_submission_key`: the same key preceded by `submitted_by`, where `status IN ('unverified', 'under_review')` and `submitted_by` is set, so one user can't submit the same release twice. Imported and editor candidates have no submitter, and review deduplicates them
  - **The comparison keys** (private, immutable): labels compare after NFC, typographic marks made ASCII, white space collapsed and `lower()`, never dropping letters, accents or punctuation. Codes compare after NFC, trimming and `upper()`, keeping every separator. An unclassified release's packaging compares by its exact recorded text, so releases that were distinct before M11b-1b stay distinct until an editor classifies them. Design: [physical-catalog-m11b.md](physical-catalog-m11b.md#mig-2-and-mig-3-together-release-identity-and-packaging-implemented-in-m11b-1b)
- **Indexes:**
  - `(game_id, platform_id, region_code)`
  - `(platform_id, region_code, release_date DESC)`
  - `barcode` where not null, for scanning
  - `product_code` where not null
  - `local_title_key` (pattern ops) and trigram GIN on it, `upper(product_code)`, `(game_id, platform_id)` and `(platform_id, game_id)`, all where `status = 'published'` (M5c)
  - Trigram GIN on `local_title_key`, and `upper(product_code)`, each where not null and for every status, for the staff search (M10b)
  - `(status, created_at)` where `status IN ('unverified', 'under_review')`, for the review queue
  - `merged_into_id` where not null
  - `submitted_by` where not null
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:**
  - `CHECK ((status = 'merged') = (merged_into_id IS NOT NULL))`
  - `CHECK (NOT merged_publicly OR status = 'merged')`
  - `CHECK (status IN ('unverified', 'under_review', 'rejected', 'excluded') OR submitted_by IS NULL)`
  - `CHECK (status <> 'published' OR verified_at IS NOT NULL)`
  - `CHECK (status <> 'published' OR (edition_name, edition_kind and media_count are set))`
  - `CHECK (status <> 'published' OR region_code <> 'unknown' OR region_unknown_confirmed)`
  - The `guard_release_packaging_and_format` trigger (M11b-1b), for API sessions: a release becoming published needs `packaging_code <> 'unclassified'` and a platform format with `accepts_new_publications`. Grandfathered published releases are unaffected
  - A constraint trigger, checked at commit, rejects `published` unless its game and game-platform pairing are also `published`. The same trigger requires a published game to have a published physical release, and a published pairing to have one on that platform
  - A trigger refuses unpublishing

**A serial is evidence, never identity.** `product_code` and `barcode` aren't unique, and matching values never merge two releases. A ROM revision isn't a separate release unless an editor confirms a distinct physical product.

The uniqueness rule deliberately doesn't span unverified records. If it did, a second user submitting the same release would get an error revealing that someone else had. Duplicates are resolved by review. The workflow is in [relationships.md](relationships.md#submission-and-approval-workflow).

The rule covers the columns that can be compared reliably. Two packages differing only in something else, such as rating label or language, must be given different `variant_name` values by the reviewer. Markets aren't part of a release's identity, so one package sold in several countries remains one Release.

### `release_markets`

The countries and territories a physical release is known to have been distributed to. Follows the visibility of its release, so an unverified release's markets stay hidden.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `release_id` | `uuid` | No | |
| `market_code` | `text` | No | |

- **Primary key:** `(release_id, market_code)`
- **Foreign keys:** `release_id` → `releases(id)` on delete cascade; `market_code` → `markets(code)` on delete restrict
- **Indexes:** `(market_code, release_id)`, for browsing by country
- **Timestamps:** `created_at`

### `release_components`

What a physical edition included beyond its primary media: inserts, maps, artwork, and additional game media. This describes an edition, and is never owned by anyone. The box, manual and primary medium are described on `releases` and tracked per copy on `collection_items`, so they aren't listed here. Components aren't standalone products and can't be a Release themselves.

**Multiple media in one edition (R6).** Several pieces of the same format need only `releases.media_count`. A genuinely mixed edition adds a row with `kind = 'game_media'` for each additional format, such as a bonus game disc packaged with a cartridge. Separately sold formats are separate Releases. See [relationships.md](relationships.md#multiple-media-in-one-physical-edition).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `release_id` | `uuid` | No | |
| `kind` | `component_kind` | No | |
| `label` | `text` | No | "Fold-out world map" |
| `quantity` | `smallint` | No | Default 1 |
| `media_format_code` | `text` | Yes | Required when `kind = 'game_media'`, and otherwise null |
| `platform_id` | `uuid` | Yes | The platform that media piece is for. Required when `kind = 'game_media'`, and otherwise null |

- **Primary key:** `id`
- **Foreign keys:** `release_id` → `releases(id)` on delete cascade; `(platform_id, media_format_code)` → `platform_media_formats(platform_id, media_format_code)` on delete restrict
- **Unique:** `(release_id, kind, label)`
- **Indexes:** covered by the unique constraint; `(platform_id, media_format_code)` where not null
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** `CHECK ((kind = 'game_media') = (media_format_code IS NOT NULL))` and the same for `platform_id`

### `release_hardware_requirements`

Links a physical Release to a hardware requirement, at a level. This sits on the Release because requirements can differ by edition: Perfect Dark's requirement differs by region, for example. **No row means nothing is recorded, never "runs on everything".** Added in M5.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `release_id` | `uuid` | No | |
| `requirement_code` | `text` | No | |
| `level` | `requirement_level` | No | `required`, `partial`, `not_compatible`, or `compatible` for documented cross-compatibility |
| `note` | `text` | Yes | Why, for editors |

- **Primary key:** `(release_id, requirement_code)`
- **Foreign keys:** `release_id` → `releases(id)` on delete cascade; `requirement_code` → `hardware_requirements(code)` on delete restrict
- **Indexes:** `requirement_code`
- **Timestamps:** `created_at`, `updated_at`

### `genres`

**Planned, not built.** Deferred to the Game Details milestone ([M10 decision D6](architecture-decisions.md#m10-decisions-the-admin-panel-expansion)).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `slug` | `text` | No | |
| `name` | `text` | No | |

- **Primary key:** `id`
- **Unique:** `slug`, `name`
- **Timestamps:** `created_at`, `updated_at`

### `game_genres`

**Planned, not built.** Deferred to the Game Details milestone ([M10 decision D6](architecture-decisions.md#m10-decisions-the-admin-panel-expansion)).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `game_id` | `uuid` | No | |
| `genre_id` | `uuid` | No | |

- **Primary key:** `(game_id, genre_id)`
- **Foreign keys:** `game_id` → `games(id)` on delete cascade; `genre_id` → `genres(id)` on delete restrict
- **Indexes:** `(genre_id, game_id)`
- **Timestamps:** `created_at`

### `franchises`

**Planned, not built.** Deferred to the Game Details milestone ([M10 decision D6](architecture-decisions.md#m10-decisions-the-admin-panel-expansion)).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `slug` | `text` | No | |
| `name` | `text` | No | |
| `description` | `text` | Yes | |

- **Primary key:** `id`
- **Unique:** `slug`
- **Indexes:** trigram GIN on `name`
- **Timestamps:** `created_at`, `updated_at`

### `game_franchises`

**Planned, not built.** Deferred to the Game Details milestone ([M10 decision D6](architecture-decisions.md#m10-decisions-the-admin-panel-expansion)).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `game_id` | `uuid` | No | |
| `franchise_id` | `uuid` | No | |

- **Primary key:** `(game_id, franchise_id)`
- **Foreign keys:** `game_id` → `games(id)` on delete cascade; `franchise_id` → `franchises(id)` on delete restrict
- **Indexes:** `(franchise_id, game_id)`
- **Timestamps:** `created_at`

### `game_relations`

Explicit links between Game records, written only by catalog editors. Ports and re-releases have no row here because they're the same Game.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `source_game_id` | `uuid` | No | The remake, remaster or compilation |
| `target_game_id` | `uuid` | No | The original, or the game contained |
| `relation` | `game_relation_type` | No | |
| `position` | `smallint` | Yes | Order within a compilation |
| `note` | `text` | Yes | Why this classification was chosen |

- **Primary key:** `(source_game_id, target_game_id, relation)`
- **Foreign keys:** both → `games(id)` on delete cascade
- **Indexes:** `(target_game_id, relation)`
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** `CHECK (source_game_id <> target_game_id)`. A trigger requires the source of `contains` to have `kind = 'compilation'`

### `catalog_images`

**Planned, not built.** Waits for the cover-art decision, which needs legal review ([D15](architecture-decisions.md#needed-before-catalog-work)). Covers aren't stored yet.

Replaces the single `coverUrl` in the Phase 1 types, and records where each image came from and whether we may show it.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `game_id` | `uuid` | Yes | Set this or `release_id` |
| `release_id` | `uuid` | Yes | Set this or `game_id` |
| `kind` | `image_kind` | No | |
| `storage_path` | `text` | No | Always our storage, never a hotlink |
| `width`, `height` | `integer` | Yes | |
| `is_primary` | `boolean` | No | Default `false` |
| `license_status` | `license_status` | No | `staff_only`. Default `unreviewed` |
| `attribution` | `text` | Yes | Shown where a license requires it |
| `provider_code` | `text` | Yes | Null when not from a provider |
| `bucket` | `text` | No | `catalog-submissions` until approved, then `catalog` |
| `uploaded_by` | `uuid` | Yes | `system`. Cleared on approval |

- **Primary key:** `id`
- **Foreign keys:** `game_id` → `games(id)` on delete cascade; `release_id` → `releases(id)` on delete cascade; `provider_code` → `external_providers(code)` on delete set null; `uploaded_by` → `profiles(id)` on delete set null
- **Unique:** partial unique `(release_id, kind)` where `is_primary` and `release_id` is not null; partial unique `(game_id, kind)` where `is_primary` and `game_id` is not null
- **Indexes:** `release_id`, `game_id`, `provider_code`, `uploaded_by`; `(license_status, created_at)` where `license_status = 'unreviewed'`
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** `CHECK (num_nonnulls(game_id, release_id) = 1)`

### `catalog_change_requests`

The moderation queue and permanent record for submissions and corrections. It holds who submitted what, so that link can be removed from public catalog rows. **Only staff read this table.** Submitters use a function that returns safe fields, because a read policy would also expose the reviewer's identity.

**As built in M7a** (`20261112100100_m7a_submissions.sql`), for new games and releases. No client role has any grant yet; catalog editors get read access with M7b. It differs from the design below in three ways: `game_id` and `release_id` are set null, not cascaded, on delete, so a withdrawal, which deletes the release it made, keeps the request; `platform_id` is always set, which satisfies the target check after a withdrawal; and it adds `details` (a snapshot of what was submitted, as last saved), `physical_confirmed`, `created_game` and `created_pairing` (never shown to the submitter). `catalog_review_status` gains `withdrawn`. `20261112100200_m7a_pairing_visibility.sql` narrows the `game_platforms` read policy: only catalog editors read an unpublished pairing, so a submitter can't tell a reused pairing from one they made.

**M7b-1** (`20261112200100_m7b1_review.sql`) adds `version` (raised by any change, for stale-page checks), `previous_request_id` (the rejected request a resubmission follows, set null on delete) and a unique index allowing one open, in-review or changes-requested request per release. Editors still have no grant: they read through `get_submission_queue()` and `get_submission_review()`.

**M12b** (`20261205100000_m12b_submission_requests.sql`) makes a submission once per form. `submit_game_once(request, …)` and `submit_release_once(request, …)` take the arguments of `submit_game` and `submit_release`, plus a request id the form makes when it's rendered. `private.submission_requests (request_id primary key, submission_id unique → catalog_change_requests on delete cascade, created_at)` records which submission a request made. Sending the same request again returns that submission (`repeated: true`) instead of making another, before the M7a functions run, so a repeat neither counts toward the daily limit nor is refused by it. Concurrent sends are serialised by a transaction advisory lock on the request id. A request is its submitter's own: anyone else sending it gets `request conflict`, and only a live session is answered. Outcomes that make no submission (`published_duplicate`, errors) record nothing. Both are definers with an empty search path and EXECUTE for authenticated only. Their private helpers (`private.repeated_submission`, `private.record_submission_request`) run with the caller's rights, executable by no API role, and the table is readable by none. `submit_game` and `submit_release` are unchanged.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `request_type` | `catalog_request_type` | No | |
| `submitted_by` | `uuid` | Yes | Null after the submitter's account is deleted |
| `game_id` | `uuid` | Yes | Target |
| `release_id` | `uuid` | Yes | Target |
| `platform_id` | `uuid` | Yes | Target of a correction |
| `proposed_changes` | `jsonb` | Yes | Field name to proposed value. Used by `correction` |
| `reason` | `text` | Yes | From the submitter |
| `status` | `catalog_review_status` | No | `staff_only`. Default `open` |
| `reviewer_note` | `text` | Yes | `staff_only`. Shown to the submitter |
| `merged_into_release_id` | `uuid` | Yes | `staff_only`. Set when marked a duplicate |
| `reviewed_by` | `uuid` | Yes | `staff_only` |
| `reviewed_at` | `timestamptz` | Yes | `staff_only` |

- **Primary key:** `id`
- **Foreign keys:** `submitted_by`, `reviewed_by` → `profiles(id)` on delete set null; `game_id` → `games(id)`, `release_id` → `releases(id)`, `platform_id` → `platforms(id)`, all on delete cascade; `merged_into_release_id` → `releases(id)` on delete set null
- **Indexes:** `(status, created_at)`; `(submitted_by, created_at DESC)`; `reviewed_by`; `game_id`; `release_id`; `platform_id`; `merged_into_release_id` where not null
- **Timestamps:** `created_at`, `updated_at`, `reviewed_at`
- **Constraints:** `CHECK (num_nonnulls(game_id, release_id, platform_id) >= 1)`

---

## Collection system

### `collection_items`

Implemented in M6b, owner-only (see [ADR-049](architecture-decisions.md#adr-049-collections-are-owner-only-copies-added-idempotently)).

One actual physical game owned by one user. Owning two copies of a release means two rows. **The game medium is always part of a Collection Item**, so a box or manual alone can't be recorded. **Every column here is visible to anyone who can read the row**, which in M6 is only the owner.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | **Chosen by the client** for each copy it means to add, which makes adding idempotent. No default. A trigger requires a UUIDv7 made within the last 24 hours, or up to 5 minutes ahead |
| `owner_id` | `uuid` | No | |
| `release_id` | `uuid` | Yes | On creation, a `published` release or the owner's own submission. Never an `excluded` or `merged` one. Clients can't change it. **M12a:** null for an unidentified copy |
| `claimed_game_id` | `uuid` | Yes | M12a. An unidentified copy's game: published when the claim is made or changed. Null for an identified copy |
| `claimed_platform_id` | `uuid` | Yes | M12a. Its platform: any platform, whether or not the catalog lists it for the game. Never changes |
| `claimed_region_code` | `text` | Yes | M12a. Null: the owner isn't sure. Never the catalog's `unknown` code |
| `claimed_edition_kind` | `edition_kind` | Yes | M12a. Null: not sure. Independent of the region |
| `claimed_edition_name` | `text` | Yes | M12a. The owner's own words, 1–80 characters, stored NFC with single ASCII spaces and no control characters. Never creates a catalog edition |
| `completeness` | `completeness` | Yes | Null means not recorded. Nothing is assumed (M6 decision B1) |
| `overall_condition` | `condition_grade` | Yes | Null means not assessed |
| `box_condition` | `condition_grade` | Yes | `not_included` means there's no box |
| `media_condition` | `condition_grade` | Yes | Disc or cartridge |
| `manual_condition` | `condition_grade` | Yes | |
| `visibility` | `visibility_level` | No | Default `private` (D2). No client can change it in M6 |
| `record_status` | `collection_record_status` | No | `system`. Default `active`. `invalid_preserved` when its release was excluded (Q9) |
| `invalidated_at` | `timestamptz` | Yes | `system`. Set with `invalid_preserved` |

- **Primary key:** `id`
- **Foreign keys:** `owner_id` → `profiles(id)` on delete cascade; `release_id` → `releases(id)` on delete restrict; M12a: `claimed_game_id` → `games(id)`, `claimed_platform_id` → `platforms(id)`, `claimed_region_code` → `region_codes(code)`, all on delete restrict
- **Unique:** `(id, owner_id)`, the target for composite foreign keys. There's deliberately no unique `(owner_id, release_id)`, nor on a claim: owning two copies of the same claim means two rows
- **Indexes:**
  - `(owner_id, created_at DESC, id DESC)` for browsing, newest first
  - `(owner_id, release_id)` for "how many copies of this release do I have?" and statistics
  - `(release_id)` for merging and excluding a release (M7)
  - M12a, partial on `release_id IS NULL`: `(owner_id, claimed_game_id)` for "Owned: Yes", `(claimed_game_id)` for an exclusion finding a game's claims, `(claimed_platform_id)`
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:**
  - `CHECK (media_condition IS DISTINCT FROM 'not_included')`. A Collection Item is a physical game, so it always includes the medium
  - `CHECK (overall_condition IS DISTINCT FROM 'not_included')`
  - `completeness = 'loose'` requires `box_condition` and `manual_condition` to be null or `not_included`
  - `completeness = 'complete'` requires `box_condition` to not be `not_included`
  - `completeness = 'sealed'` requires `media_condition` and `manual_condition` to be null, because they can't be assessed without opening it
  - `CHECK ((record_status = 'invalid_preserved') = (invalidated_at IS NOT NULL))`
  - The insert and update policies check `release_id` with `can_use_release()`, because foreign keys ignore RLS and could otherwise attach an item to another user's submission. M12a: a copy without a release is checked with `can_claim(game, platform)` instead: a published game and an existing platform. It never reads pairings or releases, so a claim reveals nothing about anyone's submissions
  - M12a, `collection_items_identity`: **identified** (`release_id` set, every claim column null) or **unidentified** (`release_id` null, game and platform set); nothing in between. `claimed_region_code IS DISTINCT FROM 'unknown'`. The edition name's tidiness, as above
- **Grants (M12a):** clients may insert the claim columns. No client may update `release_id` or any claim column: identity changes only through `set_my_copy_identity()` (and `relink_my_copy()`, now a wrapper of it), merges and maintenance
- **Triggers** (all run with the caller's rights):
  - On insert: the id check, then the owner's limit of 100,000 copies, under a per-owner advisory lock so concurrent additions can't pass it together
  - On update: a preserved copy can't be edited, except by giving it a new identity, which clears the flag. Moving a copy keeps every recorded piece; those its new release doesn't list show as no longer listed (M7b-2a). Two triggers lock the target release `FOR SHARE` and refuse one its owner can't use. M12a: both watch every identity column, not only `release_id`, and for a claim lock its game `FOR SHARE` and refuse one that isn't published. `FOR SHARE` (not `FOR KEY SHARE`) conflicts with any status update of the game, so a claim can't be made or moved onto a game while it's being excluded
  - M12a: after any identity change, a row in the owner's private history (below)

**Unidentified copies (M12a).** A copy may name only a game and platform, with region and edition each optional, so all four combinations are possible: both known, region only, edition only, neither. It creates no release, pairing or edition, and nothing about it is public. It isn't a verified release: reads return it with `identity = 'claim'` and a `claim` object, whose `catalog_pairing` says whether the catalog lists that platform for the game. The owner identifies it later (claim to release), corrects it (claim to claim) or leaves an identified copy unidentified (release to claim) through `set_my_copy_identity(item, identity)`. The platform never changes. Pieces can't be recorded on an unidentified copy, since there's no release to list them; completeness, conditions and private details can.

`private.collection_item_identity_events` holds each change: `item_id`, `owner_id` (composite key → `collection_items`, on delete cascade, so it goes with the copy and the account), `changed_at` (the change's own time), `source` (`owner`, `catalog` for a merge, `maintenance`), and the identity `previous` and `current`. Who on the staff acted is never recorded there. The owner reads it with `get_my_copy_history(item)`.

**Exclusions and claims (M12a).** When an exclusion excludes a game (its last published release), it preserves the active claims on that game with the release's copies: `invalid_preserved`, nothing else changed, each recorded in `private.catalog_exclusion_copies` with `claimed_game_id`. A claim on an excluded *pairing* whose game stays published stays active: a claim never depended on the pairing. Restoring brings back only copies still as the exclusion preserved them (same claim, still preserved at the exclusion's time); one the owner has since moved is left alone. M12b-0: an exclusion's details count a copy as moved when it has another identity or is active again where it is (a claim the owner changed on the same game), as well as still preserved and removed. M12b (`20261206100000_m12b_exclusion_restored_copies.sql`): `catalog_exclusion_copies.restored_at` records which copies the restoration brought back, set by `restore_exclusion` for exactly those. The details' `copies` are four disjoint counts of `copies_preserved`: `still_preserved`, `moved` (the owner changed it; never a restored copy), `restored` (it stays restored if its owner changes it afterwards) and `removed` (deleted since). For exclusions restored before this migration, a copy still active on the excluded release is marked restored; a restored claim can't be told from one its owner edited in place, so it stays counted as moved. `copies_restored`, notifications and audit rows are unchanged. An identified copy on an excluded release is never turned into a claim; its owner may do that. `get_my_preserved_claim(item)` shows a preserved claim to its owner. A merge's plan is blocked (`claimed_copy`) if it would retire a game someone claims; only unpublished games are retired, so this is a safeguard.

What each `completeness` value means, with details in [relationships.md](relationships.md#collection-item-completeness-and-components):

| Value | Meaning | Counts as one owned game |
| --- | --- | --- |
| `loose` | The cartridge or disc only | Yes |
| `incomplete` | The game with some of its packaging, materials or media pieces, such as one disc of two | Yes |
| `complete` | Complete in Box (CIB) | Yes |
| `sealed` | Factory sealed, on the declared edition and condition | Yes |
| null | Not recorded. The owner can add it later | Yes |

**A counted copy** is a row with `record_status = 'active'` whose release is `published`. Under A1, only counted copies make up official owned-game statistics, and components never add to a count. Everything else is shown separately and only to its owner:

| Category | Rule | Counts as owned? | Shown to |
| --- | --- | --- | --- |
| **Owned** | `active`, release `published` | Yes | The owner |
| **Pending** | `active`, release `unverified`, `under_review` or (briefly, during M7's merge) `merged` | No | The owner |
| **Not approved** | `active`, release `rejected` | No | The owner |
| **Invalid preserved** | `invalid_preserved`, or a release the owner can no longer read | No | The owner |
| **Unidentified** (M12a) | `active`, no release | No | The owner |

`get_my_collection_summary()` returns the categories separately and only ever describes the caller. M12a adds `unidentified`; `owned` is unchanged, still confirmed releases only, so the approved-release accounting doesn't change. Platform counts take a copy's platform from its release or, for a claim, its claimed platform, preserved or not (M12b-0). A preserved copy of a release the owner can no longer read has no platform there, as in the list. A shared counting function for other viewers comes with public collections.

**Owned games for search results (M12b).** `get_my_owned_games(games uuid[])` returns the signed-in owner's counted copies per game, `{game_id: copies}`, for up to 50 games (one results page), in one call: the same rule as `get_my_game_ownership` (any copy that isn't invalid). More than 50 is refused (`too many games`), never cut short. Signed out or with an ended session it returns `{}`. A definer that reads only the caller's own copies and the releases they name, bounded by the page: the games' releases (`releases (game_id, …)`), the owner's copies of each (`(owner_id, release_id)`), and their claims on those games (`(owner_id, claimed_game_id)`). EXECUTE for authenticated only.

**Personal ownership (M12a).** `get_my_game_ownership(game)` answers "Owned: Yes" for the signed-in owner only: true when any copy of the game is active, whatever its catalog standing (owned, pending, not approved or unidentified). Preserved copies are listed with their status but don't count. It groups copies by status, platform, region and edition. Each group's `catalog_pairing` says whether the catalog publishes its game and platform, for copies of a release as for claims (M12b-0). This is the owner's own view, never a catalog statistic.

Disposal history (sold, traded) is deferred. For now, deleting a row means the copy is gone.

### `collection_item_private`

The owner-only part of a collection item. Only the owner can read it, whatever the item's visibility: no other user, no staff role and not `service_role` has any privilege on it. A row exists only when the owner has entered at least one of these values.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `item_id` | `uuid` | No | |
| `owner_id` | `uuid` | No | |
| `acquired_on` | `date` | Yes | Bought, given or traded. Not before 1970, and not in the future (a day's leeway for time zones) |
| `purchase_price` | `numeric(14,4)` | Yes | Handles currencies with 0 to 4 decimal places |
| `currency` | `text` | Yes | ISO 4217, uppercase |
| `notes` | `text` | Yes | Up to 5,000 characters |
| `storage_location` | `text` | Yes | Up to 120 characters, trimmed. Owner-only, because where valuable items are kept is sensitive (M6 decision D5) |

`personal_rating` was deferred under M6 decision D7, because reviews (L3) would overlap.

- **Primary key:** `item_id`
- **Foreign keys:** `(item_id, owner_id)` → `collection_items(id, owner_id)` on delete cascade
- **Indexes:** `(owner_id, acquired_on DESC)` for sorting by acquisition
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:**
  - `CHECK ((purchase_price IS NULL) = (currency IS NULL))`
  - `CHECK (purchase_price >= 0)`
  - `CHECK (currency ~ '^[A-Z]{3}$')`
  - `CHECK (num_nonnulls(acquired_on, purchase_price, notes, storage_location) > 0)`
- **Triggers:** refuses changes on a preserved copy, and a future acquisition date

### `collection_item_components`

Which of its release's listed pieces this copy has, such as an insert, a map or "Disc 2", and their condition. **This table can't hold a standalone component:** `item_id` is required, a foreign key requires a real item, and deleting the item deletes its components. Only the owner can read or write it. Rows never count towards statistics.

A piece is identified by its release component's `kind` and `label`, not by an id with a foreign key, because editors replace a release's component rows when they edit them (`set_release_components`). A trigger checks that the release lists the piece when it's recorded. If an editor later renames a piece, the copy keeps its record, shown as no longer listed.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `item_id` | `uuid` | No | |
| `owner_id` | `uuid` | No | |
| `kind` | `component_kind` | No | |
| `label` | `text` | No | As the release lists it |
| `condition` | `condition_grade` | Yes | Null: present, not assessed. `not_included`: this copy is missing it |

- **Primary key:** `(item_id, kind, label)`
- **Foreign keys:** `(item_id, owner_id)` → `collection_items(id, owner_id)` on delete cascade
- **Indexes:** `(owner_id, item_id)`
- **Timestamps:** `created_at`, `updated_at`
- **Triggers:** the release must list the piece, and a preserved copy's pieces can't change

### `shelves`

**Planned, not built.** Planned for the Collection Shelves milestone, after M10.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `owner_id` | `uuid` | No | |
| `name` | `text` | No | 1 to 80 characters |
| `description` | `text` | Yes | Up to 1,000 characters |
| `visibility` | `visibility_level` | No | Default `private` (D2) |
| `sort_rank` | `text COLLATE "C"` | No | Fractional index |

- **Primary key:** `id`
- **Foreign keys:** `owner_id` → `profiles(id)` on delete cascade
- **Unique:** `(id, owner_id)`; `(owner_id, lower(name))`
- **Indexes:** `(owner_id, sort_rank)`
- **Timestamps:** `created_at`, `updated_at`

### `shelf_items`

**Planned, not built.** Planned for the Collection Shelves milestone, after M10.

A reference to a collection item, never a copy of its data. One item can sit on several shelves. `owner_id` is included only so composite foreign keys can guarantee the shelf and the item share one owner.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `shelf_id` | `uuid` | No | |
| `collection_item_id` | `uuid` | No | |
| `owner_id` | `uuid` | No | |
| `sort_rank` | `text COLLATE "C"` | No | Fractional index |

- **Primary key:** `(shelf_id, collection_item_id)`
- **Foreign keys:** `(shelf_id, owner_id)` → `shelves(id, owner_id)` on delete cascade; `(collection_item_id, owner_id)` → `collection_items(id, owner_id)` on delete cascade
- **Indexes:** `(shelf_id, sort_rank)`; `(collection_item_id, owner_id)`; `(owner_id, shelf_id)`
- **Timestamps:** `created_at`, `updated_at`

### `wishlist_items` (M12 W1)

**Built in M12 W1** (`20261207100000_m12w1_wishlist.sql`; rollback in `supabase/rollbacks/`). Planned as `wantlist_items`; renamed with the M12 Wishlist decisions. A collector's private list of physical games they want. An entry points at the catalog and copies nothing from it.

Four levels of want, from loose to exact:

| Level | Stored | Example |
| --- | --- | --- |
| A | `game_id` | Chrono Trigger, any physical version |
| B | `game_id`, `platform_id` | Chrono Trigger on Super Nintendo |
| B+ | `game_id`, `platform_id`, `region_code` | Resident Evil 2 on PlayStation, PAL |
| C | `release_id` | One exact catalog release; its region, edition and every other detail come from the release |

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | Chosen by the client: a UUIDv7 made within the last 24 hours (5 minutes ahead allowed), which makes adding idempotent |
| `owner_id` | `uuid` | No | |
| `release_id` | `uuid` | Yes | Level C. Nothing else is set with it |
| `game_id` | `uuid` | Yes | Levels A, B and B+ |
| `platform_id` | `uuid` | Yes | Levels B and B+. A platform the catalog lists for the game (a published pairing) when added |
| `region_code` | `text` | Yes | Level B+. Any code in `region_codes` except `unknown`, not only those the game has a release in. Needs a platform |
| `completeness` | `completeness` | Yes | The lowest the collector would accept; null for any. Order, lowest first: loose, incomplete, complete, sealed. A copy whose completeness isn't recorded meets no minimum |
| `priority` | `smallint` | No | 1 high, 2 normal (default), 3 low |
| `note` | `text` | Yes | Private, 1 to 500 characters, stored tidied (NFC, `\n` line breaks, no other control characters, trimmed) |

- **Primary key:** `id`
- **Foreign keys:** `owner_id` → `profiles(id)` on delete cascade; `release_id` → `releases(id)`, `game_id` → `games(id)`, `platform_id` → `platforms(id)`, `region_code` → `region_codes(code)`, all on delete restrict
- **Unique:** one entry per exact target per collector: partial unique `(owner_id, release_id)` where `release_id` is not null; `NULLS NOT DISTINCT (owner_id, game_id, platform_id, region_code)` where `release_id` is null. Different targets for the same game coexist ("any version" beside specific entries)
- **Indexes:** `(owner_id, created_at DESC, id DESC)`; partial `release_id`, `game_id`, `platform_id`
- **Timestamps:** `created_at` (never changes), `updated_at`
- **Constraints:** a release entry sets nothing else, a game entry needs its game; a region needs a platform; the region isn't `unknown`; priority 1 to 3; the note's tidy form
- **Triggers:** the UUIDv7 check and the limit of 10,000 entries per collector (under a per-owner lock); id, owner and `created_at` never change; `updated_at`
- **No `visibility` yet:** entries are private until public profiles exist, and the note stays owner-only then too
- **Not audited:** a personal preference, not a catalog decision

**Writes:** only through `add_wishlist_item`, `update_wishlist_item` and `remove_wishlist_item` (see [security-rls.md](security-rls.md#wishlist-m12-w1)). An add needs a published game (and pairing, for a platform) or a published release, locked `FOR SHARE` in the catalog's order, so it and an exclusion or merge of its target are serialized. Adding a target already on the wishlist returns the existing entry. Owning a copy never removes an entry.

**Catalog changes are resolved when read, never written onto an entry**, so `merge_release`, `exclude_release` and `restore_exclusion` are unchanged:

| Change | Release entry | Game entry |
| --- | --- | --- |
| Release or game merged | Shown as the release it was merged into, marked `merged` | Shown as the game it was merged into, marked `merged` |
| Release, or the game, excluded | `unavailable`, shown as the owner saw it; the game's link only while it's published | `unavailable`, shown as the owner saw it, no link |
| Pairing excluded (the game stays) | | `platform_unavailable` |
| Restored | Available again | Available again |
| Two entries now show one target | Both kept, each marked `duplicate` | Both kept, each marked `duplicate` |
| Account deleted | Entries deleted | Entries deleted |

Nothing a wishlist references can be deleted (restrict), and published records are never deleted or unpublished (M5), so no catalog change strands an entry.

**Reads:** `get_my_wishlist` (search, platform, region and priority filters; priority, added or title sort; keyset pages), `get_my_wishlist_for_game` and `get_my_wishlist_item`. Each entry reports how many of the owner's copies match it and aren't preserved (a release entry: copies of the release; a game entry: copies of any of the game's releases and unidentified copies of it, on the platform and in the region it names), and how many of those meet its completeness.

There's deliberately no maximum price. On a publicly visible row it would show sellers what a buyer will pay. If needed later, it belongs in a private table like `collection_item_private`.

---

### `private_games` (M19 Phase 1)

**Built in M19 Phase 1** (`20261228100000_m19_private_games.sql`; rollback in `supabase/rollbacks/`). Design: [private-games-discovery-m19.md](private-games-discovery-m19.md). A collector's own record of a physical game the catalog doesn't have. It is never a catalog record: it creates no game, pairing, release, submission or review task, and no catalog read, search, Explore, game page or profile reads it.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | UUIDv7, made by the database |
| `owner_id` | `uuid` | No | |
| `title` | `text` | No | 1 to 200 characters, stored tidied (NFC, single ASCII spaces, trimmed, no control characters) |
| `platform_id` | `uuid` | No | Any physical platform |
| `created_at`, `updated_at` | `timestamptz` | No | |

- **Foreign keys:** `owner_id` → `profiles(id)` on delete cascade; `platform_id` → `platforms(id)` on delete restrict
- **Unique:** `(id, owner_id, platform_id)` (the copies' composite key); one per owner, platform and title compared case-insensitively: `(owner_id, platform_id, lower(title))`
- **Copies:** `collection_items.private_game_id` makes a third kind of copy, beside a release's and an unidentified claim's: no release, no claimed game, the private game, and `claimed_platform_id` its platform. Region and edition reuse the claim columns. The composite foreign key `(private_game_id, owner_id, claimed_platform_id)` → `private_games(id, owner_id, platform_id)` keeps a copy the same owner's and on the game's platform (on update cascade: a platform change moves every copy; on delete cascade). A check keeps these copies' `visibility` private. `collection_items_identity` allows exactly the three kinds
- **Life:** a private game exists only while it has copies: removing its last copy removes it (`remove_empty_private_game`, after delete, locking the game first). A private copy can't be moved to a release or a catalog game in this phase (`check_moved_copy_release` refuses with `private game copy`); matching to a public identity is Phase 3
- **History:** `copy_identity` records a private copy as `{private_game_id, platform_id, region_code, edition_kind, edition_name}`; a platform change of the game is the owner's change in each copy's history
- **Reads:** `get_my_collection`, `get_my_collection_item` and `get_my_collection_summary` give these copies status and identity `private`, no game or release, `private_game` `{id, title, copies}` and their platform, region and edition in `claim` (`catalog_pairing` false). The summary counts them as `private`; `owned` stays confirmed releases

### `private.catalog_merges`, `private.catalog_merge_copies` and `private.catalog_merge_references`

Built in M7b-2c. Written only by `merge_release`; no client role has any privilege, and triggers refuse any change, except a copy's row going with the copy. See [security-rls.md](security-rls.md#merging-releases-m7b-2c).

`private.catalog_merges`, one row per merge, permanent:

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `source_release_id` | `uuid` | No | → `releases(id)`, on delete restrict. Unique: a release is merged once |
| `target_release_id` | `uuid` | No | → `releases(id)`, on delete restrict. Never the source |
| `source_game_id`, `target_game_id` | `uuid` | No | Plain values, as they were |
| `kind` | `text` | No | `published`, `submission` or `unpublished` |
| `merged_by` | `uuid` | No | Plain value, as in the audit log |
| `merged_at` | `timestamptz` | No | |
| `staff_reason` | `text` | No | 1 to 500 characters. Staff only |
| `owner_note` | `text` | Yes | Up to 1,000 characters. The submission's reviewer note |
| `previous_status`, `previous_revision` | | No | The source before |
| `request_id`, `previous_request` | | Yes | The submission merged, for a `submission` merge, and its fields before |
| `differences` | `jsonb` | No | Every acknowledged difference, with both values |
| `repointed_releases`, `repointed_requests` | `uuid[]` | No | What pointed at the source and now points at the target |
| `retired_game` | `jsonb` | Yes | A game the submission created: id, previous status, status |
| `copies_moved`, `owners_affected`, `references_moved` | `integer` | No | |

`private.catalog_merge_copies`: `merge_id` and `item_id` (→ `collection_items`, on delete cascade), with `owner_id`: exactly the copies a merge moved.

`private.catalog_merge_references`: `merge_id`, `reference_id`, `provider_code`, `entity_type`, `external_id`, `from_release_id`, `to_release_id` and `target_had_provider`: every external reference a merge reassigned, as it was.

### `private.catalog_exclusions` and `private.catalog_exclusion_copies`

Built in M7b-2b. Written only by `exclude_release` and `restore_exclusion`; no client role has any privilege. See [security-rls.md](security-rls.md#excluding-and-restoring-releases-m7b-2b).

`private.catalog_exclusions`, one row per exclusion, kept after restoration:

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `release_id` | `uuid` | No | → `releases(id)`, on delete restrict |
| `excluded_by` | `uuid` | No | Plain value, no foreign key, as in the audit log |
| `excluded_at` | `timestamptz` | No | Also each preserved copy's `invalidated_at` |
| `reason_code` | `private.exclusion_reason` | No | Shown to owners |
| `staff_reason` | `text` | No | 1 to 500 characters. Staff only |
| `owner_note` | `text` | Yes | 1 to 1,000 characters, trimmed. Shown to owners and the submitter |
| `previous_status` | `catalog_status` | No | `unverified`, `under_review`, `published` or `rejected` |
| `request_id` | `uuid` | Yes | The submission it closed. → `catalog_change_requests(id)`, on delete set null |
| `previous_request` | `jsonb` | Yes | That request's `status`, `reviewed_by`, `reviewed_at` and `reviewer_note` before |
| `cascade` | `jsonb` | No | The games and pairing excluded with it, each with its previous status |
| `copies_preserved`, `owners_affected` | `integer` | No | |
| `version` | `integer` | No | Raised by restoration |
| `restored_at`, `restored_by`, `restore_reason`, `copies_restored` | | Yes | All set together, or none |

- **Unique:** `release_id` where `restored_at IS NULL`: a release is excluded at most once at a time
- **Indexes:** `((restored_at IS NULL), id DESC)` for the administrators' list

`private.catalog_exclusion_copies`: `exclusion_id` (→ exclusions, cascade), `item_id` (→ `collection_items(id)`, cascade, so an owner's removal is never undone) and `owner_id` (plain). Primary key `(exclusion_id, item_id)`, index on `item_id`. M12a: `claimed_game_id` (→ `games`, restrict), set for a claim preserved because its game was excluded, null for a copy on the release itself.

## Social system

### `posts`

**Planned, not built.** Social features aren't scheduled.

Shared columns for all six post types. A `CHECK` enforces which reference columns each `kind` needs.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `author_id` | `uuid` | No | |
| `kind` | `post_kind` | No | |
| `title` | `text` | Yes | Used by `discussion`. Up to 200 characters |
| `body` | `text` | Yes | Up to 5,000 characters. A review's text lives here |
| `visibility` | `visibility_level` | No | **No default (Q5).** The composer may preselect `public`, and every insert states the value, so an unspecified post fails rather than becoming public |
| `game_id` | `uuid` | Yes | Related game. Published only |
| `release_id` | `uuid` | Yes | Related release. Published only |
| `collection_item_id` | `uuid` | Yes | `pickup`: the copy. Set null if the copy is deleted |
| `subject_completeness` | `completeness` | Yes | `pickup`: what the author chose to disclose when posting |
| `shelf_id` | `uuid` | Yes | `showcase`: the shelf. Set null if the shelf is deleted |
| `user_achievement_id` | `uuid` | Yes | `achievement` |
| `like_count` | `integer` | No | `system`. Default 0 |
| `comment_count` | `integer` | No | `system`. Default 0 |
| `moderation_status` | `moderation_status` | No | `staff_only`. Default `visible` |
| `deleted_at` | `timestamptz` | Yes | |

- **Primary key:** `id`
- **Foreign keys:**
  - `author_id` → `profiles(id)` on delete cascade
  - `game_id` → `games(id)` on delete restrict
  - `(release_id, game_id)` → `releases(id, game_id)` on delete restrict
  - `(collection_item_id, author_id)` → `collection_items(id, owner_id)` on delete set null (`collection_item_id`)
  - `(shelf_id, author_id)` → `shelves(id, owner_id)` on delete set null (`shelf_id`)
  - `user_achievement_id` → `user_achievements(id)` on delete set null
- **Unique:** `(id, author_id)`
- **Indexes:**
  - `(author_id, id DESC)` where `deleted_at IS NULL`, for profiles and the Following feed
  - `id DESC` where public, visible and not deleted, for the Latest feed
  - `(game_id, id DESC)` where `game_id` is not null and not deleted
  - `(release_id, id DESC)` where `release_id` is not null and not deleted
  - `(collection_item_id, author_id)` where not null
  - `(shelf_id, author_id)` where not null
  - `user_achievement_id` where not null
  - `(moderation_status, id DESC)` where not `visible`
- **Timestamps:** `created_at`, `updated_at`, `deleted_at`
- **Constraints:** `CHECK (release_id IS NULL OR game_id IS NOT NULL)`. Without it, a null `game_id` makes PostgreSQL skip the composite foreign key, so `release_id` could point at nothing

How each kind maps to the Phase 1 types:

| `kind` | Required | Optional | Details come from |
| --- | --- | --- | --- |
| `general` | `body` | `release_id`, `game_id` | `post_images` |
| `pickup` | `release_id`, `game_id`, `subject_completeness` | `collection_item_id`, `body` | `releases` |
| `showcase` | `body` | `shelf_id` | `shelves`, `shelf_items`, `post_images` |
| `review` | `game_id`, `body` | `release_id` | `reviews` |
| `discussion` | `title`, `body` | `release_id`, `game_id` | |
| `achievement` | `user_achievement_id` | `release_id`, `game_id`, `body` | `achievements` |

`shelf_id` and `collection_item_id` are never required, because deleting the shelf or item later sets them to null and the post must survive that. The `CHECK` for each kind also rejects references that don't belong to it, such as `shelf_id` on a `pickup`.

### `post_images`

**Planned, not built.** Social features aren't scheduled.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `post_id` | `uuid` | No | |
| `bucket` | `text` | No | `post-media-public` or `post-media-private`, chosen from post visibility |
| `storage_path` | `text` | No | |
| `alt_text` | `text` | Yes | Up to 500 characters. Matches `PostImage.alt` |
| `width`, `height` | `integer` | Yes | |
| `position` | `smallint` | No | |

- **Primary key:** `id`
- **Foreign keys:** `post_id` → `posts(id)` on delete cascade
- **Unique:** `(post_id, position)`; `(bucket, storage_path)`
- **Indexes:** covered by the unique constraint on `(post_id, position)`
- **Timestamps:** `created_at`

### `comments`

**Planned, not built.** Social features aren't scheduled.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `post_id` | `uuid` | No | |
| `author_id` | `uuid` | Yes | Null after the author's account is deleted |
| `parent_id` | `uuid` | Yes | One level of replies is enforced by a trigger |
| `body` | `text` | No | 1 to 2,000 characters |
| `like_count` | `integer` | No | `system`. Default 0 |
| `moderation_status` | `moderation_status` | No | `staff_only`. Default `visible` |
| `deleted_at` | `timestamptz` | Yes | Replies stay; the comment shows as deleted |

- **Primary key:** `id`
- **Foreign keys:** `post_id` → `posts(id)` on delete cascade; `author_id` → `profiles(id)` on delete set null; `(parent_id, post_id)` → `comments(id, post_id)` on delete cascade
- **Unique:** `(id, post_id)`
- **Indexes:** `(post_id, id)`; `(parent_id, post_id)` where not null; `(author_id, id DESC)`
- **Timestamps:** `created_at`, `updated_at`, `deleted_at`

### `likes`

**Planned, not built.** Social features aren't scheduled.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `user_id` | `uuid` | No | |
| `post_id` | `uuid` | Yes | Set this or `comment_id` |
| `comment_id` | `uuid` | Yes | |

- **Primary key:** `id`
- **Foreign keys:** `user_id` → `profiles(id)`, `post_id` → `posts(id)`, `comment_id` → `comments(id)`, all on delete cascade
- **Unique:** partial unique `(user_id, post_id)` where `post_id` is not null; partial unique `(user_id, comment_id)` where `comment_id` is not null. These also answer "has the viewer liked this?"
- **Indexes:** `(post_id, id DESC)` where not null; `(comment_id, id DESC)` where not null
- **Timestamps:** `created_at`
- **Constraints:** `CHECK (num_nonnulls(post_id, comment_id) = 1)`

### `bookmarks`

**Planned, not built.** Social features aren't scheduled.

Private to the user.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | No | |
| `post_id` | `uuid` | No | |

- **Primary key:** `(user_id, post_id)`
- **Foreign keys:** `user_id` → `profiles(id)`, `post_id` → `posts(id)`, both on delete cascade
- **Indexes:** `(user_id, created_at DESC)`; `post_id`
- **Timestamps:** `created_at`

### `reviews`

**Planned, not built.** Social features aren't scheduled.

A review is a post with extra structure. Its text is in `posts.body` and its likes and comments attach to the post, so nothing is stored twice.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `post_id` | `uuid` | No | |
| `author_id` | `uuid` | No | |
| `game_id` | `uuid` | No | |
| `release_id` | `uuid` | Yes | Null means a review of the game in general |
| `title` | `text` | No | 1 to 150 characters |
| `score` | `numeric(3,1)` | No | 0.5 to 10 in half-point steps |
| `deleted_at` | `timestamptz` | Yes | Follows the post by trigger |

- **Primary key:** `id`
- **Foreign keys:** `(post_id, author_id)` → `posts(id, author_id)` on delete cascade; `game_id` → `games(id)` on delete restrict; `(release_id, game_id)` → `releases(id, game_id)` on delete restrict
- **Unique:** `post_id`; partial `NULLS NOT DISTINCT (author_id, game_id, release_id)` where `deleted_at IS NULL`, giving one active review per user per game or release
- **Indexes:** `(game_id, created_at DESC)` where not deleted; `(release_id, created_at DESC)` where not null; `(author_id, created_at DESC)`
- **Timestamps:** `created_at`, `updated_at`, `deleted_at`
- **Constraints:** same half-point check as `personal_rating`, approved as D8. Any active user may review a published game or release, and ownership isn't required (D9)

### `achievements`

**Planned, not built.** Social features aren't scheduled.

Definitions, maintained by staff.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `code` | `text` | No | For example `century_shelf` |
| `title` | `text` | No | "Century Shelf" |
| `description` | `text` | No | "Cataloged 100 physical games" |
| `is_active` | `boolean` | No | Default `true` |

- **Primary key:** `code`
- **Timestamps:** `created_at`, `updated_at`

### `user_achievements`

**Planned, not built.** Social features aren't scheduled.

Awarded only by the server, so an achievement can't be forged.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `user_id` | `uuid` | No | |
| `achievement_code` | `text` | No | |
| `awarded_at` | `timestamptz` | No | |

- **Primary key:** `id`
- **Foreign keys:** `user_id` → `profiles(id)` on delete cascade; `achievement_code` → `achievements(code)` on delete restrict
- **Unique:** `(user_id, achievement_code)`
- **Indexes:** `(achievement_code, awarded_at DESC)`
- **Timestamps:** `awarded_at`

### `notifications`

Built in M4b. Rows are written only by triggers, in the same transaction as the follow, block or status change that causes them. No client role has any privilege: clients read and manage their own notifications only through functions (M4-D11). See [Notifications](security-rls.md#notifications). M4 stores only `follow`, `follow_request`, `follow_accepted` and `moderation`. Later phases add `post_id`, `comment_id` and `conversation_id` columns and their types, with the features that cause them.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | Default `private.uuid_v7()` |
| `recipient_id` | `uuid` | No | |
| `actor_id` | `uuid` | Yes | Required for follow types. Always null for `moderation`, which never names who acted |
| `type` | `notification_type` | No | |
| `event_at` | `timestamptz` | Yes | The follow's `requested_at` or `accepted_at`. Required for follow types, null for `moderation` |
| `data` | `jsonb` | No | `{}` for follow types. `{"status": ...}` only for `moderation`, never the staff member's reason (M4-D8). `catalog_submission` holds `status` and `submission_id`, and `exclusion_id` when excluded or `merge_id` when merged (M7b-2c); `catalog_exclusion` holds `status` (`excluded` or `restored`), `exclusion_id` and `copies` (M7b-2b); `catalog_merge` holds `status` (`merged`), `merge_id` and `copies` (M7b-2c). Default `{}` |
| `created_at` | `timestamptz` | No | Default `now()` |
| `read_at` | `timestamptz` | Yes | Set by `mark_notifications_read` |

- **Primary key:** `id`
- **Foreign keys:** `recipient_id` and `actor_id` → `profiles(id)`, both on delete cascade (M4-D4), so nothing about a deleted account remains in anyone's notifications
- **Unique:** `(recipient_id, actor_id, type, event_at)`, so the same follow change can never notify twice. `moderation` rows have a null actor, so they never conflict. `(recipient_id, data->>'exclusion_id', data->>'status')` where `data ? 'exclusion_id'`, so one exclusion or restoration notifies each person once (M7b-2b). `(recipient_id, data->>'merge_id', data->>'status')` where `data ? 'merge_id'`, so one merge notifies each person once (M7b-2c)
- **Checks:** the type, actor, event and data combinations above; the actor is never the recipient
- **Indexes:** `(recipient_id, id DESC)`; `(recipient_id, id DESC)` where `read_at IS NULL`; `(actor_id, recipient_id)` where `actor_id` is not null
- **Timestamps:** `created_at`, `read_at`. `event_at` is the time of the change that caused the notification
- **Retention:** undecided (M4-D10). Nothing removes rows except their owner, a block, or account deletion. That's an interim state, not a commitment

---

## Messaging

### `conversations`

**Planned, not built.** Messaging isn't scheduled.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `kind` | `conversation_kind` | No | |
| `direct_key` | `text` | Yes | For `direct`: the two user IDs, sorted and joined |
| `title` | `text` | Yes | For `group` |
| `created_by` | `uuid` | Yes | |
| `last_message_at` | `timestamptz` | Yes | `system` |

- **Primary key:** `id`
- **Foreign keys:** `created_by` → `profiles(id)` on delete set null
- **Unique:** `direct_key`, so two people have one direct conversation
- **Indexes:** `created_by`
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** `CHECK ((kind = 'direct') = (direct_key IS NOT NULL))`

### `conversation_members`

**Planned, not built.** Messaging isn't scheduled.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `conversation_id` | `uuid` | No | |
| `user_id` | `uuid` | No | |
| `role` | `member_role` | No | `system`. Default `member` |
| `last_read_at` | `timestamptz` | Yes | Client may update |
| `muted_until` | `timestamptz` | Yes | Client may update |
| `left_at` | `timestamptz` | Yes | `system`. Set through a function |

- **Primary key:** `(conversation_id, user_id)`
- **Foreign keys:** `conversation_id` → `conversations(id)`, `user_id` → `profiles(id)`, both on delete cascade
- **Indexes:** `(user_id, conversation_id)` where `left_at IS NULL`, for the inbox
- **Timestamps:** `created_at` (joined), `updated_at`

### `messages`

**Planned, not built.** Messaging isn't scheduled.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `conversation_id` | `uuid` | No | |
| `sender_id` | `uuid` | Yes | Null after the sender's account is deleted |
| `body` | `text` | No | 1 to 5,000 characters |
| `edited_at` | `timestamptz` | Yes | `system`. Set by a trigger when `body` changes |
| `deleted_at` | `timestamptz` | Yes | |

- **Primary key:** `id`
- **Foreign keys:** `conversation_id` → `conversations(id)` on delete cascade; `sender_id` → `profiles(id)` on delete set null
- **Indexes:** `(conversation_id, id DESC)`; `(sender_id, id DESC)`
- **Timestamps:** `created_at`, `edited_at`, `deleted_at`

---

## Moderation

### `reports`

**Planned, not built.** Reporting (L4) is required before public launch, but isn't scheduled yet.

Exactly one target column is set. The snapshot preserves what was reported, even if it's later edited or deleted, and is the only route by which staff see message content.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `reporter_id` | `uuid` | Yes | Null after the reporter's account is deleted |
| `target_profile_id` | `uuid` | Yes | |
| `target_post_id` | `uuid` | Yes | |
| `target_comment_id` | `uuid` | Yes | |
| `target_message_id` | `uuid` | Yes | |
| `target_shelf_id` | `uuid` | Yes | |
| `target_collection_item_id` | `uuid` | Yes | |
| `reason` | `report_reason` | No | |
| `details` | `text` | Yes | Up to 2,000 characters |
| `content_snapshot` | `jsonb` | No | `system`. Captured when the report is filed |
| `status` | `report_status` | No | `staff_only`. Default `open` |
| `assigned_to` | `uuid` | Yes | `staff_only` |
| `resolved_at` | `timestamptz` | Yes | `staff_only` |

- **Primary key:** `id`
- **Foreign keys:** `reporter_id`, `assigned_to` → `profiles(id)` on delete set null; each target → its table on delete set null
- **Unique:** partial `(reporter_id, target_x)` per target column, where not null, so one user can't flood reports on one target
- **Indexes:** `(status, id)`; `assigned_to` where not null; `reporter_id`; an index on each target column where not null
- **Timestamps:** `created_at`, `updated_at`, `resolved_at`
- **Constraints:** a `CHECK` allows at most one target, and requires exactly one at creation through the filing function. Targets may later become null when a target is hard-deleted

### `audit_events`

In the `private` schema (M4). Replaces the planned `moderation_actions` (M4-D1). Append-only for application and API roles: no API role has any privilege, rows are added only by `private.record_audit()`, and triggers refuse `UPDATE`, `DELETE` and `TRUNCATE`. A database owner or superuser can still bypass this. See [Audit log](security-rls.md#audit-log).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | Default `private.uuid_v7()` |
| `occurred_at` | `timestamptz` | No | Default `now()` |
| `actor_id` | `uuid` | Yes | Staff member. Null for an operator working in SQL |
| `action` | `private.audit_action` | No | `staff_role_granted`, `staff_role_revoked`, `account_suspended`, `account_reinstated`, `operator_action`. Later steps add values, such as `hide_post` and `merge_game` |
| `target_profile_id` | `uuid` | Yes | |
| `reason` | `text` | No | Trimmed, 1 to 500 characters |
| `metadata` | `jsonb` | No | Before and after values. An object of at most 2 KB. Default `{}` |
| `outcome` | `text` | No | M8. Generated from `action` and `actor_id`: `refused`, `operator` or `succeeded` |
| `seq` | `bigint` | Yes | M15. Set by the trigger `audit_events_assign_seq` from `private.audit_events_seq` on every new row (a supplied value is replaced); required of new rows (`NOT VALID` check), positive and unique. Null for rows recorded before M15. Insertion order, not commit order; has gaps. See [Audit event ordering](audit-ordering-m15.md) |

- **Order:** readers list events by `(occurred_at, coalesce(seq, 0), id)`, newest first descending (M15), with `audit_events_chronological_idx` on those three

- **Primary key:** `id`
- **Foreign keys:** none, deliberately. Deleting an account doesn't change the log, and rows hold no copies of profile data. L4 Reporting adds a report reference
- **Indexes:** `(target_profile_id, id DESC)` and `(actor_id, id DESC)`, each where not null; `(actor_id, action, occurred_at DESC)` for the two refusal actions, for the rate limit (M8); `metadata ->> 'id'` where present (M5b); and `(metadata ->> 'id', id DESC)`, `(metadata ->> 'release_id', id DESC)`, `(metadata ->> 'game_id', id DESC)` and `(metadata ->> 'target_id', id DESC)`, each where the key is present, for a catalog record's history (M10b)
- **Timestamps:** `occurred_at`. Rows are never updated
- **Retention:** undecided (M4-D10). Nothing removes rows, which is an interim state, not a commitment
- **Read through:** `get_audit_log` (administrators), `get_account_summary` (moderators, without reasons) and `get_staff_overview` (M10e), each through one allow-list; catalog editors through the record history (M10b). The raw `get_audit_events` was retired in the M10 integration review

### `account_invitations` (M11a-1)

In the `private` schema, RLS on, no privilege for any API role. Written only by the invitation functions; see [Invitations and registration](security-rls.md#invitations-and-registration-m11a-1).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `email` | `text` | No | Trimmed, lowercased, a plausible address of 3 to 254 characters. Lists show it masked |
| `invited_user_id` | `uuid` | Yes | → `profiles(id)`, on delete set null. Linked by the database once Auth holds the invited account |
| `invited_by`, `revoke_requested_by` | `uuid` | Yes | → `profiles(id)`, on delete set null |
| `state` | `text` | No | `pending`, `sent`, `send_failed`, `revoke_pending`, `revoked`, `revoked_after_acceptance` |
| `reason`, `revoke_reason` | `text` | No / Yes | 1 to 500 characters |
| `created_at`, `first_sent_at`, `last_sent_at`, `last_resend_requested_at`, `revoke_requested_at`, `revoked_at` | `timestamptz` | | |
| `resend_count` | `integer` | No | 0 to 5 |
| `password_set_at` | `timestamptz` | Yes | The password step, set only after Auth logged the change |
| `withheld` | `boolean` | No | M11a-2: the address already had an account (or an invitation out) in Auth. Nothing is sent, it's never linked, and no page sees it |
| `last_failed_at` | `timestamptz` | Yes | M11a-2: the last failed email for a row that really sends, for "emails are failing" |
| `last_resend_requested_by` | `uuid` | Yes | M11a-2: → `profiles(id)`, on delete set null. Who asked for the latest resend, for its audit row |

- **Indexes:** one open invitation per address (unique where not revoked and not withheld), one invitation per account, and by inviter and state.
- **Retention:** undecided (D10). Nothing removes rows.

### Owner and MFA tables (M8)

All in the `private` schema, with RLS on and no privilege for any API role. Written only by the M8 functions. See [The Owner (M8)](security-rls.md#the-owner-m8) and [MFA for staff (M8)](security-rls.md#mfa-for-staff-m8).

| Table | Holds | Notes |
| --- | --- | --- |
| `platform_owner` | The Owner record: `user_id`, `assigned_at`, `version`, `successor_id`, `succession_fingerprint`, `succession_registered_at` | At most one row (key `id boolean`, always true). `user_id` → `profiles(id)` on delete restrict. A trigger refuses delete, truncate and any change of hands outside a transfer or recovery |
| `ownership_transfers` | Two-step transfers: from, to, status (`pending`, `accepted`, `declined`, `cancelled`, `expired`), expiry, decision and cause | One pending, by partial unique index. Profile references on delete set null |
| `owner_recoveries` | Break-glass recoveries: kind (`factor_reset`, `reassign`), status, Owner and target, case reference, disputed, fingerprint matched, hold, confirmation, decision and cause | One pending, by partial unique index |
| `mfa_factor_registrations` | One row per verified TOTP factor: `factor_id`, `user_id`, Auth's `factor_created_at`, `registered_at` | Written only by `register_my_verified_factors()`, at `now()`. A trigger refuses updates. `user_id` → `profiles(id)` on delete cascade |

- **Retention:** undecided, with the audit log (M4-D10). Recovery records hold case references, which must contain no personal information

---

## Metadata providers

Built in M5a, with the importer in M5b. See [ADR-015](architecture-decisions.md#adr-015-metadata-providers-are-replaceable-adapters), [ADR-045](architecture-decisions.md#adr-045-catalog-records-are-verified-before-they-are-published) and [ADR-046](architecture-decisions.md#adr-046-imports-run-as-a-restricted-role-through-audited-functions). **Every table here is in the `private` schema, with no access for any API role or for the importer.** Imports run from an operator tool, connected as the restricted `catalog_importer` role, which can only call the `catalog_import` functions ([Catalog import](security-rls.md#catalog-import)). An imported entry is only a candidate: nothing here publishes anything, and a provider's record is never taken as a verified physical release.

### `external_providers`

A data source. No source is used in production until its terms are reviewed and commercial use is cleared (D14). Clearing metadata never covers artwork (D15). `wikidata` and `no-intro` are seeded uncleared. An operator records clearance with `private.record_provider_clearance`, which is audited, and every run must cite the same terms hash.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `code` | `text` | No | For example `wikidata`, `no-intro` |
| `name` | `text` | No | |
| `terms_url` | `text` | Yes | |
| `terms_sha256` | `text` | Yes | Hash of the saved copy of the terms as reviewed |
| `terms_reviewed_at` | `timestamptz` | Yes | |
| `commercial_use_cleared` | `boolean` | No | Default `false` |
| `cleared_note` | `text` | Yes | Who cleared it, and on what basis |

- **Primary key:** `code`
- **Unique:** `name`
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** clearing commercial use requires the terms hash, review time and note

### `import_runs`

One import of one source snapshot. The snapshot stays outside the repository and the database. This records which file it was, so every candidate traces to it.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `provider_code` | `text` | No | |
| `platform_id` | `uuid` | Yes | When the snapshot covers one platform |
| `source_name` | `text` | No | The file or query |
| `source_sha256` | `text` | No | |
| `source_fetched_at` | `timestamptz` | No | |
| `terms_sha256` | `text` | Yes | The terms in force for this snapshot |
| `status` | `text` | No | `running`, `completed`, `failed` or `abandoned` |
| `checkpoint` | `jsonb` | No | Where to resume an interrupted run |
| `stats` | `jsonb` | No | Counts for the pilot report |
| `reason` | `text` | Yes | The operator's reason, used for every audit row of the run (M5b) |
| `lease_id`, `lease_expires_at` | `uuid`, `timestamptz` | Yes | The process working on a running run. Set together (M5b) |

- **Primary key:** `id`
- **Foreign keys:** `provider_code` → `external_providers(code)`, `platform_id` → `public.platforms(id)`, both on delete restrict
- **Unique:** `(provider_code, source_sha256)` where `status = 'running'`, so one snapshot has one run at a time (M5b)
- **Timestamps:** `started_at`, `finished_at`, set exactly when the run isn't `running`
- **Constraints:** only a running run holds a lease, and a running run names its platform

### `import_run_records`

The entries of each run's snapshot, in source order (M5b). An entry unchanged since an earlier snapshot is the same provider record, listed again, so a later run can retry entries still waiting for a match.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `import_run_id` | `uuid` | No | |
| `provider_record_id` | `uuid` | No | |
| `position` | `integer` | No | |

- **Primary key:** `(import_run_id, provider_record_id)`
- **Unique:** `(import_run_id, position)`
- **Foreign keys:** both on delete cascade
- **Timestamps:** none. The run's `started_at` dates its entries

### `provider_records`

One normalized source entry, as the source stated it. Re-importing an unchanged entry matches the unique key and adds nothing. A changed entry is a new row, for review.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `provider_code` | `text` | No | |
| `entity_type` | `text` | No | `game` or `release` |
| `external_id` | `text` | No | |
| `payload` | `jsonb` | No | Normalized, up to 32 KB |
| `payload_sha256` | `text` | No | |
| `import_run_id` | `uuid` | No | |
| `status` | `provider_record_status` | No | Default `fetched` |
| `match_tier` | `text` | Yes | `A`, `B` or `C` |
| `match_notes` | `jsonb` | No | The matcher's reasons |
| `matched_game_id`, `matched_release_id` | `uuid` | Yes | The matcher's proposal, never a decision |
| `review_reason` | `text` | Yes | Why the entry is held for an editor and never applied, such as a Nintendo Power flash release (M5b) |

- **Primary key:** `id`
- **Foreign keys:** `provider_code` and `import_run_id` on delete restrict; `matched_game_id` → `public.games(id)` and `matched_release_id` → `public.releases(id)` on delete set null
- **Unique:** `(provider_code, entity_type, external_id, payload_sha256)`
- **Timestamps:** `created_at`, `updated_at`
- **Constraints:** a trigger keeps what the source said unchanged, and refuses to match a record that is evidence for one release to another (M5b)

The database computes `payload_sha256`. `status` is `fetched` when staged, `ignored` for entries that are never applied (prototypes, pirate copies, hacks, bad dumps), `promoted` when it created a candidate, `matched` when it resolved to an existing record, `needs_review` when matching was ambiguous or found nothing, and `failed`. `match_tier` is `A` for one match, `B` for several and `C` for none.

Retention depends on each provider's terms, which may limit how long data can be stored.

### `game_title_keys`

Every comparable title of a game, for matching (M5b): its own title, kept by a trigger, and each title a matched source record lists, such as an English alias or a romanization. Compared with `private.import_title_key`, which normalizes case, accents, apostrophes, "&", punctuation, separators and a leading or trailing article, and turns roman numerals II to IX and "Part N" into numbers.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `game_id` | `uuid` | No | |
| `title_key` | `text` | No | |
| `origin` | `text` | No | `title` or `source` |
| `provider_record_id` | `uuid` | Yes | Set exactly for `source` keys |
| `id` | `uuid` | No | |
| `compact_key` | `text` | No | Generated: the key without word breaks, so "ClayFighter" compares with "Clay Fighter" |

- **Primary key:** `id`
- **Unique:** `NULLS NOT DISTINCT (game_id, title_key, origin, provider_record_id)`
- **Indexes:** `title_key`, `compact_key`
- **Foreign keys:** `game_id` → `public.games(id)` and `provider_record_id` → `provider_records(id)`, both on delete cascade
- **Timestamps:** none. The game and source record date it

### `catalog_reclassifications`

What an import did with an existing candidate when a later snapshot said it isn't a release to import, or held it (M5b). A `withdrawn` row records that the import set the candidate `rejected`. A `queued` row is an item in the editor review queue, open until an editor resolves it. Nothing is deleted.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` (v7) | No | |
| `release_id` | `uuid` | No | |
| `provider_record_id` | `uuid` | No | The source entry that reclassified it |
| `import_run_id` | `uuid` | No | |
| `action` | `text` | No | `withdrawn` or `queued` |
| `reason` | `text` | No | The source's reason, and what blocked a withdrawal |
| `resolved_at`, `resolved_by`, `resolution` | | Yes | Set together, by `resolve_catalog_review`, for queued items only |

- **Primary key:** `id`
- **Unique:** `(release_id, provider_record_id)`
- **Foreign keys:** `release_id`, `provider_record_id` and `import_run_id` on delete cascade; `resolved_by` → `public.profiles(id)` on delete set null
- **Timestamps:** `created_at`

### `external_references`

A source's identifier for one of our games or releases, such as a Wikidata item. Our IDs never depend on a source's.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `provider_code` | `text` | No | |
| `external_id` | `text` | No | |
| `game_id` | `uuid` | Yes | Exactly one of these two |
| `release_id` | `uuid` | Yes | |
| `entity_type` | `text` | No | Generated from which target is set |

- **Primary key:** `id`
- **Foreign keys:** `provider_code` on delete restrict; `game_id` and `release_id` on delete cascade
- **Unique:** `(provider_code, entity_type, external_id)`, so one external entry identifies at most one record. A record can have several, such as two ROM revisions of one release
- **Timestamps:** `created_at`

### `release_evidence`

Which source records support which field of a release. Batch publication in M5b requires every required field to be supported here.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `release_id` | `uuid` | No | |
| `field_name` | `text` | No | One of the release's identifying or descriptive fields, or `game`, `platform` or `markets` |
| `provider_record_id` | `uuid` | No | |

- **Primary key:** `(release_id, field_name, provider_record_id)`
- **Foreign keys:** `release_id` on delete cascade; `provider_record_id` on delete restrict
- **Timestamps:** `created_at`
- **Constraints:** a trigger accepts only release-level source records matched to that release (M5b). Game-level data, such as Wikidata, never counts as evidence for a physical release

### `catalog_field_locks`

Fields an editor has fixed. Imports never overwrite them. Editors set and clear locks with `set_catalog_field_lock`, which records an audit row.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | |
| `game_id` | `uuid` | Yes | Exactly one of these two |
| `release_id` | `uuid` | Yes | |
| `field_name` | `text` | No | |
| `locked_by` | `uuid` | Yes | |

- **Primary key:** `id`
- **Foreign keys:** `game_id` and `release_id` on delete cascade; `locked_by` → `public.profiles(id)` on delete set null
- **Unique:** `NULLS NOT DISTINCT (game_id, release_id, field_name)`
- **Timestamps:** `locked_at`

### `catalog_record_origins`

How each game and release came to exist, and who created it (M10c, D2). Written only by an insert trigger on `games` and `releases`, from the session; nothing changes or removes a row, except the cases below. No client role or the importer has any privilege on it ([security-rls.md](security-rls.md#who-created-a-record)).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | UUID v7 |
| `game_id` | `uuid` | Yes | Exactly one of these two |
| `release_id` | `uuid` | Yes | |
| `origin` | `text` | No | `staff`, `submission`, `import`, `system`, or `unknown` (the M10c backfill only) |
| `creator_id` | `uuid` | Yes | For `staff` and `submission`, while the creator's account exists |
| `creator_removed` | `boolean` | No | Set when the creator's account was deleted. Default `false` |

- **Primary key:** `id`
- **Foreign keys:** `game_id` → `games(id)` and `release_id` → `releases(id)`, each on delete cascade; `creator_id` → `profiles(id)` on delete set null, which also sets `creator_removed`
- **Unique:** `game_id`; `release_id`
- **Checks:** exactly one record; for `staff` and `submission`, either a creator or a removed one; for the others, neither
- **Index:** `creator_id`, where not null
- **Trigger:** `guard_catalog_record_origin` refuses every update but clearing a deleted creator, and every delete but its record's own
- **Timestamps:** `recorded_at`, the record's creation time for backfilled rows

### `catalog_verifications`

The verification each game and release holds, with the revision it attested (M10c, D-7). Written by a trigger on `games` and `releases` when a verification is set or ends; publication needs one that matches the record's revision. No client role or the importer has any privilege on it.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | No | UUID v7 |
| `game_id` | `uuid` | Yes | Exactly one of these two |
| `release_id` | `uuid` | Yes | |
| `revision` | `bigint` | No | The record's revision when it was verified |
| `verified_at` | `timestamptz` | No | The record's `verified_at` |

- **Primary key:** `id`
- **Foreign keys:** `game_id` → `games(id)` and `release_id` → `releases(id)`, each on delete cascade
- **Unique:** `game_id`; `release_id`

---

## Scale and performance

Rough sizing assumes 1 million users with an average of 300 items each. These are planning figures, not forecasts.

| Table | Rough rows | Approach |
| --- | --- | --- |
| `collection_items` | 300M | Always queried by `owner_id`. UUIDv7 keeps inserts local. Hash partitioning by `owner_id` is the path if needed |
| `likes`, `notifications` | Billions over time | Notifications need a retention period (M4-D10). Likes can be time-partitioned later |
| `messages` | Billions over time | `(conversation_id, id DESC)` keeps reads narrow. Partition by time when needed |
| `games`, `releases` | Millions | Read-heavy, so cache aggressively at the application layer |

Deliberate exceptions to normalization, each maintained by a trigger:

| Column | Why |
| --- | --- |
| `posts.like_count`, `posts.comment_count`, `comments.like_count` | Counting on every feed row doesn't scale |
| `conversations.last_message_at` | Inbox sort order |
| `posts.subject_completeness` | A deliberate snapshot, not a duplicate: the author's disclosure at posting time, which keeps the post readable if the item goes private |

Aggregates such as Trending Games are computed by scheduled jobs into rollup tables, added when that feature is built. They count public activity only, and very small counts may be suppressed so a rare release doesn't identify its owner.

**Search** is in PostgreSQL (M5c): stored normalized keys with prefix, word and trigram indexes, partial on published records, read through `search_catalog`. With a synthetic 50,000-game, 150,000-release catalog, every search shape measured under 100 ms at p95 locally; the platform list, a whole-catalog count, is cached by the app. Trigram matching is weaker for Japanese and other non-Latin scripts than for Latin titles, so a dedicated search engine is the likely next step. See [ADR-019](architecture-decisions.md#adr-019-search-starts-in-postgresql).

## Not in this design

| Deferred | Add when |
| --- | --- |
| `companies`, `game_companies` | Publisher and developer browsing is needed. `publisher_name` holds the text until then |
| `collection_item_images` | Users can upload photos of individual copies |
| Grading (WATA, VGA) | Graded copies need structured data. Can be added without restructuring |
| Disposal history | Users want records of sold and traded copies |
| `exchange_rates` | Collection valuation is built. Purchase prices keep their original currency |
| `feed_items` | Reading the Following feed on demand gets too slow |
| Hardware and accessories | Out of launch scope under D4. No catalog entities exist for them. A future design would add them separately rather than changing `releases` |

Digital products aren't in this table because they aren't deferred. They're permanently out of scope.

## Impact on the Phase 1 types

No frontend code changes in this phase. These are the changes to expect when the frontend connects.

| Phase 1 | Database | Change needed |
| --- | --- | --- |
| `ReleaseRegion`: `NA`, `EU`, `JP` | `regions.code` | Becomes a wider set of codes. Maps to `ntsc-uc`, `pal`, `ntsc-j` |
| `Release` has one `region` | `region_code` plus `release_markets` | Display composes the classification and the countries |
| A `Release` is always present on an item | `collection_items.release_id` may be unreadable to others, and since M12a may be null (an unidentified copy) | Queries must left-join, take game and platform from the claim when there's no release, and show an "Unverified release" placeholder or the owner's claim |
| `ItemCompleteness`: 3 values | `completeness`: 4 values | Add `incomplete` |
| `Release.year` | `release_date` + precision | Derive the year |
| `Release.edition` | `edition_name`, `edition_kind`, `variant_name` | Display composes them |
| `Release.coverUrl` | `catalog_images` | Query resolves the primary cover |
| `Collector.avatarUrl` | `profiles.avatar_path` | Query builds the URL |
| `SuggestedCollector.gamesCataloged` | Count of counted copies the viewer can read | Computed, and excludes private and invalid records |
| `Post.viewerHasLiked`, `viewerHasBookmarked` | `likes`, `bookmarks` | Per-viewer, so it can't go in a shared cache |

The seam for this already exists: components read through `src/features/*/queries.ts`, so these changes stay in the data layer.
