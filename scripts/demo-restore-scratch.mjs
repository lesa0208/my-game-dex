// Post-M19 integration rehearsal, on the disposable SCRATCH stack only: restores a demo backup
// (the demo backup tool) into a new, empty database in scratch's PostgreSQL, swaps it in as scratch's
// `postgres` database (scratch's own is kept as scratch_before_rehearsal), checks the restored copy
// is identical to the backup's fingerprint, then (with --migrate) applies the integration branch's
// pending migrations with the Supabase CLI and writes the fingerprint after.
//
//   node scripts/demo-restore-scratch.mjs restore <backup dir>
//   node scripts/demo-restore-scratch.mjs migrate <backup dir>
//
// Backups come from the demo backup tool (outside the repository, with the demo's data). Regression
// checks: scripts/demo-restore-scratch-checks.mjs.
//
// Never touches the demo, the pilot, B1, development or the test stack: every command names the
// scratch container or project. Undo: MGD_TEST_STACK=scratch node scripts/test-stack.mjs reset.
//
// 2026-12-01, restore race fix (approved with the catalog population brief; ACP-1 commits it):
//   - the swap is deterministic: new connections to `postgres` are blocked first (allow_connections
//     false), sessions are terminated AND waited for (pg_terminate_backend(pid, 10000)), and the
//     swap stops if any session remains, listing them; connections are re-enabled afterwards, and in
//     a finally on whichever database is named postgres if the swap stopped half-way;
//   - no silent retry: a failure exits non-zero; a retry is a deliberate new run;
//   - every step is named; on failure restore-<UTC>.log beside the backup holds the step, the
//     command (arguments only, never environment values), its exit status, full stdout and stderr,
//     scratch's PostgreSQL log for the failure window, the database list and the remaining sessions;
//   - unsafe leftover state is refused, never dropped: no `postgres` database (a half-swapped
//     scratch), or a `demo_copy` that has sessions.
// Test-only fault injection (regression tests): MGD_RESTORE_TEST_SKIP_TERMINATE=1 skips the
// termination, so a held session must stop the swap at "check no session remains".
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DB = "supabase_db_my-game-dex-scratch";
const PROJECT = "my-game-dex-scratch";
const repo = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const [command, backupDir] = process.argv.slice(2);
if (!["restore", "migrate"].includes(command) || !backupDir) throw new Error("Usage: node scripts/demo-restore-scratch.mjs restore|migrate <backup dir>");
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
const startedAt = new Date();
const ENV = { ...process.env, MSYS_NO_PATHCONV: "1" };

/** The step being run and the last external command, for the failure log. */
let step = "start";
let lastCommand = null;
class StepError extends Error {
  constructor(message, detail = {}) {
    super(message);
    Object.assign(this, detail);
  }
}

