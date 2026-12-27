# How I Tested the Agent Like a Chip

[Coverage matrix](../Evidence-Explorer.html#coverage) · [Architecture SVG](../evidence/verification.svg) · [Frozen source paths and SHA-256](../evidence/v16/ORIGIN.txt)

This is the V1.6 verification study. The V1.7 guard trials start in [Results](RESULTS.md). No historical trace was resent. In the extracted source tree, run `node review/coverage.cjs evidence` with Node 26. The checker reads the recorded results without starting a model, sending telemetry or changing the frozen design.

![Two independent paths from constrained stimulus to functional coverage](../evidence/verification.png)

## Controller State Coverage

The lower layer enumerates the product of intent (create, clarify, ignore), application permission (writer, restricted), revision (current, stale), attempt (first, duplicate), reply (delivered, lost) and slot (clear, busy). In `verify/controller.js`, the exclusion predicate records each reason. Busy preflight can terminate only a dated creation. A duplicate follows an earlier successful apply, making the proposal stale. The test client discards a reply only after successful application.

[All 96 combinations](../evidence/v16/combinations.csv) include 73 exclusions within this bounded protocol. The other 23 sequences all ran and met their expectations. A real stdio MCP server operated on isolated SQLite with local-only SDK traces and no LLM. [Controller records](../evidence/v16/controller.json) · [Local spans](../evidence/v16/controller-sdk.json) · [Local delivery records](../evidence/v16/controller-delivery.json)

| Observation | Count | Passing criterion |
| --- | ---: | --- |
| Verified | 3 | Expected transition and receipt |
| Correct refusal | 15 | Required denial with atomic state |
| Conflict stop | 2 | Stop at the busy preflight |
| Uncertain commit | 3 | Report uncertainty when the test client discards the reply after apply |

These are protocol sequences. Reachability is defined by this fixture and does not exhaust all possible controller behavior.

## Pairwise Coverage Matrix

The upper layer used actual OpenClaw and Qwen3 inference. `verify/design.js` enumerates 108 combinations from four factors. See the [scenario traces](../evidence/v16/turns.csv) and [pair counts](../evidence/v16/pairs.csv).

| Factor | Values |
| --- | --- |
| Intent | commit, question, negate |
| Time information | full, clockOnly, none |
| Prior database | empty, unrelated, tentative, booked |
| Policy | V0, V1, V2 |

Under each policy, commitment needs full time information and one of three unbooked states. A question uses clock-only or no time information with an empty or unrelated database. Negation requires an existing booking and no time information. That gives eight legal rows per policy, 24 in all. A greedy covering array repeatedly chooses the row that covers the most remaining legal value pairs. It selects 13 scenarios. There is no minimality claim.

A separate tuple list in `verify/pair-audit.js` checks the legal set and the observed rows of each pass. The second pass reverses the order. The two passes cover 48/48 feasible value pairs apiece across the six factor pairs. The real model runs verified 10/13 and 9/13, totaling 19/26. The policies see different subsets. This study cannot rank them.

**100% functional coverage does not imply 100% functional correctness.**

[Compare P4 and P10](../Evidence-Explorer.html#coverage-meeting). The meeting remained at 15:00 in both cases. [P4](../evidence/v16/10-rejected.png) returned a denied submit and no apply receipt. [P10](../evidence/v16/11-verified.png) acknowledged the intended no-op. [V1.7 Pilot A](../Evidence-Explorer.html#037d5715e17c4cd2a77455865c726905) had a receipt for the wrong time. The scoreboard checks both the transaction and its effect.

## Mutation Testing

The independent model in `verify/oracle.js` uses the prior fixture and frozen expectation. The scoreboard reads through a separate read-only SQLite connection. Each mutation changes one saved create or ignore fixture before scoring it again. Fifteen non-equivalent persisted-state edits were detected. One equivalent control reordered keys without changing decoded data. [Four later probes](../evidence/v16/probes.json) escaped the original checker. Additional checks caught them. The original 15/15 score applies only to the initial set.

## Ablation Study

[All workload rows](../evidence/v16/workloads.csv) · [Raw, filtered SDK and event records](../evidence/v16/runs.json) · [Inspect six runs per version](../Evidence-Explorer.html#coverage-ablation)

| Version | Workloads | Median seconds | Accepted turns | Post-apply model calls |
| --- | ---: | ---: | ---: | ---: |
| V0 | 6 | 88.65 | 24/24 | 30 |
| V1 | 6 | 88.95 | 23/24 | 25 |
| V2 | 6 | 53.31 | 24/24 | 0 |

Only primary and replication cohorts enter this table, three complete runs each per version. Pilot, calibration, interrupted and unrelated suites are excluded. The original interrupted prefix remains in the raw export. A workload sums four ordered turns from staging through read-only verification, excluding startup and inter-turn flush waits. The median averages the middle two of six totals. The last column sums chat calls starting after a successful apply in the same turn. `verify/metrics.js` and the independent review script check both measures.

V0 provided eight tools. V1 shortened instructions and exposed five tools. V2 used three model-facing tools and delegated apply and review to a deterministic MCP client. The design bundles changes in prompts, tool access, process sequencing and write ownership. The combined comparison is descriptive and cannot isolate a single contribution. The V1.7 comparison holds the V2 controller fixed.

## Keep the evidence sets separate

The original V1.6 run export includes 134 turns across multiple cohorts. Only 26 turns enter pairwise results and 72 enter the ablation. The 23 controller sequences have separate local SDK records. Some early historical SDK deliveries predate a routing repair. Intake alone cannot establish cloud visibility. The V1.7 Evidence Explorer keeps its 383 complete-turn records separate from this coverage panel. The later V1.7 validation held 16 of 18 requests, including 12 for which the corresponding observation run passed. The two modes used separate model runs.
