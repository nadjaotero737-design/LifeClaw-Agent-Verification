# Reproduce the 07:20 investigation

Start in a clean extraction of **LifeClaw-v1.7-source.zip**, or in the site's github-public directory. Use a short Windows x64 path without spaces if you plan to install the local agent. Keep file bytes intact. The source lock covers line endings. A working directory with unrelated credentials or a real calendar is unsuitable for this experiment.

## One minute, no software install

Open Evidence-Explorer.html directly in a modern browser. Choose either branch. Compare the pending and confirmed rows. Try 07:20 in the proposal check, then open Pilot A. Follow the receipt, inspect L4 and expand the Sentry image. Compare the two observed outcomes for T7 on the Results tab. The browser evaluates the proposal predicate with a synthetic conflict check. Its two illustrated database results were captured separately. It never writes to SQLite.

## Inspect V1.6 functional coverage

Choose [Coverage](../Evidence-Explorer.html#coverage). The default matrix selects negation and no time information. Open a P4 failure and switch to P10. Both preserve the same event. Only P10 records the intended no-op. The source [coverage guide](COVERAGE.md) describes the exclusions, pairwise constraints, mutation controls and V0–V2 timing boundaries. V1.7 keeps these earlier studies separate.

## Offline verification with Node 26

Run these commands from the extracted source root. No npm dependencies, accounts or Internet are needed for this section.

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
node review/faults.cjs
```

* Expect 271 main turns, 40 separate withdrawal turns and three individually checked turns from an interrupted run. The 72 local SDK turns in [Clock lab](CLOCK.md) have a separate checker and no cloud receipts. The review compares the planned schedule, intent expectations, evidence projections, SDK spans and intake outcomes. Its 122 comparisons match observe and enforce by suite, block, parser and case where both exist. They are repeated measurements.
* The fork validates the three pilot snapshots. It restores **the same bytes** of the held B row to two new databases and sends the same MCP request twice. Expect a confirmed event at 07:00 in one and a pending event in the other. This answers a narrower causal question than comparing two model runs.
* The negative suite must reject 23 modified evidence copies plus ten separate withdrawal-study corruptions. The clock validator rejects another 15 local corruptions. The limits test intentionally preserves an incorrect consent decision. The report verifier must match the supplied tables. Running without --verify replaces generated data and reports.
* The fault script starts separate MCP processes and injects faults in disposable copies. The initial monitor has known misses. The revised monitor should hold all 25 specified corruptions and allow four controls. These are regression tests. No model is involved.

### Rebuild the parent tree and filters

To generate the Explorer from a disposable copy run `node review/site.cjs .`. This replaces its HTML. It joins each span to its recorded parent ID and checks for missing links, duplicate IDs and cycles. It also reruns the two parsers on the original synthetic [Pilot A row](../evidence/pilot/A.json) and checks the conflict time, proposal and resulting calendar event.

[Compare signal filters](../Evidence-Explorer.html#signals) or run `node review/signals.cjs evidence` after the evidence checks. This is post-hoc filtering of SDK root attributes. The selected cohorts contain observation turns only. A hit is an applied confirmation with the expected event ID and a wrong time that the filter found. A verified result flagged by a filter appears separately from a flagged task with a different failure. The first three cohorts have intake receipts. The last was measured locally.

| Observation turns | Wrong bookings | Found via a call error | Found via any would_hold | Verified turns with would_hold | Found via minute_mismatch | Found via clock disagreement |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Matched, 64 | 12 | 0 | 12 | 7 | 12 | n/a |
| First holdout, 32 | 1 | 0 | 1 | 4 | 1 | n/a |
| Validation, 18 | 4 | 0 | 4 | 12 | 0 | n/a |
| Local clock, 36 | 10 | 0 | 10 | 2 | 8 | 10 |

The filter sees only the first reason for each guard decision. U7 and U10 each appear twice among validation misses. Changing cases, software versions and differing error frequencies prevent interpreting these ratios as estimates of production accuracy. No alert was deployed. The local clock group includes repeated regressions used to design the repair.

### Supplementary withdrawal study

See WITHDRAWALS.md for a separate experiment on retracting a commitment. The revocation review checks forty additional live model turns. The retract script instead plants the same affirmative proposal in two separate copies per message, runs actual MCP processes with two veto rules, and compares 12 results to injected.json. It builds the test fixture from the held pilot shape with the text, proposal, conflict and step times changed together. These twelve rows are fault injection, never model observations.

To rebuild the self-contained page use `node review/site.cjs .`. Rebuilding overwrites the local HTML. Use an unmodified extraction for manifest verification.

## Application and controller tests

With npm and network access to the package registry run the following. Dependency versions are locked. The npm install skips lifecycle scripts.

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd test
npm.cmd run pair-audit
npm.cmd run coverage
npm.cmd run probes
```

Coverage and pair-audit concern the inherited 1.6 designs. The 23 legal controller sequences are a bounded local SDK test, with no model or live upload. The browser calendar from npm start uses a separate workflow. It does not activate the experimental guard.

## Optional genuine agent run

Test environment was Windows x64, Node 26, Sentry Node SDK 11.29.0, OpenClaw 2026.12.17, Qwen3 4B Instruct 2507 Q4_K_M under llama.cpp b13581 (Vulkan), RTX 3070 Ti Laptop 8 GB. Allow several GB of storage, an appropriate GPU driver and an idle machine. Setup downloads pinned software and weights. Review tools/setup.js, licenses and dependency terms first. External asset availability may change.

```powershell
npm.cmd run agent:setup
node review/local.cjs 1
```

Pick a **single** group at a time. Leave 127.0.0.1 ports 19275, 19432 and 19435 free. The local launcher refuses an existing index. If a run fails, retain it and start from a fresh extraction in another empty directory. Repeat npm installation and agent setup there, or point LIFECLAW_ASSETS at an already installed, trusted LifeClaw asset directory for local transport only. Do not copy a live profile. The controller creates fictional data on a fixed December 20, 2026 Paris calendar. Trace timestamps use the actual wall clock. A fresh inference may produce different results.

| Group indices | Frozen design | Interpretation |
| --- | --- | --- |
| 0, 1, 2 | pilot | A, B and D discovery |
| 10–18, 20–25 | matched | Four policy orders. Index 19 retired |
| 26 | recovery | Replacement for 19, third block D, between 18 and 20 |
| 30–37 | blind | Two groups of eight new prompts, four arms each |
| 40, 41 | boundary | First revised monitor, D then C |
| 42, 43 | retest | Known cases, revised D |
| 44 | followup | Reused boundary inputs after consent change |
| 45–48 | validation | Last monitor, new inputs, CD then DC |

Supplemental runs 50–53 use `node lab/revocation.cjs 50` with the desired index in place of 50. Its separate launcher uses a local profile. The earlier discarded withdrawal.json plan is recorded for audit only and has no launcher in the distribution.

Each active lab JSON plan has a SHA-256 sidecar. lab/validation.js verifies the lock, selects the monitor snapshot and installs the parser in a fresh copy. The group label identifies software as well as workload. Do not pool results across revisions. The calendar's ordinary lifeclaw/interlock.js is the frozen comparison version. lab/consent/interlock.js was used on the final transfer test. The additional lab/withdraw/interlock.js adds a narrow retraction veto on top of it.

Inspect .local/v17/local/INDEX/entry.json and the run.json inside its nested .local/bench directory. Use `node verify/recover.js PATH_TO_BENCH_RUN` on a directory containing run.json to inspect the local record. Retain all artifacts privately. Nothing in that directory belongs in the public package.

## Sentry and privacy

No DSN is needed for review/local.cjs. It always selects local transport. Only for a new study in your own dedicated project, configure the local connection with SET_SENTRY.cmd, then use the low-level command `node lab/validation.js 1 send pilot` in a fresh extraction. This sends synthetic, allowlisted telemetry to **your** Sentry account. The local and send trees are independent. Never replay a buffered or partially acknowledged trace automatically. A successful intake response alone cannot establish UI visibility. Use Agent Activity for individual traces and Trace Explorer for counts. See RESULTS.md for the exact grouped query and interruption adjustment.

The public files include synthetic prompts and state projections. The cloud transport omits conversation text, arbitrary tool arguments and calendar state. Raw inference traffic, private profiles, connections and local logs are excluded. The saved projections and digests can detect internal inconsistencies. They cannot authenticate the original capture against a malicious publisher or prove general safety.
