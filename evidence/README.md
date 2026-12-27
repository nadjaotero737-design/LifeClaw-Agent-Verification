# Evidence dictionary

These are synthetic test calendars. Only the time of capture and the observations are live. No external service is contacted when reading these files.

| File | Meaning |
| --- | --- |
| screens.json, cloud/*.png | Five real Sentry UI crops. Three pilot activities and two grouped views with capture hashes. |
| runs.json | 36 completed OpenClaw groups. Each turn ties together a plan, trace, events, database projection, assertions, local SDK projection and delivery outcome. |
| interrupted.json | Preserved prefix of group 19. Included only for the cloud reconciliation. Never add it to the matched denominator. |
| pilot/*.json | Full synthetic pilot rows. A and D include the later review step. B is the pending held state. |
| fork.json | Same B row and MCP request in two new databases. No inference. |
| turns.csv | One line per complete-group turn. Seconds cover the end-to-end request through independent verification, before delivery waits. Cached tokens are a subset of prompt tokens. |
| assertions.csv | Multiple checks per turn. Failing checks can overlap. |
| time.csv | Non-overlapping time intervals aggregated per trace, in seconds. |
| pairs.csv | Same case, arm pair, suite and block. Different calls may produce different proposals. |
| summary.json | Recomputed aggregates and sorted samples. See RESULTS.md and PERFORMANCE.md in review. |
| probes.json | Two versions of a controlled MCP fault suite. No LLM. |
| consent.json, limits.json | Proposal-level unit checks, including a known miss. No model or real booking. |
| revocation.json and revocation.csv | A separate 40-turn study of withdrawal, with policy D and the new F veto. Kept outside the 271-turn tables. |
| injected.json | 12 controlled MCP interventions. No inference. Compare the same proposal, row and RPC on both policies. |
| history.json | Selected frozen 1.6 results for context. Separate studies and denominators. |

A/B use the earlier clock parser. C/D use its repair. A/C observe and B/D enforce. In the additional withdrawal study D and F both enforce. A hold counts as incomplete. A no-op can be correct. The scoreboard requires the expected behavior and independent state check, including identity and receipt semantics. On an SDK root, `lc.silent_failure` means the model ran, the task failed, no deliberate hold occurred and either the tools succeeded or the projected events were unchanged. It can include a visible tool refusal. `lc.error_count` counts non-OK model and tool calls only. It excludes the root, guard and scoreboard. The Agent Activity error card has a separate scope. See the narrower wrong-time and different-write columns for evidence of committed errors.

The monitor decision reports the **first** mismatch. In the validation suite find U7 in turns.csv, look up its trace in runs.json and compare the confirmed time to lab/validation.json. The reason is intent even though the recorded clock is 12 hours early. The cloud image set is selective. No claim is made that every uploaded trace was manually inspected.

The [offline filter test](../Evidence-Explorer.html#signals) reads root attributes and compares selected calls with the independent result. The SDK parent tree uses the recorded `parent_span_id`. In Pilot A the guard and final tools share one receipt phase. The database check is directly under the agent root. See [reproduction](../review/REPRODUCE.md).

## Historical coverage

[Coverage guide](../review/COVERAGE.md) · [Trace matrix](../Evidence-Explorer.html#coverage) · [Original hashes](v16/ORIGIN.txt). The v16 folder preserves selected files from the original release, including historical cohorts outside the reported comparisons. Keep those denominators separate from V1.7. The two added images come from V1.6. The five V1.7 cloud images remain indexed in screens.json. The architecture diagram is an explanatory drawing.

## Local follow-up

* clock.json stores 72 local SDK traces from runs 60–67. The intake code is 0 and routing false by design. clock.csv is a compact index. Cloud screenshot counts do not include these.
* sweep.json records parser-only coverage. scope.json probes the proposal predicate. strict.json contains 17 pairs of isolated MCP and SQLite calls with deliberately supplied proposals. None of those probes call a model. See [the clock study](../review/CLOCK.md).
