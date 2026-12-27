# LifeClaw 1.7 · My Agent Booked 07:00. I Asked for 07:20.

A local scheduling agent, an independent SQLite scoreboard and a write guard for the **verification MCP**. A four-call Qwen turn completed all five tools and read back the wrong time. The Sentry root failed because the task failed. The demo is synthetic. The results are measured.

## Start here

Extract the ZIP and double-click [Evidence Explorer](Evidence-Explorer.html). It is already built. Choose Apply or Hold, change the proposal time, and open Pilot A. Check L4 and the original Sentry screenshot. The recorded database branches use the same request. The in-browser check runs the pilot proposal predicate. [Coverage](Evidence-Explorer.html#coverage) opens the V1.6 matrix, controller records, mutations and ablation. Its two passes covered 48/48 legal pairs each and accepted 19/26 real model turns. See [the methods and raw data](review/COVERAGE.md). No server, extensions or sign-in required. GitHub's file viewer shows source code, so download the HTML or use the published site.

Run these in the extracted source directory with **Node 26**, including built-in SQLite. The evidence checks work without an npm install.

```powershell
node review/coverage.cjs evidence
node review/check.cjs evidence
node review/signals.cjs evidence
node review/clock.cjs evidence
node review/clock-fork.cjs evidence
node review/sweep.cjs evidence
node review/scope.cjs evidence
node review/strict.cjs evidence
node review/fork.cjs evidence
node review/negative.cjs evidence
node review/consent.cjs evidence
node review/limits.cjs evidence
node review/revocation.cjs evidence
node review/retract.cjs evidence
node review/report.cjs . --verify
```

* `coverage.cjs` recomputes the two constrained designs, checks trace IDs and recalculates the workload medians from preserved V1.6 observations. It checks the V1.7 guard comparison separately.
* `check.cjs` audits the 271 primary turns and three interrupted turns. It checks SDK exports, delivery receipts, schedule, source locks and time partitions. `revocation.cjs` checks 40 more turns. `clock.cjs` checks 72 local turns.
* [Test a trace filter](Evidence-Explorer.html#signals) or run `signals.cjs`. Its four columns count wrong bookings found, missed, verified turns flagged and other failures flagged. The filter reads the recorded root fields. A separate comparison scores the results.
* `fork.cjs` calls MCP on two SQLite copies of the held pilot. Expect a confirmed **07:00** and an unchanged pending row. `clock-fork.cjs` repeats that method on two later holds. See [Clock lab](review/CLOCK.md) for the sweep and scope checks.
* The negative suite corrupts copies of the records. Consent, limits and retract cover withdrawal cases, including a known miss. The report script checks the regenerated tables. These commands make no model or cloud calls.

Try the [withdrawal lab](Evidence-Explorer.html#withdrawal). Edit a message to run the prior and revised predicates locally. Compare the separate MCP test and the live agent outcomes for the original example. The proposal is deliberately supplied, so a predicate result alone tells you nothing about what an agent would propose.

See [withdrawals](review/WITHDRAWALS.md), [results](review/RESULTS.md), [performance](review/PERFORMANCE.md), [reproduction](review/REPRODUCE.md), [data dictionary](evidence/README.md) and [cloud images](evidence/screens.json). To regenerate the offline page run `node review/site.cjs .`. Rebuilding in place replaces that HTML. Keep the original ZIP for integrity checks.

## Three different kinds of evidence

1. **Agent runs.** [The harness](lab/run.js) stages synthetic messages and times OpenClaw, Qwen3 4B Instruct 2507, llama.cpp, MCP and readback. A Sentry SDK root covers one turn. Child chat, tool, phase, guard and database spans are linked by ID. The reviewer inspects the exact call and experiment fields.
2. **Controller tests.** [The fork](review/fork.cjs) fixes a single proposal and changes only enforcement. [Fault tests](review/faults.cjs) intervene in isolated MCP subprocesses. No LLM is involved. Run `node review/faults.cjs` to print fresh probe results. It creates private files in .local.
3. **Rule tests.** [Consent](review/consent.cjs) and [limits](review/limits.cjs) change a private copy of a synthetic proposal in memory. An unsafe proposal passing this check does not establish that the agent committed it.

## Build and test

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd test
npm.cmd run pair-audit
npm.cmd run coverage
npm.cmd run probes
```

The last three commands exercise historical bounded designs, including 23 legal controller sequences. They are separate from the new crossover. `npm.cmd start` serves the original calendar demo at http://127.0.0.1:4317/?mode=demo. Stop it with Ctrl+C. The browser calendar retains its existing workflow. It does not activate the experimental guard.

## Optional model experiment

Use a short Windows x64 path, Node 26, npm, Vulkan and sufficient space for OpenClaw and model weights. [Setup](tools/setup.js) restores pinned project-local assets using the network. The tested host used an RTX 3070 Ti Laptop GPU. Run one group at a time with loopback ports 19275, 19432 and 19435 free.

```powershell
npm.cmd run agent:setup
node review/local.cjs 0
node review/local.cjs 1
node review/local.cjs 2
```

Each invocation checks the plan and source hashes, creates an isolated copy and refuses an existing index. The default local Sentry transport does not send traces to the cloud. The local agent still uses loopback. The model study on withdrawals uses its own launcher, for example `node lab/revocation.cjs 50`. See [the full guide](review/REPRODUCE.md) for all run IDs, private cloud opt-in, limitations and measurement boundaries. Model responses may vary.

## What is protected

[The MCP server](integration/mcp.js) accepts the test guard only in a verification profile. It invokes [the monitor](lifeclaw/interlock.js) inside [the transaction](lifeclaw/store.js). The guard can hold the application before serialization. It cannot retract earlier staging or proposal commits, correct a missing tool invocation or understand arbitrary consent. [The independent reader](verify/oracle.js) uses a separate read-only connection and frozen expected behavior. Those labels are unavailable to the guard. [Telemetry](trace/telemetry.js) sends selected attributes and timings, excluding conversation content and credentials. Reports distinguish consent revisions. A protected hold is never scored as completion.

This is a research bench. Keep test messages synthetic and require explicit owner review for uncertain intent. Never put real calendar data, .local, credentials, raw model traffic or downloaded runtime assets into the public package.

## Provenance

LifeClaw started as a calendar for [OpenClaw Challenge Round 2](https://dev.to/challenges/openclaw-2026-12-16) on December 20–23, 2026. The Sentry investigation started on December 26. The verification harness, monitoring, controlled experiments, interactive evidence and controller changes are part of this investigation. Codex assisted engineering, experiments, analysis, visuals and writing. DeepSeek workers helped design synthetic tests and review the work. Qwen ran locally. See [NOTICE](NOTICE.md).
## Local clock study

[Clock lab](Evidence-Explorer.html#clock) adds a separate 72-turn study with local-only SDK transport. Inspect [the protocol](lab/clock/protocol.json), [the overlay](lab/clock/overlay.cjs) and [the scope experiment](review/CLOCK.md). The optional first-person grammar is a separate controller test. It is absent from every model run. The companion video uses English captions without an audio track.
