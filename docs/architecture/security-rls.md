# Security and Row Level Security

**Status:** Approved design, including the decisions on D1 to D9, Q1 to Q12, A1 to A3, P1 to P10, R1 to R8 and D13, and the strict physical-only scope. M0 to M8 and M10a to M10e are implemented, with the M10 integration review's corrections, and their rules are enforced by tests. Other SQL here illustrates the policies, and isn't a migration.

## The security model

A browser using the Supabase publishable key can call the Data API directly, without passing through Next.js. So **the database is the security boundary**, and application code can't be relied on to enforce access.

Access passes through four layers, each doing something the others can't:

| Layer | What it controls | Example |
| --- | --- | --- |
| **Grants** | Which tables and **columns** a role may touch | A user can't update `profiles.follower_count` |
| **RLS policies** | Which **rows** a role may touch | A user can only update their own profile |
| **Constraints** | Whether the data is valid and consistent | A shelf and its items must share one owner |
| **Server functions** | Multi-step or privileged actions | Publishing a catalog entry, starting a conversation |

### RLS alone isn't enough

Three properties of RLS shape this design:

1. **RLS can't hide columns.** If someone can read a row, they can read every column in it. That's why purchase prices are in a separate table and `profiles` holds only public-safe fields.
2. **RLS can't restrict which columns are updated.** A policy allowing users to update their own post also lets them set `like_count` to a million. Column-level grants close that gap.
3. **RLS doesn't validate.** Length limits and formats have to be `CHECK` constraints, because a direct API call skips application validation.

### Explicit grants

**The architecture doesn't depend on any Supabase default.** Defaults differ between environments and versions. Supabase [announced](https://github.com/orgs/supabase/discussions/45329) that new `public` tables would stop being exposed automatically. But on the local stack with CLI 3.0.0 and PostgreSQL 17.11, an untouched new table gave `anon` full access with RLS off, and through the real API `anon` could read, insert, delete and run new functions. The hosted behavior hasn't been observed.

So migration M0 sets the privileges explicitly, and tests check the result rather than the default:

| Scope | Change | Reason |
|---|---|---|
| `postgres` in `public` | Revoke all on tables, sequences and functions from `anon`, `authenticated`, `service_role` | New objects get no implicit access |
| `postgres` in `private` | The same | Stays closed if a platform default changes |
| `postgres` in all schemas | Revoke EXECUTE on functions from `PUBLIC` | See below |
| Schema `public` | Revoke CREATE from `PUBLIC` and the API roles | Only migrations create objects |
| Schema `private` | Revoke all from `PUBLIC` and the API roles | Not exposed, and helpers are granted one at a time |

**Default privileges apply per creating role.** Migrations run as `postgres`, a non-superuser that owns all application objects. `supabase_admin` keeps its own defaults, including in `public`, and `postgres` can't change them. So nothing else may own an application object, and a test fails if something does. Extensions go in the `extensions` schema, never `public`.

**The role-wide function revoke.** PostgreSQL grants EXECUTE to `PUBLIC` on every new function, and a schema-scoped default can't remove a built-in default, which we confirmed: `anon` could still execute the function. So this one revoke is role-wide. It applies only to functions `postgres` creates from now on. Existing functions, and those owned by platform roles such as `supabase_auth_admin`, `supabase_storage_admin` and `supabase_admin`, don't change. The consequence is that any `postgres`-owned function, in any schema, needs an explicit grant to be callable.

**Supabase-managed schemas aren't changed.** Comparing a snapshot of function, table and schema privileges and default privileges in `auth`, `storage`, `realtime`, `vault`, `graphql`, `graphql_public`, `supabase_functions`, `pgbouncer` and `_realtime` before and after M0 showed no differences. An API test also confirms auth, the REST API, storage and realtime still work.

**Every later table therefore needs, in the same migration:**

1. RLS enabled.
2. Explicit grants, including to `service_role`. **Its RLS bypass doesn't replace SQL privileges:** without a grant it's refused like any other role.
3. Policies.
4. An entry in the approved grant lists in `supabase/tests/database/03_schema_guards.test.sql`, or the tests fail.

A column default using `private.uuid_v7()` also needs EXECUTE for the inserting role. Tests confirmed that EXECUTE is enough, without USAGE on `private`.

### Known limitations

These are accepted for M0 and stay open until each is resolved:

| Limitation | What it means | Required action |
| --- | --- | --- |
| **Hosted permissions are unverified** | Tests have run only on the local stack | Run the database tests on a hosted project before production use |
| **Default privileges are per role** | `supabase_admin` keeps permissive defaults in `public`, which `postgres` can't change | Application objects must be created only by `postgres`, through migrations. The ownership guard detects others when tests run, not at creation |
| **Guards cover named schemas only** | They inspect `public` and `private` | Add any future application schema to the guards in the same migration that creates it |
| **Supabase-managed schemas stay untouched** | `postgres` keeps permissive defaults in `storage`, and no guard covers that schema | Never create application objects in `auth`, `storage`, `realtime` or other managed schemas, and don't alter their defaults |
| **Secret scanning isn't in CI** (resolved) | The pre-commit hook is per clone and can be skipped | Done: CI runs `secrets:check`, `secrets:test` and `secrets:bundle` on every pull request into `main` |
| **Extension functions are callable by `anon`** | `anon` has USAGE on `extensions`, and extension functions are executable by `PUBLIC`. They're platform-owned, and aren't API endpoints because `extensions` isn't an exposed schema | Accepted. Keep extensions out of `public`, and keep `extensions` out of the exposed schemas |
| **Enum types are usable by `PUBLIC`** | This reveals only labels that are public anyway | Accepted. Don't put sensitive values in enum labels |
| **The migration role is powerful** | `postgres` isn't a superuser, but it can bypass RLS and create roles, as Supabase provides it | Accepted. Keep its credentials out of the application |

## Roles

| Role | Who | Key | Bypasses RLS |
| --- | --- | --- | --- |
| `anon` | Signed-out visitors | Publishable | No |
| `authenticated` | Signed-in users | Publishable + user session | No |
| `service_role` | Server jobs only | Secret | **Yes** |
| Staff | Signed-in users with a `staff_roles` row, in a live session verified with a TOTP factor (M8) | Publishable + user session | No |
| `catalog_importer` | The operator's import tool only (M5b). A database login, never an API key | Its own password, set per environment | No. It has no table privileges at all |