const docker = (argv, input) => {
  // Arguments only: never the environment, which may hold keys.
  lastCommand = ["docker", ...argv.map((a) => (a.length > 300 ? `${a.slice(0, 300)}…` : a))].join(" ");
  try {
    return execFileSync("docker", argv, { input, maxBuffer: 2 * 1024 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"], env: ENV }).toString();
  } catch (error) {
    throw new StepError(`${step}: the command failed (exit ${error.status ?? "?"})`, {
      exitStatus: error.status ?? null,
      stdout: error.stdout?.toString() ?? "",
      stderr: error.stderr?.toString() ?? "",
      sqlInput: input && input.length < 20000 ? input.toString() : null,
    });
  }
};
const sql = (database, text) => docker(["exec", "-i", DB, "psql", "-U", "supabase_admin", "-d", database, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"], text);
const fingerprint = () => docker(["exec", "-i", DB, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-v", "ON_ERROR_STOP=1"], readFileSync(join(repo, "scripts", "sql", "integrity", "fingerprint.sql")));
const services = () => docker(["ps", "-a", "--filter", `label=com.supabase.cli.project=${PROJECT}`, "--format", "{{.Names}}"]).trim().split("\n").filter((n) => n && n !== DB);
const databases = () => sql("template1", "select datname from pg_database order by 1;\n").trim().split("\n").filter(Boolean);
const SESSIONS_SQL = (db) =>
  `select coalesce(string_agg(format('pid %s, %s, application %s, user %s, state %s', pid, coalesce(backend_type, '?'), coalesce(nullif(application_name, ''), '-'), coalesce(usename::text, '-'), coalesce(state, '-')), E'\\n' order by pid), '') from pg_stat_activity where datname = '${db}' and pid <> pg_backend_pid();\n`;

/** A secret-free failure log beside the backup; returns its path. */
function failureLog(error) {
  const run = (argv, input) => {
    const r = spawnSync("docker", argv, { input, env: ENV, maxBuffer: 64 * 1024 * 1024 });
    return r.error ? `(unavailable: ${r.error.message})` : `${r.stdout?.toString() ?? ""}${r.stderr?.toString() ?? ""}`.trim();
  };
  const q = (text) => run(["exec", "-i", DB, "psql", "-U", "supabase_admin", "-d", "template1", "-X", "-q", "-At"], text);
  const until = new Date(Date.now() + 1000).toISOString();
  const file = join(backupDir, `restore-${stamp()}.log`);
  writeFileSync(
    file,
    [
      `demo-restore-scratch.mjs ${command}: FAILED`,
      `started: ${startedAt.toISOString()}`,
      `failed:  ${new Date().toISOString()}`,
      `step:    ${step}`,
      `error:   ${error.message}`,
      `command: ${lastCommand ?? "-"}`,
      `exit status: ${error.exitStatus ?? "-"}`,
      "",
      "--- sql sent (if any)",
      error.sqlInput ?? "-",
      "--- stdout",
      error.stdout || "-",
      "--- stderr",
      error.stderr || "-",
      "--- databases (name, allows connections)",
      q("select datname || ' ' || datallowconn from pg_database order by 1;\n"),
      "--- sessions (database: pid, backend type, application, user, state)",
      q("select coalesce(datname, '-') || ': pid ' || pid || ', ' || coalesce(backend_type, '?') || ', application ' || coalesce(nullif(application_name, ''), '-') || ', user ' || coalesce(usename::text, '-') || ', state ' || coalesce(state, '-') from pg_stat_activity where pid <> pg_backend_pid() order by datname nulls first, pid;\n"),
      "--- scratch PostgreSQL log for the failure window",
      run(["logs", "--since", startedAt.toISOString(), "--until", until, DB]),
      "",
    ].join("\n"),
  );
  return file;
}

async function main() {
  step = "verify the backup";
  const manifest = readFileSync(join(backupDir, "sha256"), "utf8").trim().split("\n");
  for (const line of manifest) {
    const [hash, name] = line.split(" *");
    if (createHash("sha256").update(readFileSync(join(backupDir, name))).digest("hex") !== hash) throw new StepError(`Refusing: ${name} doesn't match the backup's manifest.`);
  }
  step = "check the target is scratch";
  if (docker(["inspect", "-f", "{{index .Config.Labels \"com.supabase.cli.project\"}}", DB]).trim() !== PROJECT) throw new StepError("Refusing: that container isn't the scratch stack's database.");

  if (command === "migrate") {
    step = "apply migrations";
    const cli = join(repo, "node_modules", "supabase", "dist", "supabase.js");
    const env = { ...process.env, NO_COLOR: "1" };
    for (const name of Object.keys(env)) if (/^MGD_STACK_|SUPABASE_(SECRET|SERVICE|ANON|PUBLISHABLE)/.test(name)) delete env[name];
    const out = execFileSync(process.execPath, [cli, "migration", "up", "--workdir", join(repo, ".supabase-scratch")], { cwd: repo, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    console.log(out.split("\n").filter((l) => /Applying|Finished|Local database is up to date/i.test(l)).join("\n"));
    const after = fingerprint();
    const file = join(backupDir, `rehearsal-migrated-${stamp()}.txt`);
    writeFileSync(file, after);
    console.log(`Fingerprint after the migrations: ${file}`);
    return;
  }

  step = "refuse unsafe leftover state";
  const present = databases();
  if (!present.includes("postgres")) {
    throw new StepError(
      `Refusing: scratch has no "postgres" database (a half-finished earlier swap?). Databases: ${present.join(", ")}. Nothing was dropped. ` +
        "If scratch_before_rehearsal or demo_copy is meant to be scratch's database, rename it back by hand, or reset scratch (MGD_TEST_STACK=scratch node scripts/test-stack.mjs reset).",
    );
  }
  if (present.includes("demo_copy")) {
    const held = sql("template1", SESSIONS_SQL("demo_copy")).trim();
    if (held) throw new StepError(`Refusing: demo_copy already exists and has sessions; nothing was dropped.\n${held}`, { stdout: held });
  }

  step = "stop scratch's services";
  const others = services();
  console.log(`Stopping scratch's services: ${others.length}`);
  docker(["stop", ...others]);
  let swapStarted = false;
  try {
    step = "create demo_copy";
    sql("template1", "drop database if exists demo_copy;\ncreate database demo_copy owner postgres;\n");
    step = "copy the dump into the container";
    docker(["cp", join(backupDir, "demo.dump"), `${DB}:/tmp/demo-rehearsal.dump`]);
    try {
      step = "pg_restore into demo_copy";
      docker(["exec", DB, "pg_restore", "-U", "supabase_admin", "-d", "demo_copy", "--exit-on-error", "/tmp/demo-rehearsal.dump"]);
    } finally {
      spawnSync("docker", ["exec", DB, "rm", "-f", "/tmp/demo-rehearsal.dump"], { env: ENV });
    }
    // Swap: scratch's own database is kept; its database-level settings and grants carry over.
    step = "carry database settings and grants";
    const settings = sql("template1", "select coalesce(string_agg(format('alter database demo_copy set %s;', regexp_replace(s, '=', ' = ''') || ''''), E'\\n'), '') from pg_db_role_setting r join pg_database d on d.oid = r.setdatabase, unnest(r.setconfig) s where d.datname = 'postgres' and r.setrole = 0;\n").trim();
    const grants = sql("template1", "select coalesce(string_agg(format('grant %s on database demo_copy to %s;', a.privilege_type, case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end), E'\\n'), '') from pg_database d, aclexplode(d.datacl) a where d.datname = 'postgres';\n").trim();
    sql("template1", `${settings}\n${grants}\n`);

    step = "block new connections to postgres";
    swapStarted = true;
    sql("template1", "alter database postgres with allow_connections false;\n");
    if (process.env.MGD_RESTORE_TEST_SKIP_TERMINATE !== "1") {
      step = "terminate sessions and wait for them to exit";
      sql("template1", "select count(pg_terminate_backend(pid, 10000)) from pg_stat_activity where datname = 'postgres' and pid <> pg_backend_pid();\n");
    }
    step = "check no session remains";
    const remaining = sql("template1", SESSIONS_SQL("postgres")).trim();
    if (remaining) throw new StepError(`Sessions remain on postgres after termination; nothing was renamed.\n${remaining}`, { stdout: remaining });
    step = "rename postgres to scratch_before_rehearsal, demo_copy to postgres";
    sql("template1", ["drop database if exists scratch_before_rehearsal;", "alter database postgres rename to scratch_before_rehearsal;", "alter database demo_copy rename to postgres;", ""].join("\n"));
    step = "re-enable connections";
    sql("template1", "alter database postgres with allow_connections true;\nalter database scratch_before_rehearsal with allow_connections true;\n");
    swapStarted = false;
  } finally {
    if (swapStarted) {
      // The swap stopped half-way: whichever database is named postgres accepts connections again.
      spawnSync("docker", ["exec", "-i", DB, "psql", "-U", "supabase_admin", "-d", "template1", "-X", "-q", "-At"], {
        input: "do $$ begin if exists (select 1 from pg_database where datname = 'postgres') then alter database postgres with allow_connections true; end if; end $$;\n",
        env: ENV,
      });
    }
    console.log("Starting scratch's services again");
    const started = spawnSync("docker", ["start", ...others], { env: ENV });
    if (started.status !== 0) console.error(`Starting scratch's services failed: ${started.stderr?.toString().trim()}`);
  }
  step = "compare the restored copy with the backup's fingerprint";
  const before = readFileSync(join(backupDir, "fingerprint.txt"), "utf8");
  const restored = fingerprint();
  const file = join(backupDir, `rehearsal-restored-${stamp()}.txt`);
  writeFileSync(file, restored);
  console.log(`Restored copy identical to the backup's fingerprint: ${restored === before ? "yes" : "NO"} (${restored.trim().split("\n").length} tables)`);
  if (restored !== before) {
    const a = new Set(before.split("\n"));
    for (const line of restored.split("\n")) if (!a.has(line)) console.log(`  differs: ${line.split(" ").slice(0, 2).join(" ")}`);
    throw new StepError("The restored copy differs from the backup's fingerprint.");
  }
}

try {
  await main();
} catch (error) {
  const file = failureLog(error);
  console.error(`FAILED at "${step}": ${error.message.split("\n")[0]}`);
  console.error(`Full log: ${file}`);
  process.exit(1);
}
