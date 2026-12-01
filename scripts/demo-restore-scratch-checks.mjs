// Regression checks for scripts/demo-restore-scratch.mjs, the scratch restore's deterministic swap, on
// the disposable SCRATCH stack only. Never the demo or the pilot. Restores the given demo backup
// into scratch several times.
//   node scripts/demo-restore-scratch-checks.mjs <backup dir> [--race-runs 10] [--before-tool <old tool> --before-runs 3]
// --before-tool reproduces the race with an earlier version of the tool (it must fail at least once).
// Writes demo-restore-scratch-checks-<UTC>.log beside the backup; exits non-zero if any check fails.
import { spawn, spawnSync } from "node:child_process";
import { readdirSync, readFileSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");
const [backupDir, ...rest] = process.argv.slice(2);
if (!backupDir) throw new Error("Usage: node scripts/demo-restore-scratch-checks.mjs <backup dir> [--race-runs 10] [--before-tool <old tool> --before-runs 3]");
const opt = (name, d) => (rest.includes(name) ? Number(rest[rest.indexOf(name) + 1]) : d);
const RACE_RUNS = opt("--race-runs", 10);
const BEFORE_TOOL = rest.includes("--before-tool") ? rest[rest.indexOf("--before-tool") + 1] : null;
const BEFORE_RUNS = BEFORE_TOOL ? opt("--before-runs", 3) : 0;
const DB = "supabase_db_my-game-dex-scratch";
const ENV = { ...process.env, MSYS_NO_PATHCONV: "1" };
const log = join(backupDir, `demo-restore-scratch-checks-${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")}.log`);
const say = (s) => {
  console.log(s);
  appendFileSync(log, `${s}\n`);
};
let failures = 0;
const expect = (name, ok, detail = "") => {
  if (!ok) failures++;
  say(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

const psql = (sql, db = "template1") => spawnSync("docker", ["exec", "-i", DB, "psql", "-U", "supabase_admin", "-d", db, "-X", "-q", "-At"], { input: sql, env: ENV }).stdout.toString().trim();
const databases = () => psql("select datname || ':' || datallowconn from pg_database where datname not like 'template%' order by 1;");
const restoreLogs = () => new Set(readdirSync(backupDir).filter((f) => /^restore-.*\.log$/.test(f)));
const run = (script, extraEnv = {}) => {
  const tool = script === "before" ? BEFORE_TOOL : join(here, "demo-restore-scratch.mjs");
  const r = spawnSync(process.execPath, script === "before" ? [tool, "restore", backupDir, repo] : [tool, "restore", backupDir], { env: { ...process.env, ...extraEnv }, encoding: "utf8" });
  appendFileSync(log, `--- ${script} exit ${r.status}\n${r.stdout}${r.stderr}\n`);
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
const services = () => spawnSync("docker", ["ps", "-a", "--filter", "label=com.supabase.cli.project=my-game-dex-scratch", "--format", "{{.Names}}"], { env: ENV }).stdout.toString().trim().split("\n").filter((n) => n && n !== DB);

if (spawnSync("docker", ["inspect", "-f", "{{index .Config.Labels \"com.supabase.cli.project\"}}", DB], { env: ENV }).stdout.toString().trim() !== "my-game-dex-scratch") throw new Error("Refusing: not the scratch stack.");
say(`restore regression tests, ${new Date().toISOString()}; backup ${backupDir}`);

// ---------------------------------------------------------------------------
say("\n== 2. A session that remains: the swap stops at the check, nothing renamed");
{
  const held = spawn("docker", ["exec", DB, "psql", "-U", "postgres", "-d", "postgres", "-X", "-c", "select pg_sleep(900)"], { env: ENV, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 3000));
  const before = databases();
  const logsBefore = restoreLogs();
  const r = run("tool", { MGD_RESTORE_TEST_SKIP_TERMINATE: "1" });
  const newLog = [...restoreLogs()].filter((f) => !logsBefore.has(f));
  const text = newLog.length ? readFileSync(join(backupDir, newLog[0]), "utf8") : "";
  expect("exits non-zero", r.code === 1, `exit ${r.code}`);
  expect("names the step", text.includes("step:    check no session remains"));
  expect("lists the remaining session", /pid \d+, client backend, application psql, user postgres/.test(text));
  expect("has the command, exit status and the PostgreSQL log section", text.includes("command: docker") && text.includes("--- scratch PostgreSQL log for the failure window"));
  expect("prints a pointer to the log", r.out.includes("Full log:"));
  expect("nothing renamed or dropped (apart from the fresh demo_copy)", databases().replace(/\n?demo_copy:(t|true)\b/, "") === before.replace(/\n?demo_copy:(t|true)\b/, ""), databases().replace(/\n/g, ", "));
  expect("postgres accepts connections again (the finally)", databases().includes("postgres:t"));
  held.kill();
  psql("select pg_terminate_backend(pid, 5000) from pg_stat_activity where query like 'select pg_sleep(900)%';");
}

// ---------------------------------------------------------------------------
say("\n== 3. A half-swapped scratch (no postgres database): refused, nothing dropped");
{
  const others = services();
  spawnSync("docker", ["stop", ...others], { env: ENV });
  psql("alter database postgres with allow_connections false;");
  psql("select count(pg_terminate_backend(pid, 10000)) from pg_stat_activity where datname = 'postgres' and pid <> pg_backend_pid();");
  psql("alter database postgres rename to mgd_test_halfswap;");
  psql("alter database mgd_test_halfswap with allow_connections true;");
  spawnSync("docker", ["start", ...others], { env: ENV });
  // Without a postgres database, pg_cron's and pg_net's workers can put the server through crash
  // recovery: wait until it accepts connections, and stays up, before running the tool.
  const ready = async () => {
    for (let i = 0; i < 60; i++) {
      if (spawnSync("docker", ["exec", DB, "psql", "-U", "supabase_admin", "-d", "template1", "-X", "-Atc", "select 1"], { env: ENV }).status === 0) return true;
      await new Promise((r) => setTimeout(r, 1000));
    }
    return false;
  };
  await ready();
  await new Promise((r) => setTimeout(r, 5000));
  await ready();
  const before = databases();
  const r = run("tool");
  expect("refused (exit 1) at the leftover-state check", r.code === 1 && r.out.includes('FAILED at "refuse unsafe leftover state"'), r.out.split("\n")[0]);
  expect("explains it", r.out.includes('scratch has no "postgres" database'));
  expect("nothing dropped or renamed", databases() === before, databases().replace(/\n/g, ", "));
  spawnSync("docker", ["stop", ...others], { env: ENV });
  psql("alter database mgd_test_halfswap with allow_connections false;");
  psql("select count(pg_terminate_backend(pid, 10000)) from pg_stat_activity where datname = 'mgd_test_halfswap' and pid <> pg_backend_pid();");
  psql("alter database mgd_test_halfswap rename to postgres;");
  psql("alter database postgres with allow_connections true;");
  spawnSync("docker", ["start", ...others], { env: ENV });
  expect("scratch put back as it was", databases().includes("postgres:t") && !databases().includes("mgd_test_halfswap"));
}

// ---------------------------------------------------------------------------
// A reconnecting session, as pg_cron's launcher and pg_net's worker do.
const loop = () => {
  spawnSync("docker", ["exec", DB, "sh", "-c", "rm -f /tmp/mgd-loop.stop"], { env: ENV });
  return spawn("docker", ["exec", DB, "sh", "-c", 'while [ ! -f /tmp/mgd-loop.stop ]; do psql -U postgres -d postgres -X -Atc "select pg_sleep(0.5)" >/dev/null 2>&1; done'], { env: ENV, stdio: "ignore" });
};
const stopLoop = (p) => {
  spawnSync("docker", ["exec", DB, "sh", "-c", "touch /tmp/mgd-loop.stop"], { env: ENV });
  setTimeout(() => p.kill(), 3000);
};

if (BEFORE_RUNS > 0) {
say(`\n== 1a. Before the fix: the original tool, ${BEFORE_RUNS} runs with a reconnecting session`);
{
  const p = loop();
  let failed = 0;
  for (let i = 1; i <= BEFORE_RUNS; i++) {
    const r = run("before");
    const raced = /being accessed by other users/.test(r.out);
    if (r.code !== 0) failed++;
    say(`  run ${i}: exit ${r.code}${raced ? ', "being accessed by other users"' : ""}`);
  }
  stopLoop(p);
  expect("the original tool fails at least once (the race reproduced)", failed > 0, `${failed}/${BEFORE_RUNS} failed`);
}
}
await new Promise((r) => setTimeout(r, 4000));

say(`\n== 1b and 5. After the fix: ${RACE_RUNS} runs with a reconnecting session, each identical to the backup`);
{
  const p = loop();
  let ok = 0;
  for (let i = 1; i <= RACE_RUNS; i++) {
    const r = run("tool");
    const same = r.out.includes("Restored copy identical to the backup's fingerprint: yes");
    if (r.code === 0 && same) ok++;
    say(`  run ${i}: exit ${r.code}, identical: ${same ? "yes" : "no"}${r.code ? `, ${r.out.split("\n").find((l) => l.startsWith("FAILED")) ?? ""}` : ""}`);
  }
  stopLoop(p);
  expect("every run succeeds and restores an identical copy", ok === RACE_RUNS, `${ok}/${RACE_RUNS}`);
}

// ---------------------------------------------------------------------------
say("\n== 4. No secrets in any failure log");
{
  const values = Object.entries(process.env)
    .filter(([k, v]) => /KEY|SECRET|PASSWORD|TOKEN|USER_AGENT|DATABASE_URL/i.test(k) && v && v.length >= 8)
    .map(([, v]) => v);
  const files = [...restoreLogs()].map((f) => readFileSync(join(backupDir, f), "utf8"));
  const leaks = files.filter((t) => values.some((v) => t.includes(v)) || /eyJ[A-Za-z0-9_-]{20,}|sb_secret_|sb_publishable_|postgresql:\/\/[^@\s]+:[^@\s]+@/.test(t));
  expect(`${files.length} failure logs, none with an environment secret, key or password`, leaks.length === 0, `${values.length} secret values checked`);
}

say(`\n${failures ? `${failures} FAILED` : "all passed"}; log ${log}`);
process.exit(failures ? 1 : 0);