- Staff are normal `authenticated` users, and read policies check `staff_roles`. **Grants apply per role, not per user, so a column grant can't let staff write what users can't.** All staff writes therefore go through functions that check `private.require_active_staff()` and record a `private.audit_events` row in the same transaction, which also guarantees every staff change is audited. See [Staff actions](#staff-actions). Wherever this document says "Staff" or "Catalog staff" under writes, it means through those functions.
- The secret key bypasses RLS, so server code using it can technically read anything, including private data. It's limited to the named jobs below and must not be used for general reads.
- The secret key is never in browser code, and `NEXT_PUBLIC_` variables never hold it. Supabase is replacing the legacy `anon` and `service_role` keys with publishable and secret keys ([Supabase docs](https://supabase.com/docs/guides/getting-started/api-keys)), so use the new ones from the start.
- Policies never trust `user_metadata` from the JWT, because users can edit it. Roles come from tables.

## Helper functions

These live in the `private` schema, which the Data API doesn't expose. They use `SECURITY DEFINER` so a policy can check membership without recursion, and `set search_path = ''` to prevent search-path attacks. A policy needs only EXECUTE on a helper. No role has USAGE on `private`, so a client calling one directly is refused. This was tested on the local stack.

| Function | Returns true when |
| --- | --- |
| `private.is_active_user()` | Caller has `account_status = 'active'`, a claimed handle and a verified email |
| `private.has_staff_role(role)` | Caller holds that role, or `admin`, **and since M8 is in a live session verified with a TOTP factor** (`mfa_session_ok()`). Doesn't check the account, so staff functions use `require_active_staff` |
| `private.require_active_staff(role)` | Raises `not permitted` unless the caller holds the role, through `has_staff_role`, and is active, verified and has a handle (M4) |
| `private.mfa_session_ok()`, `private.require_mfa()`, `private.require_recent_mfa()` | The live MFA checks (M8). See [MFA for staff](#mfa-for-staff-m8) |
| `private.is_designated_owner(user)`, `private.owner_authority_refusal()` | Owner identity and Owner eligibility, kept apart (M8). See [The Owner](#the-owner-m8) |
| `private.is_accepted_follower(owner)` | Caller has an **accepted** follow of `owner`, and caller's own account is active |
| `private.is_blocked_between(other)` | A block exists in either direction |
| `private.can_view_level(owner, level)` | Caller is the owner; or `owner` is active, no block exists, and `level` allows it. The core rule. Never reads staff status |
| `private.can_view_collection(owner)` | `can_view_level` with the owner's `collection_visibility` |
| `private.can_view_connections(owner)` | Caller is the owner; or is active, no block exists, and `owner` is public or caller is an accepted follower. Lists and counts only |
| `private.block_peers()` | Everyone in a block with the caller, for use once per query |
| `private.can_view_post(post_id)` | Caller can read that post under its policy |
| `private.is_published_release(release)`, `private.is_published_game(game)` | The record is `published` |
| `private.owns_copy_of(release)` | Caller owns a collection item on that release. Not built yet: M7 needs it to let owners of preserved copies read an excluded release |
| `private.can_read_release(release)` | The record is `published` or `merged`, or the caller submitted it or is a catalog editor, or it's `excluded` and the caller owns a preserved copy |
| `private.can_use_release(release)` | The record is `published`, or the caller submitted it and it's `unverified`, `under_review` or `rejected`. Never `excluded` |
| `private.is_conversation_member(conversation)` | Caller is a current member (`left_at IS NULL`) |
| `private.can_send_message(conversation)` | Caller is a member and no block exists with another member of a direct conversation |

```sql
-- Illustrative
create function private.is_conversation_member(conv uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversation_members m
    where m.conversation_id = conv
      and m.user_id = (select auth.uid())
      and m.left_at is null
  )
$$;
```

**Why messaging needs a helper.** The obvious policy on `conversation_members` queries `conversation_members` itself, which PostgreSQL rejects with `infinite recursion detected in policy`. We reproduced this in the design probe below. The helper reads the table with its owner's rights and avoids the loop.

## Public profiles and public collections

### What signed-out visitors can browse

Approved as D3: public profiles, public collections, public games and public posts are available without signing in. The `anon` role gets read access to those and nothing else. Follower lists and who-liked lists are readable only when signed in, because D3 didn't include them and scraping them reveals people's connections.

Public pages should query as `anon`, even for signed-in visitors, wherever per-viewer data isn't needed. A query that runs as `anon` can't return private data, so its result is safe to cache.

### Search engine indexing

Approved as Q3: `profiles.allow_search_indexing` defaults to `false`, and users explicitly opt in for their public profile and eligible public content. **This preference has no effect on access.** No policy reads it. Turning it on can't make private content visible, and turning it off doesn't hide public content.

| Page | Indexed when |
| --- | --- |
| Published games and releases | Always |
| Unverified, rejected or merged catalog records | Never |
| A user's profile, public shelves and public items | `allow_search_indexing` is on |
| A public post | Its author has `allow_search_indexing` on |
| Anything else | Never |

The application enforces this with a `noindex` robots tag, and by leaving these pages out of the sitemap. **This is a request to search engines, not access control.** Public content stays reachable by URL and through the Data API, and the settings screen should say so. Privacy comes from the visibility settings.

### Profiles

**The public card is six columns: `id`, `handle`, `display_name`, `avatar_path`, `bio` and `country_code`.** Column grants enforce this, because RLS can't hide columns. Everything else on `profiles` has no client `SELECT`, including for signed-in users and the owner, so it also can't be filtered or sorted on to infer its value:

| Column | How it's read |
| --- | --- |
| `allow_search_indexing` | Owner, through `public.get_my_account()`. An owner-controlled setting, never on a public card |
| `follow_approval_required` | Owner, through `public.get_my_account()`. See below |
| `collection_visibility` | Owner, through `public.get_my_account()`. M3 policies read it through a helper |
| `account_status`, `handle_changed_at`, `handle_correction_until` | Owner, through `public.get_my_account()` |

A profile row is readable by everyone, signed in or not, once it has a claimed handle and unless the account is suspended. Claiming a handle requires a verified email, so unverified accounts are never public. Block checks arrive with M3. This is deliberate: comment authors and follow requests need a name and avatar to render, even for private accounts.

**`follow_approval_required` isn't public.** Exposing it would let anyone filter for private accounts. `public.get_follow_state(target)` is the narrow alternative, for signed-in active users, one target at a time. It returns `self`, `can_follow`, `can_request`, `requested`, `following`, `blocked_by_you` or `unavailable`. Someone could still check accounts one by one, because a "Request" button inherently shows this, so it needs application rate limiting.

**Blocks hide cards from signed-in users, in both directions.** A signed-out visitor can still see a card, because public means public.

**Follower counts aren't on the card.** See [Follower lists and counts](#follower-lists-and-counts).

**Search engine pages need a controlled read.** Pages can't read `allow_search_indexing` as `anon`. When public profile pages are built, they need a narrow server-side check that returns only whether a page may be indexed, and must default to `noindex` if it fails.

The public card is confirmed by the product owner as handle (username), display name, avatar, optional bio and optional country, and stays visible even when a collection is private. Private collections and private collection information stay inaccessible to signed-out visitors and unauthorized users. Search indexing is a separate preference and doesn't determine access.

A "private account" means `follow_approval_required = true` and `collection_visibility` set to `followers` or `private`. The card stays visible and the content doesn't. Email and auth data stay in `auth.users`, which is never exposed.

### Collections: three checks

Access to a collection item requires passing all of these, and the most restrictive setting wins. **Under D2, collections, shelves, items and wantlist entries are all private by default**, so nothing appears publicly until the user explicitly chooses.

```mermaid
flowchart TD
  A["Viewer requests a collection item"] --> B{"Viewer is the owner?"}
  B -- Yes --> Allow["Show item, including private data"]
  B -- No --> C{"Block in either direction?"}
  C -- Yes --> Deny["Hidden"]
  C -- No --> D{"Owner's collection_visibility"}
  D -- private --> Deny
  D -- followers --> E{"Accepted follower?"}
  D -- public --> F{"Item visibility"}
  E -- No --> Deny
  E -- Yes --> F
  F -- private --> Deny
  F -- public --> Show["Show item. Never purchase data"]
  F -- followers --> G{"Accepted follower?"}
  G -- Yes --> Show
  G -- No --> Deny
```

| Owner's setting | Item's setting | Signed-out visitor | Other user | Accepted follower | Owner |
| --- | --- | --- | --- | --- | --- |
| `private` (default) | `private` (default) | No | No | No | Yes |
| `private` | `public` | No | No | No | Yes |
| `public` | `private` | No | No | No | Yes |
| `public` | `followers` | No | No | Yes | Yes |
| `public` | `public` | Yes | Yes | Yes | Yes |
| `followers` | `public` | No | No | Yes | Yes |

Consequences:

- **Purchase price, currency, purchase date, personal rating and notes are visible only to the owner, always.** They're in `collection_item_private`, which has no read path for anyone else, including followers and staff.
- **Shelves don't grant access to items.** Reading a `shelf_items` row requires being able to read both the shelf and the item. A private item on a public shelf is simply absent for other viewers, and displayed counts must count visible rows, not stored totals.
- **Preserved invalid records are private whatever their `visibility`.** The read policy requires `record_status = 'active'` for anyone but the owner, and a preserved record's components and shelf entries follow.
- **Search and aggregates** respect the same rules. Trending counts come from public activity only, and statistics count only [counted copies](database-schema.md#collection_items).

### Making things public under private defaults

Public display needs two or three settings to agree: the collection, the item and, for a shelf, the shelf. Marking one thing public can appear to do nothing, which is the main usability cost of D2. So:

- Each visibility control shows the **effective** result, such as "Hidden: your collection is private".
- A single explicit "publish" action changes the required settings together. It runs through a function and always confirms what will become visible, for example "Publish this shelf and its 40 items".
- Bulk publishing never happens without that confirmation, and changing a default only affects new records.
- Approved as Q5: `posts.visibility` has no database default, so an unspecified post fails rather than becoming public. The composer may preselect `public`, always shows the selection, and lets the user change it before publishing. RLS enforces the selected value.
- Posting a pickup from a private item shows that the release and completeness will be disclosed.
- Approved as Q4: wantlists default to private, and users can explicitly make them public. A wantlist entry's visibility is separate from `collection_visibility`, so a user can share what they're looking for while keeping their collection private.

### Followers-only needs approval to mean anything

If anyone can follow instantly, "followers only" is public with one extra click. So the setting is only as strong as `follow_approval_required`. Approved as D1: access requires `status = 'accepted'`, and a pending request grants nothing. A user who picks `followers` should be prompted to turn on approval.

### Blocks

Blocks are enforced in both directions for signed-in users.

| Effect | Behavior |
| --- | --- |
| Follows, requests and cooldowns | Removed in both directions, atomically, by a trigger, so an operator's insert is covered too |
| Unblocking | Restores nothing. A later request is a fresh one |
| Following while a block exists | Refused with `user unavailable`, the same answer as an unknown or suspended account. A trigger also refuses it at the row level |
| Profile cards | Hidden from both signed-in users |
| Followers-only and public content | Hidden from both signed-in users, through `can_view_level` |
| Follower lists and counts | Unavailable to both, and neither appears in lists the other views |
| A block list | Only the blocker can read it, through `get_my_blocks()`, which returns card fields so they can unblock |
| A suspended user | Can still block, unblock, unfollow, reject and remove followers. Actions that reduce access stay available |

**Previously published public content** isn't deleted or edited. It's hidden from each party while signed in, and stays visible to everyone else. Likes and comments aren't removed. Owners will be able to delete comments on their own posts when those tables arrive in L3, and later tables must apply this rule.

**Limits.** A blocked user can sign out and still see public content, including the card and avatar URL. Comparing signed-in and signed-out views also reveals that a block exists. Followers-only and private content stays hidden either way.

### Who can see what

Implemented by `private.can_view_level`, and tested through a real RLS policy for each viewer.

| Viewer | Card | `public` content | `followers` content | `private` content | Follower lists and counts |
| --- | --- | --- | --- | --- | --- |
| Owner, even if suspended | Own, via `get_my_account()` | Yes | Yes | Yes | Exact |
| Anonymous | Yes | Yes | No | No | No |
| Signed-in stranger | Yes | Yes | No | No | Public accounts only |
| Pending follower | Yes | Yes | **No** | No | Same as stranger |
| Rejected requester | Yes | Yes | **No** | No | Same as stranger |
| Accepted follower | Yes | Yes | Yes | **No** | Yes |
| Blocked, either direction | **No** | **No** when signed in | No | No | No |
| Suspended, deactivated, unverified or no handle | Same as anonymous | Yes | **No**, even if accepted | No | No |
| Moderator or admin | Same as their relationship | Same | **No bypass** | **No bypass** | Same |

If the owner is suspended or has no handle, only the owner can see their content. Staff access to private content can only come through audited M4 functions, and purchase data stays owner-only. Later policies on collections, shelves and wantlists must also apply their own item, shelf and entry checks.

**Authentication alone never grants access.** Being signed in adds nothing beyond a signed-out visitor, except the ability to have a relationship.

## Follow requests

**No client role has any access to `follows` or `blocked_users`.** RLS is on with no client policies, and every change goes through a `SECURITY DEFINER` function with an empty `search_path`, which takes the acting user only from `auth.uid()`. There's one row per ordered pair, ever.

```mermaid
stateDiagram-v2
  [*] --> accepted: request, public account
  [*] --> pending: request, private account
  pending --> accepted: owner accepts
  pending --> rejected: owner rejects, 30-day cooldown
  pending --> cancelled: requester cancels
  rejected --> cancelled: requester cancels, cooldown kept
  accepted --> cancelled: owner removes, 30-day cooldown
  cancelled --> pending: request, no active cooldown, private account
  cancelled --> accepted: request, no active cooldown, public account
  cancelled --> rejected: request during cooldown
  accepted --> [*]: unfollow, or a block
  pending --> [*]: a block
  rejected --> [*]: a block
  cancelled --> [*]: a block
```

A trigger refuses every other transition, for any writer including an operator.

| State | Meaning | Requester sees | Owner sees |
| --- | --- | --- | --- |
| `pending` | Awaiting a decision | "Requested" | In their queue |
| `accepted` | Grants access while the follower is active | "Following" | A follower |
| `rejected` | The owner refused, or a retry during a cooldown | **"Requested"**, indistinguishable from `pending` | Nothing |
| `cancelled` | Withdrawn by the requester, or removed by the owner | "Follow" or "Request" | Nothing |

**Rejection is silent.** `rejected` reads as "Requested" in `get_follow_state` and `get_sent_follow_requests`, and it stays that way, even after the cooldown ends, until the requester cancels. It never reaches the owner's queue, and can't be accepted later.

**A request during a cooldown:**

- Reads to the requester exactly like a real request.
- Creates nothing actionable. The row becomes `rejected`, and stays out of the owner's queue.
- Sends no notification, because the row never becomes `pending` (M4b).
- Never changes `rerequest_after`.
- Reuses the one row, so it can't build up history.
- Is idempotent when repeated.
- Can't be bypassed by cancelling. `cancelled` keeps the cooldown, so cancelling and retrying leads straight back to `rejected`.

A cooldown ends at exactly 30 days. After that, cancelling and requesting creates a real request.

**Other rules:**

| Situation | Result |
| --- | --- |
| Cancelling your own pending request | No cooldown, so you can request again |
| Unfollowing | Deletes the row, with no cooldown |
| Owner removes a follower | `cancelled` with a 30-day cooldown, including on a public account. A re-follow during it returns "Requested", which can reveal the removal, though the follower has already lost access |
| Owner disables approval | Pending requests stay pending. Rejections stay. Later requests from others follow immediately |
| Owner enables approval | Accepted follows stay |
| Followers-only visibility with approval off | Allowed. It doesn't enable approval, so anyone can follow and gain access. The future UI must clearly explain this |
| Adding access: `request_follow`, `accept_follow_request` | Require an active account |
| Reducing access: cancel, unfollow, reject, remove, block, unblock | Require only a verified account, so a suspended user can still protect themselves |

**Request limit.** At most 200 outstanding requests per user, as a database safeguard, not a substitute for rate limiting. It counts `pending` and `rejected` together, because both read as "Requested", so reaching it can't reveal a rejection. The requester can free places by cancelling. Instant follows of public accounts aren't limited.

**Retention.** `rejected` and `cancelled` rows are kept with no purge job, pending approval of retention under D10. They're removed when either account is deleted, or by a block.

### Concurrency

All follow and block changes for a pair of users take a transaction-scoped lock, in either direction. `request_follow` also takes a per-requester lock first, for the limit, and a shared lock on the target's profile, so it waits for an uncommitted change to that account. The primary key makes a duplicate row impossible.

| Race, tested with a transaction held open | Result |
| --- | --- |
| Six identical requests, or five identical accepts | All succeed, with one row |
| Mutual requests, or mutual blocks | No deadlock |
| Accept, then a cancel during it | The cancel waits and does nothing, so the follow stands |
| Cancel, then an accept during it | The accept is refused |
| Block, then a request or accept during it | Refused, with no row |
| Request or accept, then a block during it | The block waits, then removes it |
| Unblock, then a request during it | The request waits, then succeeds as a fresh relationship |
| Target's deletion, then a request during it | Refused, with no row |
| Request, then the target's deletion during it | The deletion waits, then removes the row |
| Requester's own deletion, then a request during it | Refused, with no row |
| Change to private, then a request during it | The request waits, and is pending |
| Change to public, then a request during it | The request waits, and follows immediately |
| Approval disabled during a repeated request | Stays pending |
| Four requests at 199 outstanding | Exactly one succeeds, and the total never exceeds 200 |

Since M4b, `request_follow` and `accept_follow_request` also lock both accounts before the follow row, because the notifications they create reference both. See [Notifications](#notifications).

### Follower lists and counts

`get_followers`, `get_following` and `get_profile_counts` are signed-in only, and share one rule. **Public counts represent visible relationships, not necessarily the complete total.**

| Viewer | Sees |
| --- | --- |
| Owner | Every accepted relationship: the exact total, including suspended and private accounts |
| Anyone else permitted | Accepted relationships with public, active accounts they have no block with, plus their own relationship |
| Not permitted: blocked, inactive, or a stranger to a private account | An empty list, and no count row. The same as an unknown account |

- **Only accepted relationships count.** Pending and rejected never do.
- **A private account's relationships aren't exposed through either side.** A public account's "following" list doesn't reveal that it follows a private account, and a private follower isn't on a public account's list. So watching two counts can't show who followed whom.
- **Pages** return at most 100 rows, with keyset paging on the timestamp and ID. A test walks every page and compares it with the count, for each kind of viewer.
- **Lists return** only card fields and the cursor.
- **Counts are live, with no cached counters.** When an account changes between public and private, counts are right immediately.

Measured with `supabase/benchmarks/m3_connections.sql`: 50,000 accounts, 20% private, and about 510,000 relationships, on local Docker. Query plans use the partial indexes, and a deep page reads about as many rows as a first page.

| Operation | Time |
| --- | --- |
| First page of 50, from 50,000 followers | 1 to 4 ms |
| A page 40,000 rows in | 1 to 2 ms |
| Counts, for 50,000 followers | 43 to 45 ms |
| Counts, for 5,000 followers | 35 ms |
| Counts, for a typical account | 1 ms |
| Follow state | 1 ms |
| 50 profile cards through RLS | 22 to 26 ms |
| Handle search over cards | 30 ms |

These don't justify a cache. A count scans the account's followers, so it will slow down with very large accounts, and a cache could sit behind the same function if measurements call for it.

An earlier prototype evaluated visibility per row in RLS, and a page took 6.5 seconds, so lists use functions. **Later RLS policies must avoid per-row functions on large tables:** RLS checks run before non-leakproof filters such as `LIKE`, so a per-row block check took 666 ms for one handle search. Computing the block list once per query brought it to 30 ms.

## Policy matrix

R = read, I = insert, U = update, D = delete. "Own" means the row's owner column equals `auth.uid()`. Every table has RLS enabled. "Columns" lists what a client may update; anything else has no grant.

### User system

| Table | `anon` | `authenticated` | Update columns |
| --- | --- | --- | --- |
| `profiles` | R: public card columns, on claimed active accounts | R: same as `anon`, unless a block exists in either direction. U: own, when active. Created only by the signup trigger | `display_name`, `bio`, `country_code`, `collection_visibility`, `follow_approval_required`, `allow_search_indexing` |
| `user_preferences` | None | R: own. U: own, when active. Created only by the signup trigger | All except `user_id` and timestamps |
| `user_favorite_games` | R | R: not blocked. I, U, D: own, published games only | `position` |
| `follows` | **No grant** | **No grant.** Functions only. See [Follow requests](#follow-requests) | None |
| `blocked_users` | **No grant** | **No grant.** Functions only | None |
| `staff_roles` | None | R: own. Changed only through the audited [staff functions](#staff-actions) | None. An operator assigns the first administrator |
| `private.handle_holds` | None | None | None, and no grant to any API role |

`handle` changes only through `public.claim_handle()`, and `avatar_path` only through the server workflow. `service_role` has no direct access to these tables either: it can only execute `public.set_avatar_path()`.

`service_role` has no access to `follows` or `blocked_users` either, and can't execute the follow and block functions, which need a real user.

### Gaming catalog

| Table | `anon` | `authenticated` | Writes |
| --- | --- | --- | --- |
| `region_codes`, `markets`, `platforms`, `platform_names`, `media_formats`, `platform_media_formats`, `hardware_requirements` | R | R | **No client write path.** `service_role` has `SELECT` only. Staff tooling arrives later, through functions. Implemented in M1 |
| `genres`, `franchises` | R | R | Catalog staff |
| `release_markets`, `release_components`, `release_hardware_requirements` | R: `can_read_release` | Same | **No grant.** Editor functions only (M5a). Submission functions from M7 |
| `game_aliases` | R: game published | Same. Catalog editors: all | **No grant.** `add_game_alias` and `remove_game_alias` only (M5c) |
| `game_relations` | R: both games published | Same. Catalog editors: all | **No grant.** `set_game_relation` only (M5a) |
| `games`, `releases` | R: `published`, `merged` | R: same, plus own submissions (M7), and from M6 an `excluded` release the caller owns a preserved copy of. Catalog editors: all. `submitted_by` and `verified_by` aren't readable | **No grant.** Editor functions only (M5a). See [Catalog editing](#catalog-editing) |
| `game_platforms` | R: `published` | R: same. Catalog editors: all. Submitters don't read unpublished pairings, even ones they made, because a pairing is shared ([M7a](#catalog-submissions-m7a)) | **No grant.** Editor functions only (M5a) |
| `game_genres`, `game_franchises` | R | R | Catalog staff |
| `catalog_images` | R: approved, `licensed` or `user_contributed` | Same, plus own uploads. Catalog editors: all | Submission and staff functions only |
| `catalog_change_requests` | **No grant** | **No grant.** Submitters use `my_catalog_submissions()` and `get_my_submission()` (M7a). Catalog editors use `get_submission_queue()` and `get_submission_review()` (M7b-1) | The [submission functions](#catalog-submissions-m7a) and the [review functions](#catalog-review-m7b-1) |
| `private.external_providers`, `external_references`, `provider_records`, `import_runs`, `import_run_records`, `release_evidence`, `catalog_field_locks` | None | None | The `catalog_import` functions, called by `catalog_importer` (M5b), and editor functions for field locks (M5a). The importer has no direct access |

### User-submitted releases

Approved as D5, with changes: submissions are marked unverified and can't become global catalog entries without a staff decision. The full workflow is in [relationships.md](relationships.md#submission-and-approval-workflow). The rules that enforce it:

| Rule | How |
| --- | --- |
| Unverified records are private to the submitter and catalog editors | Read policies on `games` and `releases` check `status` and `submitted_by`. Unpublished `game_platforms` rows are read by catalog editors only (M7a) |
| Users can't approve anything, including their own | `status` has no client grant. Only staff functions change it, after checking the `catalog_editor` role |
| Nothing auto-approves | Approval has one path, the staff function. No job, threshold or provider sync calls it |
| A user can attach only their own submissions | `can_use_release()` in the `collection_items` policies. **This check is required because foreign keys ignore RLS**, so anyone who knew a record's ID could otherwise attach to it |
| Unverified records can't reach public content | `posts`, `reviews`, `wishlist_items` and `user_favorite_games` policies allow published records only |
| A published row doesn't reveal its submitter | `submitted_by` is cleared on approval and a `CHECK` enforces that. Otherwise a catalog entry for a rare release would reveal who owns it, even with a private collection. The credit stays in the staff-only `catalog_change_requests` |
| Duplicate checks don't reveal other submissions | Global uniqueness applies to published records only |
| Submitted images stay private | Held in the private `catalog-submissions` bucket until approved |

Separately from these rules, the submission function is rate limited. Approved as Q7: a public item pointing at an unverified release shows other viewers a neutral "Unverified release" placeholder, and nothing from the record, its markets or its components.

### Physical-only scope

No table, column or enum value represents a digital product, and `releases.media_format_code` is required. **The database can't inspect whether a cartridge or disc contains game data**, or whether a user physically holds what they declare. So eligibility is enforced by the only path into the global catalog, staff review, and the database enforces what follows from that decision.

An editor excludes an out-of-scope release through a staff function. That function:

- Sets the release to `excluded`, which removes it from public view.
- Sets attached items to `invalid_preserved`, without deleting them.
- Notifies every affected owner, and records an audit row.

`can_use_release()` then blocks new additions. The preservation and correction workflow is in [relationships.md](relationships.md#invalid-record-preservation-and-correction).

**`record_status` has no client grant**, so an owner can't clear the flag directly. Relinking to a usable release clears it through a trigger, and every other edit is rejected until then.

### Collection system

**Implemented in M6b, owner-only** ([ADR-049](architecture-decisions.md#adr-049-collections-are-owner-only-copies-added-idempotently)). Nobody but the owner can read a copy, its details or its pieces: not followers, not staff, not `service_role`, and not anon. The layered visibility policy described in [Collections: three checks](#collections-three-checks) comes with public collections, together with shelves and wantlists.

| Table | `anon` | `authenticated` | Insert columns | Update columns |
| --- | --- | --- | --- | --- |
| `collection_items` | **No grant** | R, D: own. I: own, active account, `release_id` passes `can_use_release`. U: own, active account, `release_id` still passes `can_use_release` | `id`, `owner_id`, `release_id`, `completeness`, the four conditions | `completeness` and the four conditions |
| `collection_item_private` | **No grant** | R, D: own. I, U: own, active account | All but timestamps | All except keys and timestamps |
| `collection_item_components` | **No grant** | R, D: own. I, U: own, active account | `item_id`, `owner_id`, `kind`, `label`, `condition` | `condition` |
| `shelves`, `shelf_items` | Deferred (D3) | | | |
| `wishlist_items` | **No grant** | R: own, live session (the only grant). I, U, D: none; through the [wishlist functions](#wishlist-m12-w1) only | None | None |

#### Wishlist (M12 W1)

**Private, owner-only.** `wishlist_items` has one policy: the owner reads their own rows through a live session (`owner_id = auth.uid()` and `session_is_live()`). `authenticated` has `SELECT` only, for the personal data export; `anon` and `service_role` have nothing. No client can insert, update or delete a row: every write goes through a `SECURITY DEFINER` function with an empty `search_path`, which checks the caller itself.

| Function | Signed in, live session | Active account | Notes |
| --- | --- | --- | --- |
| `add_wishlist_item(id, target, details)` | Required | Required | Published targets only, locked `FOR SHARE`. A retry, or a target already wanted, returns the existing entry. Another collector's id is a plain `request conflict` |
| `update_wishlist_item(item, changes)` | Required | Required | Own entries only (`item unavailable` otherwise). A new target must be published; an unchanged one isn't rechecked |
| `remove_wishlist_item(item)` | Required | Not required | A suspended collector can still remove entries |
| `get_my_wishlist`, `get_my_wishlist_for_game`, `get_my_wishlist_item` | Required | Not required | Own entries only. Definers so an entry whose record left the catalog still shows its owner what they saw, as preserved copies do (M7b-2b) |

Signed out, or with an ended session, every function answers `not permitted` and the table reads no rows. Staff have no read path. There's no visibility column yet: when public profiles add one, the note must stay owner-only.

**In the app (M12 W2).** `/collection/wishlist` and `/collection/wishlist/[id]` require a signed-in account with a handle and read only through `get_my_wishlist` and `get_my_wishlist_item`, a page at a time. The game page reads `get_my_wishlist_for_game` once per request inside its own streamed boundary; visitors get a sign-in link and nothing of anyone's wishlist. The server actions (`src/features/wishlist/actions.ts`) call only the three write functions, never name an owner, and return fixed messages. An edit sends a target only when the collector chose a different one, so an entry whose record left the catalog keeps its original target. The platforms offered are the game's published pairings (anon read of `game_platforms`); the regions are every catalog region but `unknown`.

#### Private games (M19 Phase 1)

**Private, owner-only.** `private_games` has one policy: the owner reads their own rows through a live session. `authenticated` has `SELECT` only (statistics, the export, a copy's page); `anon` and `service_role` have nothing. Clients can read `collection_items.private_game_id` on their own copies but never insert or update it, so no client can make, move or reassign a private game's copy directly. Every write goes through a `SECURITY DEFINER` function with an empty `search_path` that checks the caller itself:

| Function | Signed in, live session | Active account | Notes |
| --- | --- | --- | --- |
| `add_private_game(item_id, title, platform, claim, details)` | Required | Required | The game and its first copy in one transaction. A retry returns the same copy; the same title on the same platform returns the existing game and adds nothing. Another collector's copy id is a plain `request conflict` |
| `add_private_game_copy(item_id, private_game, claim, details)` | Required | Required | Own private games only (`private game unavailable`), locked `FOR KEY SHARE` against the removal of its last copy |
| `update_private_game(private_game, title, platform, confirm_copies)` | Required | Required | Own only. A platform change cascades to every copy, recorded as the owner's change, and needs `confirm_copies` equal to the game's copies counted under its row lock (`confirm platform change` otherwise). A rename needs none |
| `set_my_private_copy_claim(item, claim)` | Required | Required | Region and edition of one own private copy, recorded in its history |
| `remove_private_game(private_game)` | Required | Not required | Removes the game and every copy. A suspended collector can still remove |

Editing a private copy's details goes through `update_collection_item` as for any copy: the update policy accepts a row that is a private game's copy (its composite foreign key keeps it the owner's). Removing one copy is `remove_collection_item`. Staff have no read path; no audit row is written (a personal record, as copies and the wishlist). No catalog read, search, Explore, game page, public profile or staff function reads private games or their copies.

`service_role` has no privilege on any collection table. Deleting an account through Auth still removes everything: the foreign keys cascade from `auth.users` through `profiles`, and cascades don't check the caller's privileges. This was tested through the Auth admin API.

**What clients can't do, and what stops them:**

| Attempt | Stopped by |
| --- | --- |
| Read, edit or delete someone else's copy | Owner-only policies. An edit or delete changes no row, and the functions answer `item unavailable`, the same as for a missing copy |
| Give a copy away, or move its details or pieces to another copy | No update grant on `owner_id`, `item_id` or `id`. Composite foreign keys on `(item_id, owner_id)` |
| Attach a copy to an unpublished, rejected, excluded or merged release, or to another user's submission | `can_use_release()` in the insert and update policies, because foreign keys ignore RLS |
| Move a copy to another release, publish it, or clear its preserved status | No update grant on `release_id`, `visibility` or `record_status` |
| Add or edit while suspended, unverified or without a handle | `is_active_user()` in the policies, and the functions check first so the answer is `account not active`. Reading and removing stay available |
| Duplicate a copy by retrying | The client's UUIDv7 is the primary key. A repeat returns the same copy |
| Choose arbitrary or back-dated ids | A trigger accepts only a UUIDv7 made within the last 24 hours |
| Exceed 100,000 copies, including with concurrent requests | A trigger counts under a per-owner advisory lock |
| Record a piece the release doesn't list | A trigger checks the release's components |
| Edit a preserved copy | A trigger refuses any change except a move to a usable release, which M7 makes |

**The functions** are all `SECURITY INVOKER`. They give nothing a direct request couldn't do; they write several rows atomically, return fixed shapes, and turn database errors into fixed messages.

| Function | Purpose |
| --- | --- |
| `add_collection_item(p_item_id, p_release, p_details)` | Adds a copy and, optionally, its details and pieces, in one transaction. Idempotent per `p_item_id` |
| `update_collection_item(p_item, p_changes)` | Sets the given fields; null clears. `components` replaces the recorded pieces the release lists now, and keeps records of pieces it no longer lists; `remove_components` removes those records by exact kind and label (each must be recorded for this copy, unlisted and named once, or the whole change is refused). A row of details is removed when every value is cleared. Changed by `20261111100200_m6_keep_unlisted_pieces.sql` |
| `remove_collection_item(p_item)` | Removes a copy, with its details and pieces |
| `get_my_collection(...)` | One page of the caller's copies. Filters: title, platform, completeness (`not_recorded` included) and status. Sorts: added, title, platform, acquired. Opaque keyset cursors bound to the filters |
| `get_my_collection_item(p_item)` | One copy in full, with notes and the release's pieces |
| `get_my_release_copies(p_release)` | How many copies of a release the caller has. `count` is exact; `copies` lists the newest 100 only |
| `get_my_collection_summary()` | Counts by status (A1) and by platform, for the caller only |

The catalog details in these responses are read through the catalog's own RLS, as the caller, so they show published records and the caller's own submissions only.

**Adding from a game page (M6c).** The selected release on `/games/[slug]` gets an "Add to collection" action, rendered per request in its own Suspense boundary, so the public catalog around it stays cached and identical for everyone:

- **Signed out:** a sign-in link that returns to the same release. **No handle:** a link to choose one, returning there. **Inactive:** a message, and no form.
- **Active:** one button adds a copy with completeness unrecorded. A collapsed "More details" section holds the optional fields, including the release's listed pieces from the catalog.
- **Duplicates:** the page renders a UUIDv7 into the form, and every repeat of that submission sends it, so the M6b function returns the same copy. After an addition the action returns a fresh id for "Add another copy". A second click while a request is pending is ignored in the browser. If a request fails on the way (say the connection drops after the copy was added), the form keeps the id it sent and asks the user to try again, so the retry gets the same copy back. Reloading the page renders a new id: each rendered page is one intended copy, and the reloaded page shows the updated count.
- **The owner is never sent by the browser.** The Server Action `addCopy` reads the verified session with `getClaims()`, and `add_collection_item` takes the owner from `auth.uid()`.
- **Only fixed messages.** The action returns the user's own count and nothing else from the database.
- **Private details stay out of pages.** Neither the game page nor its caches show acquisition data, notes or locations, even to the owner. The browser bundle contains no Supabase client and no collection function names.
- **Without JavaScript,** the form posts to `addCopyFromForm`, which runs the same action. The copy is still added or refused, but the re-rendered page shows no message, so JavaScript is required for the form's feedback.

**My Collection (M6d).** `/collection` lists the signed-in user's copies and `/collection/[itemId]` shows one, with edit and remove. Both are protected pages: the proxy sends visitors to sign in, and each page verifies the session itself. Each reads the session inside its own Suspense boundary, so nothing private is in a prerendered shell or a shared cache.

- **Reads** go through `get_my_collection_summary`, `get_my_collection` (search, filters, sorts and keyset cursors in the database; one page of 50 at a time), `get_my_collection_item` and `get_my_release_copies`. Numbering copies of one release ("Copy 2 of 3") reads `collection_items` directly, through its owner-only policy, in one request whose exact count must equal the rows returned; otherwise nothing is numbered and the list shows "N copies of this release", so a number is never wrong. Both numbers come from that one read. List parameters from the URL are checked against what the functions accept before they're sent.
- **Someone else's copy reads as missing.** `get_my_collection_item` returns null for it, and the page shows the same "This copy isn't available" as for a removed copy or a malformed address.
- **Editing** (`updateCopy`) reads the copy again as the user, takes the release's pieces from the catalog rather than the form, applies the M6c rules and sends every field to `update_collection_item`, so an emptied field is cleared. Pieces are sent only when they change, and each field is matched to its piece by kind and label. The release, owner and status aren't fields; extra form fields are ignored.
- **Records of pieces the release no longer lists are kept.** Editing the listed pieces leaves them, because `update_collection_item` replaces only listed pieces. They're shown under "No longer listed for this release", each with a "Remove this record" control (`removePieceRecord`), the only way to remove one: it sends `remove_components` with that piece's exact kind and label. A suspended account sees no edit form or removal control, and the function refuses both anyway.
- **Removing** (`removeCopy`) needs a confirmation that names the copy, deletes only it through `remove_collection_item` (allowed when suspended), and redirects back to the list as the user left it. A copy that's already gone, or isn't theirs, gets the same "already removed" answer, so removing is safe to repeat and reveals nothing. It works without JavaScript, because success is a redirect.
- **Private details** (acquisition date, price, location, notes) appear only on these owner-only pages, never on game pages or in the browser bundle.

**Tested by:**
- `21_collection.test.sql` (174 assertions);
- `scripts/db-collection-checks.mjs` (58 checks through the API, including concurrent repeats and the limit under concurrency);
- the `m6` suite in `scripts/security-mutations.mjs`;
- `npm run collection:test` (the add form's rules) and `npm run app:collection-checks` (46 checks of the built app over HTTP: signed out, no handle, active, suspended and forged sessions, retries, deliberate duplicates, refusals and leaks);
- `npm run app:my-collection-checks` (109 checks of the built app over HTTP: listing, pagination, search, filters and sorts, details, editing and clearing, removing one of several copies, empty collections, unavailable copies, kept and deliberately removed records of unlisted pieces, copy numbers beyond the read limit, other users, suspended and forged sessions, privacy and the bundle).

`supabase/benchmarks/m6_collection.mjs` measures the reads and writes for a 50,000-copy collection among about a million copies, as the signed-in user. Measured locally (p95, 25 warm runs):

| Shape | 50,000 copies | 1,000 copies |
| --- | --- | --- |
| Newest first, any page; one platform; completeness not recorded | 4 to 9 ms | |
| By acquisition date | 46 ms | |
| By title, by platform | 124 to 173 ms | 29 ms by title |
| Title search | 105 ms with matches, 357 ms with none | |
| One copy; copies of a release; add; edit | 0.4 to 12 ms | |
| Summary | 65 ms | 15 ms |

Sorting by title or platform, and a title search, read every copy's title, so they grow with the collection and miss the 100 ms goal near the 100,000 limit. The product owner accepted this for M6, with no duplicated catalog titles and no extra caching.

**When to optimize.** Revisit these shapes if any of these becomes true, measured with this benchmark or with production metrics:

- Collections of 5,000 copies or fewer take more than 100 ms at p95 for any shape.
- A meaningful share of real collections, around 1% of active collectors, holds more than 20,000 copies.
- Title search or title sorting becomes a common, latency-sensitive action rather than an occasional one.

The options, in order of preference: tune the existing queries and indexes first; then a trigram index over the catalog's own stored keys, reachable without a privileged function; and only then a stored, trigger-maintained title key on copies, which duplicates catalog data and needs a new decision.

### Social system

| Table | `anon` | `authenticated` | Update columns |
| --- | --- | --- | --- |
| `posts` | R: public, visible, not deleted | R: per visibility, not blocked, or own. Staff: all. I, U: own, active, published catalog references only, and `visibility` must be stated | `title`, `body`, `visibility`, `deleted_at` |
| `post_images` | R: post readable | Same. I, D: own post | `alt_text`, `position` |
| `comments` | R: post readable, not deleted | Same. I: own, post readable, not blocked. U: own | `body`, `deleted_at` |
| `likes` | **No grant** | R: post readable. I, D: own, target readable | None |
| `bookmarks` | **No grant** | R, I, D: own, post readable on insert | None |
| `reviews` | R: post readable | Same. Any active user may review a published game or release through a server function, and ownership isn't required (D9) | None directly |
| `achievements` | R | R | Staff |
| `user_achievements` | R | R | **Server only**, so a user can't award themselves |
| `notifications` | **No grant** | **No grant.** Functions only, for the recipient (M4-D11). See [Notifications](#notifications) | None. `read_at` changes through `mark_notifications_read` |

A client can't insert a post with `kind = 'achievement'`. A `WITH CHECK` excludes it, and the server creates it after awarding the achievement.

### Messaging

| Table | `anon` | `authenticated` | Update columns |
| --- | --- | --- | --- |
| `conversations` | **No grant** | R: member. Created through a function | None |
| `conversation_members` | **No grant** | R: member of that conversation. Joined through a function | Own: `last_read_at`, `muted_until` |
| `messages` | **No grant** | R: member. I: sender is self, `can_send_message`. U: own | `body`, `deleted_at` |

```sql
-- Illustrative
create policy messages_read on public.messages
for select to authenticated
using (private.is_conversation_member(conversation_id));

create policy messages_insert on public.messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and private.can_send_message(conversation_id)
);
```

**Staff have no policy that reads conversations.** When a user reports a message, the filing function copies that message into `reports.content_snapshot`. Staff see the snapshot and nothing else in the conversation. Messages are protected by RLS and encrypted at rest, but they aren't end-to-end encrypted. See [D11](architecture-decisions.md#decisions-requiring-product-owner-approval).

### Moderation

| Table | `anon` | `authenticated` |
| --- | --- | --- |
| `reports` | **No grant** | Moderators: R. Everyone else has no read policy. Filed and updated through functions |
| `private.audit_events` (M4, replaces the planned `moderation_actions`) | **No grant** | **No grant.** Admins read through `get_audit_log()` (M10e; `get_audit_events()` was [retired in the M10 integration review](#m10-integration-review)). Rows are added only by staff functions. See [Audit log](#audit-log) |

**Reporters don't read `reports` directly.** A read policy on their own rows would also expose the snapshot and the assigned moderator, because RLS can't limit columns. A `my_reports()` function returns only the target and status.

## Operations requiring server-side authorization

RLS handles simple ownership. These need trusted server code because they span several rows, check rules RLS can't express, or use privileges a client must never hold.

**Database functions callable by signed-in users** (`SECURITY DEFINER`, each checking the caller itself):

| Operation | Why |
| --- | --- |
| Start a conversation, add group members | Enforces `message_permission` and blocks, whose data the caller can't read |
| Publish a review | Writes `posts` and `reviews` atomically |
| File a report, list own reports | Captures a snapshot of content, verifying the reporter could see it. Listing returns only safe fields |
| Staff actions: hide content, set catalog status, review change requests | Column grants block direct writes, and each action records an audit row |
| Add an item with purchase data | Writes both item tables atomically. Built in M6b as `SECURITY INVOKER`, since RLS already allows every step |
| Submit a release or game | Creates `unverified` rows the caller can't otherwise insert, plus the review record. Rate limited |
| List own submissions | `my_catalog_submissions()` returns status and reviewer note, never the reviewer's identity |
| Publish a shelf or a collection | Changes several visibility settings together after explicit confirmation |
| Catalog review: approve, request changes, merge, reject, exclude | Crosses several tables atomically and records an audit row. Requires `catalog_editor` |
| Reverse an exclusion, or relink a preserved record for an owner | Restores valid state across owners. Requires `admin`, with an audit row |
| Collection statistics | One shared function, so every count uses the same definition of a counted copy. A separate summary function returns pending, not approved and invalid preserved, for the caller only (A1). M6b built the caller-only summary, as `SECURITY INVOKER`. The shared count for other viewers comes with public collections |
| Classify games: write `game_relations` | Requires `catalog_editor`. Never automatic, and never based on marketing terms alone |
| Leave a conversation | Sets `left_at` |

**Next.js server code with the secret key** (Server Actions, route handlers, background jobs):

| Operation | Why |
| --- | --- |
| Delete an account | Removes the auth user and storage files |
| Export account data | Crosses every table, and needs identity re-verification |
| Award achievements | Must be unforgeable |
| Run metadata provider sync | Provider credentials must stay server-side |
| Image processing and malware checks | Strips location data before the file becomes visible |
| Send notifications and email | Fan-out and provider credentials |

**Next.js-level controls that the database can't provide:**

- **Rate limiting** of sign-ups, posts, reports, messages and follows. RLS has no notion of request rate.
- **Input validation** with friendly errors, duplicating the database constraints for usability.
- **Secure session handling.** Server code must verify the session rather than trust cookie contents. Confirm Supabase's current recommended method when implementing.
- **Cache safety.** Per-viewer data, including `viewerHasLiked` and anything read with a session, must never enter `use cache` or a shared cache. Only public catalog data can be cached. The existing `cacheComponents` setup makes this an easy mistake.

### Rules for `SECURITY DEFINER`

These functions bypass RLS, so each one is a potential hole:

- Lives in `private` when only policies call it. Functions meant to be called by clients must validate `auth.uid()` as their first step.
- Always sets `set search_path = ''` and schema-qualifies every name.
- Revokes `EXECUTE` from `public`, then grants only to the roles that need it.
- Never takes a user ID as a trusted parameter when `auth.uid()` will do.

Views use `security_invoker = true`, because a default view runs with its owner's rights and silently bypasses RLS.

## Where each rule is enforced

No single layer covers everything. The last column lists what the database can't do, because it can't examine a physical object or know what a user holds.

| Requirement | Database constraint | RLS and grants | Trigger or function | Application or editorial |
| --- | --- | --- | --- | --- |
| Others can't read private collection data | | Owner-only `collection_item_private`. Read policies on items | | Cache rules for per-viewer data |
| Can't attach to another user's submission | | `can_use_release()` on insert and update | | |
| Unverified submissions don't leak | Partial uniqueness on published rows. `submitted_by` cleared by `CHECK` | Read policies on `status` and `submitted_by` | Approval clears submitter | Neutral placeholder |
| Excluded releases can't be added | | `can_use_release()` | | Hide them from pickers |
| Preserved records stay private | `record_status` and `invalidated_at` must agree | `record_status` has no grant. Read policy requires `active` | Exclusion sets it, and relinking clears it | Notification and resolution screens |
| Statistics count only qualifying games (A1) | | Counts see only readable rows | One shared count function, and a caller-only summary for the other categories | All features use those functions |
| Preserved records aren't deleted by age (A2) | | Owners may delete their own | No function or job deletes by age | Retention policy, to be defined |
| No standalone components | `item_id` required, foreign key, cascade | Write limited to own items | | |
| No box-only or manual-only items | No enum value expresses it. `media_condition` can't be `not_included` | | | Declaration when adding an item |
| Medium really holds game data | `media_format_code` required, physical formats only, with a `CHECK` backstop | Users can't approve | One approval function | **Editorial only.** Editors follow written guidelines (A3), and unclear cases stay in review |
| Medium is really present | | | | **User's declaration only.** Can't be verified |
| Staff actions are authorized and audited | | Protected columns have no client grant | Functions check for active staff in a live verified session, recent MFA and the M8 matrix, and write `private.audit_events` in the same transaction | Limit who holds roles and owner credentials |
| The Owner can't be removed or bypassed (M8) | `platform_owner` singleton, foreign key `on delete restrict` | No client privilege on any Owner table | Protection triggers keyed on designated ownership. Owner authority needs two mature factors | No rule outside the staff matrix mentions the Owner. Recovery by the runbook only |
| Only staff approve the catalog | `status` constraints | `status` has no client grant | One approval function | |
| Public queries and search exclude invalid records | Search indexes are partial on `published` | Read policies on `status` | | Jobs using the secret key filter on status |
| Provider imports exclude invalid records | | Provider data has no client access | Matching skips excluded records | Adapters drop digital-only data |
| Purchase data is owner-only | | Separate table, no other read path | | |
| Accepted follows only (D1) | | `is_accepted_follower()` | Functions set status, and a trigger refuses illegal transitions | |
| Rating scale (D8) | `CHECK` | | | |
| Region code set per Release | Foreign key to `region_codes` | Users can't edit a published release | | Editors classify it. No country rule exists |
| Partial media described (Q8) | Required enum, default `unknown` | Protected once published | | Editors set it, and don't guess |
| Reference data is public and read-only (M1) | | RLS read policies. Only `SELECT` is granted, including to `service_role` | | |
| Platform identity is stable (P2) | Unique slug | | Trigger blocks slug changes | |
| A format is valid for its platform (P7) | Composite foreign key, in M5 | | | Editors choose the format |
| Hardware requirements don't become a hardware catalog (R1) | No ownership column | | | Nothing links them to collections |

## Data region and legal review

Under D13, the proposed initial Supabase region is **Central EU (Frankfurt), AWS `eu-central-1`**. This is the product owner's preference for the initial deployment. The project hasn't been created.

**Hosting in Frankfurt isn't, by itself, proof of GDPR compliance**, and nothing in this design should be read as a claim of legal compliance. Before real user data is stored, these need review:

| Area | To check |
| --- | --- |
| Supabase Data Processing Agreement | Terms, and how it's put in place for this project |
| Data processing arrangements | Roles, purposes, and the subprocessors involved |
| Backups and logs | Where they're stored, what they contain, and how long they're kept |
| Storage and CDN behavior | Where files are stored and served from, and how caching affects deletion |
| International data transfers | Any transfer outside the EU, including by subprocessors and support access |
| Applicable law and privacy requirements | GDPR and other laws for a global audience, including D10 retention and D12 minimum age |

## Authentication lifecycle

This describes the local configuration in `supabase/config.toml`, tested through the real local Auth API and Mailpit. **It proves nothing about a hosted project, which doesn't exist.**

```mermaid
stateDiagram-v2
  [*] --> Unverified: signup
  Unverified --> Verified: email link
  Verified --> Active: claim_handle()
  Active --> Active: one correction within 24 hours, or change after 30 days
  Active --> Suspended: staff action, from M4
  Suspended --> Active: staff action, from M4
  Unverified --> [*]: account deleted
  Verified --> [*]: account deleted
  Active --> [*]: account deleted
  Suspended --> [*]: account deleted
```

| State | Session | Public card | Can change profile and preferences | Can claim a handle |
| --- | --- | --- | --- | --- |
| Unverified | Refused: `email_not_confirmed` | No | No | No |
| Verified, no handle | Yes | No | No | Yes |
| Active | Yes | Yes | Yes | One correction within 24 hours, then after the cooldown |
| Suspended | Yes | No | No | No |

`private.is_active_user()` reads `auth.users.email_confirmed_at` as well as the profile, so a wrong Auth setting can't by itself activate an unverified account.

**The signup trigger** runs in the same transaction as the auth user. It reads only `new.id`, inserts a profile and a preferences row with their defaults, and never reads metadata, so nothing in a signup request can set a handle or a role. If it fails, the signup rolls back with no user left behind. Exception text reaches the client through Auth, so the trigger logs only the SQLSTATE and raises a fixed, generic message.

### Verified Auth behavior

| Behavior | Result on the local stack |
| --- | --- |
| Email verification | Signup returns no session. Sign-in is refused until the emailed link is used |
| Minimum password length | 12, enforced on signup and on password change |
| Password reset | The emailed link gives a recovery session, which sets a new password. The old password stops working. The link works once |
| Secure password change | A recent session can change its password. A session over 24 hours old gets `reauthentication_needed` |
| Sign-in errors | A wrong password and an unknown email give an identical response |
| Reset requests | The same response for known and unknown emails |
| Signup with a registered email | Doesn't report that it's taken. **This depends on confirmations being enabled for both email and SMS.** With email alone, Auth returned `user_already_exists`. Timing was not measured |
| Repeat emails | A second email to one address within 60 seconds gets a 429 |
| User metadata | A user can write anything to `user_metadata`, including `role: admin`. Nothing reads it. `app_metadata` can't be written by a user |

**What was not verified, and must not be claimed:**

- **Account lockout doesn't exist in this configuration.** 170 consecutive wrong passwords for one account got no 429 and no lockout, and the correct password still worked immediately. The documented `/token` limit of 150 per 5 minutes per IP wasn't observed locally. Don't rely on it without testing it on the hosted project.
- **Leaked-password checks aren't active.** `password1234` and `aaaaaaaaaaaa` were accepted. Supabase documents this check as a Pro plan feature, and it hasn't been tested.
- **Password strength beyond length isn't enforced.**
- **Real email delivery isn't tested.** Local mail goes to Mailpit.

`email_sent = 100` in the local configuration exists only so tests can run. It isn't a production value.

### Web sessions (M6a)

The app signs users in with `@supabase/ssr` and `@supabase/supabase-js`, following the package's documented server pattern for Next.js. It was tested on the local stack only; nothing has been deployed or configured on a hosted project. See [ADR-048](architecture-decisions.md#adr-048-web-sessions-are-handled-only-on-the-server).

| Part | How it works |
| --- | --- |
| Clients | Only server clients, one per request: `src/proxy.ts`, and `createSupabaseServerClient()` in `src/features/auth/server.ts` for Server Components and Server Actions. There's no browser client |
| Session refresh | `src/proxy.ts` runs before every page and Server Action. It calls `getClaims()`, which refreshes an expired access token, and writes the new cookies to both the request and the response, with Auth's no-store cache headers. Server Components can't set cookies, so they rely on this |
| Verification | Identity comes only from `getClaims()`, which checks the token's signature against the project's published keys (ES256 locally). `getSession()` is never used for identity, because anyone can forge the cookie |
| Account | `getCurrentViewer()` reads `get_my_account()` (M2) as the user, so account status and handle come from the database on every request, not from the token |
| Cookies | `sb-<ref>-auth-token`, possibly in chunks: `httpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production builds. `httpOnly` works only because no browser client exists. Adding one would need it removed |
| Keys | `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are server-only variables, never `NEXT_PUBLIC_`. No secret key is used. `npm run secrets:bundle` checks the browser bundles |
| Protected pages | `/collection`, `/profile`, `/settings`, `/welcome` and, since M8, `/admin`. The proxy redirects signed-out visitors as an early check. Each page checks again with `requireViewer()` or `requireViewerWithHandle()`, which send an account without a handle to `/welcome` |
| Server Actions | Sign-in, sign-out and the handle claim. Since M8, sign-in continues to `/settings/security/verify` when the account has a verified TOTP factor; see [MFA for staff](#mfa-for-staff-m8). Each reads the session itself, and Next.js refuses an action posted from another origin. They return only fixed messages, and on success call `refresh()` so the browser doesn't reuse pages rendered before the change. That refreshes only the client router, not server caches |
| Refresh cost | Only an access token within 90 seconds of expiry is refreshed. Otherwise `getClaims()` verifies the signature against keys cached for 10 minutes per server process, so ordinary requests make no Auth call and write no cookies. Static files and images skip the proxy |
| Redirects | `safeNextPath()` accepts only a path on this site. Absolute URLs, `//host`, backslashes, control characters and over-long values fall back to `/home` |
| Caching | Session reads call `connection()` first, so they're never prerendered, prefetched or cached. Nothing per-user is in `'use cache'`, `'use cache: private'` or a shared cache |
| Pages | Sign in, choose a handle, and Settings, which shows the account, changes the handle under the M2 rules, and signs out. **There's no sign-up or password-reset page.** Local users are created by tests, or in local Studio |

**Known limits of this design:**

- **A signed-out access token stays valid until it expires.** Sign-out revokes the refresh token in Auth and clears the cookies, but `getClaims()` verifies access tokens locally, so a copied token keeps working for up to `jwt_expiry` (an hour locally). The account and its status are still read from the database on each request. *(Since the M11a session-revocation checkpoint, the database refuses such a token at once for the person's own data: see [Ended sessions](#ended-sessions-m11a).)*
- **Refresh tokens are single use.** If two requests refresh the same expired session at once, one may see no session until the browser has the new cookie. The proxy refreshing once per navigation makes this rare.
- **No sign-in throttling in the app.** It remains blocker 1 below.

Tested by `npm run auth:test` (redirect rules, account parsing and handle rules) and `npm run app:auth-checks`. The second drives the built app over HTTP against the local stack, submitting the forms as a browser without JavaScript would:

- signed-out redirects;
- refused, unverified and cross-site sign-ins;
- the cookie attributes;
- claiming a handle;
- session refresh;
- a forged cookie;
- a session-less Server Action;
- sign-out, including revocation of the refresh token;
- a suspended account;
- no tokens, keys or emails in pages.

### Blockers before public authentication

**Public authentication must not open until every one of these is resolved:**

1. **Effective sign-in throttling and abuse protection.** None was observed locally.
2. **CAPTCHA or equivalent risk controls** where appropriate.
3. **Real email delivery and verification.** Only Mailpit has been tested.
4. **Hosted Supabase security verification.** Everything here was observed locally only.
5. **Minimum-age and applicable legal requirements.** See [Legal and age blockers](#legal-and-age-blockers).
6. **Approved retention and deletion policies.** See [Retention of unverified accounts](#retention-of-unverified-accounts) and D10.

### Requirements before any hosted registration

Registration stays closed. `enable_signup = true` applies to the local stack only. These are the technical steps behind the blockers above.

| Requirement | Why |
| --- | --- |
| Hosted `enable_signup = false` until the [legal blockers](#legal-and-age-blockers) are resolved | `supabase config push` can change hosted Auth settings, so compare before any push |
| Re-run every check in `scripts/db-identity-checks.mjs` on the hosted project | Everything above was observed locally only |
| Custom SMTP, with SPF and DKIM | Supabase's default sender is limited, and restricted to team members |
| Production email rate limit, in place of the local value | The local value is for tests |
| CAPTCHA on signup, sign-in and reset | Signup can be automated otherwise |
| Application-level login throttling, per account and per IP | No throttling was observed locally |
| Leaked-password protection, if the plan supports it | Then test it |
| Email templates that say what the message is for | The defaults are generic |
| Re-run `npm run app:auth-checks` against the hosted project's settings | The [web session](#web-sessions-m6a) design was verified locally only. Confirm the hosted project uses asymmetric signing keys, which `getClaims()` verifies locally; with a shared secret it calls Auth instead |
| Sign-up and password-reset pages, designed with the blockers above | M6a has none, deliberately |
| Decisions on JWT expiry | A token stays cryptographically valid until it expires, including after deletion. On the local stack it found no data, and Auth refused it |

## Staff actions

**M8 changed this section's rules.** Since M8, staff need a live verified session and a verification in the last 10 minutes; these functions return `jsonb` instead of `boolean`; only the Owner grants or revokes `admin`, which replaces the last-administrator rule; and refused attempts are audited. [Staff authority (M8)](#staff-authority-m8) is current. What follows describes M4, and still holds for locking, reasons, suspension and `READ COMMITTED`.

Staff are ordinary `authenticated` users. Every staff change goes through one of these functions, which check the caller, make the change and write an audit row in one transaction. A call that changes nothing returns `false` and records nothing.

| Function | Caller | Rules |
| --- | --- | --- |
| `grant_staff_role(user, role, reason)` | Admin | The target must be active, verified and have a handle. Admins may grant `admin` (M4-D12) |
| `revoke_staff_role(user, role, reason)` | Admin | At least one other active admin must remain, so the last admin can't step down |
| `set_account_status(user, status, reason)` | Moderator for accounts without a staff role. Admin for staff accounts | Only `active` and `suspended`. Never your own account. `deactivated` accounts are refused |
| `get_audit_events(limit, before)` | Admin | Newest first, 1 to 100 rows per page. Replaced in M8d, then [retired in the M10 integration review](#m10-integration-review) in favour of `get_audit_log` |

**The caller must be active staff.** `private.require_active_staff(role)` requires the role and an active, verified account with a handle. `private.has_staff_role()` alone doesn't check the account, so no function uses it on its own. A suspended admin can't act.

**Reasons** are required, trimmed, and 1 to 500 characters. They go to the audit log only, never to the affected user (M4-D8).

**Staff changes happen one at a time.** Each function takes a single advisory lock, `private.lock_staff_changes()`, before checking its caller, so the check sees the result of any concurrent change. Two admins revoking each other leaves one admin. A grant to an account being suspended sees the suspension. A moderator suspended mid-action is refused.

**Suspension and M3 locks.** M3 functions never take the staff lock, and the staff functions take no M3 lock, so they can't deadlock. A suspension waits for the user's in-flight follow to commit, through the row lock on their profile. A follow that began before an uncommitted suspension finishes as if it came just before it, because the suspension reads no follow data. Access-reducing actions still work during and after a suspension (M4-D6).

**How suspension takes effect.** Every write path reads `account_status` from the database on each request, never from the session token, so existing sessions are refused on their next request:

| Path | Check | Suspended user |
| --- | --- | --- |
| Profile and preferences updates | RLS with `is_active_user()` | Refused |
| `claim_handle` | Active, under a row lock | Refused |
| Avatar changes | Server checks `get_my_account()`, then `set_avatar_path` rechecks under a row lock | Refused |
| `request_follow`, `accept_follow_request` | `require_active_user()` | Refused |
| Cancel, unfollow, reject, remove follower, block, unblock | Verified account only | Allowed on purpose (M4-D6) |
| Staff functions | `require_active_staff()` | Refused |

**These checks assume `READ COMMITTED`.** Each check runs in its own statement after the lock is taken, so it sees every change committed before. That's Postgres's default, and the only level the Data API uses: clients can't choose another. A direct database session at `REPEATABLE READ` or `SERIALIZABLE` would take its snapshot before the lock and could check against older data. Only the owner and superusers connect directly, and they're outside these protections anyway. Functions added later must keep the lock before the check.

**Not covered (M4-D7).** Suspension doesn't end sessions or block sign-in. A suspended user can still use the Auth API, for example to change their password, but nothing in the database depends on it. An Auth-level ban needs server code with the secret key, and is deferred.

### Audit log

`private.audit_events` records staff and operator actions. It sits in the `private` schema, which the Data API doesn't expose, and no API role has any privilege on it.

| Column | Notes |
| --- | --- |
| `id` | UUIDv7, so ordering by id follows insertion time, to the millisecond. Not a guaranteed commit order |
| `occurred_at` | When the transaction started, not when the change committed |
| `actor_id` | Staff member. Null for an operator working in SQL |
| `action` | `staff_role_granted`, `staff_role_revoked`, `account_suspended`, `account_reinstated`, `operator_action`, and the catalog actions of M5 to M7. M8 adds the Owner's: `owner_assigned`, `owner_recovery_started`, `owner_recovery_confirmed`, `owner_recovery_cancelled`, `owner_recovery_completed`, `owner_status_set_by_operator`, `ownership_transfer_started`, `ownership_transfer_accepted`, `ownership_transfer_cancelled`, `owner_successor_set`, `owner_succession_registered`, and the refusals `owner_protection_refused` and `staff_change_refused` |
| `outcome` | Since M8, generated from the action: `refused` for the two refusals, `operator` for operator steps (actor null), `succeeded` otherwise. Generated, so no row is rewritten |
| `target_profile_id` | |
| `reason` | Required |
| `metadata` | Before and after values, such as `{"from": "active", "to": "suspended"}`. At most 2 KB |

**How far the log can be trusted:**

| Who | Protection |
| --- | --- |
| `anon`, `authenticated`, `service_role` | No schema access, no table privileges, no EXECUTE on the writer. They can't read, write or forge rows |
| Our own `SECURITY DEFINER` functions | Rows are added only through `private.record_audit()`. Triggers refuse `UPDATE`, `DELETE` and `TRUNCATE`, and a test checks that no function body changes the table |
| The database owner or a superuser | **Not protected.** They can disable the triggers, or alter or drop the table. Trust here rests on limiting who holds those credentials, backups and the platform's own logs, and later on copying the log to write-once storage outside the database |

So the log is append-only for application and API roles, not immutable.

**Every staff change is audited, or doesn't happen.** The audit row is written in the same transaction, and a failed write rolls the change back. In M4, a refused call rolled back too, so refusals weren't logged. **Since M8, a refusal of verified staff is returned instead of raised,** and commits with its audit row and nothing else, rate-limited to one row per actor, action, target and code every 10 minutes ([Staff authority](#staff-authority-m8)). What still isn't logged: errors (not signed in, no MFA, invalid input), refusals by triggers, which must raise and leave only a server log line, suppressed repeats, and anything done directly by `postgres` or a superuser.

**Neither timestamps nor ids guarantee commit order.** This matters most when transactions run concurrently. `occurred_at` is the transaction's start time, which is before it waited for the staff lock. So two changes can carry times in the opposite order to the one they took effect in. The id comes from the clock when the row is written. For staff functions that happens under the staff lock, so the id usually follows the real order, but only to the millisecond: two changes within one millisecond can sort either way. A row the owner writes directly, without the lock, has no ordering guarantee at all. In the stress tests, id order always matched commit order, but that's an observation, not a guarantee. Don't treat either column as commit order. A strict order would need a sequence column, which can be added if audits ever need one.

**Since M15, events written together keep their order.** A `seq` column, from its own sequence and set by a trigger on every new row, orders the events one transaction writes, which share `occurred_at`. Every audit reader lists events by `(occurred_at, coalesce(seq, 0), id)`. `seq` is insertion order, not commit order, and it has gaps; events recorded before M15 have none and keep their old order. See [Audit event ordering (M15)](audit-ordering-m15.md).

**Identifiers, not copies.** IDs are plain values with no foreign keys, so deleting an account doesn't change the log. Rows hold no handles or names. Since M8d, the audit read looks up the current handles of actor and target when read, so a deleted account shows none; since M10e, `get_audit_log` returns handles only, never the ids.

**Retention is undecided (M4-D10).** Nothing removes rows. That is an interim state pending legal review, not a commitment to keep them indefinitely. A purge and a procedure for erasure requests need a separate, approved change.

## Notifications

In-app notifications for follows, requests, acceptances and moderation (M4b). There's no email, push, realtime delivery, queue or worker: the client reads the unread count when it navigates or every few minutes.

**Written only by triggers, in the same transaction as their cause.** A notification commits or rolls back with the follow, block or status change behind it, so neither can exist without the other. A failure to store one fails the change, and errors are never caught and ignored.

| Change | Effect |
| --- | --- |
| New `pending`, or `cancelled` to `pending` | `follow_request` to the account being followed |
| New `accepted`, or `cancelled` to `accepted` | `follow` to the account being followed |
| `pending` to `accepted` | The request notice is withdrawn, and `follow_accepted` goes to the follower |
| `pending` to `rejected` or `cancelled`, or the row removed | The request notice is withdrawn |
| A retry during a cooldown | **Nothing.** The row stays `rejected`, or moves from `cancelled` to `rejected`, which notifies nobody |
| A block, either direction | Every notice between the two is removed, both ways. Unblocking restores nothing |
| `active` to `suspended`, or back | `moderation` to the account, holding only `{"status": ...}` |
| Account deletion | Every notice the account received or caused is removed (M4-D4) |

**No duplicates (M4-D3).** Each notice records `event_at`, the time of the follow change that caused it, and `(recipient, actor, type, event_at)` is unique, so the same change never notifies twice. Repeated follow, unfollow, follow of one account notifies once per 24 hours. That check runs under the M3 pair lock, so two racing calls can't both pass it. Requests need no window: there's at most one pending request per pair, its notice is withdrawn when it stops being pending, and a rejection starts a cooldown. The window looks only at stored notices. So if the recipient deletes a follow notice, the next follow from that account notifies again, even within 24 hours. Cancelling and re-requesting is a new request, so it shows the request again once per cycle.

**Preferences (M4-D9).** `user_preferences.notification_settings` holds in-app toggles for `follow`, `follow_request` and `follow_accepted`, each `true` or `false`. A missing key means on. A check constraint refuses anything else, so `moderation` can't be turned off (M4-D8). A type that's off stores nothing, and turning it on again brings nothing back. Users change it with the existing update grant, under the same RLS as their other preferences.

**Moderation notices never name who acted, or why.** The actor is always null, and a check constraint allows only the status in `data`. The staff member's reason stays in the audit log.

**Access is through functions only (M4-D11).** No API role has any privilege on the table, and RLS is on with no policies.

| Function | Rules |
| --- | --- |
| `get_my_notifications(limit, before)` | The caller's own, newest first, 1 to 100 per page, with the actor's card |
| `get_unread_notification_count()` | Counts up to 100, so the interface shows "99+" beyond 99 |
| `mark_notifications_read(up_to)` | Marks the caller's visible unread notices up to that id, or all when null, and returns how many changed |
| `delete_notification(id)` | Deletes one of the caller's own. Silent otherwise |

All four take the recipient from `auth.uid()`, need a verified account, and work for suspended accounts too, so a suspended user can read their moderation notice. `anon` and `service_role` can't execute them.

**Actors are shown by M3's card rule.** A notice shows only while its actor is active, has a handle and shares no block with the caller. The list, the count and mark-as-read apply the same filter. A hidden notice isn't deleted, so it shows again, still unread, if the actor is reinstated. Moderation notices have no actor and always show.

**Lock order.** Inserting a notice checks both foreign keys, which takes a key-share lock on both profiles. Account deletion locks the profile first and then the follow rows. So `request_follow` and `accept_follow_request` lock both profiles before the follow row; otherwise a deletion racing them deadlocks, and Postgres aborts the deletion. M4b redefines those two functions for this, adding one statement each and changing nothing else. Any later function that writes rows referencing profiles should follow the same order. This adds no new cycle. Both functions still take the pair lock first, and key-share locks conflict only with deletion or key changes, never with each other or with a status change. Account deletion takes no pair lock and no lock on the other profile. `mark_notifications_read` skips rows another transaction has locked, which are being deleted or marked already, so it never waits on a row lock.

**Account deletion through Auth.** Auth deletes the user as its own role, and the cascade removes their follow rows, which withdraws request notices. So the withdrawal trigger, `private.notify_follow_change()`, is `SECURITY DEFINER`, like `hold_handle_on_delete`. Without that, deleting an account with a pending request fails with a permission error.

| Race, tested with a transaction held open | Result |
| --- | --- |
| An accept, then the requester's deletion during it | The deletion waits, then removes the account and every notice |
| A deletion that has locked the profile, then an accept or the user's own request | The accept or request waits before locking the follow row. No deadlock, and the deletion completes |
| A cancel, then an accept during it | The accept is refused, and nobody is notified |
| An accept, then a cancel during it | The cancel waits and changes nothing. Only the acceptance notice remains |
| A block, then a request during it | Refused, with nothing stored |
| A request, then a block during it | The block waits, then removes the notice |
| A follow, then unfollow and follow again during it | One notice, under the 24-hour rule |
| A notice being created, then mark all as read | Doesn't wait, and the new notice stays unread |
| A block removing notices, then mark all as read | Doesn't wait |

**Known limitation: simultaneous deletion of related accounts.** If two accounts that follow each other, or have notified each other, are deleted at the same moment, each cascade can lock the shared follow or notification rows in a different order. Postgres then aborts one deletion with a deadlock error, the other completes, and nothing is left half-deleted. Retrying the aborted deletion succeeds. M3's follows cascade already had this risk, and notifications add more shared rows. It isn't tested, and it's accepted until account deletion runs through a single serialized path.

**Retention is undecided (M4-D10).** Nothing removes notifications except their recipient, a block, or account deletion. That's an interim state, not a commitment. The indexes support a later purge by age.

## Catalog editing

The catalog is written only by catalog editors and administrators, through audited functions (M5a). Every function needs the editor's own reason. No API role can insert, update or delete any catalog table, and `service_role` can't read it: no server job needs it yet. User submissions arrive in M7, and imports in M5b, as candidates for review.

| Function | Rules |
| --- | --- |
| `create_game`, `update_game` | A game under review. Editing a published game is a correction |
| `verify_game` | Records the editor and time, for the revision the editor reviewed (M5b) |
| `set_game_platform` | Records an unpublished pairing |
| `set_game_relation` | Remake, remaster or compilation contents (ADR-026) |
| `create_release`, `update_release` | A release candidate under review. Only what the editor gives is stored: no default edition, kind or medium count, and `unknown` region unless stated |
| `set_release_markets`, `set_release_components`, `set_release_requirements` | Replace the set |
| `verify_release` | Confirms the physical identity, for the revision the editor reviewed (M5b). Refused until the edition, kind and medium count are set, and an `unknown` region is explicitly confirmed |
| `publish_release` | Needs a verified release, at the revision the editor reviewed (M5b), and a verified game. Publishes the game and its platform pairing in the same transaction, if they aren't yet |
| `set_catalog_field_lock` | Locks or unlocks a field against imports |

**Who.** An active catalog editor or administrator: verified email, handle, `active` status. One editor may both verify and publish (M5 decision 3), and both actions are audited. Since M10c, never a record they created ([D2](#no-self-review-d2)), and verifying and publishing need a recent TOTP verification ([D3](#recent-mfa-for-catalog-work-d3)).

**Verification isn't publication.** Verifying records that an editor has checked a record's identity. Publishing makes it public, and requires that verification. Editing an identity field of an unpublished record clears its verification, because what was checked has changed. For a game that's the title, kind and first release date. For a release it's the region and its confirmation, edition name and kind, variant, packaging, product code, barcode, format, medium count and components. Descriptive fields, such as the summary, publisher, release date, languages, ratings, markets and hardware requirements, keep the verification. Editing a published record keeps it published and verified. There's no unpublishing in M5: a trigger refuses it even for the owner. Merging and exclusion come in M7.

**Since M10c (D-7),** any change to an unpublished, verified record ends its verification, descriptive fields and aliases and relations too, and publication needs a verification of the record as it is ([details](#a-verification-is-bound-to-its-revision-d-7)).

**Reviewed revisions (M5b).** Every content change to a game or release, including an import filling an empty field and any change to a release's markets, components or hardware requirements, raises its `revision`. `verify_game`, `verify_release` and `publish_release` take the revision the editor reviewed, and refuse with `record changed` if it moved on. The check is made after the row is locked, so a change committed while the call waited is seen. Verifying doesn't change the revision. Clients can read `revision` but never write it, and a direct write can only raise it by one.

**Publication rules hold at commit.** A constraint trigger, deferred to commit, checks that a published release has a published game and pairing, that a published pairing has a published release, and that a published game has a published physical release of its own or through a compilation. So one call can publish a game with its first release, and no path, including the owner's, can publish one without the other. The trigger runs as its owner, because at commit it runs as the session's role, outside the editor function.

**Physical identity.** A release's format must belong to its platform, through a composite foreign key, so a Neo Geo AES release can't be on an MVS cartridge. Two published releases can't share an identity (D6). A serial or barcode is never unique and never merges records.

**Locking.** Every function first takes the staff-changes lock in **shared** mode, then checks the caller, each in its own statement. Staff-role and account-status changes take the same lock exclusively (M4a). So editors don't wait for each other, but an edit and a revocation or suspension never overlap: an edit after a revocation is refused, and a revocation during an edit waits for it. The caller's profile is then locked for key share before any catalog row, so deleting that account during an edit can't deadlock. Rows are locked game, then release, then pairing. Publishing two games with the same title takes a lock per slug base, so they get different slugs.

**Audit.** Every change records an audit row in the same transaction, with the entity and id in `metadata` and the changed field names, never their values. Every call needs a reason from the editor, kept in the audit row as given, so the M4 rule that every audit row has a reason holds without one being made up. The M5b import tool will give the reason for its own changes.

| Race, tested with a transaction held open | Result |
| --- | --- |
| Two editors publish the same identity | The second waits, then fails on the duplicate. Nothing of it is kept |
| An edit during an editor's revocation | Waits, then is refused, and creates nothing |
| A revocation during an edit | Waits, and the edit comes first |
| Two editors edit at once | Neither waits |
| A publication during the editor's suspension | Waits, then is refused, and publishes nothing |
| A verification during an uncommitted change to the record (M5b) | Waits, then is refused with `record changed` |
| Two games with the same title published at once | Both succeed, with different slugs |
| An editor's account deleted through Auth during their edit | The deletion waits, then completes without a deadlock. The verification stays, without naming the account |

**Not in M5a.** Removing a relation or a pairing, merging, exclusion, unpublishing, imports and search.

## Catalog import

Built in M5b ([ADR-046](architecture-decisions.md#adr-046-imports-run-as-a-restricted-role-through-audited-functions)). An operator runs `scripts/catalog-import.mjs` on a snapshot file kept outside the repository. The tool connects as `catalog_importer` and refuses any other role, and the role can't do anything except call the functions in the `catalog_import` schema. So every rule is in the database, and the tool's code doesn't need to be trusted.

**The role.** No login until an operator sets one, no inheritance, no membership of any role, no privilege on any table, a connection limit of 4, and statement, lock and idle timeouts. It can use only the `catalog_import` schema, and execute only its eight functions. It can't call editor, verification or publication functions, read the catalog, the audit log or Auth, or clear a provider. No API role can use the schema, and PostgREST doesn't expose it.

| Function | What it does |
| --- | --- |
| `start_run` | Starts a run of one snapshot, with its hash, the terms hash and the operator's reason, under a new lease |
| `claim_run` | Takes over a running run whose lease has expired, from the same snapshot file, to resume it |
| `stage_records` | Stores up to 500 entries as source records, in source order. The database computes each hash. An unchanged entry is found, not added |
| `pending_records` | Lists the run's entries still to apply |
| `apply_record` | Resolves, matches or creates a candidate for one entry |
| `mark_record_failed` | Records an entry that couldn't be applied |
| `finish_run` | Completes, fails or abandons a run, and releases its lease |
| `run_report` | The pilot counts for a run |

**The six gates.**

| Gate | How it's enforced |
| --- | --- |
| 1. Only cleared sources | Each run cites the hash of the terms that were reviewed. Every call rechecks that the provider is still cleared against that hash. Withdrawing clearance waits for calls in progress, then stops the run |
| 2. Audited | `catalog_import_run` rows for every start, resume and finish, and `catalog_record_created` or `catalog_record_updated` for every catalog change, with no actor, the run's id and the operator's reason. Clearance is audited as `catalog_provider_cleared` |
| 3. One run per snapshot, one process per run | A unique index allows one running run per snapshot. Each call needs the run's lease, which lasts ten minutes from the last call. A stopped process's run can be taken over only after its lease expires |
| 4. Field locks | Checked inside the functions. An import fills only empty, unlocked fields of a record no editor has verified, and never touches a published, merged, excluded or rejected record |
| 5. Evidence consistency | Release evidence must come from a release-level source record matched to that release. A source record that is evidence can't be matched to another release, and a source record never changes |
| 6. Source ids first | Each entry takes a lock on its provider and source id, then looks up the source id. A known id resolves to its record, and only an unknown one creates a candidate |

**What an import creates.** Game candidates, and release candidates for an entry matching exactly one game on the run's platform, all `under_review` and unverified. A release stores only what the source states: its platform, a region when all of the entry's regions map to one region code, a serial when the source gives one, and languages. Each has its evidence. Edition, kind, medium count and packaging stay empty for an editor. Several matching games, or none, leave the entry `needs_review` and create nothing. A game whose title matches a game already on the platform, without this source's id, waits for review as a possible duplicate. A shared serial is noted for review, never used to merge. Prototypes, pirate copies, hacks and bad dumps are staged as `ignored`, and so are entries whose tag names a digital service (Virtual Console, Switch Online, Steam, GOG) or another platform (Switch, Wii, Evercade, Arcade), each with its reason. Only such explicit tags reject an entry, never a generic word. Nintendo Power flash releases, dumps from a later compilation, later publishers whose medium is unconfirmed, and any tag the tool doesn't recognise are held for an editor with a `review_reason`: staged and reported, never applied. The classification is part of the entry's hash, so a reclassified entry is always a changed one. Physical re-releases by a later publisher, such as Limited Run Games, are candidates marked `re-release`. Homebrew, aftermarket, unlicensed, demo and promotional entries are kept and flagged.

**Matching.** Titles compare after normalizing case, accents, apostrophes, "&", punctuation, separators and a leading or trailing article. Roman numerals II to IX and "Part N" become numbers; I, V and X don't, because they are often letters. A game's own title and every title its source lists, including romanizations, are indexed in `private.game_title_keys`. An entry matching no game exactly, but exactly one game on the run's platform ignoring word breaks ("ClayFighter", "Clay Fighter"), is matched and says so; several such games mean review, and titles under six characters never match this way. An entry whose main title before a subtitle matches a game is suggested for review, never matched. Several matches always wait for an editor: nothing is merged.

**Reclassification.** When a later snapshot ignores or holds an entry whose source id already has a candidate, the import reconsiders that candidate once. It withdraws it, by setting it `rejected`, only when the source now rejects it with explicit evidence (a digital service, another platform, a prototype, a pirate copy, a hack, not a game, a bad dump) and the candidate is unpublished, unverified, without field locks, created by an import, never changed by an editor according to the audit log, and supported by no other source entry. Otherwise it puts the candidate in the editor review queue, `private.catalog_reclassifications`, with the reason and what blocked withdrawal; a held entry is never enough to withdraw. Nothing is deleted, an import never restores a withdrawn candidate, and each withdrawal, queue item and resolution is audited (`catalog_record_withdrawn`, `catalog_review_queued`, `catalog_review_resolved`). Editors read the queue with `get_catalog_review_queue` and close items with `resolve_catalog_review`, which needs a reason. The queue's page is `/admin/catalog/reclassifications` (M10d), using both unchanged; resolving stays an audited write ([M10d](#reference-data-imports-and-system-m10d)).

| Race, tested with a transaction held open | Result |
| --- | --- |
| Two runs of one snapshot start at once | The second waits, then is refused |
| Another process uses a run with a live lease | Refused |
| A stopped run is resumed | Refused while its lease is live, then resumes from its checkpoint, with each entry once |
| Two runs apply one new source id at once | The second waits, then resolves to the first one's game |
| Clearance is withdrawn during a batch | The withdrawal waits for it, then the run and new runs are refused |

### Running an import

1. **Choose the slice.** For a pilot, `select-pilot --wikidata <snapshot> --no-intro <snapshot> --out <selection.json>` picks title groups in an order fixed by a seed, so the same snapshots always give the same selection. Keep the selection outside the repository and import with `--ids <selection.json>`.
2. **Clear the source**, as an operator in SQL, after reviewing its terms and saving a copy. Use the SHA-256 of the saved copy:
   ```sql
   select private.record_provider_clearance('no-intro', true, '<terms URL>', '<sha256 of the saved terms>', '<who reviewed it, and the basis>');
   ```
   Clearing `false` withdraws it. A change of terms needs a new review.
3. **Enable the importer's login.** Locally: `CATALOG_IMPORTER_PASSWORD=<generated> node scripts/catalog-import-role.mjs enable`. It sends only a SCRAM verifier, because the database logs DDL statements. On a hosted project, run `alter role catalog_importer login password '<SCRAM verifier>'` in the SQL editor, with a verifier computed offline, never a plain password. Disable it after the import.
4. **Import.** Set `CATALOG_IMPORTER_DATABASE_URL` in the shell, never in a file in the repository, then run `npm run catalog:import -- import --provider no-intro --platform snes --file <snapshot> --terms-file <saved terms> --reason "<why>" [--letters S]`. `--dry-run` parses without connecting.
5. **If it stops**, run `resume --run <id>` with the same file and `--letters` or `--ids`, after the lease expires. To give up on a run, resume it and let it finish, or finish it as `abandoned`.
6. **Review** the report, then candidates, through the editor functions. Nothing is verified or published by an import.

**Not in M5b.** Images, search, other platforms and sources, user submissions, and batch verification or publication. Editors verify and publish one release at a time, with `verify_release` and `publish_release`.

### Imports and private submissions (M7b-1 follow-up)

An import finds an existing game in two ways: through its own external references, which only ever point to records an import created, and by title (exactly, ignoring word breaks, or by main title, as a suggestion). Until `20261112200200_m7b1_import_privacy.sql`, the title paths searched every game on the platform except merged, excluded and rejected ones, including a collector's pending submitted game. A source entry with the same title was then held as a possible duplicate of the submission, or, for a release, created on it, adding a release to someone's private submission. A shared serial was also noted with the ids of every release with that product code.

Now a private submission is invisible to import matching: an unpublished game or release that a collector submitted, with `submitted_by` set or created by a review request, which covers a submitter whose account was deleted. A game entry with the same title creates its own candidate, under review; a release entry matches only other games, or none. Editors see both in review, where possible duplicates are listed. Games have no unique title, so this needs no change to any constraint. Once published, a submission is an ordinary catalog record and is matched as before. Nothing else in the importer changed, and the review guard still refuses verifying or publishing a submission outside review, whatever the path.

Tested by `24_import_submission_privacy.test.sql` (title, word-break, main-title and serial collisions, an unowned submission, an editor's unpublished game still matched, and a submission matched once published) and four mutations in the `m5b` suite.

## Catalog search

Design for M5c. Anyone, signed in or not, can search the published catalog and choose a physical release. Search never shows anything else, to anyone, editors included. Staff search unpublished records with a separate function, [`search_catalog_records`](#catalog-records-and-history-m10b) (M10b).

**Three functions, read-only.** `search_catalog(query, platforms, limit, cursor)`, `get_release_picker(game, platform, region, release)` and `list_catalog_platforms()` are granted to `anon` and `authenticated` only. Each is `STABLE`, so it can't write, and `SECURITY DEFINER` with an empty `search_path`, so it can read the stored search keys, which clients can't. The app calls them on the server, as anon, so no session is sent and results can be cached.

**Published means published everywhere.** The read policies also return merged records and a user's own submissions, so the functions filter every source explicitly. A game is a result only when it is published and has at least one published, verified release on a published platform pairing; only such releases are counted, listed or matched by product code, barcode or local title. Aliases and similar-title matches go through the same published-game filter. Unpublished, rejected, excluded and unknown games all return the same `null` from the picker.

**Strict response fields.** Each function builds its response from a fixed list of fields. None includes who submitted, verified or edited a record, provenance, evidence, audit data, revisions, field locks or review state. Unknown details are `null`, never a default, and dates are given only to the precision recorded. The app's parser also copies only known fields.

**Merged games.** A merged game resolves to the game it was merged into only when it was itself public once (it has a slug) and that game is public now. Otherwise it is `null`, like any game that isn't public, so a link can't reveal an unpublished record.

**Matching.** Titles, editor-confirmed aliases and local release titles are compared by a normalized key (accents, articles, Roman numerals and word breaks ignored; letters of every script kept). In order: an exact product code or barcode, which is the release itself; the same key; a key the query begins; every query word; then trigram similarity of at least 0.5, or word similarity of at least 0.6, for typos, from five Latin letters or two of another script. The function sets pg_trgm's thresholds to those values for its own query and restores the caller's afterwards, so a session's settings never change the results; both settings are user-settable, so no superuser is involved. Two games with the same title are two results: nothing is merged.

**Limits and pages.** A query has at most 100 characters and needs two letters or digits, or one character of a script without Latin letters. Pages hold at most 50 results, a query at most 200. A page cursor is opaque, tied to its query and filter, and refused with `invalid cursor` otherwise. The function plans each call for its own values, so a prefix is an index range, and gives each match condition its own indexed branch; otherwise the planner decides as usual. Turning sequential scans off was measured and rejected: title searches got the same plans, and only code lookups and browsing changed, by 10 to 25 ms at 50,000 games.

**Aliases.** `game_aliases` is readable under RLS when its game is published, with column grants that leave out the stored keys. Only catalog editors write it, through `add_game_alias` and `remove_game_alias`, with a reason and an audit row. Titles that imports found are never public until an editor adds them.

**Testing.** `20_catalog_search.test.sql` checks visibility for anon, a user, a submitter and an editor, every match tier, response fields, pages, cursors, limits, the picker and aliases. `scripts/db-search-checks.mjs` checks the same through the API with the dev fixture, and the `m5c` mutation suite proves the tests catch each violation. `scripts/catalog-fixture.mjs` installs a fictional, verified test catalog in the local database only, and `supabase/benchmarks/m5c_catalog_search.mjs` measures a synthetic 50,000-game catalog in a transaction it always rolls back.

## Catalog submissions (M7a)

A signed-in collector with an active account submits a physical release the catalog is missing: of a game it has published, or as a new game with its first release. Nobody else sees it until an editor publishes it (M7b), and the submitter can add their own copy at once.

**What a submission is.** It writes the existing catalog records, never copies of them: a game (for a new game), its platform pairing, a release and its listed pieces, all `unverified` and marked with `submitted_by`. The M5 policies already let only the submitter and catalog editors read those, and keep them out of search, the release picker and counts. `can_use_release()` already lets the submitter attach a copy, which counts as pending (A1). `catalog_change_requests` is the review record: who submitted what, kept after publication clears `submitted_by` from the catalog rows, so M7b can refuse self-review. Its `submitted_by` is set to null, not deleted, when the account is deleted.

**Functions.** Catalog tables have no client write grants, so the submission functions are `SECURITY DEFINER`, like the M5a editor functions: an empty `search_path`, explicit fields and fixed errors.

| Function | Does |
| --- | --- |
| `submit_release(game, platform, media format, region, details, pieces, note, physical)` | A missing release of a published game, or of the caller's own pending game. An identical published release is pointed to instead, since it's public |
| `submit_game(title, kind, year, …)` | A new game with its first release, in one transaction |
| `update_my_submission(id, changes)` | Changes an unreviewed submission. The platform can't change |
| `withdraw_my_submission(id)` | Withdraws an unreviewed submission (below) |
| `my_catalog_submissions(before, limit)`, `get_my_submission(id)`, `my_submission_for_release(release)` | The caller's own submissions: safe fields only. The reviewer's note is shown, the reviewer never |

**Boundaries.**
- **Who.** A signed-in user with an active, verified account and a handle. Visitors, suspended accounts and `service_role` can't call them.
- **What a submitter can set.** Required: platform, a physical format the platform has, and a region, which may be "unknown". Optional: the edition and its type, variant, product code and barcode (unverified evidence), title on the package, publisher, number of discs or cartridges, packaging, release year, listed pieces (inserts, maps, artwork, other) and a note. Never: a status, verification, a slug, a merge, the "region unknown" confirmation, media playability, a submitter, or anything staff-only. An unknown region stays unconfirmed, so the existing publication rule still needs an editor to confirm it.
- **Physical only.** The format must be one of the platform's physical formats, and the submitter confirms a physical game release: not a download code, an empty box or a manual alone. Media playability stays unknown, so a download-only product can't be declared.
- **Hidden records stay hidden.** An unpublished game reads exactly like a missing one. Someone else's identical pending submission isn't checked or revealed; review deduplicates. A pairing that already exists, in any state and from anyone, is reused as it is, and the answer is the same as when it's created. Whether a submission created its pairing is stored, but never returned. Nor can it be read afterwards: only catalog editors read an unpublished pairing, so its maker sees it exactly as a reuser does (`20261112100200_m7a_pairing_visibility.sql`, found in the pre-PR review). Before that fix, the M5 policy let a submitter read pairings they made, so not seeing one after submitting meant someone else's hidden pairing existed.
- **The review record has no client grant.** Not even the submitter reads it directly, so staff columns can't leak through a read policy.
- **The limit.** 10 submissions per user in any rolling 24 hours, withdrawn ones included; edits don't count. A per-user lock, then a count in its own statement, so concurrent submissions can't pass it.
- **Atomic.** Each function is one transaction: a submission that fails partway leaves nothing behind.

**Withdrawing.** Only an unreviewed submission, and never while a copy is linked to its release, so a copy is never removed implicitly. It deletes the release and its pieces, and the pairing and game only when they're the caller's own unreviewed records and nothing else uses them, so a shared or someone else's record is never deleted. Each is locked before that check. The request stays, as `withdrawn`, with a snapshot of what was submitted, and an audit row records it.

**Review.** Once a request is in review its submitter can't change or withdraw it. After changes are requested they can change it again, and withdraw it, then send it back; a rejected submission is read-only, and can be resubmitted as a new, linked request. See [Catalog review (M7b-1)](#catalog-review-m7b-1).

**Copy data through merges.** Release merges must never silently delete user-owned collection information. The M6 trigger `drop_unlisted_components`, which deleted a copy's records of pieces its new release doesn't list, was removed in M7b-2a, before anything moves copies between releases: records stay as "no longer listed" and are removed only by the owner (`remove_components`). See [Relinking copies (M7b-2a)](#relinking-copies-m7b-2a). Submitted pieces use the same kind and label identity as catalog pieces, and copies record pieces by kind and label, not by catalog row id, so those records stay meaningful after a merge.

**When the submitter's account is deleted.** The foreign keys set `submitted_by` to null on the request and on the pending game, pairing and release, and cascade the account's copies away. Nothing is left that breaks a rule:
- `releases_submitter_cleared` allows a null submitter on an unpublished release, and the pending-submission key ignores rows without one.
- The records are readable only by catalog editors. Nobody else can attach a copy (`can_use_release()` needs the submitter), and nobody can change or withdraw the request, because every submitter function matches `submitted_by` to the caller.
- The request keeps its history and its snapshot.

How review handles these "unowned" submissions (M7b-1; M7b-2 adds exclusion and merging):
- **Self-review.** The reviewer is compared with the request's `submitted_by`, not the catalog rows' (publication clears those), using `is not distinct from`. A null submitter is no conflict: a deleted account can't review. A plain `=` or `<>` would return null and silently allow or refuse, depending on how it's written; pgTAP and a mutation check the null case.
- **Outcomes.** Approve (with an editor's corrections) or reject, as for any submission. "Changes requested" is refused, since nobody can answer it.
- **Notifications.** Skipped: there's no recipient.
- **Copies.** None exist, so a rejection has none to keep.
- **Shared pairings.** Rejection never touches a pairing; exclusion in M7b-2 must keep one that another release uses, as withdrawal does.
- **Queue.** It shows them as from a deleted account, never with a guessed name.

**Personal data in submissions (for D10 and the account-deletion workflow).** What outlives an account today:
- the request's free-text note (`reason`) and its snapshot (`details`), including free-text fields such as edition, packaging, publisher, title on the package and piece labels, any of which a person could fill with personal information;
- the same free text in the pending catalog rows;
- creation and update times;
- the editors' notes to the submitter (`reviewer_note`), which may quote what they sent;
- audit rows (`catalog_submission_created`, `_updated`, `_withdrawn`, `_resubmitted`), whose `actor_id` is the deleted account's id and whose metadata names the request. They have no foreign key by design, so they still link that id to the submission. The id is pseudonymous, but it's personal data wherever it can be matched to the person, for example in backups or server logs.

Withdrawn requests are kept too, and a user can't delete their own submission history. None of this is decided yet. Before real user data is processed (A2, D10, M4-D10), the retention policy must say how long requests and their notes are kept, whether account deletion clears `reason` or the audit `actor_id`, and how an erasure request reaches submission notes. M7a and M7b-1 deliberately change none of it, and add no new personal field. The submitter's notifications are deleted with their account (M4-D4). This is a production-launch blocker, not an M7b blocker: see [Legal and age blockers](#legal-and-age-blockers).

**Tested by:**
- `22_catalog_submissions.test.sql`: who can submit, every field rule, the visibility matrix, hidden records, shared pairings, copies of a pending release, withdrawal, edits, locking after review starts, the limit, rollback and the record outliving the account;
- `scripts/db-submission-checks.mjs` (the API boundary, and 15 concurrent submissions of which exactly 10 are accepted);
- `npm run submissions:test` and `npm run app:submission-checks` (the built app over HTTP);
- the `m7a` suite in `scripts/security-mutations.mjs`.

## Catalog review (M7b-1)

Catalog editors review submissions: they start a review, correct the records, then approve (verify and publish), ask for changes or reject. A submitter answers requested changes, and may resubmit a rejected submission. Merging, exclusion, restoration and relinking copies come with M7b-2.

**Who.** Active catalog editors and administrators only, through `private.begin_catalog_edit()` like every M5a editor function: the shared staff lock, the active-role check, then the caller's profile. Visitors, collectors, moderators, suspended or revoked editors and `service_role` can't review. The app's review pages (`/review` until M8d, now `/admin/catalog`) show anyone else the same unavailable page as an address that doesn't exist, and only editors see what the page is.

**Functions.** All `SECURITY DEFINER` with an empty `search_path`, executable by `authenticated` only, and checking the role themselves. The review record still has no client grant.

| Function | Does |
| --- | --- |
| `get_submission_queue(status, after, limit)` | The queue, oldest first. The submitter appears as a handle and account status, or as a deleted account; never an email or anything from a collection |
| `get_submission_review(id)` | One submission: the request, the records as they are now with the revisions approval needs, its earlier and later rounds, and possible duplicates across the whole catalog, published or not: releases of the same game and platform, the same product code or barcode, and games with a similar title. Editors only |
| `start_submission_review(id, version, reason)` | Open to in review. The release, and a new game, become `under_review`, and the submitter can no longer change or withdraw it |
| `approve_submission(id, version, release revision, game revision, reason, note)` | Marks the request approved, then verifies and publishes with the M5 functions at the revisions the editor reviewed, so every publication rule applies: an edition, a medium count, and an unknown region confirmed by an editor. A new game needs its revision too. An identical published release gets `already published` |
| `request_submission_changes(id, version, note, reason)` | Back to the submitter with a note; the records return to unverified, and the snapshot becomes the record as it is now, with any corrections, so the submitter's edit can't undo them. Refused for a deleted account |
| `reject_submission(id, version, reason, note)` | For a genuine physical product whose data or evidence isn't good enough. The release stays, as rejected, and so do the submitter's copies, shown as not approved. A new game is rejected too, unless another release of it is pending or published. Nothing is deleted, and a shared pairing is untouched |
| `resubmit_my_submission(id, note)` | The submitter's: after changes were requested, the same request, not counted again; after a rejection, a new request linked by `previous_request_id`, which counts toward the daily limit (product owner decision 3). Only the latest request of a chain can be resubmitted |
| `can_review_submissions()` | Whether the caller may review, for the account menu |

Corrections use the existing, audited M5a editor functions (`update_release`, `update_game`, `set_release_components`), and only while the request is in review (decision 4). The review page has forms for the release's details, a new game's title, type and year, and the listed pieces. The pieces form uses the submission form's kinds, name length, quantities and limit of 30, and isn't offered when the release lists a kind it can't show, such as game media, so saving never drops one. **Accepted limitation:** the form shows at most 30 pieces, the submission limit, while `set_release_components` allows 50; a release with more is changed through the editor function directly. Removing a listed piece never touches a collector's copy: copies record pieces by kind and label, so the record stays, as no longer listed (M6d follow-up).

**No self-review.** Every review action refuses a caller who is the request's `submitted_by`, which the request keeps after publication clears it from the catalog rows. It's compared with `is not distinct from`: a null submitter, from a deleted account, is no conflict, because a deleted account can't review. On top of that, the guard below refuses verifying or publishing a game or release to anyone who ever submitted it, by the permanent request history, whatever happened to the request since: withdrawn, rejected or resubmitted.

**No bypass.** Found while building M7b-1: the M5 functions verify and publish any unpublished record, so an editor could have published a submission, their own included, without a review. The trigger `private.guard_submitted_record()` runs before every update of `games` and `releases`:
- Verifying or publishing a record is refused while a review request for it is active (open, in review or changes requested), whoever asks. Approval marks its request approved first, then publishes, so approving is the only way.
- It's refused to anyone who submitted the record, as above.
- While a request is active, a signed-in caller may change the record only as its submitter while it's theirs to change, and never to confirm an unknown region, or as an editor while it's in review.
- Sessions that aren't a client role, such as tests and operators, skip only the caller rules, never the first two.
A trigger covers every write path: the M5 functions, imports, and anything added later.

**Stale pages.** The request has a `version` that any change raises, including an account deletion clearing its submitter. Every action needs it, and approval also needs the M5b revisions of the release and a new game. A stale page gets `request conflict` or `record changed`, and nothing changes. The app's correction forms also refuse a record that changed since the page was read.

**Locks.** Always in this order: the staff lock, profiles (the caller's, then the submitter's), the request, the game, the release, the platform pairing. Account deletion locks the profile first, so a review and a deletion wait for each other rather than deadlock. Two M7a fixes, made in M7b-1:
- `begin_submission` now locks the caller's profile first, as the editor functions do.
- `lock_open_submission` now locks the game before the release. Withdrawal used to lock the release, the pairing and then the game, the reverse of `publish_release`, so a withdrawal and an approval on the same game and pairing could deadlock.
The M6 collection functions lock only the owner's copies and take no review row, so they needed no change.

**One active request per release.** A unique index, `catalog_change_requests_active_release_key`, allows at most one open, in-review or changes-requested request per release.

**Submissions from deleted accounts.** They stay in the queue, shown as from a deleted account. They can be started, corrected, approved or rejected; "changes requested" is refused (`submitter unavailable`), since nobody could answer. Nobody is notified. The account's copies were deleted with it, and nobody else can attach one, so there are none to keep or move.

**Notifications.** A `catalog_submission` notice tells the submitter their submission was published, sent back for changes, or rejected. Like a moderation notice it has no actor, so the reviewer is never named, and its data is only the status and the submission's id; the `notifications_shape` constraint enforces that. It's always on: the preferences can't hold this type. The note to the submitter is read on the submission's page; the editor's reason stays in the audit log. Starting a review doesn't notify. The app's notifications page is still a placeholder, so for now the submission's page is where the outcome shows.

**Audit.** `catalog_submission_review_started`, `_approved`, `_changes_requested`, `_rejected` (with the editor's reason) and `catalog_submission_resubmitted`, besides the M5 rows for each correction, verification and publication.

**Imports and private submissions.** Imports never match, change or take over a collector's pending submission. See [Catalog import](#catalog-import).

**Not in M7b-1.** Merging, exclusion, restoration and owners relinking copies: M7b-2.

**Tested by:**
- `23_catalog_review.test.sql`: who may review, the queue and review page, starting, the bypass, approval and its rules, requested changes and answers, rejection and resubmission, the limit on resubmissions, self-review including after a withdrawal, deleted accounts, and the notification shape;
- `scripts/db-review-checks.mjs`: the API boundary, and races: two editors approving at once, approval against rejection, concurrent corrections, a review against a withdrawal and against an edit, a review against an account deletion through Auth, and a withdrawal against an approval on the same game and pairing;
- `npm run review:test` and `npm run app:review-checks` (the built app over HTTP, without JavaScript);
- the `m7b1` suite in `scripts/security-mutations.mjs`.

## Relinking copies (M7b-2a)

The first part of M7b-2: copies keep every piece record when their release changes, no copy can be added or moved to a release whose status is changing at the same moment, and owners move their own copies to another release of the same platform. Exclusion and restoration (M7b-2b) and merging (M7b-2c) build on this. Migration: `20261113100000_m7b2a_relink.sql`.

**Piece records are kept.** The M6 trigger `drop_unlisted_components` deleted a copy's records of pieces its new release doesn't list whenever its release changed. It's removed, before anything moves copies. A copy keeps every record, with its condition and timestamps; nothing identifies a record but its copy, kind and label, so nothing else can change. A record of a piece the new release also lists matches it; the rest show as no longer listed (M6d), and only the owner removes them, through `update_collection_item`'s `remove_components`. Recording a new piece still needs it to be listed.

**The late release check.** Before, adding a copy was checked by the insert policy, which reads the release's status from the statement's snapshot, and by the foreign key, which takes only `FOR KEY SHARE`. An update of a release's status takes `FOR NO KEY UPDATE`, which doesn't conflict with `FOR KEY SHARE`, so a copy could land on a release whose status had just changed. Two triggers on `collection_items` now close that:
- `check_copy_release` (insert) locks the owner's profile, then the release, `FOR SHARE`;
- `check_copy_release_move` (a change of `release_id`) locks the new release `FOR SHARE`.

`FOR SHARE` conflicts with every update of the release row, so whichever transaction commits first is seen by the other: a status change waits for a copy being added and then finds it, or the copy waits and is refused. After the lock, the release must be usable by the copy's owner: published, or the owner's own submission that's pending or not approved, never merged or excluded. The check uses the copy's owner, not the caller, so it holds for a staff merge too. A locking read needs `UPDATE` privilege, which clients don't have on releases, so these trigger functions run as their owner; they read and lock only the release named by the row being written, and clients can't call them. Deterministic tests in `db-relink-checks.mjs` hold one session's change open, confirm the other is waiting on a lock, then commit.

**Lock order.** Profiles, then releases (by id), then copies. Adding a copy takes, in trigger order, the owner's profile, its release, then M6's per-owner collection lock, which only other additions by that owner take. Status changes lock their release `FOR UPDATE`, and M7b-2b and M7b-2c will lock releases before any copy. Locking the owner's profile first means an account deletion, which locks the profile and then clears `submitted_by` on their releases, waits for a copy being added rather than deadlocking with it.

**Relinking.** `relink_my_copy(item, release)` moves the caller's own copy:
- only an active owner; another user's copy reads as `item unavailable`;
- to a release the caller may use, on the same platform. A release they can't use, such as someone else's pending submission, reads exactly like one that doesn't exist, and its platform is never compared;
- active, not-approved and preserved copies alike; a preserved copy becomes active again, through the M6 guard, only when the move succeeds;
- moving to the release it's already on changes nothing, not even `updated_at`;
- everything else stays: the copy's id, conditions, when it was added, private details and piece records.

It locks the caller's profile, then both releases `FOR SHARE` in id order, then the copy, so it waits for a merge or exclusion of either release rather than deadlocking with one.

**Why a definer function.** Clients have no grant to change a copy's `release_id`, and that stays so. A column grant with the existing policies would have kept M6 free of privileged functions, but it would let any client change `release_id` directly, guarded only by the policies, and invite future columns into the same path. The dedicated `SECURITY DEFINER` function changes that one column after its own checks, with an empty `search_path`, executable by `authenticated` only; every trigger still runs. Tests prove clients still can't change `release_id`, `record_status` or `owner_id` directly. Owners' own relinks aren't audited, like any change to one's own collection.

**Defense in depth.** The relink function and the late check both refuse an unusable release. A mutation that weakens only the function's own check is masked by the trigger, so the mutation suite tests the trigger directly, through superuser writes that bypass the function.

**App.** The copy's page has "Move to another release": the game's other releases for the copy's platform, or a search for another game, then a confirmation naming both releases and what's kept. It works without JavaScript. A preserved copy explains that it's kept privately and opens the move flow; it offers no edit form and no removal of piece records, which the M6 guards refuse on a preserved copy, only moving or removing the copy.

**The preserved copy's platform.** A copy stores no platform of its own, and catalog RLS hides an excluded release from its owner, so until M7b-2b the move search couldn't be limited to it. M7b-2b's owner read path gives the platform without weakening RLS, and the picker is limited to it; see [Excluding and restoring releases (M7b-2b)](#excluding-and-restoring-releases-m7b-2b). The database still refuses a relink to another platform.

**Tested by:**
- `25_copy_relink.test.sql` (who can relink, which targets, preservation compared before and after, not-approved and preserved copies, the late check through direct writes);
- `21_collection.test.sql`, updated: moving a copy keeps its piece records;
- `scripts/db-relink-checks.mjs` (the API boundary, and deterministic races between adding or moving a copy and a status change, and an account deletion);
- `npm run collection:test` and `npm run app:relink-checks`;
- the `m7b2a` suite, and an `m6` rerun.

## Excluding and restoring releases (M7b-2b)

The second part of M7b-2, approved with decisions D1 to D12 and the lock-order correction. Catalog editors exclude a release that is outside the physical-only scope; every copy of it is kept privately, nothing is deleted, and another administrator can restore it exactly as it was. Merging (M7b-2c) builds on this. Migrations: `20261114100000_m7b2b_exclusion_types.sql`, `20261114100100_m7b2b_exclusion.sql`, `20261114100200_m7b2b_preserved_reads.sql`.

**Who.** `get_exclusion_preview` and `exclude_release` need an active catalog editor or administrator (D6) who submitted neither the release nor a game the exclusion would take with it (D5). `restore_exclusion`, `get_exclusions` and `get_exclusion` need an active administrator, and restoring refuses the administrator who excluded it and anyone who submitted any of it (D5). With only one administrator, their own exclusions can't be restored until there's another. Every check is in the database functions, which are `SECURITY DEFINER` with an empty `search_path` and executable by `authenticated` only; the pages only show what they allow.

**What can be excluded.** A published, pending (unverified or under review, whether its request is open, in review or awaiting changes) or rejected release. Not an excluded or merged one, and not one that other releases were merged into (D10).

**The cascade (D1, D2).** The publication rules must still hold afterwards, so excluding a release also excludes:
- its pairing, if no other published release is on it;
- its game, if that was the game's last published physical release, its own or through a compilation;
- the games a compilation contains that are cataloged only through this release;
- for a submission, a game it made that nothing else uses, as rejection treats it.

An excluded pairing isn't a trap: `publish_release` publishes the pairing again with the next release on it. An excluded game refuses new submissions, so the exclusion is refused while another submission of a game it would exclude is pending or rejected ('exclusion blocked'), and the editor reviews those first.

**Acknowledgement and the token (D12).** The preview lists the copies and owners affected, every cascaded record by name, and anything blocking it, with a token: an MD5 of the release's id, status and revision, the submission it would close and its version, the whole cascade and the number of blockers. `exclude_release` recomputes the plan under its locks; a different token is 'preview stale'. Copy and owner counts aren't in the token, so a collector adding a copy doesn't invalidate the preview. Copies and the cascade each need their own acknowledgement ('acknowledgement required').

**What it changes, in one transaction.** The submission's request becomes `excluded` first (the M7b-1 guard refuses changing a record whose submission is active), with the owner note as its reviewer note; then the release and cascaded records become `excluded`; then every active copy on the release becomes `invalid_preserved`, with `invalidated_at` set to the exclusion's time. Nothing else about a copy changes, its private details and piece records included, and `updated_at` is kept: the new `set_copy_updated_at` trigger leaves it when only the preservation status changes. A preserved copy stays read-only, private notes included (D9), until it's relinked or restored.

**Records.** `private.catalog_exclusions` keeps each exclusion as history: the release's previous status, the request's fields before, each cascaded record's previous status, the reason code, the owner note, the staff reason, the counts, a version, and the restoration. Staff ids are plain values, as in the audit log, so an account deletion never changes or locks them. `private.catalog_exclusion_copies` lists exactly the copies the exclusion preserved; a row goes when its copy is deleted. Clients can't read either.

**Reasons (D7).** A fixed reason code that owners see (`download_code`, `game_key_card`, `installer_only`, `no_game_data`, `not_physical_release`, `other`), a required staff reason kept in the record and the audit log, and an optional note to owners of up to 1,000 characters.

**Notifications (D8).** Once per affected person per event, never naming who acted: the submitter by their submission (`catalog_submission`, status `excluded`), every other owner by their copies (`catalog_exclusion`, with the count). A unique index on recipient, exclusion and status makes a second notice of the same event impossible. Restoring notifies each owner whose copies came back, and the submitter. The notifications page is still a placeholder; My Collection shows a banner and the "kept privately" filter.

**Audit.** `catalog_release_excluded` and `catalog_exclusion_restored` rows, with the staff member, their reason, the exclusion's id and counts, and no owner ids.

**Restoring (D4).** Exactly the previous statuses, the request's fields included, if:
- the exclusion isn't restored yet, at the version the administrator read;
- every record it changed is still excluded ('exclusion changed' otherwise): excluded records can't be edited, so a status is enough to tell;
- the publication rules would hold: a published release needs its game and pairing published, as they are or as this restores them, and a submission can't come back under a game since excluded or merged ('restore blocked').

Only copies that this exclusion recorded, that are still on the release, still `invalid_preserved` and still carry the exclusion's `invalidated_at`, become active again. Restoration never moves a copy: one its owner relinked stays where it is, one they removed stays removed, and one preserved by anything else is untouched. A reviewer whose account is gone stays null.

**Publication rules, both directions (D2).** `check_catalog_publication`, checked at commit, now also checks that nothing of an unpublished game or pairing stays published, and that every published game a compilation contains still has a published physical release. A violation rolls the whole transaction back: catalog changes, copies, the exclusion record, notifications and audit rows.

**Lock order (approved).** Profiles first, `FOR KEY SHARE`: the caller (as every editor function does), then, in id order, every profile the rows about to be locked refer to (submitters and verifiers of the release, its game and contained games, the pairing's submitter, the request's submitter and reviewer) and every owner of an active copy. Then catalog rows: the release's submission requests, games by id (the release's game and the games it contains), the release, the pairing; then copies by id. Account deletion locks a profile and then clears its id from catalog rows (`submitted_by`, `verified_by`, `reviewed_by`), so waiting for a profile while holding a catalog row could deadlock with it. After the catalog locks, references and owners are read again, and a profile not locked before is locked with `NOWAIT`: if that would wait, the call fails with 'request conflict' and nothing is kept. That happens only if a copy was added, or a reviewer changed, in the moment between the first read and the locks, while that person's account is being deleted. Suspensions take the staff-changes lock exclusively, which exclusion holds shared, so they can't be in progress then. Restoration takes the same order, with the exclusion record before the requests; its copies are a recorded set that can only shrink, so it finds no new owners. Nested writes take no other profile locks: notifications' foreign keys use the owner locks already held, the records' staff ids have no foreign keys, and no trigger on the rows written locks a profile.

**What owners read (D3).** Catalog RLS is unchanged: an excluded release stays readable only by catalog editors. `get_my_preserved_release` and `get_my_preserved_titles` read past it for one purpose, and only for the caller's own copy that is `invalid_preserved` and on an excluded release: the release's platform, region, edition, variant, local title, format, media count, packaging, product code and barcode, the pieces it listed, the game's title (and slug while the game is published), and the exclusion's reason code, note and date. Never who submitted, verified or excluded it, evidence, provenance, field locks, the staff reason, other owners or the audit log. Another user's copy, or a copy relinked away or removed, reads exactly like one that doesn't exist. Titles are read at most 100 at a time, by copy id. The copy's page uses the platform to limit the move picker, which M7b-2a deferred.

**Performance (D11).** Measured locally: excluding a release with 2,000 copies of 500 owners takes about 265 ms, and the commit-time checks 3 ms; restoring it, 183 ms. Meanwhile copies are added to other releases without waiting; a copy added to the release being excluded waits for the commit and is refused. `npm run db:exclusion-benchmark` repeats it.

**Tested by:**
- `26_release_exclusion.test.sql` and `27_exclusion_restore.test.sql`;
- `scripts/db-exclusion-checks.mjs`: the API boundary, and deterministic races against account deletions (an owner who verified the release, a reviewer, an account with several references, during a restoration), a review decision, a new owner's copy, the `NOWAIT` conflict and its retry, a rollback at commit, relinking, a second exclusion and a second restoration;
- `npm run exclusion:test` and `npm run app:exclusion-checks`;
- the `m7b2b` suite.

**Retention.** Exclusion records keep staff ids, the staff reason and the owner note, and `previous_request` keeps a reviewer's id even after their account is deleted, as the audit log does. Rows of `catalog_exclusion_copies` go with their copies. Nothing is deleted by age; the retention policy is still a production-launch blocker (A2, D10, M4-D10).

## Merging releases (M7b-2c)

The third part of M7b-2, approved with decisions D1 to D15 and the M7b-2c safeguards. A duplicate release is merged into a published release of the same platform and physical format: its copies move there with everything their owners recorded, and the duplicate stays as history. Nothing is deleted, the release kept is never changed, and there is no unmerge. Migrations: `20261115100000_m7b2c_merge_types.sql`, `20261115100100_m7b2c_merge_privacy.sql`, `20261115100200_m7b2c_merge.sql`.

**Merged releases are public only if they were published (D3).** Before M7b-2c, every `merged` release was readable by anyone, with its pieces, markets and hardware requirements. M7b-2c merges unpublished submissions too, so `releases.merged_publicly` records whether a release was published when merged, and the read policies and `can_read_release` allow a merged release only with it. Every other merged release is readable only by catalog editors; its submitter follows it through their submission. The change came first, in its own migration, and `28_merge_privacy.test.sql` tested it before any merge function existed: rows, pieces, markets, hardware, counts, search, the picker, adding and moving copies, the submission reads, the redirect and the errors they give are the same as for an id that doesn't exist. No release was merged before, so nothing that was readable became hidden. Merged games keep their M5 policy: M7b-2c merges no games.

**Who (D6).** `get_merge_preview`, `get_merge_candidates`, `get_merges` and `get_merge` need an active catalog editor or administrator. `merge_release` needs an active administrator for a published source, and an active catalog editor otherwise. Never someone who submitted either release, or a game either is on, by the permanent submission history as well as `submitted_by` ('own submission'). Every function is `SECURITY DEFINER` with an empty `search_path`, executable by `authenticated` only, and checks the caller itself.

**What can be merged (D1, D2, D4).** The source is a published release, an unpublished submission whose review has started, or an unverified release with no submission, such as an import's. Not a rejected, excluded or merged one. The target is a published release that isn't the source. Platform and physical format must match: a mismatch always blocks. A published source stays within its game; a submission may go to another game's release, and a game it created that nothing else uses is then retired as `reject_submission` does. Also blocking: a submission not in review, a preserved copy on the source (merging would reactivate it, D7), and an active exclusion of either release or of the games and pairings it took (D8).

**Differences (D5, safeguard 2).** `private.merge_fields` lists what's compared: the game, region (and whether it's confirmed unknown), edition and its kind, variant, product code, barcode, local title, publisher, media count and playability, packaging, languages, ratings, the release date and its precision, the listed pieces, the markets and the hardware requirements. The preview lists every field that differs with both values, flagging game, region, edition, product code, barcode and media count. `merge_release` takes the differing fields by name in `p_acknowledged`, exactly those and no others, and `p_acknowledge_copies` when copies move ('acknowledgement required'). The target isn't changed: an editor who wants a value from the source edits the target first, through the M5 functions.

**The token.** An MD5 of both releases' ids, statuses and revisions, the submission and its version, the merge's kind, every difference with both values, the blockers, the releases and submissions to repoint, the game to retire and the references to move. So an acknowledgement is tied to the values the editor saw, including those no release revision covers, such as a game's title. Copy and owner counts aren't in it, as for exclusions.

**What it changes, in one transaction.** The source's submission becomes `merged` first, with `merged_into_release_id`, the reviewer and the note to owners as its reviewer note (the M7b-1 guard refuses changes to a record whose submission is active). Submissions that pointed at the source point at the target. The source becomes `merged`, with `merged_into_id` and `merged_publicly` as it was published, its submitter cleared as for publication. Releases merged into the source point at the target, so redirects are one step and there are no chains (D9); a merged release can't be a source or a target, so there are no cycles. A retired game changes status. External references are recorded, then moved. Copies are recorded, then moved: conditions, private details and every piece record stay, pieces the target doesn't list show as no longer listed, and `updated_at` stays (D12: `set_copy_updated_at` keeps it for a move that this transaction's merge recorded, which no client can write). An owner's copies of both releases are all kept (D10). Then the notices and the audit row. The publication rules run at commit, and a failure rolls everything back.

**Records (D11).** `private.catalog_merges` keeps each merge: both releases and games, the kind, who merged it and when, both reasons, the source's previous status and revision, the submission's fields before, every acknowledged difference, the releases and submissions repointed, the game retired and the counts. `private.catalog_merge_copies` lists exactly the copies moved; a row goes when its copy is deleted. `private.catalog_merge_references` records every external reference moved: its id, provider, type and external id, both releases, and whether the target already had a reference from that provider. Triggers refuse any change to these records, except a copy's row going with the copy. Clients can't read any of them. Together they hold what an administrator-controlled unmerge would need; none is built.

**External references (safeguard 4).** Each external id stays unique and names one release, now the target. A target with its own reference from the same provider keeps it: both are kept, and the record says so. Import records (`provider_records.matched_release_id`), evidence, markets, hardware requirements, listed pieces and field locks stay on the source as history.

**Exclusions (D8, safeguard 5).** An active exclusion blocks; restore it first. A restored exclusion stays as it was, and a merged release can't be restored again: `restore_blocker` refuses a record that's no longer excluded. A merge target has a release merged into it, which M7b-2b's D10 already makes block excluding it.

**Notifications (D13).** Once per affected person per merge, never naming who acted: the submitter by their submission (`catalog_submission`, status `merged`), every other owner by their copies (`catalog_merge`, with the count). A unique index on recipient, merge and status makes a second notice impossible. My Collection shows a banner for merge notices from the last 30 days; the notifications page is still a placeholder.

**Audit.** A `catalog_release_merged` row, with the staff member, their reason, the merge's id, the target, the kind and counts, and no owner ids.

**Redirects (D14).** `resolve_merged_release`, for anyone, gives the release a merged release was merged into, and its game's address, only through releases merged while published and only to a public release; anything else is null, as for an unknown id. The game page asks only when the release in its address isn't shown, uncached, and redirects. The public catalog's cached reads carry the `catalog` cache tag, and the merge action expires it, so every page and list read after a merge, cached before or not, shows the catalog as it is; a page already open in a browser shows the merged release until reloaded, and the database refuses adding or moving a copy to it ('release unavailable'). A merge made outside the app's action (directly through the API) leaves the cache to expire on its own, within minutes.

**Known limitation: redirects aren't HTTP 308.** Inside the game page's streamed boundary, Next.js sends the redirect as a client-side redirect (a refresh tag with the target), as it does for a merged game. Browsers follow it; crawlers may treat it as a soft redirect. A 308 would need the proxy to query the database on every release link, which isn't worth it. It reveals nothing: a release merged while unpublished gets the same page, title and headers as an unknown id. Not a production security blocker.

**Lock order (safeguard 3, audited before the merge function was written).** Profiles first, `FOR KEY SHARE` in id order: the caller, the submitters and verifiers of both releases and their games, the pairings' submitters, the submitter and reviewer of the source's open submission and of submissions merged into it, the verifiers of releases merged into it, and every owner of a copy on it. Then catalog rows: those submissions by id, both games by id, the releases by id (the source and those merged into it `FOR UPDATE`, the target `FOR SHARE`, as relinking takes it), both pairings; then copies by id, then external references. Profile references are read again after the catalog locks, and a profile found then is locked `NOWAIT`, or the call fails with the retryable 'request conflict'. The order matches every other path: account deletion locks a profile before clearing it from catalog rows; review, withdrawal, publication, exclusion and restoration lock games before releases; relinking locks releases by id before its copy; adding a copy locks the release `FOR SHARE` after the owner's profile; imports lock a release by its external reference before anything else. No cycle was found.

**Performance.** Measured locally: merging a release with 2,000 copies of 500 owners takes about 374 ms, and the commit-time checks 3 ms. Meanwhile copies are added to other releases without waiting; a copy added to the release being merged waits for the commit and is refused. `npm run db:merge-benchmark` repeats it.

**Tested by:**
- `28_merge_privacy.test.sql`, before the merge function existed, and `29_release_merge.test.sql`;
- `scripts/db-merge-checks.mjs`: the API boundary, and deterministic races against account deletions (a copy owner who verified the source, the submitter, the reviewer), exclusions of the target and of the source, a restoration on the same game, a review decision, relinking, a new owner's copy and the `NOWAIT` retry, crossing merges, a merge into a source being merged, an import holding the source, and a failure at commit. Each merge session sets a short `lock_timeout`, so a wrong wait fails a named check in seconds;
- `npm run merge:test` and `npm run app:merge-checks`;
- the `m7b2c` suite.

**Retention.** Merge records keep staff ids, the staff reason and the note to owners, and the submission's fields before keep a reviewer's id after their account is deleted, as the audit log does. A moved copy's row goes with the copy. Nothing is deleted by age; the retention policy is still a production-launch blocker (A2, D10, M4-D10).

## The Owner (M8)

M8, the Superadmin Foundation, approved with decisions D1 to D19 (cited in M8 code and documents without a prefix; see [ADR-055](architecture-decisions.md#adr-055-the-owner-is-a-protected-record-its-authority-needs-mature-mfa-and-recovery-is-an-audited-operator-procedure)). Migrations: `20261116100000_m8a_owner_types.sql`, `20261116100100_m8a_owner.sql`, `20261116200000_m8b_mfa.sql`, `20261117100000_m8c_staff_authority.sql` and `20261118100000_m8d_admin.sql`. The operator procedures are in the [Owner recovery and succession runbook](../operations/owner-recovery-runbook.md).

**The Owner is a record, not a role (D1).** `private.platform_owner` has at most one row: its key can only be `true`. Once assigned, it can't be deleted or truncated, and the account it names changes only inside a transfer or a recovery, which set a transaction-local flag that the row's trigger requires. Every change of hands increases its `version`. There's no `owner` value in `staff_role`, and nothing reads ownership from a token or metadata. No API role has any privilege on the table.

**Identity is separate from eligibility (A1).**

| Helper | True when | Used for |
| --- | --- | --- |
| `private.is_designated_owner(user)` | The Owner record names this account. Nothing else is checked | Every protection |
| `private.owner_authority_refusal()` | Returns null when the caller is the designated Owner, in good standing, in a live verified session, with **two mature TOTP factors**, no recovery pending and a verification in the last 10 minutes. Otherwise the reason: `owner_only`, `mfa_required`, `owner_ineligible`, `recovery_pending` or `reauthentication_required` | Only to allow Owner-only actions |
| `private.can_exercise_owner_authority()` | `owner_authority_refusal()` is null | The same |
| `private.account_standing(user)` | Returns null when the Auth user exists, isn't soft-deleted or banned, has a verified email, and the profile is active with a handle. Otherwise why not, including `auth_contract_broken` | Eligibility, transfer and recovery targets |

**Losing eligibility never removes protection.** An Owner who lost a factor, was suspended by an operator, or whose Auth account is damaged is still fully protected. Owner authority returns only when every condition holds again. While one factor and a live verified session remain, the Owner keeps the ordinary administrator abilities, and can enroll a replacement, which then matures for 24 hours (D13).

**Protections (D12), all keyed on designated ownership:**

| Layer | What it refuses |
| --- | --- |
| `protect_owner_profile` trigger on `profiles` | Deleting the Owner's profile by any path: the Auth Admin API, the cascade from `auth.users`, or SQL. Also truncating `profiles`. Otherwise it closes the deleted account's pending transfers and recoveries |
| `platform_owner.user_id` foreign key, `on delete restrict` | The same deletion, even with user triggers disabled |
| `protect_owner_status` trigger | Changing the Owner's `account_status`, except through `private.operator_set_owner_status`. Nobody can suspend the Owner from the app, the Owner included |
| `protect_owner_admin_role` trigger on `staff_roles` | Removing or changing the Owner's administrator role, and truncating `staff_roles` while an Owner exists |
| `public.account_deletion_blocked(user)` | Checked by the server's account deletion, for `service_role` only, before anything (storage included) is touched |
| `private.owner_integrity()` | Reports anything wrong, for operators and tests. It returns findings rather than failing, even if Auth's tables change |
| The staff functions | Refuse any change to the Owner with `owner_protected`, audited as `owner_protection_refused` |

The layers are tested in `30_owner.test.sql` and `scripts/db-owner-checks.mjs`, through each supported deletion path: Auth's Admin API, SQL on `auth.users` and `profiles`, the server's account deletion, and truncation. Each layer has its own mutation in the `m8` suite, so each is shown to matter on its own.

**What these protections don't cover:** `postgres` and superusers can disable triggers or use replica mode. The foreign key still holds against a disabled user trigger, but not against someone who drops it. See [Infrastructure limitations](../operations/owner-recovery-runbook.md#infrastructure-limitations).

**Assignment (D2)** is an operator step, `private.assign_initial_owner(handle, approval)`, executable by `postgres` only. It refuses when an Owner exists, when the account isn't in good standing, or with fewer than two verified TOTP factors. It grants `admin` if needed and writes `owner_assigned`. There's no endpoint, no automatic Owner, and no hidden second Owner. No real Owner has been assigned. Tests assign a temporary one on the local stack only, through `scripts/lib/test-owner.mjs`, which refuses unless the API is on loopback, and remove it after.

**Ownership transfer (D5)** is two steps, both in `/admin/ownership`:
1. The Owner, with Owner authority, offers ownership to another administrator in good standing with two verified factors (`start_ownership_transfer`). One transfer can be pending at a time. It expires after 72 hours.
2. The target accepts within 72 hours, from a session verified in the last 10 minutes (`accept_ownership_transfer`). Everything is checked again under the locks: still pending and unexpired, offered by the current Owner, no recovery pending, and the target still eligible. Ownership moves, and the successor and succession document are cleared. **The previous Owner stays an administrator.**

The Owner cancels with a fresh verification; the target declines from a verified session (`cancel_ownership_transfer`). A pending transfer is cancelled when its target is suspended, loses the administrator role or is deleted, or when a recovery starts, each audited. Ownership is never in a token: every check reads `platform_owner` under the staff lock, so a previous Owner's session gains nothing after a transfer.

**Succession (D14, D6a).** The Owner may designate another administrator in good standing as successor (`set_owner_successor`). It's visible to every administrator and gives nothing; it's cleared if they lose the administrator role. The Owner may also register the SHA-256 fingerprint of a signed succession document kept outside the database by two custodians (`register_succession_document`). Administrators see only whether one is registered. Both need Owner authority and a fresh verification.

**Recovery (D6, D17).** Opened and completed by an operator in SQL after a 72-hour hold, during which Owner authority is frozen and every protection holds. One recovery can be pending at a time, and opening it cancels a pending transfer.

| Kind | What completion does |
| --- | --- |
| `factor_reset` | Nothing to ownership. The operator may then remove the Owner's factors through the Auth Admin API, and the Owner enrolls new ones, which mature for 24 hours |
| `reassign` | Needs the target's confirmation in the app with a fresh verification (`confirm_owner_recovery`), their good standing and two verified factors, and a matching succession fingerprint if one is registered. Moves ownership, grants the target `admin`, **removes the previous Owner's administrator role** (D6c) and clears the successor and fingerprint, in one transaction |

The designated Owner may cancel a pending recovery in the app (`cancel_owner_recovery`) with a fresh verification and good standing, without full Owner authority, so a real Owner who lost a factor can stop a takeover (D6b). After such a cancellation, an operator may open a **disputed** recovery within 30 days, which only an operator can cancel, so a compromised session can't block recovery indefinitely. The runbook has the dispute procedure.

**Lock order**, shared by every staff, transfer and recovery function: `lock_staff_changes()`, then profiles `FOR KEY SHARE` in id order, then `platform_owner` `FOR UPDATE`, then the transfer or recovery row. `scripts/db-ownership-checks.mjs` forces the races with held-open transactions: two transfers started at once; an acceptance against a cancellation, against the target's admin role being revoked, against their suspension and against their account deletion; recoveries meeting transfers; and concurrent refusals, recorded once. It also checks authority live: a stale session of the previous Owner, factor changes and freshness. `scripts/db-owner-checks.mjs` races two assignments, and an assignment against the candidate's deletion. Exactly one Owner exists in every committed state.

## MFA for staff (M8)

**Staff privileges exist only in a live, verified session (D3, D16).** `private.has_staff_role()` now also requires `private.mfa_session_ok()`, so every staff check needs it: `require_active_staff` (every staff function), the catalog editors' read policies, `can_review_submissions` and `is_catalog_editor`. Without it, a staff member has an ordinary user's access.

**The token alone isn't trusted.** A token keeps claiming `aal2` after sign-out or factor removal until it expires (local finding F5). So `mfa_session_ok()` requires all of:
- the token's `aal` is `aal2`, and its `session_id` names a session that still exists for the caller;
- that session is `aal2` in `auth.sessions` and hasn't passed `not_after`;
- the factor that verified the session (`sessions.factor_id`) still exists, verified, and is a TOTP factor of the caller.

**Fresh MFA for sensitive actions.** `private.require_recent_mfa()` raises `reauthentication required` unless this session verified a TOTP code in the last 10 minutes, by Auth's live claim row (`auth.mfa_amr_claims.updated_at`). A refreshed token never extends it (F2), and a time more than 60 seconds ahead of the database is refused. It's required by every staff-management, transfer, succession and recovery function, and **by `merge_release` for a published source** (M8d), so direct API calls can't skip it.

**Factor maturity (D13).** A factor counts toward Owner authority 24 hours after it's first registered, never earlier than its verification. `auth.mfa_factors.created_at` records enrollment, not verification (preflight finding B2), so maturity uses our own ledger:

- `private.mfa_factor_registrations` holds one row per verified factor: its id, its user, Auth's `created_at`, and `registered_at`.
- The only writer is `public.register_my_verified_factors()`. It takes **no arguments**, needs a live verified session, and records the caller's verified factors not yet recorded, at the database's `now()`. The app calls it after every verification. If it fails, the factor stays unregistered, and counts for nothing until a later verification registers it.
- `private.mature_totp_factor_count(user)` counts a factor only if it's still verified in Auth, registered for that user with the same `created_at`, and registered at least 24 hours ago.

**The backdating review (M8d requirement 3).** Verified, with a test for each point:

| Claim | Evidence |
| --- | --- |
| No app-reachable function accepts a client timestamp | `register_my_verified_factors()` has no parameters, and inserts `now()`. A call with a timestamp gets 404 or 400 from the API (`db-mfa-checks`). No other function writes the ledger (`34_admin`) |
| Clients can't insert, update, delete or backdate registrations | No API role has any privilege on the table, and REST inserts, updates and deletes are refused, as `service_role` too |
| The ledger is immutable through app paths | A trigger refuses every update, even by `postgres`. No function deletes rows: they go only with their profile, by the foreign key's cascade. `postgres` could still delete or insert directly, as with any table; see the [infrastructure limitations](../operations/owner-recovery-runbook.md#infrastructure-limitations) |
| Migrations don't write it with an earlier time | Only the M8b migration inserts, using `now()` with no interval, and no migration updates or deletes it (`db-mfa-checks` scans them) |
| Backdating helpers are never deployed | The test helpers that mature factors are Node scripts in `scripts/lib/test-owner.mjs`, never database functions. They refuse unless the API is on loopback |
| The database decides the 24 hours | A factor registered 23 hours 59 minutes ago doesn't count; 24 hours 1 minute ago does (`34_admin`) |
| Removed, unverified or replaced factors don't qualify | An unverified factor, a removed one, a different factor under a reused id, and a registration in another user's name all count as zero (`32_mfa`, `34_admin`) |

**Settings → Security** (`/settings/security`), for every signed-in user:
- **Add an authenticator:** Supabase Auth's TOTP enrollment (`auth.mfa.enroll`) shows a QR code and the setup key, once, in that response only. Verifying the first code (`challengeAndVerify`) registers the factor. **Showing the QR code and key needs JavaScript:** without it, Next.js doesn't render the action's result. Someone who scanned the code but left before entering it finishes from the "Finish setting up" form, which works without JavaScript.
- **Each factor** shows whether it's verified and when it matures (`get_my_factor_status()`), never its secret.
- **Remove** needs a confirmation box. Staff can't remove their last verified factor from the app, because that would end their staff access. Auth itself allows it, and the result fails closed.
- **Verification** (`/settings/security/verify?next=`): signing in with a password redirects here when the account has a verified factor. Staff at `aal1` opening `/admin` are sent here first. A sensitive action refused with `reauthentication required` sends the member here, then **back to the page they were on, where they submit again: nothing is replayed.** The `next` path must be an `/admin` or `/settings` path.

**The GoTrue dependency (D16).** The checks read `auth.sessions`, `auth.mfa_factors` and `auth.mfa_amr_claims` through `SECURITY DEFINER` functions owned by `postgres`, which has `SELECT` on them. Nothing writes to `auth`, and no client can read those tables. Each helper catches a changed schema (`undefined_column`, `undefined_table`, `undefined_object`) and fails closed: staff are refused with `not permitted`, and the server log gets a `mygamedex: auth schema contract broken` line. `31_auth_contract.test.sql` asserts the columns read and the privileges. **Run it, and `npm run db:verify`, before any Supabase CLI or hosted upgrade.**

**Known limits:**
- **TOTP replay (F4).** GoTrue accepted the same code twice within one 30-second window. Someone who already holds a session and captures a code can replay it for about 30 seconds. It doesn't defeat the 10-minute window. There's no custom TOTP implementation.
- **No recovery codes (F9).** This Auth version refuses the `recovery_code` factor type, so the second authenticator is the backup.
- **Hosted TOTP isn't configured.** `[auth.mfa.totp]` is enabled in the local `config.toml` only (D19).

## Staff authority (M8)

**The matrix (D4, D7), enforced in the staff functions and nowhere else:**

| Action | Who |
| --- | --- |
| Grant or revoke `admin` | The Owner, with Owner authority |
| Grant or revoke `catalog_editor` or `moderator` | Any administrator, the Owner included |
| Suspend or reinstate an administrator | The Owner, with Owner authority |
| Suspend or reinstate a catalog editor or moderator | Any administrator |
| Suspend or reinstate an account with no role | Any moderator or administrator |
| Any change to the Owner | Nobody: `owner_protected` |
| Any change to oneself | Nobody: `self_change` |

Every one of these needs a verification in the last 10 minutes. The Owner gains nothing else: **no collection, purchase-data, catalog, review or no-self-review rule mentions the Owner.** `34_admin` and `app:admin-checks` confirm the Owner can't read another member's copy or its purchase details through the API.

**The result contract (D9, D15).** `grant_staff_role`, `revoke_staff_role` and `set_account_status` returned `boolean` before M8c. They now return `jsonb`, like every M8 function the app calls:

| Outcome | Response | Written |
| --- | --- | --- |
| Success | `{"ok": true, "result": "changed" \| "unchanged", "audit_id": "<uuid>" \| null}` | The change and its audit row, together. `unchanged` writes nothing |
| Refusal of verified staff | `{"ok": false, "refusal": "<code>", "audit_id": "<uuid>" \| null}` | **Only** the refusal's audit row. `audit_id` is null when the same refusal was recorded in the last 10 minutes |
| Error | `42501` 'not permitted', `P0001` 'reauthentication required', `22023` invalid input, `P0001` 'user unavailable', or a retryable lock error | Nothing |

Codes: `owner_protected`, `owner_only`, `owner_ineligible`, `mfa_required`, `recovery_pending`, `reauthentication_required`, `self_change`, `admin_required`, `target_ineligible`, `transfer_pending`, `transfer_expired`, `recovery_disputed`. The app shows a fixed message for each.

**How refusals are committed without partial changes.** Each function runs in fixed phases: take the staff lock, authenticate (may raise), validate (may raise), lock and load the rows, evaluate the whole matrix, and only then write. A refusal returns before any write except its own audit row, so the transaction commits with that row alone. `private.record_refusal` requires the staff lock, so concurrent attempts are counted one at a time, and if the audit row can't be written it raises, so nothing commits. `33_ownership` compares staff roles, profiles, the Owner record, transfers and recoveries before and after every refusal.

**The migration from `boolean` (A2).** PostgreSQL can't change a return type with `create or replace`, so M8c drops and recreates the four functions, guarded. A block first asserts each one's exact signature, result type, `SECURITY DEFINER`, `search_path`, owner and privileges, that it has no overload and that nothing depends on it; any difference stops the migration, which then changes nothing. Then `drop function` with the exact signature and no `CASCADE`, the new function, and the same privileges: `EXECUTE` for `authenticated` only. Every M4 authorization and audit assertion was ported to the new results. M8d changed `get_audit_events` the same way.

**What changed from M4:**
- **"At least one administrator remains" is now "the Owner is always an administrator".** Only the Owner revokes `admin`, never their own, and the Owner's role can't be removed. Before an Owner is assigned, no one can grant or revoke `admin`.
- **Admins no longer grant `admin` (M4-D12 is superseded by D4).**
- **Refused attempts are audited.** M4 rolled them back; M8 commits them as described above.

### The unified `/admin` (M8d)

`/admin` replaces `/review`. Every page asks the database for the viewer's live access (`get_my_admin_access()`), per request and never cached, so a role removed a moment ago is gone.

| Section | Path | Who |
| --- | --- | --- |
| Overview, with counts for each role ([M10a](#the-admin-overview-m10a)) | `/admin` | Any staff |
| Catalog: review, exclusion and merge, search, records and history ([M10b](#catalog-records-and-history-m10b)), and editing ([M10c](#catalog-editing-provenance-and-no-self-review-m10c)) | `/admin/catalog/*` | Catalog editors and administrators. The exclusion history and restoring (`/admin/catalog/exclusions/*`) are for administrators only |
| Accounts: search by handle, summary and history, suspend and reinstate (M10e) | `/admin/accounts` | Moderators and administrators |
| Staff: roles, standing and authenticator readiness (M10e) | `/admin/staff` | Administrators |
| Audit log, by kind, outcome, handle and date (M10e) | `/admin/audit` | Administrators |
| Ownership | `/admin/ownership` | Administrators. Owner actions show only for the Owner |
| Reference data ([M10d](#reference-data-imports-and-system-m10d)) | `/admin/reference/*` | Catalog editors and administrators |
| Imports ([M10d](#reference-data-imports-and-system-m10d)) | `/admin/imports/*` | Administrators. The reclassification queue (`/admin/catalog/reclassifications`) is for catalog editors and administrators |
| System ([M10d](#reference-data-imports-and-system-m10d)) | `/admin/system` | Administrators |

- **Anyone without the section's role gets the page that doesn't exist (D8).** Staff signed in without verifying their authenticator are sent to verify first.
- The navigation lists only the sections the viewer's roles allow. The pages offer only what the matrix allows, and the database checks every action again.
- **`/review` and `/review/*` redirect permanently (308) to `/admin/catalog`**, keeping the query (D10). The review, exclusion and merge pages behave as before.
- **Every catalog page uses the same access check as the rest of `/admin` (M10a).** Before, three of them showed staff without a verified session the page that doesn't exist, and four relied only on the database refusing the read. Now staff signed in without their authenticator are sent to verify and come back to the page, and the page renders in the admin frame. Who may open each page didn't change: the database's own checks (`can_review_submissions`, and `require_active_staff` in each read) match the page's.
- Every form works without JavaScript, and each action redirects back with a fixed notice or error code.

**Reads for the pages,** each checking its caller and returning no email, TOTP secret, purchase detail or collection:

| Function | Caller | Returns |
| --- | --- | --- |
| `get_my_admin_access()` | Anyone signed in | The caller's own roles and live state: whether verified recently, the Owner's authority, a pending recovery, a transfer offered to them, a recovery to confirm |
| `get_staff_members()` | Administrators | Handle, display name, status and roles of everyone with a role, and who is Owner and successor. **[Retired in the M10 integration review](#m10-integration-review)**; `get_staff_overview` (M10e) replaces it |
| `find_account_by_handle(handle)` | Moderators and administrators | One account by its **exact** handle (D11): handle, display name, status, roles, whether it's the Owner. Anything that isn't a valid handle, an email included, is refused |
| `get_ownership_status()` | Administrators | The Owner, the successor, whether a succession document is registered (never its fingerprint), a pending transfer or recovery, and whether the Owner's factors changed in the last 24 hours |
| `get_my_factor_status()` | Anyone signed in | The caller's own factors and their maturity |
| `get_audit_events(limit, before, action, actor_handle, target_handle, since, until)` | Administrators | **[Retired in the M10 integration review](#m10-integration-review)**: it returned each row's raw metadata and account ids; `get_audit_log` (M10e) replaces it. Newest first, 1 to 100 rows, paged by id, with each row's outcome and the actor's and target's handles. Optional filters: an action from the list, exact handles, and a range of at most 366 days. An unknown handle matches nothing |

The audit page shows 50 rows a page, and only an allow-list of plain metadata fields.

## The admin overview (M10a)

`/admin` shows operational counts from one read, `public.get_admin_overview()` (migration `20261119100000`, [ADR-057](architecture-decisions.md#adr-057-the-admin-overview-shows-role-scoped-bounded-counts-decided-in-the-database)). The database decides what each caller gets. The page only displays it.

| Section | Who gets it | Counts |
| --- | --- | --- |
| `catalog` | Catalog editors and administrators | Submissions by status (open, in review, changes requested), when the oldest open or in-review submission arrived, open import reclassifications, unpublished (unverified or under review) games and releases, merges in the last 30 days |
| `accounts` | Moderators and administrators | Suspended accounts |
| `administration` | Administrators | Active exclusions, staff by role, refused staff actions in the last 7 days |

- **Staff only.** The caller needs an active account, a live verified session (M8b) and a staff role, as `get_my_admin_access` counts staff. Anyone else, at aal1, suspended or without a role, gets the generic `not permitted`. Anon has no `EXECUTE`, so PostgreSQL refuses it before the function runs.
- **A section the caller may not read is null,** never empty or zero, so a page can't show it by mistake. Each section's role check is the one for reading the records behind it.
- **Aggregates only.** The result has fixed keys holding numbers, plus the one timestamp. There's no handle, email, title, reason, record id or collection data.
- **Bounded.** Each count stops at 10,000 (`cap` in the result), and the page shows "10,000 or more".
- **Not audited.** It writes nothing, like the other staff reads.
- **Tests.** `35_admin_overview` covers the grants, every refusal, the section each role gets, the fixed keys and each count's filter. `db-mfa-checks` section 6 does the same over the API with real sessions, `app:admin-checks` section 11 and `app:a11y-checks` cover the page, and the 15 `m10a` mutations prove the tests catch each weakening.

**Tested by** `33_ownership.test.sql`, `34_admin.test.sql`, `scripts/db-ownership-checks.mjs`, `npm run admin:test` and `npm run app:admin-checks`, which drives the built app over HTTP as each role: access and navigation, the matrix through the pages and through crafted forms, step-up without replay, real TOTP enrollment and removal, the audit filters, transfer and recovery, and privacy scans of every admin and security page.

## Catalog records and history (M10b)

Catalog editors and administrators can search every game and release, open a read-only record of each, and read that record's history (decision D4). Four reads in migration `20261120100000` ([ADR-058](architecture-decisions.md#adr-058-catalog-history-is-an-allow-listed-view-of-the-audit-log)). Nothing here writes: the pages link to the existing review, merge and exclusion actions, which keep their own checks.

| Function | Returns |
| --- | --- |
| `search_catalog_records(kind, query, platform, status, limit, cursor)` | Games or releases of any status, merged, excluded and rejected ones included. Matched by the normalized title, an alias or a release's local title anywhere in the title, an exact id, or for releases an exact product code or barcode. A release search for a game's id lists that game's releases. Filtered by one platform and one status |
| `get_game_record(game)` | The game's catalog fields and revision, other titles, platform pairings with their status, related games in both directions, its release count and first 100 releases, its external references and field locks, and its 20 latest submissions |
| `get_release_record(release)` | The release's fields as the public release view lists them, plus status, verification time, revision, pairing status and where it was merged; its external references, which provider supports which field (counts only), field locks, the merges it took part in, its 20 latest submissions, and for administrators its exclusions |
| `get_catalog_record_history(entity, id, limit, before)` | One game's or release's events from the audit log, newest first |

- **Who.** Each function starts with `require_active_staff('catalog_editor')`: an active account, the role (administrators have every role) and a session verified with the authenticator (M8b). Collectors, moderators, aal1 sessions and suspended staff get the generic `not permitted`. Only `authenticated` has `EXECUTE`, so PostgreSQL refuses anon before the function runs. Editors could already read every game and release through the RLS policies; these add search over unpublished records, the private provenance and the history.
- **The pages.** `/admin/catalog/search`, `/admin/catalog/games/:id` and `/admin/catalog/releases/:id` use the same access check as every catalog page: anyone else gets the page that doesn't exist, and staff without a verified session are sent to verify and come back, to the same search too. The review page links to both records and shows the release's latest history; the merge preview shows both releases' history, and the merge detail the merged release's. The exclusion detail links to the release record.
- **No people.** No record or result names who submitted, verified, locked or merged anything: `submitted_by`, `verified_by`, `locked_by` and `merged_by` are never read into a response. Submissions are listed by id, kind, status and date; the submission's own page says who sent it, as before. No collection data of any kind, no copy or owner counts, no purchase data, notes or emails.
- **No raw provenance.** External references give the provider's name and its id for the record. Evidence gives the field, the provider and how many entries support it, never a provider entry, its payload or an import run.
- **Exclusions stay administrators'.** Only administrators get a release's exclusions, and in history only they get the exclusion's id to open it. History shows an exclusion's reason code, never the staff reason, the cascade or the copies.
- **Bounded and stable.** Pages hold at most 50 results or events, however many are asked for. Search is ordered by sort title, then id, and history by event id, newest first; both page by keyset. A search cursor is opaque and tied to the query and filters it came from, and anything else is `invalid cursor`. Queries have at most 100 characters and need two letters or digits. Records list at most 100 releases, 20 submissions and 20 merges.
- **Public reads are unchanged.** `search_catalog` and the picker still return published records only, and the read policies are as they were.

### Physical evidence for staff (M14c-1)

`get_game_pairing_evidence(game)` (migration `20261211100000`) gives the staff game record each pairing's physical-evidence state, its verification basis (source, reference, the editor's evidence note, snapshot hash, batch), its review batches, its release counts and whether its identity could be published now ([catalog-evidence-m14c1.md](catalog-evidence-m14c1.md)).

- **Who.** As above: `require_active_staff('catalog_editor')`. `EXECUTE` for `authenticated` only; no grant to `anon` or `service_role`. Clients still have no column grant on `game_platforms.verification_basis` and none on the review-batch tables.
- **One named person, by handle.** An exception to "No people" above, made for this read: the pairing's verifier is shown by handle ("A former staff member" once the account is gone), as staff history already names actors. No email address, account id or other person.
- **Evidence is required where it is written.** `verify_game_platform` and batch approval store a basis only with an evidence note (20 to 500 characters, 10 of them letters or digits), and the check `game_platforms_physical_evidence_note` refuses any other.

### Review batches for staff (M14c-2)

`list_review_batches`, `get_review_batch_overview`, `list_review_batch_members` and `get_review_batch_member` (migration `20261212100000`) give the admin review pages bounded, paginated reads of the review batches, their members and their source records ([catalog-review-ui-m14c2.md](catalog-review-ui-m14c2.md)). Read-only: outcomes are still recorded only through `record_batch_outcome`, with the editor's own session.

- **Who.** `require_active_staff('catalog_editor')`, as above. `EXECUTE` for `authenticated` only; none for `anon`, `service_role` or `PUBLIC`. Their private helpers are owner only. The batch tables keep RLS with no policies and no client grants.
- **Bounded.** 1 to 100 rows a page; cursors that aren't a row are refused. Per member, at most 20 conflicts of a kind, 20 batches and 10 outcomes.
- **People by handle.** The batch's creator, reviewers and approvers, by handle or "you", as staff history names actors (the M14c-1 exception). No email address or account id.
- **Source records allow-listed.** Only fields of a fixed shape and length from a payload; never the raw payload. Links to a source are built only from a Wikidata item id and a revision number. Provider text is rendered as text.

### Approval preview and publication queue (M14c-3)

`get_batch_approval_preview` and `list_publication_queue` (migration `20261213100000`) are read-only predictions for the approval and publication forms ([catalog-publishing-m14c3.md](catalog-publishing-m14c3.md)). The writers are unchanged: `approve_review_batch`, `reject_review_batch` and `publish_game_identity`, each called with the editor's own session.

- **Who.** `require_active_staff('catalog_editor')`; `EXECUTE` for `authenticated` only. The helpers `identity_publication_block` and `identity_publication_own` are owner only.
- **Bounded.** The queue: 1 to 100 rows a page, a three-part cursor (all or none). The preview: 1 to 200 members of each effect.
- **People by handle.** Reviewers and verifiers, as staff history names actors. No email address or account id.
- **Never a decision.** Both say what the database would do now; the writers check everything again, under their own locks, and decide.
- **What the editor saw.** `approve_review_batch_as_seen` and `publish_game_identity_as_seen` (`EXECUTE` for `authenticated` only) call the unchanged writers only if the approvals recorded, or each pairing's evidence time, are still what the editor was shown, checked under the writers' own locks.

### What history shows (D4)

History is a view of `private.audit_events` built from two allow-lists, so a new kind of event or a new metadata key never appears until it is added on purpose.

- **Only the record's events.** A game's history is the events recorded on the game, its platform pairings and its relations (either side), and submissions naming it. A release's is the events recorded on it, merges into it and its submissions. An event is matched by the record's id in a named field and by the kind of record, so an event on a release can't appear in a game's history because the ids match. The record must exist: an id that is no record is `record unavailable`, even when events name it.
- **Only catalog actions.** `history_actions()` lists the 22 catalog actions history may show: record changes, verification, publication, field locks, aliases, reclassification, the submission lifecycle, exclusion, restoration and merging. Staff role, account, Owner, import-run and provider events never appear, even when their metadata names the record.
- **Only allow-listed details.** `history_event_json()` copies a fixed list of metadata keys, each a plain value or a list of them: which fields changed, the revision, the related records' ids, the alias, reason and status codes. Import runs, provider entries, copy, owner and reference counts, and anything else in the stored metadata are left out. The stored metadata is never returned.
- **Who acted, as a kind.** An import; the submitter, never by name; or a staff member by handle, as the review page already shows reviewers. An event whose actor's account is gone shows a former staff member.
- **Reasons.** A staff member's reason is shown, as it is in the review history. Imports' run notes, submitters' fixed texts and exclusion reasons are not.
- **The full audit log stays administrators' only** (`get_audit_log` since the M10 integration review), unchanged.

**Tests.** `36_catalog_records` covers the grants, every refusal, search (unpublished records, filters, bounds, cursors), the fields of each record and what they leave out, and history: unrelated actions, other records and another record kind sharing an id, the allowed details, actors, reasons and paging, including more than a page of games and events. `db-mfa-checks` section 7 checks the same over the API with real sessions, and that the public reads are unchanged. `app:admin-checks` section 12 and `app:a11y-checks` cover the pages, the latter with a real merge and a real exclusion opened in a browser. The 20 `m10b` mutations prove the tests catch each weakening.

## Catalog editing, provenance and no self-review (M10c)

Catalog editors create, edit, verify and publish games and physical releases in `/admin`, with the M5 editing functions, and nobody verifies or publishes a record they created (decision D2). Verifying, publishing and changing published content need a recent TOTP verification (D3), and a verification counts only for the revision it attested (D-7). Migrations `20261121100000` and `20261121100100`, the review fixes ([ADR-059](architecture-decisions.md#adr-059-a-records-creator-is-kept-privately-and-never-reviews-it)).

### Who created a record

Every game and release has one row in `private.catalog_record_origins`, written by an `AFTER INSERT` trigger in the same transaction as the record, from what the database itself knows about the session:

| Origin | When | Creator |
| --- | --- | --- |
| `staff` | A signed-in staff member with the catalog role, through any function | Their account |
| `submission` | A signed-in member's own submission: the row's `submitted_by` is the caller | Their account |
| `import` | The importer's own login role, with no signed-in user | None |
| `system` | Any other session: migrations, operators, tests | None |
| `unknown` | Written only by the M10c backfill, for a record with no evidence | None |

- **No client can pass as the importer or the system.** A client session (`authenticated`, `anon`, `service_role`) is the signed-in caller, and must be the staff member or the submitter; anything else is refused with `not permitted`, whatever function inserted the row. `authenticator`, `anon`, `authenticated` and `service_role` aren't members of `catalog_importer`.
- **Nothing can change it.** The table has no grants to any client role or to the importer, and is in the private schema. A trigger refuses every update and delete, the table owner's included, except the two below.
- **A deleted creator.** Deleting the account clears `creator_id` through its foreign key and marks `creator_removed`, so the row still says a person created it. Only that change is allowed, and only once their profile is gone. No copy of their id or anything else about them is kept here; the audit log keeps its plain ids, as for every account, under the same undecided retention (M4-D10). A new account is never recognized as the same person. Account deletion keeps working: the trigger is `SECURITY DEFINER`, as Auth deletes accounts as its own role.
- **A deleted record** takes its row with it (maintenance only; catalog records aren't deleted).
- **Legacy records.** The backfill classifies each record from the evidence, in this order: the review request that created it (a submission), then the audit row of its creation (a staff member, or the importer with its run), else `unknown`. A creator whose profile is gone is recorded as removed. Unknown is never guessed to be an import or the system. `private.legacy_catalog_origin()` does the classifying, and `37_catalog_provenance` tests it on crafted records.

### No self-review (D2)

The M7b-1 guard on `games` and `releases`, `private.guard_submitted_record()`, runs on every update. When a signed-in caller verifies a record, or makes it published:

- **Never its creator,** whatever their role: an administrator or the Owner too. `own record`. This covers a game published with one of its releases: someone else's release can't be published by the game's creator.
- **Unknown or missing provenance fails closed:** only an administrator may verify or publish the record (`provenance unknown`), and not the same administrator who verified it (`independent review required`). Their verification and publication are audited with `provenance: unknown`.
- **A first publication** (from unverified or in review) needs a verifier who's known and isn't the creator (`verification required`), so a record its creator verified before M10c is verified again by someone else. A restoration from an exclusion isn't a first publication; `restore_exclusion` checks its own rules, and brings the records back as they were excluded (see D-7 below).
- **Submissions keep their rules** (`own submission`, `review required`).
- **Merging and excluding** (D-4): `merge_release` refuses either release, or either release's game, created by the caller; `exclude_release` and `restore_exclusion` refuse the release, or a game it takes with it or brings back. `own record`.

### Recent MFA for catalog work (D3)

Each function asks first, before its own checks, with `private.require_recent_mfa()`: a live aal2 session (M8b) and a TOTP verification in the last 10 minutes, or `reauthentication required`.

| Operation | Recent TOTP verification |
| --- | --- |
| `verify_game`, `verify_release`, `publish_release` (and the game and pairing it publishes), `approve_submission` | Always |
| `update_game`, `update_release`, `set_release_markets`, `set_release_components`, `set_release_requirements` | When the record is published |
| `add_game_alias`, `remove_game_alias` | When the game is published |
| `set_game_relation` | When either game is published: a relation raises both games' revisions, so it changes a published game's record even while it isn't public (review fix) |
| `exclude_release` (D-5) | When the release is published |
| `restore_exclusion` (D-5) | When it brings anything back as published |
| `merge_release` | A published merge (M8d) |
| `create_game`, `create_release`, `set_game_platform`, field locks, starting a review, asking for changes, rejecting, `resolve_catalog_review`, and the edits above on unpublished records | A live session only |

**Behind the functions (D-8).** The guard refuses any client verification or publication of a game or release without a recent TOTP verification, and a trigger on `game_platforms` refuses a client publication of a pairing. So a function that forgets the check, or calls another, can't verify or publish anything.

**In the app.** A form that needs a recent verification is shown only after one; otherwise the page links to the verification page, which comes back to it. If the verification expires while a form is open, the action changes nothing and the editor is sent to verify; the typed reason is kept in that browser tab only (`sessionStorage`) and put back in the form. Nothing is submitted for them: they check the record, whose revision the page reads again, and submit. Without JavaScript the form goes straight to verification.

### A verification is bound to its revision (D-7)

- **Kept with its revision.** `private.catalog_verifications` keeps each record's verification with the revision it attested, written by a trigger from the record row itself, under its row lock. No client role can read or write it.
- **A change ends it.** Any change to an unpublished, verified record ends its verification, through the M5b revision trigger: its fields, and its markets, pieces, hardware (M5b), aliases and relations (M10c). Edits report `verification_cleared` in their audit row. The descriptive fields that used to keep a verification no longer do.
- **Publication checks it.** A release, and a game published with it, must have a verification of the revision it has, or `verification stale`. A status change (a review, an exclusion) raises the revision without ending the verification, so the record is verified again before it's published. A stale verification is replaced by verifying again; a current one returns false.
- **Distinct verifications.** Each is timed with the statement's own clock, so two in one transaction are distinct.
- **A restoration isn't verified again, so excluded records stay as they were.** Every editor function refuses an excluded or merged game or release, its aliases, relations, platforms, markets, pieces and requirements (`record unavailable`); the review fix added the last missing one, removing an alias. A restored record is therefore the content its earlier, independent publication attested. Restoring needs an administrator who isn't the excluder or the creator, with a recent TOTP verification when anything comes back published.
- **No indirect publication.** Only `publish_release` (also through `approve_submission`) and `restore_exclusion` make a game, release or pairing published, and each does it by updating the row, so the guard's creator, provenance, MFA and, for a first publication, revision checks apply to the release and to the game published with it. A merge never publishes. A pairing has no content of its own beyond its game and platform: the commit-time check (M5, M7b-2b) refuses a published pairing without its published game and release, and its own trigger refuses a stale client publication, so a pairing is never a route to publishing anything.

### What editors see

The game and release records (M10b) add `review`: how the record came to exist (`staff`, `submission`, `import`, `system` or `unknown`), whether the caller created it or verified it, and whether its verification is current. They name nobody. Reason fields everywhere history shows their reasons say "Visible to other catalog staff." The exclusion and restoration reasons, which history never shows, keep "Only staff see it."

**Tests.** `37_catalog_provenance` covers provenance from each origin and from the definer path, its immutability and the account-deletion case, every self-review refusal with no administrator bypass, indirect publication, legacy and unknown provenance and the backfill's classification, merges and exclusions, the stale-MFA matrix with each function asking first, the trigger backstops, and revision binding. `db-mfa-checks` section 8 checks the creator rule, the recent verification and the review flags over the API with real sessions, and `db-catalog-checks` adds a creator and a verifier deleted through Auth, and a publication racing the creator's uncommitted edit. `app:editing-checks` drives the editing pages, including step-up without replay, and `app:a11y-checks` opens them in a browser. The 20 `m10c` mutations prove the tests catch each weakening.

## M10 integration review

The review of M10a to M10e together (migration `20261124100000`) found no new grant, policy or RLS change outside the documented functions, no edited earlier migration, and the M8 guarantees intact (the guard tests `03`, `10`, `14`, `32`, `33` and `34` assert them). It made three corrections.

**Two reads retired.** Each drop is guarded like A2: the exact signature, result, `SECURITY DEFINER`, `search_path`, owner and privileges must be what M8d created, with no overload, no dependent object and no function body that names it, or the migration stops and changes nothing. `drop function` names the exact signature with `RESTRICT`; nothing uses `CASCADE`, and no audit row is changed or deleted.

| Retired | Why | Replacement |
| --- | --- | --- |
| `get_audit_events(limit, before, action, actor_handle, target_handle, since, until)` (M8d) | Unused by the app since M10e, yet returned each row's raw metadata (for example a succession document's fingerprint, plan tokens), the actor's and target's account ids and the reason to any administrator calling the API directly | `get_audit_log` (M10e): allow-listed, bounded details and handles only |
| `get_staff_members()` (M8d) | Unused by the app since M10e; a subset of the overview without standing or readiness | `get_staff_overview` (M10e) |

**Moderators don't see the reasons staff wrote.** A reason for a status change is free text written by an administrator or moderator, and may hold internal notes. `get_account_summary` now returns each event in a moderator's history with its action, outcome, time, the handles involved and its allow-listed details (the status changed from and to, a refusal's code and operation), and `reason` null; `reasons_shown` is false, and the page says reasons are shown to administrators only. Administrators keep every reason, in the account history and in `get_audit_log`. Only the projection changed; the counts, the last change and the signature stay.

**The overview's refusal count opens the refused events** (`/admin/audit?outcome=refused`), not the whole log.

**Kept on purpose.** `find_account_by_handle` (M8d) is still the account lookup behind the status and role forms, by exact handle, with the same fields as the search; it isn't a second read of anything the pages show.

**Tests.** The retired functions are asserted absent under every schema (`14_audit`, `34_admin`) and uncallable over the API (`db-audit-checks`); every assertion that used them now uses the replacement (`14`, `32`, `34`, `36`, `db-mfa-checks`); `39_accounts_audit_staff` (85) covers the moderator projection and that administrators keep reasons; `app:admin-checks` checks both views of the page. Six `m10i` mutations bring back each retired read, show moderators the reasons, claim reasons are shown, strip moderators' details, and hide administrators' reasons. The historical `m4` and `m8` mutations that targeted the retired functions now target their replacements and are still detected.

## Invitations and registration (M11a-1)

Local development only: invitations go to Mailpit on the isolated test stack. No hosted setting, SMTP or real invitation is part of this milestone. Design: [ADR-063](architecture-decisions.md#adr-063-invitations-are-supabase-native-sent-with-a-server-only-secret-key-after-the-database-authorizes).

**The ledger.** `private.account_invitations` (RLS on, no privilege for any API role): the normalized address, the invited account once Auth holds it, who invited, a state (`pending`, `sent`, `send_failed`, `revoke_pending`, `revoked`, `revoked_after_acceptance`), the reason, send and resend times, the revocation request and the password marker. One open invitation per address.

| Function | Who | What it does |
| --- | --- | --- |
| `create_account_invitation(email, reason)` | Administrators, recent MFA | Records a pending invitation and an audit row, and returns its id, for every accepted address alike (M11a-2). An address Auth already holds, or one with an invitation out, gets a withheld row, marked only in data no page reads. 20 open per administrator, 200 in all, for every address |
| `request_invitation_resend(id, reason)` | Administrators, recent MFA | One more email for an unaccepted invitation: 10 minutes after the last, five in all, counted when asked, and who asked. Returns nothing about the address (M11a-2) |
| `request_invitation_revocation(id, reason)` | Administrators, recent MFA | Locks the invitation, then records and audits the revocation before anything changes in Auth; refuses an invitee who has chosen a handle (suspend instead). Always "being revoked" until reconciled; names no account (M11a-2) |
| `retry_invitation_revocation(id)` | Administrators, recent MFA | Whether a revocation not yet confirmed may be tried again |
| `invitation_delivery_plan(id)` | The server (`service_role`), M11a-2 | The address, and whether to hand it to Auth: never for a withheld row or one being revoked |
| `record_invitation_delivery(id, operation, outcome)` | The server (`service_role`); was administrators | Records what the Auth call did (`sent`, `unavailable`, `failed`, `skipped`), checked against Auth: "sent" only if Auth holds an invited, unconfirmed account for the address, which is then linked; "unavailable" only if Auth holds a confirmed account, and the row becomes withheld. A withheld row is recorded as sent, or as failed while invitation emails are failing. A send that lands after a revocation returns the account to ban |
| `invitation_revocation_target(id)` | The server (`service_role`), M11a-2 | The account to ban for a revocation in progress (none for a withheld row) |
| `reconcile_invitation(id)` | The server (`service_role`); was administrators | Reads Auth's `banned_until` and the confirmation: a held ban completes the revocation (`revoked`, or `revoked_after_acceptance` if they confirmed first); a row with no account completes at once; without a ban it stays pending. Audited as the administrator who asked |
| `get_account_invitations(limit, before)` | Administrators | Newest first, 1 to 100: masked address (`j***@e***.com`), status derived from the ledger and Auth, who invited, times, resends left. Never the address, the reason or an account id |
| `get_my_onboarding()` | The caller | Whether they came from an invitation, whether its password step is done, whether it was revoked |
| `complete_my_password_setup()` | The caller | Records the password step, only if Auth logged a password change for this account after it accepted (`auth.audit_log_entries`, read-only). Once; repeating it changes nothing; a revoked invitation refuses; fails closed if Auth's log can't be read |

All are SECURITY DEFINER with an empty `search_path`, executable by `authenticated` only, except the four server steps, executable by `service_role` only. **`claim_handle` now also refuses an account whose invitation is being revoked or whose password step isn't recorded**; accounts that didn't come from an invitation are unaffected. The audit log's "accounts" kind includes the five new invitation actions, through the same allow-list (status, operation, refusal code), never an address.

**No account enumeration (M11a-2).** An administrator must not learn whether an address has an account (accounts are found by handle only). Every accepted address gets a row, an id, a count against the limits, the same list entry, the same audit rows (the withheld mark and the invitee's account are in metadata keys outside the audit allow-list) and the same answers to resend and revoke. No email is sent for a withheld row: the server is told not to, and the database never links it to the account or lets it affect that account's onboarding. The steps that depend on Auth are `service_role`-only, so an administrator calling the API directly can't skip the Auth call, claim an outcome or ask for an account to tell rows apart. Delivery problems stay visible: a failed email shows "Couldn't send", and while the latest real email in the last hour failed, withheld rows show it too. **Residual risk: timing.** The server makes every send take at least two seconds (`DELIVERY_MIN_MS` in `src/features/invitations/actions.ts`); locally both kinds answer in about 2.1 s, within 50 ms of each other. A real email slower than two seconds (a slow SMTP relay) would still stand out, as would any difference an observer can average out over many attempts, all of which are limited, audited and need recent MFA. An address with an invitation out also gets a withheld row, so a second invitation to it sends nothing.

**A handle claim racing a revocation (M11a-2).** Every collector write requires an active account (`is_active_user`: a handle), so an invitee must never get a handle once a revocation is recorded. `claim_handle` locks the caller's invitation row before deciding, and `request_invitation_revocation` locks it before reading whether the invitee has a handle; each reads the other's work only after the lock, in a new statement. If the claim commits first, the revocation sees the handle and refuses (`already_active`: suspend instead); if the revocation commits first, the claim is `account not eligible`. Lock order: the invitation, then the profile, then the handles. The only other path that takes both is deleting an invitee's account while they claim a handle (profile, then the invitation's foreign key); Postgres would abort one, nothing half-done. No other path sets a handle: clients have no column grant on `profiles`, and `claim_handle` is the only function that writes it. `is_active_user` is unchanged.

**Revocation, conservatively.** Recorded first, which immediately blocks onboarding in the database; then the ban in Auth; then reconciliation reads it back. Auth's Admin delete has no guard against an accepted account (M11a-0), so **nothing in the invitation workflow deletes or unbans an account**. A ban that fails leaves the invitation revoking, still blocking, and retryable. An access token issued before the ban stays valid until it expires (an hour), but can't refresh, record a password or claim a handle. Banned, unaccepted accounts stay in Auth until an operator removes them under the retention policy.

**Acceptance.** The email links to `/auth/confirm?token_hash=…&type=invite`. The GET shows a button and uses nothing (a mail scanner fetching the link can't spend the single-use token; Auth's own link is spent by a GET, M11a-0); the POST calls `verifyOtp`, which signs the invitee in and confirms the address. The page sends `Referrer-Policy: no-referrer` and isn't indexed. Then `/welcome/password` (12 characters at least, 72 bytes at most), then the existing handle claim. Several simultaneous verifications of one token can all succeed (Auth), so every step is safe to repeat: the marker is set once, and `claim_handle`'s locks leave one handle.

**The secret key.** Server-only (`SUPABASE_SECRET_KEY`, never `NEXT_PUBLIC_`), used only by `src/features/auth-admin/server.ts` to send an invitation and ban an invitee, and (M11a-2) for the four server steps above, each after the database authorized the administrator for that invitation. `secrets:bundle` checks it never reaches a browser bundle. Without it, the page says invitations aren't available.

**Lost authenticators:** operator-assisted only; see the [runbook](../operations/lost-authenticator-runbook.md).

**Tests.** `40_account_invitations` (84): grants and definitions, every refusal (collector, editor, moderator, administrator without MFA or with a stale verification, anon), creation and the generic answer, delivery checked against Auth, resend rules, revocation and reconciliation in each state, the masked list, the password marker (no evidence, someone else's, before acceptance, once), the onboarding gate and the audit allow-list. `db-invitation-checks` (54 with sign-up on; configuration B adds recovery) drives real Auth and Mailpit: invite to handle, concurrent acceptance, resending, expiry, revocation with and without a ban, five acceptance-against-revocation races and the limits. `app:invitation-checks` (35) drives the pages, including GET-without-consuming and step-up without replay; `app:a11y-checks` covers the new pages; 17 `m11a1` mutations. **M11a-2:** `41_invitation_privacy` (44): the server steps' grants, and for an address with an account against one without, the answers, rows, counts, list entries, visible audit rows, delivery (never an email, and failures mirrored), resend attribution, revocation (no account banned) and the lock in `claim_handle`; `40` now has 87. `db-invitation-checks` adds the same parity over the API with direct calls refused, an account made after the invitation, an outage, timing, both orders of a claim and a revocation (one session held open), and that a revoked invitee's existing token can't write (93 with sign-up on). `app:invitation-checks` (40) adds parity on the page, with timing. 10 `m11a2-invitations` mutations.

## Password recovery and sessions (M11a-2)

Local development only: reset emails go to Mailpit on the isolated test stack. No hosted setting or SMTP is part of this milestone. Design: [ADR-064](architecture-decisions.md#adr-064-password-recovery-is-supabase-native-verified-by-post-and-bound-to-the-browser-that-opened-the-link). Everything here runs as the person, with the publishable key (`src/features/password`); the secret key and the Auth Admin API are never used for a password, so nothing skips what Auth requires.

**Asking for a reset** (`/forgot-password`, linked from sign-in). Auth's `/recover` answers an address with an account and one without alike, but refuses a second request for an address with an account within a minute (`over_email_send_rate_limit`), and only an address with an account can fail to send. So the page gives **one answer whatever Auth says**, only a malformed address is told so, and every answer takes at least two seconds (`RESET_REQUEST_MIN_MS`); locally the answers were within 300 ms of each other. The request is made by a detached client that keeps nothing, so a signed-out visitor gets no cookie. Residual risk: timing, as for invitations (a real email slower than two seconds); Auth's own per-IP limits apply to the server's address, not the visitor's.

**The link.** The email (`supabase/templates/recovery.html`) links to `/auth/confirm?token_hash=…&type=recovery`, never to Auth's own link (which a GET spends). The GET shows a button and spends nothing; the POST (a Server Action, refused from another site) signs out whoever is signed in on this device (the page says so first), then calls `verifyOtp`. That signs in a **recovery session**: aal1, with a one-time code (`otp`) as its only method. The app then sets `mgd-recovery` (httpOnly, SameSite Lax, an hour), holding the new session's id only, and goes to `/reset-password`. The token is in no later URL, cookie, redirect or log, and the page sends `Referrer-Policy: no-referrer`. A link works once, for an hour (`otp_expiry`), and a newer link replaces it; a banned account's link is refused (`user_banned`), so a revoked invitee can't use one.

**Choosing the password** (`/reset-password`). Only a session whose id matches this browser's `mgd-recovery`, whose one-time code is less than an hour old, may choose a password without the current one (`recoveryState`). A password sign-in, a session copied to another browser, or one carrying another reset's mark gets "Open the link from your reset email". Interrupted, the reset can be resumed in the same browser within the hour; after that, a new link. Auth ends every other session of the account; the recovery session goes on, signed in. The mark is cleared.

**With an authenticator.** A recovery session is aal1, and Auth refuses its password change (`insufficient_aal`). The page says so, links to the usual verification (`/settings/security/verify?next=/reset-password`) and comes back; verifying keeps the session's id and its one-time code, so the reset continues at aal2. Factors are never removed or changed. The recovery session has no staff ability (they need aal2). **Lost authenticator:** the page says the password can't be reset without it and to contact the operator; recovery is operator-assisted only ([runbook](../operations/lost-authenticator-runbook.md)).

**Changing the password** (`/settings/account`). The current password is checked first, by a password sign-in in a detached client whose session is ended at once (it leaves no session; a wrong password is "Your current password is incorrect"). Then Auth's own rules: aal2 if the account has an authenticator (the page asks to verify first), and `secure_password_change`: a session signed in more than a day ago gets `reauthentication_needed`, and the page offers to sign in again. Same password, too weak, too short and Auth's other errors are fixed messages. Errors come back as a code in the URL, never with a password. Auth ends every other session; this one goes on.

**Signing out.** "Sign out" ends this device's session only (as before). "Sign out on all devices" (`signOut({ scope: "global" })`) ends every session of the account in Auth, this one included.

**What "signed out" means for a token already issued (demonstrated, not assumed).** After a reset, a change or signing out everywhere, no other device can refresh (`refresh_token_not_found`) and Auth refuses its access token (`session_not_found`). **But the access token itself stays valid until it expires (`jwt_expiry`, an hour at most)**: tokens are signed with ES256 and verified without asking Auth, so the app (`getClaims`) and the database accept it for ordinary reads and collector writes (`db-password-checks` blocks another account with one). Staff functions refuse it at once, because `mfa_session_ok` requires the session's row in `auth.sessions`. The pages said "can keep working for up to an hour". Making collector access end at once would mean checking the session in `is_active_user`, a change to the shared helper not made here. *(Since the M11a session-revocation checkpoint, the database refuses such a token at once for the person's own data: see [Ended sessions](#ended-sessions-m11a).)*

**Tests.** `password:test` (8): the recovery rules, input, messages, the template, and that no password code uses the secret key. `db-password-checks` (40) drives real Auth: the reset answers, single use, expiry, replacement, bans, aal1 refused and the step-up, the day-old session, the other sessions, and what an ended session's access token can still do. `app:password-checks` (114) drives the pages over HTTP with Mailpit: generic answers with timing, GET without spending, the POST, cross-site refusals, the mark, session confusion, interrupted and expired resets, the authenticator path, changing with and without one, and both kinds of sign-out. `app:a11y-checks` covers every new page and state, with keyboard. 10 app mutations (`scripts/mutation-app-runner.mjs`).

## Profile editing and avatars (M11a-3)

Local development only. Design: [ADR-065](architecture-decisions.md#adr-065-the-profile-editor-reuses-the-m2-rules-and-the-m2-avatar-workflow-unchanged-in-its-checks). No database change: the page sits on the [Profiles](#profiles) rules and the [avatar workflow](#avatar-storage) from M2.

**Name and bio** (`/settings/profile`, `src/features/profile`). Saved as the person, with the publishable key, by updating their own row (the id comes from the verified token, never the form). What decides is unchanged: the column grants (the page sends only `display_name` and `bio`), `profiles_update_own` (your row, only while active: otherwise no row is updated and the page says the account isn't active), and the `CHECK`s and `validate_display_name` trigger. The page repeats those rules only so the person hears about a problem before saving, in the same terms (`profile:test` checks the limits and the invisible-character ranges against the migration): 1–50 and up to 500 **characters as Postgres counts them** (code points, so 50 emoji fit), the display name NFKC-normalized (done for the person) with no control or zero-width or bidirectional formatting characters, the bio the same but with line breaks (a browser's CRLF counts once). Empty means none: the card then shows the handle. A name presenting as the platform (`mygamedex`, `gamedex`, with the lookalikes) is refused by the trigger, which only the database can check. Errors come back as fixed codes in the URL, so they show without JavaScript. Text is rendered by React, escaped: a bio of markup shows as text.

**What the page says is public**, and is (tested): the handle, display name, bio and photo (and the country, which only the API can set, mentioned when set) are readable by anyone, signed in or not, once the handle is claimed and while the account is active; blocks hide the card from signed-in users in both directions; the email address is never on it. The collection's visibility is read through `get_my_account()` and shown as it is (`private` by default; the page says sharing arrives later, M11c). It's not readable by anyone else, nor are the account's other settings.

**Handle.** The form and its rules moved here from the Settings landing page, unchanged (`claim_handle`): one correction within a day of the first claim, then 30 days between changes, and a released handle held for 30 days. A replayed form can't skip the wait.

**Photo** (`src/features/avatars/actions.ts`). Server Actions call the M2 workflow, whose checks are unchanged: it asks Auth whether the session is live and `get_my_account` whether the account is active, reads the bytes (never the name or declared type: a real PNG called `.jpg` is accepted, an SVG called `.jpg` isn't), decodes it fully within the size, side and pixel limits, re-encodes it to a 512×512 WebP without metadata (camera and location data removed, tested), writes it with the secret key to the verified user's own folder under a new random name, activates it through `set_avatar_path`, and removes the old file. The browser never writes to Storage (its own token is still refused by the bucket, tested).
- **Body size.** Server Actions accept 2 MB plus 64 KB (`serverActions.bodySizeLimit`, up from 1 MB, for every action); a bigger request is refused by Next.js before any action runs. The action refuses a file over 2 MB before reading it, and the workflow checks again. With JavaScript the page flags a file over 2 MB when it's chosen; without it, a request over the body limit gets the error page, with nothing changed.
- **Failure part way.** A failed activation removes the new file and keeps the current photo (tested with a failing trigger); the page says only that the photo wasn't saved. Trying again works.
- **Leftovers (new in the workflow, `removeLeftovers`).** After each change, files in the user's own folder other than the current photo and **older than ten minutes** are removed with the secret key: an old file whose removal failed, or a file a crash left between upload and activation. A recent file is kept, because another change in progress may be about to activate it. Best effort; a failure is logged as one fixed line, naming nobody, and the next change retries. Only after the session is verified, only in that user's folder.
- **Removal** clears the path and removes the file. A public file can stay in browser and CDN caches for a while, and the page says so.
- **An ended session.** After signing out everywhere (or a reset), an old device's still-unexpired access token **can't** change the photo (the workflow asks Auth), and, since the M11a session-revocation checkpoint, can't save the name and bio either (checked by `app:profile-checks`; before it, PostgREST trusted the token).
- **Not added in M11a-3:** per-user upload rate limits (added in M11a-4a: see [Personal data export](#personal-data-export-m11a-4a)), an operator sweep of orphaned files across all folders, and a page for public profiles (`/u/[handle]`, M11c). `/profile` sends a signed-in person to the editor.

**Authenticators and staff.** Profile changes are ordinary collector writes: like the rest of the collector app they don't ask an account with an authenticator to verify first (a session at aal1 can save them), and staff have no way to edit anyone else's profile here. Password, factor and staff protections are unchanged.

**Tests.** `profile:test` (10): the rules against the migration, counting, normalization, error mapping, the avatar URL builder (only a path in the owner's folder becomes a URL) and the avatar limits against the workflow and `next.config.ts`, and where the secret key may appear. `app:profile-checks` (110): the pages, every refusal, the database's own rules including brand names, safe rendering, cross-user and cross-site writes, public and private columns, the handle, a suspended account, an authenticator and an administrator, and the photo end to end: JPEG, PNG and WebP, EXIF removal, forged types, malformed, tiny, oversized and over-limit files, failure and retry, leftovers, ownership, an ended session, removal and storage cleanup. `app:a11y-checks` covers the new pages and states at phone and desktop widths, with keyboard and with JavaScript (counters, the preview, upload and removal). 3 app mutations (`--set m11a3`), all detected; a fourth, dropping the "never the current photo" filter, is equivalent on every reachable path (the ten-minute rule already keeps a file just uploaded) and is kept only as a guard against clock skew.

### Security decisions deferred (M11a-3)

Recorded, not implemented. **The first two need an explicit decision before real beta users are admitted.**

| Decision | Where it stands |
| --- | --- |
| **Ending access tokens at once** after signing out everywhere or a password reset | **Done** in the M11a session-revocation checkpoint: [Ended sessions](#ended-sessions-m11a) |
| **Hosted "require current password"** for a password change | **Verified** on GoTrue v2.197 with a probe Auth server, and the app now sends the current password to Auth: [session-and-password-decisions.md § 4](session-and-password-decisions.md#4-the-password-change-policy). Enabling it on the hosted project is a launch prerequisite |
| **Email response timing** | Reset requests and invitations answer alike in at least two seconds; a real SMTP sending slower than that would stand out. Measure on staging with the real provider |
| **Retention and self-service deletion (D10)** | Nothing is deleted by age; account deletion exists only as the server workflow (`deleteAccountWithAvatars`) with no route. **Decision document, M11a-4a:** [account-deletion-d10.md](account-deletion-d10.md) |
| **Minimum age (D12)** | No age is collected or checked. Public registration stays closed until it's decided ([account-deletion-d10.md § 6](account-deletion-d10.md#6-d12-minimum-age--still-open)) |

## Personal data export (M11a-4a)

Local development only. Design: [ADR-066](architecture-decisions.md#adr-066-the-data-export-is-a-streamed-download-read-as-the-person-and-expensive-requests-are-counted-in-the-database). `POST /settings/account/export` (a route handler; `src/features/export`) answers with the signed-in person's data as one JSON file (`my-game-dex-export`; version 1, version 2 since M12a, version 3 since M12 W2).

**What's in it.**
- The account id and email (from the verified token), the profile and handle, and preferences.
- Authenticators: type, status, name and date only, never a secret.
- Every copy in the collection, one entry per copy (two copies of a release are two entries), with:
  - its status, completeness, conditions, and its recorded pieces with their condition;
  - its private details: price and currency, date acquired, storage location and notes;
  - its release (platform, region, edition, variant, local title, publisher, format, media count, packaging, languages, date, product code and barcode) and its game.
- M12 W2: every wishlist entry, after the collection: its level, what was wanted as stored (release or game id, platform and region), priority, the lowest acceptable completeness, the private note, created and updated times, and how the catalog shows it now (`available`, `unavailable` or `platform_unavailable`, merged or duplicate, and what it shows), read through `wishlist_items` (RLS, owner named) and `get_my_wishlist`. No owner id, and nothing derived from the collection.
- The person's catalog submissions, with status, their note, the reviewer's note and what was submitted.

A copy on a release the catalog no longer shows keeps the title and platform the person may still see (`get_my_preserved_titles`); any other is marked `unavailable`.

**Not in it**, and listed in the file: follows and blocks, notifications, security and audit records, other people's data (no reviewer is named), and any password, token or factor secret. The file says it isn't a complete answer to a legal access request.

**How it's read.** Only as the person, with the publishable key and their session:
- `get_my_account`, `user_preferences`, the owner-only collection tables (each read also names the owner, on top of RLS), the catalog as they may read it, and the existing submission functions;
- no secret key, no Auth Admin call, and no new database read.

**Paging and failure.**
- Copies are read 200 at a time by id (keyset). Each page is four bounded reads, with pieces fetched 1,000 rows at a time, so a copy present throughout appears exactly once. The export stops at the 100,000-copy ceiling.
- The response is streamed, so memory stays at one page.
- A read that fails part way ends the download unfinished. A complete file always ends with `"complete": true`.
- It's not a snapshot: a change made during the download may or may not appear.

**Who, and how often.**
- Same site only: `Origin` must match, and `Sec-Fetch-Site` must be same-origin when sent. The auth cookies are SameSite=Lax in any case.
- The account is the verified token's subject. Nothing in the request is read.
- An account with an authenticator must have verified it (aal2), as for a password change.
- Auth must still know the session (`getUser`), so an ended session's unexpired token gets nothing.
- A suspended account can still download its data.
- **Three downloads an hour per account**, counted in the database (`take_request_slot`).
- The response is `private, no-store`, with `X-Robots-Tag: noindex`, `nosniff` and `no-referrer`. It's an attachment named `my-game-dex-{handle}-{date}.json`.

**Request limits** (migration `20261127100000_m11a4a_request_limits`).
- `take_request_slot(kind)` is a definer function for signed-in users, with fixed kinds and limits: `data_export` three an hour, `avatar_upload` ten an hour.
- It counts against the caller only and is serialized per account and kind. A refusal isn't counted, and expired times are removed on the next call.
- The table, `private.request_slots`, holds only the user, the kind and the time. It has no client access and goes with the account.

**Photo hardening (M11a-4a).**
- **Ten uploads an hour.** The slot is taken before the image is read or decoded. Removing a photo isn't limited.
- **The larger body limit now applies to `/settings/profile` only.** The proxy refuses any other POST that declares a body over 1 MB (413). A body without a declared length still meets Next.js's own limit of 2 MB plus 64 KB.
- **Leftovers are judged by Storage's clock**, from the `Date` header of its own list response, not the app's. A difference between the two clocks can't make a file just uploaded look ten minutes old. Without a readable `Date`, nothing is removed. The "never the current photo" filter (M11a-3's equivalent mutant) is now covered by a unit test of the pure `leftoverPaths`.
- **Concurrent replacements stay safe.** Each upload has its own name, and `set_avatar_path` locks the profile row and returns the previous path, so whichever activates second removes the first. A file still being activated is under ten minutes old, so it's kept.
- **Not changed:** the 16-megapixel ceiling, decoding concurrency across accounts, and an operator sweep of all folders.

**Tests.**
- `export:test` (8): shaping, statuses, preserved copies, that nothing secret or internal is shaped in, the file name, and that the export code uses no secret key, no Auth Admin and no request-supplied id.
- `profile:test` (12): adds the Storage-clock leftovers and the body-limit rule.
- `42_request_slots` (17).
- `app:export-checks` (57):
  - the page;
  - a collection of 1,053 copies with 4,202 recorded pieces, exported completely and once each across every page boundary, including two copies of one release and every field;
  - another account's data absent in both directions, including with another account's id in the request;
  - the headers;
  - signed-out, GET, cross-site, missing-Origin and cross-site fetch-metadata requests refused, without using the allowance;
  - the three-an-hour limit;
  - an account with an authenticator at aal1 sent to verify, an ended session refused, and a suspended account served;
  - failures before and part way through, never marked complete;
  - ten photo uploads then a refusal;
  - the 1 MB body limit elsewhere and 2 MB on the profile page.
- `app:a11y-checks`: downloads the file with JavaScript, from the keyboard.
- 6 app mutations (`--set m11a4a`).

Analysed in M11a-4a, nothing implemented: [ended sessions and the password policy](session-and-password-decisions.md), and [D10 deletion and retention](account-deletion-d10.md).

## Ended sessions (M11a)

Migration `20261128100000_m11a_session_revocation`. Design: [session-and-password-decisions.md](session-and-password-decisions.md), option A (approved), and [ADR-067](architecture-decisions.md#adr-067-a-signed-in-request-must-belong-to-a-session-auth-still-has).

**The rule.** A signed-in request reaches the person's own data only while its token's session is one Auth still has. `private.session_is_live()` reads the token's signed `session_id` and looks for that row in `auth.sessions`, for this user, not past its `not_after`. Auth deletes the row when a session ends, which happens on:
- sign-out on this device;
- sign-out on every device;
- a password change (for the other sessions);
- a reset (for the other sessions);
- an account deletion;
- an authenticator's first verification (Auth ends the other sessions then too).

**Details of the check.**
- It's a definer function. No API role can read `auth.sessions`, and clients can't call the check.
- It fails closed. A missing or malformed `session_id`, another user's session, or an Auth schema change (caught and logged) all answer no. `31_auth_contract` pins the columns it reads.
- It's always written `(select private.session_is_live())`, so it runs once per statement, never per row.

**Where it applies.**
- **Through the shared guards.** `is_active_user()` and `require_verified_user()` now include it, so it reaches every collector write and every function built on them:
  - copies, private details and pieces (inserts and updates);
  - the profile and preferences;
  - follows, blocks and notifications;
  - submissions (`begin_submission` reads `get_my_account`);
  - relinking;
  - the catalog editor checks (`is_catalog_editor`).
- **In owner-only policies that used no guard:** reads and deletes of copies, private details and pieces, preferences, and staff roles. Deleting your own copies is still allowed for an account that isn't active, but not from an ended session.
- **In the catalog, only for a submitter's own unpublished records:** `games_read_authenticated`, `releases_read_authenticated`, `can_read_release` and `can_use_release`.
- **In owner-scoped functions that checked only `auth.uid()`:**
  - `get_my_account`, which then returns no row, so the app treats the device as signed out;
  - `my_catalog_submissions`, `get_my_submission`, `my_submission_for_release`, `get_my_merged_submission`;
  - the preserved-copy reads;
  - `get_my_factor_status`, `get_my_onboarding`, `complete_my_password_setup`;
  - `claim_handle` and `take_request_slot`.
- **Already required a live session (unchanged):** staff and Owner functions (`mfa_session_ok`, M8b), the photo workflow, and the data export (both ask Auth).
- **Not changed:** public reads. The published catalog, catalog search and public profile cards look the same from an ended session as they do signed out.

`43_session_revocation` checks the coverage itself. Every policy that names the caller, and every definer function a signed-in user can run that uses `auth.uid()`, must reach a session check, so a future function without one fails the suite.

**Before and after (demonstrated, `db-session-checks`).** Before, after any of the events above, the old access token kept working for up to an hour (`jwt_expiry`) for everything except staff functions. Now that token, still unexpired:
- reads none of the 14 protected read paths probed (copies, purchase details, pieces, preferences, the account, submissions and the own unpublished release, authenticators, notifications, onboarding);
- performs none of the 8 protected writes probed (add, edit and remove copies, delete through the table, profile, preferences, blocks, request slots);
- still reads what's public;
- in the app, sends the device to sign in on its next page.

The checks cover:
- sign-out on one of two devices (the other keeps working) and on every device;
- a password change and a reset (the session that made the change keeps working);
- a suspended account (a live session still reads, and only removes; an ended one gets nothing);
- an invited but unfinished account;
- a deleted account;
- a moderator, a catalog editor, an administrator and the Owner (staff work still needs aal2, and stops when the session ends; the Owner record is untouched).

**Concurrency.** The check is STABLE, so it reads with its statement's snapshot.
- **A statement already running when the session ends completes.** Tested: an update sleeping three seconds while the sign-out committed was saved.
- **Every statement that starts afterwards is refused.** In one transaction, an update made before the sign-out committed, and one made after changed nothing.
- **PostgREST runs each request in its own transaction,** so a request that begins after the sign-out gets nothing.
- **Auth's sign-out doesn't wait** for statements in progress: the check reads the session row without locking it.

**Performance** (`db:session-benchmark`). The benchmark used 50,000 copies with private details, 2,000 other sessions in `auth.sessions`, and each query run as the user, with and without the check in the same transaction.
- On small queries the check adds tens of microseconds: reading the account +44 µs, updating preferences +26 µs, notifications +7 µs, the admin overview +6 µs, account search +11 µs.
- On whole-collection queries (a page, search, the summary, a copy in full, an export page, an edit) the difference was within run-to-run noise.
- **A finding unrelated to this change:** at 50,000 copies, `get_my_collection` takes about 250 ms a page, and `get_my_collection_item` about 7 ms, with or without the check. Both count over the whole collection. They're worth optimizing before collections that large are common.

**Tests.**
- `43_session_revocation` (40): the check's cases, the guards, the tables, the functions, and the coverage rules.
- `db-session-checks` (64): real Auth, as above.
- Updated to the new behaviour, where they had documented the old gap: `db-password-checks`, `app:password-checks` and `app:profile-checks`.
- The pages no longer say that a device "can keep working for up to an hour".
- 9 database mutations (`db-session-mutations.mjs`; the ninth added in M11a-5).

**Remaining.**
- Other entry points don't go through these checks. Only PostgREST serves client requests today. Storage has no client write path for avatars, and Realtime isn't used. A future client of Storage or Realtime needs its own check.
- A token stolen from a session that's still live keeps working until that session is ended. Ending it is what "sign out on all devices" is for.
- Auth's inactivity timeout, if configured, is applied by Auth at refresh. It isn't stored in `auth.sessions`, so the check doesn't see it.

### M11a-5 integration review

An independent read of the whole M11a branch found three cross-feature defects, all fixed in M11a-5 and covered by new checks:

1. **`get_my_admin_access()` still answered an ended session** with the account's staff roles, whether it is the Owner, a pending ownership transfer and an Owner recovery naming it. Its `is_active_user()` and `mfa_session_ok()` calls only set flags, so the coverage rule in `43_session_revocation`, which matches source text, let it through. Migration `20261129100000_m11a5_admin_access_session` makes it refuse an ended session; nothing it returned could be acted on. The pgTAP file now also checks this function's behaviour, since a source match can't tell a guard that gates the result from one that only sets a flag. One more database mutation (9 in all).
2. **A signed-out POST to a protected path was redirected by the proxy** with a 307 and `next` set to the POST's own address. For the data export that meant a 405 after signing in again. The proxy now redirects page loads (GET, HEAD) only; Server Actions and the export route check the session themselves and send a signed-out request to sign in with a page it can return to (`/sign-in?next=%2Fsettings%2Faccount`, a 303).
3. **Accepting an invitation while someone else was signed in on the device** replaced their session without ending it, which left it live in Auth. It now signs them out of this device first, and the page says so beforehand, as a reset link already did (ADR-064).

**The two local stacks share their keys (local only).** The Supabase CLI gives every local project the same default signing keys and the same publishable and secret keys, so the test stack and the development stack accept each other's tokens at the signature check. Tested: a test-stack user's token reaches the development database (200) but reads nothing there (no account, copies, purchase details or preferences) and takes no request slot, because its session and its user don't exist on the development stack; development Auth refuses it (403). The suites never mix them: every script reads its own stack's address and keys, and the destructive ones refuse the protected development stack. This is a test-isolation weakness, not a data exposure. Hosted projects have their own keys.

*Follow-up (recommended, not done):* the smallest supported change is in the generated test config only (`scripts/test-stack.mjs`): set `[auth] signing_keys_path` to a key file made once with `supabase gen signing-key --algorithm ES256` inside the git-ignored `.supabase-test/`, so the test stack signs user tokens with its own key and the development stack stops trusting them. The development stack, its keys and its sessions are untouched. Check first on a throwaway third project whether the CLI's fixed local API keys (`sb_publishable_…`, `sb_secret_…`, which aren't configurable in `config.toml`) still map to tokens the other stack trusts; if they do, a distinct legacy JWT secret is needed too, or the scripts must stop relying on those keys for isolation. Then a full test-stack restart, a rerun of the suites, and a repeat of the cross-stack probe (`M11a-5`) expecting 401.

**Local fixture repair (development data, not the app).** The catalog fixture made its two staff accounts in SQL without six fields that GoTrue v2.197 reads (`confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change`, `created_at`, `updated_at`), so Auth's user listing failed for everyone (500). Each fixture factor's `secret` was also `NULL`, which fails reading that one account. The fixture now writes them as GoTrue does, and `installFixture()` refuses a malformed fixture account. `scripts/fixtures/repair-fixture-auth-tokens.sql` repairs the six fields on an existing local database, guarded by exact preconditions and postconditions. It was verified on an isolated restored copy with a throwaway GoTrue (listing then works for all accounts), and was applied to the development demo with the product owner's approval after a fresh verified restore point: exactly those two rows changed, six fields each (the times set to the accounts' profile creation time, when the fixture was installed); every other account, identity, session, factor and staff role is byte-identical; Auth's user listing returns all five users.

**Remaining local limitation: the two fixture accounts can't be opened individually in Auth.** Their factors (made by the fixture's SQL) have a `NULL` `secret`, which GoTrue reads as a string, so `GET /auth/v1/admin/users/{id}`, and Studio's detail view of those two accounts, still answer 500. Listing all users and every other account's detail work. Changing those factors was not authorized; the fixture now writes `secret = ''` for future setups, and the same one-field repair on the existing two factors would need its own approval. The app never reads these accounts through Auth.

## Production launch prerequisites (M8)

**None of M8 or M10 has run on a hosted project, and none of these is resolved.** Before production, in addition to [Blockers before public authentication](#blockers-before-public-authentication) and [Requirements before any hosted registration](#requirements-before-any-hosted-registration):

| Prerequisite | Why |
| --- | --- |
| **Self-service account deletion (M11a-4b), required before the beta:** decide the D10 rows marked as blocking in [account-deletion-d10.md § 7](account-deletion-d10.md#7-decision-proposal-for-the-product-owner) (audit retention, submission notes, the staff and Owner rules), get legal review where marked, write the Terms and Privacy Notice (including cache and backup windows), then build and test it | Not implemented. People admitted to the beta must be able to leave |
| **Invite-only registration (M11a-1):** hosted `[auth] enable_signup = false` with the email provider **left on** (turning it off also blocks password sign-in and recovery, M11a-0); the invitation template (`supabase/templates/invite.html`) set in hosted Auth; `SUPABASE_SECRET_KEY` set server-only on the host; Auth audit logs still written to the database (the password step needs them); then rerun `db-invitation-checks` in configuration B and `app:invitation-checks` against staging | Tested locally only. Real invitations wait for hosting, SMTP and these checks |
| **Password recovery (M11a-2):** the recovery template (`supabase/templates/recovery.html`) set in hosted Auth; the site URL and redirect allow-list naming only the app's origin; `secure_password_change` on; `otp_expiry` an hour; SMTP whose sending time doesn't stand out (or a longer floor); consider Auth's "password changed" notification email; then rerun `db-password-checks` (in configuration B) and `app:password-checks` against staging | Tested locally only. Without the template, Auth's default email links to a GET that spends the token |
| **Profile and photo (M11a-3):** `SUPABASE_SECRET_KEY` server-only on the host (the avatar workflow uses it for the avatars bucket and `set_avatar_path` only); the `avatars` bucket created by the migration as public, WebP only, 2 MB; the Server Action body limit kept at 2 MB plus 64 KB, and any proxy or CDN in front allowing that much for `/settings/profile` only; then rerun `app:profile-checks` and `app:export-checks` against staging | Tested locally only. Uploads decode images server-side |
| **Data export (M11a-4a):** the hosting platform must not buffer or cache `/settings/account/export` (streamed, `no-store`) and must allow a long enough response for a large collection; then rerun `app:export-checks` against staging | Tested locally only |
| **Session revocation and password policy (M11a):** turn on "require current password" in hosted Auth (GoTrue `GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD`) and keep "secure password change" on; confirm sessions still carry `session_id` and that sign-out deletes the session row; then rerun `db-session-checks`, `auth:password-policy-checks` (adapted to staging), `db-password-checks` and `app:password-checks` against staging | Tested locally only |
| **Enable TOTP on the hosted project** (`[auth.mfa.totp]`), then rerun `31_auth_contract`, `db-mfa-checks`, `db-owner-checks`, `db-ownership-checks` and `app:admin-checks` against staging | Local only so far (D19). Without it no staff member can act |
| **Infrastructure key holders (D18):** name the people holding the database password, the Auth secret key and dashboard access; require MFA on dashboard accounts; enable `pgaudit` for DDL and writes to the Owner, staff and audit tables; alert on Owner changes, recoveries and trigger refusals in the server log | `postgres`, superusers and the secret key bypass every protection here |
| **Rehearse the [runbook](../operations/owner-recovery-runbook.md) on staging**, each scenario end to end, including the Admin API factor removal | The procedures are tested locally by the suites, not by people |
| **Assign the real Owner** only by the runbook, with the product owner's written approval, two authenticators, a successor and a registered succession document | No real Owner exists |
| **The Auth contract test before every upgrade** of the Supabase CLI or the hosted Auth version | Staff are locked out if Auth's tables change |
| **The retention policy** (A2, D10, M4-D10), now also covering refused attempts, recovery records, case references and factor registrations | Nothing is deleted by age |
| **Copy the audit log to write-once storage** | The log is append-only for application roles, not immutable |

**Unresolved risks, accepted for now:**
- **TOTP replay for about 30 seconds** by someone who already holds a session (F4). A GoTrue limitation.
- **The GoTrue internals dependency.** The checks read Auth tables that Supabase may change. Fails closed, guarded by the contract test.
- **Suspension doesn't end Auth sessions** (M4-D7). The database refuses every protected action.
- **Staff can remove their last factor through Auth directly,** bypassing the app's guard. The result is no staff access.
- **The procedural controls:** that the operator isn't the beneficiary, that approvers are independent, and identity checks, are recorded in case files outside the database.
- **Enrolling an authenticator needs JavaScript** to show the QR code and setup key.
- ~~An ended session's access token works until it expires~~: closed by the session-revocation checkpoint for every protected path through PostgREST. Public reads are unaffected, and a future Storage or Realtime client path needs its own check.
- **Any session signed in within a day can change the password through Auth directly**, without the current password, until hosted Auth's "require current password" is turned on (verified locally to close this; recovery sessions stay exempt). The app already sends the current password.
- **Reset and change requests reach Auth from the server's address,** so Auth's per-IP limits count every visitor together.
- **Display names may say "Admin", "Moderator" or "Staff".** The database refuses only names presenting as the platform (M2); reserved staff words apply to handles. A staff-impersonation rule for display names would be a new policy (and a database change), not made in M11a-3.
- **Photo uploads are limited to ten an hour per account** (M11a-4a), but each still decodes an image of up to 16 megapixels on the server, and decoding across accounts isn't limited.

## Reference data, imports and system (M10d)

Read-only views of what already exists (decisions D5, D7 and D8), in migration `20261122100000` ([ADR-060](architecture-decisions.md#adr-060-imports-and-the-system-are-read-only-views-for-administrators-and-reference-data-is-the-public-tables)). Nothing here starts, changes or stops an import, edits reference data, or changes a setting; there are no feature flags. The one write is resolving a reclassification item, through the existing `resolve_catalog_review`.

**Reference data (D5).** Platforms and their families and regional names, media formats and their platform pairings, region codes, markets and hardware requirements are public tables, managed by migrations. The pages read them as anon, cached for hours, after the viewer's staff access is checked; no function was added. Catalog editors and administrators open them.

**The reads (D7, D8).** Each is `SECURITY DEFINER` with an empty `search_path`, executable by `authenticated` only (not anon, `service_role` or the importer), and calls `require_active_staff('admin')` first: an active account, a live verified session (M8b) and the administrator role, or the generic `not permitted`. They write nothing, so nothing is audited, like the other staff reads.

| Function | Returns |
| --- | --- |
| `get_import_providers()` | Each source: code, name, terms URL, the reviewed copy's hash and review time, clearance and its note, its runs, those running, its last run, and its source entries (counts stop at 10,000) |
| `get_import_runs(limit, before, provider, status)` | Runs, newest first, 1 to 100 a page, paged by id, optionally by source and status (`invalid filter` otherwise): source, platform, snapshot name, hash and fetch time, cited terms hash, status, the operator's reason, start and finish, whether a running run's lease is live and until when, and its five staging counts (M10e: no other key) |
| `get_import_run(run)` | One run as above, the operator's pilot report (`catalog_import.run_report`, reused through the allow-list `private.import_report_safe`, M10e: ten counts, the status and tier maps with keys of the known form, at most 20 ignored and 20 held reasons of at most 200 characters, and eight missing-detail counts), its failed and held entries, and the candidates it reconsidered (up to 100, with their outcome and resolution, naming nobody); null for an unknown run |
| `get_import_run_records(run, status, limit, after)` | A run's staged entries in source order, 1 to 100 a page, optionally by status: type, source id, title (at most 200 characters), status, match tier, the held or ignored reason (at most 200 characters; a failure shows only its status, M10e), whether it's a possible duplicate or a shared serial, and the record it matched or created |
| `get_system_status()` | The applied migrations and the latest, whether the importer role can log in, runs in progress and those stopped with an expired lease, the last run, sources and how many are cleared, reference counts, and published games and releases (stopping at 10,000) |

- **Never returned:** a run's lease id or checkpoint, a source entry's raw payload (including the payload values `run_report` counts by: release types and flags) or match notes, the importer's database error message for a failed entry (an internal diagnostic: the operator's log has it), a credential, connection string, address, setting, environment value, version string, or any detail of the importer role beyond whether it can log in.
- **Catalog editors don't read import runs or sources (D8).** Their reclassification queue names each release and the reason, and links to the release's record.

**The reclassification queue.** `/admin/catalog/reclassifications` lists open items, oldest first, through `get_catalog_review_queue`, with each release as the editor may read it. Resolving an item calls `resolve_catalog_review` (M5b, unchanged), which:
- needs an active catalog editor or administrator with a verified session (`begin_catalog_edit`), and a reason of 1 to 500 characters;
- closes only an open, queued item: a withdrawn or resolved one is `record unavailable`;
- records who resolved it, when and how, and audits it (`catalog_review_resolved`, with the reason and the item), so the release's history shows it;
- changes no catalog record, so it needs no recent verification (the D3 matrix lists it with the other writes that need only a live session).

The page labels it as the one write here, beside a reason field that says "Visible to other catalog staff." It works without JavaScript and redirects back with a fixed notice or error.

**Tests.** `38_imports_system` covers the grants and definitions, every refusal (anon, a collector, an editor, a moderator, a suspended administrator, an administrator at aal1), the fixed keys, the bounds and filters, that no lease, checkpoint or payload appears, the system view, and the resolution's rules, audit and its leaving the release unchanged. `db-mfa-checks` section 9 does the same over the API with real sessions. `app:reference-checks` drives the pages as each role, including a forged resolution, that every reference, import and system page has no writing form, and that none shows a key or address; `app:a11y-checks` audits each page at every width. The 18 `m10d` mutations prove the tests catch each weakening.

## Accounts, audit and staff (M10e)

M10e makes the existing M8 pages more useful without changing who may do what. Four new reads (migration `20261123100100`), each SECURITY DEFINER with an empty `search_path`, executable by `authenticated` only, checking the caller with `require_active_staff` (active account, confirmed email, handle, a live session verified with a TOTP factor) before anything else. None of them writes, so none is audited, like every staff read. Every change still goes through the audited M8 functions (`set_account_status`, `grant_staff_role`, `revoke_staff_role` and the Owner functions), which decide every rule again, including recent MFA and no automatic replay after a step-up.

| Function | Who | Returns |
| --- | --- | --- |
| `search_accounts(query, limit)` | Moderators and up | Accounts whose handle starts with the query (2 to 24 letters, numbers or underscores, compared as text, so `_` isn't a wildcard), 1 to 25: id, handle, name, status, roles and whether it's the Owner's. Never by email or name |
| `get_account_summary(handle)` | Moderators and up | One account: the fields above and when it joined; how often it was suspended and reinstated, refused status changes, and the last status change and who made it; and its last 20 events. Moderators see status changes and refused status changes, without the reasons staff wrote (since the [M10 integration review](#m10-integration-review)); administrators also staff-role changes and every refusal about it, with reasons. Null for an unknown handle |
| `get_audit_log(limit, before, action, kind, outcome, actor, target, since, until)` | Administrators | The audit log, 1 to 100 a page, newest first, by action, kind (account status, staff, ownership, catalog, operator), outcome (done, refused, operator), the handle that acted or was acted on, and a range of at most 366 days (one end alone covers 366 days from it). An unknown filter is `invalid filter` |
| `get_staff_overview()` | Administrators | The number of each role; each staff member (at most 500) with their roles, whether they're the Owner or successor, their standing as a fixed word (active, suspended, deactivated, unverified, no handle, closed, or unavailable), their verified and mature authenticator counts, and when they last acted; and the last 20 staff changes |

**Every event goes through one allow-list** (`private.audit_event_view` and `private.audit_details`): its id, time, action, outcome, reason, the handles that acted and were acted on (and whether an account was involved at all), and details under known keys only (refusal code, attempted operation, role, from, to, status, kind, by, cause, reason code, previous status, copies, entity), plain values, strings cut to 80 characters. A catalog event names its game or release, by id, only so the page can link to the record. Account ids, fingerprints, tokens and any other metadata never leave the database through these reads.

**Never returned:** an email address, private profile field (bio, settings), collection, copy, purchase or price, private note, authenticator secret, name or id, recovery material, session or token.

**Unchanged.** Catalog editors keep the bounded record history of M10b (ADR-058) and see no account or staff events. Audit retention is unchanged and remains a launch decision: nothing deletes audit rows.

**The pages.** `/admin/accounts` searches by the start of a handle and opens an account with its moderation summary, history and the one action the viewer may take, or why there is none; it explains who can do what. `/admin/audit` adds the kind and outcome filters, outcome markers, and links from each handle to the account and its events and from a catalog event to its record. `/admin/staff` adds the role counts, each member's standing and authenticator readiness (one verified factor to use `/admin`; two registered 24 hours ago for Owner actions), why a role can't be removed, and recent staff changes.

**Tests.** `39_accounts_audit_staff` (76) covers the grants and definitions, every refusal, the fixed keys, the allow-list, the bounds and filters, that no email, factor name or id, or raw metadata appears, and that nothing is written; `db-mfa-checks` section 10 calls each read over the API as anon, service_role, a collector, an editor, a moderator at aal1 and aal2, and an administrator; `app:admin-checks` section 6b and `app:a11y-checks` drive the pages; 20 `m10e` mutations (with the import allow-list's).

## Assigning the first administrator

**No real administrator has been assigned, and nothing does this automatically.** There's no bootstrap endpoint, and no API role can write to `staff_roles`, including `service_role`. Staff status comes from this table only. It's never read from metadata or JWT claims. Tests confirm a signup, a JWT claim, a profile update, a direct write and an API request can't grant a role.

**Since M8, the first administrator is the Owner.** `private.assign_initial_owner` assigns the Owner and grants `admin` in one audited step, as described in the [runbook](../operations/owner-recovery-runbook.md#assigning-the-first-owner). After that, only the Owner grants or revokes `admin`. The M4 procedure below is kept for reference. Don't use it on a project that will have an Owner: an administrator added this way can't be removed until an Owner exists.

The M4 procedure, by a named operator with direct database access, as a deliberate manual step:

1. The product owner approves in writing who will hold the role.
2. That person creates an account, verifies their email and claims a handle, like anyone else.
3. The operator connects directly to the database as `postgres`. This is never done from application code, and never through the API.
4. The operator runs this, replacing the placeholders, and checks that it reports exactly one inserted row. The audit row and the role commit together:

```sql
begin;
select private.record_operator_action(
  (select p.id from public.profiles p where p.handle = '<approved handle>'),
  'First administrator, approved by <approver> on <date>',
  '{"role": "admin"}'
);
insert into public.staff_roles (user_id, role, granted_by)
select p.id, 'admin', null
from public.profiles p
where p.handle = '<approved handle>';
-- Expect INSERT 0 1. If not, roll back.
commit;
```

5. The operator also keeps the written approval outside the database.

After that, staff are managed only through the audited functions in [Staff actions](#staff-actions) and [Staff authority (M8)](#staff-authority-m8). Since M8 the Owner is always an administrator, so the case of no active administrator remaining is a recovery, by the [runbook](../operations/owner-recovery-runbook.md).

## Handles

Handles are lowercase ASCII `a-z`, `0-9` and `_`, 3 to 24 characters. `public.claim_handle()` is the only client path to setting one.

**Ordinary uniqueness is by canonical spelling**, enforced by a database constraint. A claim may be in any case and is stored in lowercase, so `Marko` and `marko` are one handle. Input is validated as ASCII before lowercasing, because some non-ASCII letters lowercase to ASCII. `mike_1985` and `mike1985` can coexist, and so can `badminton` and `b4dminton`.

**Normalization protects reserved names and brand terms only.** `private.handle_skeleton()` removes underscores, lowercases, and folds the approved lookalikes: `0`→`o`, `1` and `i`→`l`, `3`→`e`, `4`→`a`, `5`→`s`, `7`→`t`. It's used only for comparison, and a stored handle is never changed.

| Attempt | Result |
| --- | --- |
| `admin`, `ADMIN`, `adm1n`, `admln`, `4dmin`, `a_d_m_i_n`, `_admin_` | Refused: reserved, same skeleton |
| `support`, `supp0rt`, `5upport` | Refused: reserved, same skeleton |
| `my_game_dex`, `myg4med3x`, `mygamedex_fan`, `the_gamedex` | Refused: a brand term anywhere in the name |
| `marko` or `Marko`, while `marko` is live or held | Refused: same canonical handle |
| `badminton`, `administrators_fan`, `support_group` | Allowed: reserved names other than brand terms only match whole |
| `b4dminton`, while `badminton` is live | Allowed: a different spelling, by product-owner decision |

A taken, reserved or held handle gives the same message, so the response doesn't reveal which applies. Display names are also checked for brand terms, including lookalikes. Other reserved words are allowed in display names, because a display name doesn't identify an account the way a handle does.

**Known limits.** Normalization covers only these approved variants. Other lookalikes like `rn` for `m` aren't caught, and non-ASCII lookalikes can't occur in handles but can in display names. Because lookalikes of ordinary users are allowed, someone can register `b4dminton` to imitate `badminton`. Handling that is a matter for reporting and moderation.

**Changing a handle.** All of this is enforced in `claim_handle()`, and the columns behind it have no client read or write grant.

| Situation | Result |
| --- | --- |
| First claim | Allowed. Starts the 30-day clock, and allows one correction until exactly 24 hours later |
| Within 24 hours, correction unused | One change allowed. Uses the correction, and restarts the 30-day clock |
| After using the correction | Refused until 30 days after the correction |
| At or after 24 hours, correction unused | Refused until 30 days after the first claim |
| 30 days or more since the handle was last set | One change allowed, restarting the 30-day clock. Never grants another correction |
| Same handle again, in any case | No change, and doesn't use the correction |
| Failed attempt: reserved, taken, held or invalid | No change, and doesn't use the correction |

**Holds.** Every released handle, whether from a correction, a later change or a deleted account, is held for 30 days by exact spelling, so nobody can take it immediately to impersonate its former owner. That includes the owner: a correction can't be undone straight away. A hold stores no link to the person. Expired holds stop applying immediately. `private.purge_expired_handle_holds()` only tidies expired rows. It never touches accounts, reserved names or anything else, and nothing schedules it yet. Clients have no access to holds, directly or through the API.

**Concurrency.** Claims and releases take a per-handle lock until commit, in a fixed order, and a claim first locks the user's own row. So a claim can't slip in while another transaction is releasing that handle, and one correction can't be used twice. Reserved-name checks read a table no client can change, and don't depend on any index on `profiles`.

## Avatar storage

The `avatars` bucket is public for reads because a profile card is public. **Clients have no write path.** With no policy on `storage.objects` for this bucket, an upload, overwrite, move, list or delete from `anon` or `authenticated` is refused, including an owner on their own folder. Files arrive only through the server workflow in `src/features/avatars`, imported through its `server-only` entry point:

1. **Verify on every mutation.** The user's token is checked with the Auth server, and `get_my_account` confirms the account is active.
2. **Validate the bytes.** At most 2 MB. The signature must be JPEG, PNG or WebP, and the declared type and name are ignored. The file must fully decode, with the decoded format matching the signature. Between 32 and 4096 pixels per side, at most 16 megapixels, and not animated. Both size limits are checked from the header, before decoding. The side limit stops extreme shapes, and the pixel limit bounds total memory. SVG and GIF are refused.
3. **Re-encode** to a 512×512 WebP with metadata removed. Only this output is stored.
4. **Upload with the secret key**, to `{user id}/{random uuid}.webp`, with overwriting off. The key stays on the server.
5. **Activate** through `public.set_avatar_path()`, executable only by `service_role`. It requires the file to exist, and a `CHECK` requires the path to be in the owner's folder with a random name.
6. **Remove the old file** through the Storage API. If activation fails, the new file is removed and the current avatar keeps working.

The bucket also accepts only `image/webp` up to 2 MB, even with the secret key. Errors return a code and never pass on upstream responses.

**Limits of this design:**

- Between steps 4 and 5, a validated file is publicly readable at an unguessable URL. A crash there leaves an orphan.
- `replaceAvatar` reports `previousRemoved: false` if removing the old file fails, and the caller must log and retry. A public file stays readable until then.
- Public files can be cached by browsers and CDNs after deletion. The workflow sets a long cache lifetime, because names never repeat, and this needs [legal review](#legal-and-age-blockers).
- Validation depends on `sharp` and its bundled image libraries, which need security updates.

**Future work, outside M2:** the upload route, meaning a route handler or server action, and its session integration. Also a request size limit applied before reading the body, per-user upload rate limits, the settings UI, production configuration of the secret key, and a sweep for orphaned files.

**M11a-3** built the Server Actions, the body limit, the settings UI and a per-user cleanup of leftover files: see [Profile editing and avatars](#profile-editing-and-avatars-m11a-3). Still to do: per-user upload rate limits, production configuration of the secret key, and a sweep across every folder.

## Account deletion

`deleteAccountWithAvatars()` clears the avatar path, removes every file in the user's folder through the Storage API, and then deletes the user through the Auth Admin API. It takes a user ID, so its caller has to authorize the request. No client route exists yet.

| Data | On deletion |
| --- | --- |
| `auth.users`, `profiles`, `user_preferences`, `staff_roles` | Removed, by cascade |
| Notifications the user received or caused | Removed, by cascade (M4-D4) |
| Files in the user's avatar folder | Removed by the workflow |
| Handle | Held for 30 days, with no link to the person |

**Deleting a user any other way leaves their files publicly readable.** Storage isn't part of the database. Tests confirm that a direct Auth Admin delete and a SQL delete from `auth.users` both succeed with the file still public. That includes the Supabase dashboard, which isn't tested but uses the same Admin path.

### Required deletion procedure

1. Delete accounts only through `deleteAccountWithAvatars()`. Don't use the dashboard, the Auth Admin API or SQL.
2. If it fails, run it again. It's safe to repeat until the auth user is gone.
3. If an account was deleted another way, an operator must immediately list `{user id}/` in the `avatars` bucket and remove those files **through the Storage API**, then record that it happened. Don't delete from `storage.objects` with SQL. Tests confirm Storage API removal works.
4. Deleted public files may remain in caches for a time. See [Legal and age blockers](#legal-and-age-blockers).

On the local stack, a deleted user's token was refused by Auth, found no account and changed nothing.

The treatment of later user content stays under [D10](architecture-decisions.md#decisions-requiring-product-owner-approval) as those tables arrive.

## Retention of unverified accounts

**Nothing deletes unverified accounts. No scheduled job exists, and no scheduler is installed.** A test confirms an old unverified account is left alone.

**Proposed, pending legal and product approval:** remove accounts unverified after seven days.

If approved, a safe design would be:

- Candidates must have `email_confirmed_at` null, no handle, and be older than the retention period, rechecked at deletion.
- It deletes through the Auth Admin API, not SQL, in small batches.
- It starts with a dry run that reports counts only, reviewed by an operator before any real run.
- It records counts without email addresses, and has its own tests.

Handle holds follow the approved 30-day rule, and don't depend on this decision.

## Legal and age blockers

These are legal and product questions. They need qualified legal advice, and **no technical control here answers them**.

**Registration stays closed for real users until these are resolved.**

| Question | Status |
| --- | --- |
| Minimum age (D12) | Provisionally 16, subject to legal review |
| Whether a self-declared age is acceptable | Open. Regulators in several jurisdictions, including Australia, the UK, Brazil and the EU, and the US FTC, have questioned or rejected self-declaration for some services. How this applies here is for counsel |
| What to do if a user turns out to be under age | Open |
| Whether a parental consent flow is needed in any market | Open |
| Retention of unverified accounts | Seven days proposed, not approved |
| Retention and deletion of user content (D10) | Open |
| Retention of catalog submissions, review history and audit rows (A2, D10, M4-D10) | Open. **Blocks production launch, not development.** The policy must decide how long submission requests, their free-text notes and snapshots, editors' notes and withdrawn requests are kept; whether account deletion clears `reason` and the audit `actor_id`; and how an erasure request reaches submission notes, the free text in catalog rows, and backups. Until then the history is kept and the submitter set to null. Nothing invents a policy or deletes audit history. See [Personal data in submissions](#catalog-submissions-m7a) |
| How long deleted public files may remain in caches and backups | Open |
| Lawful basis, privacy notice and terms | Not written |
| Data region and processors (D13) | See [Data region and legal review](#data-region-and-legal-review) |

**Technical assumptions, separate from the above:**

- No age or date-of-birth field exists, and none is collected. No identity documents are collected, and no age verification exists.
- A future age requirement can be added without changing M2, but none has been designed, because the legal answer decides what it needs.
- Supabase's default error messages and tokens were tested for behavior, not compliance.

## Storage

Supabase Storage needs its own policies, and public buckets bypass them for reads: anyone with the URL gets the file.

| Bucket | Public | Contents | Write |
| --- | --- | --- | --- |
| `avatars` | Yes | Avatars, re-encoded to WebP | Server only. See [Avatar storage](#avatar-storage) |
| `catalog` | Yes | Approved catalog images | Staff and server |
| `catalog-submissions` | **No** | Images on unverified submissions | Own folder. Moved to `catalog` on approval |
| `post-media-public` | Yes | Images on public posts | Own folder |
| `post-media-private` | **No** | Images on followers-only or private posts | Own folder. Read through short-lived signed URLs |

The split matters. If followers-only images were in a public bucket, the URL alone would be enough to view them. Changing a post's visibility must move its images between buckets, handled by a server function.

Upload rules, for the buckets still to be built. Avatars are stricter, and `catalog` is staff and server only:

- Paths start with the user's ID, and the policy checks that against `auth.uid()`.
- Size limits and a MIME allow-list on each bucket.
- **Re-encode every image on the server, which strips metadata.** Photos of a collection taken at home can contain GPS coordinates, and this is a real risk to collectors who own valuable items.
- Serve only re-encoded files, and never allow SVG uploads from users because they can carry scripts.

## Requirements checklist

| Requirement | How it's enforced |
| --- | --- |
| Can't modify another user's profile | RLS `id = auth.uid()` on update; column grants. Tested directly and through the API |
| Followers-only content needs an accepted follow (M3) | `can_view_level` requires an accepted follow and an active viewer. Pending, rejected and suspended followers are refused, and staff status is never read |
| Follows and blocks can't be written directly (M3) | No client or `service_role` grant, no policies, functions that take the actor only from `auth.uid()`, and pair locks |
| Blocks can't be bypassed through direct APIs (M3) | Card policy, helper checks and function checks, tested through the API and with held-open transactions |
| Private profile settings stay private (M2) | No `SELECT` grant on those columns for any client role, which also blocks filtering and sorting on them |
| Staff roles can't be self-assigned (M2) | No client or `service_role` write grant, a database-backed helper, and a signup trigger that never reads metadata |
| Staff changes are authorized, serialized and audited (M4) | Functions only, requiring active staff, under one lock, with the audit row in the same transaction. Tested directly, through the API and with held-open transactions |
| The audit log can't be read or changed by clients (M4) | `private` schema, no privileges for any API role, append-only triggers. Owners and superusers aren't constrained, as documented |
| Suspension applies to existing sessions (M4) | Every write path reads `account_status` from the database. Tested with a suspended user's live session |
| Staff privileges need live MFA (M8) | `has_staff_role` reads Auth's live session, factor and claim rows, never the token alone. Sensitive actions, published merges included, need a verification in the last 10 minutes. Tested through direct API calls with stale, signed-out and downgraded tokens |
| The Owner stays protected whatever its MFA (M8) | Protections use `is_designated_owner` only. Owner authority (`owner_authority_refusal`) is checked separately, and needs two factors registered for 24 hours |
| Factor maturity can't be backdated (M8) | One writer with no arguments, at `now()`. No client privilege on the ledger, and an immutable trigger |
| Only the Owner changes administrators, nobody changes themselves (M8) | The staff functions' matrix, refused attempts audited. Tested directly, through the API and through crafted forms |
| Exactly one Owner in every committed state (M8) | Singleton key, the owner-change trigger and one lock order, with forced races in `db-ownership-checks` |
| Admin pages reveal nothing private (M8) | Read functions return no email, secret, purchase detail or collection. `notFound()` for anyone without the section's role. Privacy scans in `app:admin-checks` |
| Notifications are private to their recipient (M4b) | No privileges on the table for any API role. Four functions that take the recipient from `auth.uid()` |
| Notifications keep M3's promises (M4b) | Created from status transitions, so a cooldown retry notifies nobody. Withdrawn when a request leaves pending, removed on block, hidden while the actor isn't visible |
| Notifications can't reveal staff reasons (M4b) | A check constraint allows only the status in a moderation notice, and it never names the actor |
| Unpublished catalog records stay private (M5a) | Read policies check `status`, child tables check `can_read_release`, and column grants hide who submitted or verified a record |
| Only catalog editors change the catalog (M5a) | No write grants. Audited functions that take the shared staff lock, then check the role |
| Imports can't bypass the import rules (M5b) | The tool connects only as `catalog_importer`, which can only call the `catalog_import` functions, and those enforce clearance, audit, one run per snapshot, field locks, evidence and source ids |
| Imports never verify, publish or overwrite editorial work (M5b) | Candidates are created under review. Only empty, unlocked fields of unverified records are filled |
| Nothing is published unverified or invented (M5a) | Constraints require verification and a complete edition to publish, and a commit-time trigger requires the game, pairing and release to be published together |
| Handles can't bypass the rules (M2) | `claim_handle()` is the only path, with no client grant on `handle`, `handle_changed_at` or `handle_correction_until`, no access to holds, and per-handle locks |
| Avatars can't be written by clients (M2) | No storage policy for the bucket, server-only workflow, and a `CHECK` on the path |
| Can't modify another user's collection items | RLS on owner; `WITH CHECK` prevents transfer; composite keys prevent cross-owner links |
| Can't access private collections without permission | Private by default; layered visibility policy; accepted follows only; purchase data in an owner-only table |
| Can't modify another user's posts | RLS on author; column grants prevent forging counters and moderation status |
| Can't read conversations they don't belong to | Membership helper on all messaging tables; no `anon` grant; no staff read policy |
| Purchase information stays owner-only (D2) | Separate table with no read path for anyone else |
| Private information isn't exposed to signed-out visitors (D3) | `anon` grants limited to public tables, with row checks on each |
| Unverified records don't become global entries (D5) | Status has no client grant, one approval function, and published-only references |
| Users can't attach items to another user's submission (D5, Q7) | `can_use_release()` in insert and update policies, because foreign keys ignore RLS |
| Approval doesn't reveal who owns a copy (D5, Q7) | `submitted_by` is cleared on approval, enforced by a `CHECK`, with credit kept in a staff-only table |
| Indexing doesn't affect access (Q3) | No policy reads `allow_search_indexing` |
| Digital products stay out of the catalog (physical-only scope) | No digital values or fields, required `media_format_code`, staff review, and an `excluded` state |
| Reference data can't be changed by clients (M1) | Only `SELECT` is granted, with no write policy. Tested as `anon`, `authenticated` and `service_role`, directly and through the API |
| Invalid records stay private and uncounted (Q9) | `record_status` in the read policy and in the shared count function |

## Design probe

To test these patterns before writing them down, we ran throwaway scripts with a subset of the tables, real roles, and real policies. They ran on both PostgreSQL 18.6 and 17.5 (PGlite), because Supabase's platform appears to default to 17. All four rounds passed on both versions, **200 checks in total**: 49 on the original design, 43 on the D1 to D9 changes, 43 on the physical-only scope, region model, game relations and Q3 to Q7, and 65 on Q8, Q9, Q12, A1 and A2. The scripts weren't added to the repository.

| Area | Verified |
| --- | --- |
| Private data | A public item row has no price or notes columns. `anon` has no access to the private table. A follower reads 0 private rows. Owner reads their own |
| Modifying others | Updates to another user's profile, item and post affect 0 rows. Item ownership can't be transferred. Can't post as another user |
| Forgery | A user can't change their follower count, suspension status, a post's like count or its moderation status |
| Visibility | An accepted follower sees a followers-only collection. Pending followers, strangers and `anon` don't. A block overrides an accepted follow |
| Shelves | A private item on a public shelf is hidden. Can't shelve another user's item or use another user's shelf |
| Messaging | Non-members read and send nothing. Sender can't be spoofed. The naive policy fails with recursion, and the helper fixes it |
| Staff and reports | A moderator can't write a staff column directly, only through a function that checks the role and records an audit row. Non-staff callers are rejected. A reporter can't read `reports` and sees only safe fields through a function |
| Private defaults (D2) | New items and shelves are hidden from `anon` and other users. A public item stays hidden until the collection is also public. A post can't be created without a visibility |
| Indexing (D3) | A signed-out page can read the preference, which is off by default. Another user can't change it |
| Submissions (D5) | Marked unverified. Hidden from `anon` and others, including a new game-platform pairing. The submitter can attach copies immediately, and others can't, on insert or update. Posts and wantlists can't reference it. Users can't approve it. A second user can submit the same release without learning of the first. Approval publishes and clears the submitter, and a `CHECK` rejects publishing with one attached. Merge moves copies. Rejection keeps them |
| Identity and ratings (D6, D8, D9) | Different packaging is a separate release. Scores accept 0.5, 9.5 and 10, and reject 0, 9.3 and 10.5. A user owning no copy can review, and an unverified game can't be reviewed |
| Physical-only scope | Digital values aren't valid media formats. A release requires a physical medium |
| Allowed items (Q12) | Loose, incomplete, complete and sealed copies are accepted. Box-only values don't exist, a missing medium is rejected, and contradictory states fail. A component can't exist without an item, and adds nothing to a count |
| Partial media (Q8) | Playability defaults to `unknown`, a qualifying release can say a download is required, and users can't change it |
| Statistics and retention (A1, A2) | Owned, pending, not approved and invalid preserved are separate, and only owned is counted. The official count is the same signed out. The summary only describes the caller. A ten-year-old preserved record remains. The owner can delete it, and other users can't |
| Invalid records (Q9) | Only staff can exclude. Nothing is deleted. Every owner is notified, and it's audited. The owner still reads the record and its private data, while `anon` and others can't, and it leaves public shelves. It stops counting, and no new additions are allowed. The owner can't clear the flag, but relinking corrects it. A wrong exclusion can be reversed |
| Regions and markets (D7) | Old tree codes are rejected. One release can list several markets, and no rule ties markets to a region code. Unknown means `unknown` and no markets. Users can't edit markets. An unverified release's markets stay hidden |
| Classification and materials (Q2) | Relationships are public only between published games, and users can't write them. Components follow the parent item's visibility |
| Q3 to Q5, public cards | Indexing on doesn't expose a private collection, and indexing off doesn't hide public content. The profile card stays public with a private collection. Wantlists default to private. An unspecified post fails, and the selected visibility is enforced for `anon`, pending and accepted followers |
| Integrity | A composite foreign key with a null partner is skipped by PostgreSQL, and the `CHECK` closes that gap. Release needs a recorded game and platform. Duplicate release rejected, including with null variant. Release with owners can't be deleted. Two copies allowed. Post survives its item's deletion |

**What the probes didn't cover:** all 45 tables, a real Supabase environment, Supabase's own Auth, Storage and Realtime, or performance at scale. It validates the patterns, and the real policies still need their own tests. M0 to M2 have those tests on the local stack, and later steps add theirs.

The indexing result above predates M2: signed-out clients can no longer read that preference.

## Testing the real policies

M0 to M3 have this in place. `npm run db:mutation` also applies each violation in `scripts/security-mutations.mjs` to the local stack, and fails if one can't be applied, isn't detected, passes a suite expected to fail, or if a subprocess times out or exits abnormally.

### Mutation runners need an explicit opt-in (2026-11-20)

**What happened.** During M12c-B1 checkpoint four, a shell loop meant to run the ordinary database suites (`for f in scripts/db-*-checks.mjs`) also started the database mutation runner. The runner was named `scripts/db-mutation-checks.mjs`, like an ordinary suite.
- **Why it could run.** Started with no arguments, it selected every suite (`--suite` defaulted to `all`), and it resets the stack it targets with `supabase db reset`.
- **What stopped it.** The loop had set `MGD_STACK=scratch`, and the run stopped before applying anything, because the combined "all" selection failed the runner's own name-uniqueness check.
- **What it touched.** Nothing changed except two log files in `~/.my-game-dex/mutation-recovery/my-game-dex-scratch/`. Nothing protected the M12c-A or B1 stacks: `MGD_STACK=test` or `b1` would have been reset.

**Corrective action.**
- **Renamed.** The runners are now `scripts/mutation-db-runner.mjs` and `scripts/mutation-app-runner.mjs`, and the npm script is `app:mutation`. No `*-checks.mjs` pattern matches them.
- **One guard, called first.** `scripts/lib/mutation-guard.mjs` runs before anything else in both runners and the campaign: before a log, a lock or a stack call. A run needs all of these:
  - `MGD_MUTATION_TESTING=1`;
  - an explicit selection: `--suite <name>` (or `--self-test database|all`) for the database runner, `--set <name>` for the app runner;
  - for the database runner and the campaign, `MGD_STACK=scratch`. The disposable stack is the only one they may reset; development, M12c-A and B1 are refused.
- **What stays open.** `--recover`, `--self-test offline` and `mutation:campaign -- --dry-run` need no opt-in, because they restore, touch only a temporary workspace, or run nothing. The offline self-test's interrupted child is allowed only on its own `mutation-selftest-*` folder under the system temporary directory.

**Tests.** `npm run mutation:guard-test` (`scripts/mutation-guard.test.mjs`, offline, also in CI) has 9 tests. They check that:
- the guard refuses each missing condition and every non-scratch stack;
- recovery and the offline self-test stay available;
- no `scripts/*-checks.mjs` file references mutation tooling or resets a stack;
- the old file names are gone;
- each runner, started as in the accident (no arguments, no opt-in), refuses without writing a log or touching a recovery directory.

The runner's own offline self-tests still pass (32 of 32).

For each step:

1. **Policy matrix tests in CI.** (Since M14b the authorization, identity, catalog and other database suites, and every pgTAP file, run in CI on a disposable scratch stack; see the README's Continuous integration section.) For each table, act as `anon`, the owner, a stranger, a pending follower, an accepted follower, a blocked user and staff, then assert allowed and denied actions.
2. **Schema guard tests in CI.** (Since M14b: `03_schema_guards` and the inventories in `01` and `10` run in CI.) Fail the build if any `public` table lacks RLS, if `anon` has a grant on a table not on the approved list, or if a `SECURITY DEFINER` function lacks a fixed `search_path`.
3. **Performance tests.** Run `EXPLAIN` on feed and collection queries with realistic data. Supabase's guidance is to wrap `auth.uid()` as `(select auth.uid())`, index the filtered columns, and scope policies with `TO authenticated` where possible ([Supabase RLS performance](https://supabase.com/docs/guides/database/postgres/row-level-security)). Helpers taking per-row values can't be cached this way, so they need measuring.
4. **Run Supabase's security advisor** before each release.

## To verify when creating the project

These were checked in November 2026 where possible, but could not be fully confirmed. Most can be checked first on the local Supabase stack, and must be confirmed again on the hosted project. The [Phase 2B plan](architecture-decisions.md#before-implementation) makes them a required first step:

- The Data API grant behavior on a hosted project. It differs from the announcement on the local stack, and the design no longer depends on it, but M0's tests must be rerun there.
- The PostgreSQL major version and supported extensions on a hosted project. The local stack runs 17.11, with no built-in `uuidv7()`. See [ADR-007](architecture-decisions.md#adr-007-uuid-strategy).
- The current recommended way to verify a session on the server.
- Every check in `scripts/db-identity-checks.mjs`, including Auth rate limits, the private-column denials, and bucket settings. See [Requirements before any hosted registration](#requirements-before-any-hosted-registration).
- That `postgres` can create the `on_auth_user_created` trigger and the `avatars` bucket through migrations on a hosted project. Local behavior is confirmed only.
- GraphQL. `pg_graphql` is disabled on the local stack, so no second path to private columns exists there. If enabled, it needs the same tests.
- Realtime authorization for messaging. Decide between Broadcast and Postgres Changes in the Messaging phase.
