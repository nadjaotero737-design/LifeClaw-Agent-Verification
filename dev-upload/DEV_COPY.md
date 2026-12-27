---
title: "My Agent Booked 07:00. I Asked for 07:20."
published: false
tags: devchallenge, sentrychallenge, ai, debugging
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

Four model calls. Five tool calls. All nine succeeded. I got a valid receipt for the wrong time.

> 好，明早七点过二十分动身。  
> Okay, let’s leave tomorrow morning at twenty past seven.

SQLite said **07:00**. Sentry Agent Activity showed **Errors 1**. My call counter, `lc.error_count`, said **0**.

![Pilot A in Sentry Agent Activity. All nine calls succeeded. The agent root failed.](../evidence/cloud/A.png)

[Follow the last two tools up the span tree](../Evidence-Explorer.html#037d5715e17c4cd2a77455865c726905). Their immediate parent, **MCP commit + readback**, succeeded too. A separate SQLite check caught the missing minutes. My instrumentation marked the agent root as failed.

The most embarrassing part? **I gave the model 07:00.**

## What I Built

LifeClaw runs [OpenClaw](https://github.com/openclaw/openclaw), [Qwen3 4B Instruct](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) via [llama.cpp](https://github.com/ggml-org/llama.cpp), a local MCP server and SQLite on one laptop. All messages and calendars are synthetic.

### How I Tested the Agent Like a Chip

If a chip’s output pin is already high, seeing it high after a transaction tells me very little. Did the receiver accept the request? Did it receive the right data? I wanted my trace to answer both questions.

![Verification architecture. Constrained inputs drive the agent and an independent reference model. The SQLite scoreboard compares their results. Sentry records the verdict.](../evidence/verification.png)

[Open the vector diagram](../evidence/verification.svg) · [Try the coverage matrix](../Evidence-Explorer.html#coverage)

* **Design under test (DUT).** I treated OpenClaw and Qwen3 as a black box. I could also drive the deterministic MCP controller directly, bypassing inference.
* **Independent reference model.** A frozen test specification and the initial calendar predict the required transition without calling the application parser.
* **Scoreboard.** A separate read-only SQLite connection compares the stored state, receipt and side effects with that expectation.
* **Monitor.** Sentry spans record model calls, tools and the verdict. In V1.7, a guard inside MCP can stop a write before commit. It never sees the answer key.

I used two layers of constrained stimulus generation for **functional coverage** in V1.6.

At the controller boundary, six factors gave **96 combinations**. The protocol ruled out 73. For example, a busy preflight stops before commit, so there’s no commit reply to lose. I ran **23/23 reachable sequences** through real MCP over stdio, isolated SQLite and a local Sentry SDK. All met their expectations without an LLM. In three [fault injection trials](../Evidence-Explorer.html#coverage-controller), the client discarded a successful apply reply. The correct result was *uncertain commit*.

At the agent boundary, intent, available time information, prior calendar state and policy gave **108 combinations**. Constraints left 24 legal scenarios. A greedy pairwise covering array selected 13. An independent checker counted **48/48 legal value pairs** in each of two passes over the same scenarios. Qwen and OpenClaw passed 10 turns, then 9. **19/26** overall.

**100% functional coverage does not imply 100% functional correctness.**

I also ran [mutation testing on the scoreboard](../Evidence-Explorer.html#coverage-mutations). It detected **15/15** original non-equivalent persisted-state mutations and accepted one equivalent control, reordered JSON keys. Four later mutations escaped it. I kept those misses and reported the added checks separately.

## Demo

[Watch the silent 2:06 demo with English captions](LifeClaw-1.7.mp4) · [Decide whether to allow the write](../Evidence-Explorer.html)

Change the proposal from 07:00 to 07:20. No sign-in needed. I froze both parsers and the guard before pilots A, B and D to reproduce the bug and test the fix.

## Code

[Download source, tests and evidence](../LifeClaw-v1.7-source.zip) · [Reproduction guide](../review/REPRODUCE.md)

With Node 26, run `node review/coverage.cjs evidence` for the earlier study, `node review/check.cjs evidence` for the main V1.7 traces and `node review/fork.cjs evidence` for a real MCP intervention.

I built the calendar for [OpenClaw Challenge Round 2](https://dev.to/challenges/openclaw-2026-12-16) on December 20–23. The Sentry instrumentation, verification bench, guard, experiments and Explorer are new work begun December 26. Codex assisted with development, analysis, visuals and writing. DeepSeek helped design synthetic tests and review the work.

## How I Traced My Agent with Sentry

I used the [Sentry Node SDK](https://github.com/getsentry/sentry-javascript) at three boundaries.

* A loopback relay times model HTTP requests. Each `gen_ai.chat` span includes input, cached and generated tokens.
* The MCP server times each `gen_ai.execute_tool`. A sibling `calendar.guard` span records the decision, reason and stage.
* Five checks cover model execution, tool execution, state transition, business intent and side effects. The task verdict sets the status of `gen_ai.invoke_agent`.

Only selected fields and timings go to Sentry. Message bodies, arguments and calendar text stay local.

### What changed when I took the write away from the model?

In the [V1.6 ablation study](../Evidence-Explorer.html#coverage-ablation), each version ran six four-message workloads. I combined three primary runs and three replications per version.

| Workflow | Median per workload | Accepted turns | Model calls after apply, total |
| --- | ---: | ---: | ---: |
| V0 · Eight tools | 88.65 s | 24/24 | 30 |
| V1 · Shorter prompt, five tools | 88.95 s | 23/24 | 25 |
| V2 · Three proposal tools, controller applies and reviews | 53.31 s | 24/24 | 0 |

I summed each workload’s four turn times from staging through read-only verification, excluding startup. The final column counts chats after a successful apply across all six runs. V2 also changed prompt structure and sequencing. I can’t assign the time difference to a single change. I kept V2 fixed for the V1.7 guard comparison.

## What the Traces Showed

### Two ways a calendar can fool me

> 会议没有取消，照常进行。  
> The meeting hasn’t been cancelled. It’s still on.

![V1.6 P4 in Sentry. Model calls succeeded, submit_interpretation was denied and no apply followed.](../evidence/v16/10-rejected.png)

In [V1.6 trace P4](../Evidence-Explorer.html#coverage-meeting), `submit_interpretation` was denied. The 15:00 meeting looked perfect. But I needed proof the agent had processed the message. There was no receipt. Select **P10** to see a recorded no-op with the same final meeting.

**Pilot A in V1.7 had the opposite problem.** Acknowledgement succeeded. The time was wrong. Trace `037d5715e17c4cd2a77455865c726905` had `lc.receipt_valid=true`, `lc.oracle_match=false` and `lc.delta_min=−20`. L4, business intent, failed. The root carried `lc.silent_failure=true`.

The [controller](../github-public/trace/compact.js) put 07:00 into the conflict-check instruction **before inference** and required the proposal to agree. On readback it compared ID, version and state. No minutes.

I reproduced this without Qwen. The old parser stopped at 七点, seven o’clock. The fix read 七点过二十分, twenty past seven.

### Can we catch it before the write?

Inside `BEGIN IMMEDIATE` the verification MCP checks the message, proposal, target version and conflict record, then checks the candidate state before serialization. Pilot A logged `would_hold` and let the write through. Pilot B enforced the decision.

![Pilot B in Sentry. The guard denied apply_proposal. The row stayed pending.](../evidence/cloud/B.png)

That red call protected the row. The user still has no booking.

**What if the model just changed its mind?** I replayed identical MCP request bytes on two copies of the held row, changing only guard mode. Observe committed 07:00 at revision 6. Enforce stayed pending at revision 5. [Inspect the fork](../evidence/fork.json).

Pilot D enforced with the repaired parser.

![Pilot D in Sentry. The candidate passed the guard and SQLite confirmed 07:20.](../evidence/cloud/D.png)

### Then Sentry caught a problem with my guard

In Trace Explorer I filtered `span.op:gen_ai.invoke_agent lc.experiment_type:lc17_matched` and grouped `count(spans)` by `lc.guard_decision`, `lc.task_outcome` and `lc.guard_reason`.

![Trace Explorer. Seven would_hold warnings for identity accompanied verified tasks.](../evidence/cloud/Guard.png)

[Rebuild the six groups from SDK fields](../Evidence-Explorer.html#audit). Select **identity** beside **would_hold**. All seven warnings on verified turns led back to the same negated cancellation. I’d taught my guard to mistrust a correct no-op.

Omitting both link fields reproduced a false hold in a controlled test. I didn’t capture those arguments live. The traces establish the reason category. I narrowed the exception to an unchanged, uniquely identified confirmed event with neither link supplied.

## Traces and Screenshots

Eight known inputs, four rotated blocks, same controller and permissions.

| 32 turns per arm | Verified | Held | Wrong time | Other | Median |
| --- | ---: | ---: | ---: | ---: | ---: |
| A · Original, observe | 20 | 0 | 12 | 0 | 8.01 s |
| B · Original, enforce | 16 | 15 | 0 | 1 | 7.65 s |
| C · Fixed, observe | 32 | 0 | 0 | 0 | 9.05 s |
| D · Fixed, enforce | 28 | 4 | 0 | 0 | 8.56 s |

All twelve wrong times in A paired with holds in B. D held four harmless repeats. These are separate model runs. Only the forks isolate enforcement.

![Sentry Trace Explorer with 131 raw matched root spans grouped by policy and outcome.](../evidence/cloud/Matched.png)

**Why 131?** A process stopped after three turns. I kept those traces and repeated the slot under a fresh ID. Subtract two D successes and one D hold to get 128. [Check exclusions and holdouts](../review/RESULTS.md).

Each arm made 120 model calls. D used 472,677 input and 7,620 generated tokens locally, with no hosting bill. I didn’t measure electricity. Median D latency was 35.74 seconds on first turns and 7.74 thereafter. Model HTTP took 54.61% of matched wall time. Holds can end early, complicating [speed comparisons](../review/PERFORMANCE.md).

### Safety and availability

On 16 held-out messages, A through D verified **9, 7, 10 and 8**. A consent repair passed eight known regressions. Then I tried nine new statements in two orders.

| Later validation | Verified | Wrong time | Held |
| --- | ---: | ---: | ---: |
| Observe | 14/18 | 4 | 0 |
| Enforce | 2/18 | 0 | 16 |

**Enforcement overblocked severely.** Twelve holds paired with successful observation turns. Four paired with wrong times. The user needed a booking in all 18 trials.

[Try filtering the recorded Sentry fields](../Evidence-Explorer.html#signals). Among observation runs, `minute_mismatch` found **12/12** wrong bookings in the matched set and **0/4** on the later wording. Every one had zero call errors. The inputs and guard versions differed.

[One missed trace](../Evidence-Explorer.html#a14dc5bf349948e99db6b04fcb55fb6d) said `intent`. The request said “Tomorrow’s departure is settled: 6:15 p.m.” SQLite said 06:15. The first failure had hidden another bug.

I added an independent clock reading and fixed dotted periods and “in the afternoon.” My guard had even matched *after* inside *afternoon*.

In a **local SDK follow-up**, two saved proposals for that sentence both failed `intent`. One clock gap was −720 minutes. The other was zero. [Choose **Release both holds**](../Evidence-Explorer.html#clock) to see the recorded MCP branches.

| Saved proposal | Enforced | Released |
| --- | --- | --- |
| Original parser | Pending | 06:15, wrong |
| Repaired parser | Pending | 18:15, correct |

On seven new confirmations in two orders, both modes went from **8/14 to 14/14**. The known 6:15 p.m. regression still hit the intent guard. [All 72 local turns](../review/CLOCK.md) are separate from cloud evidence.

A [withdrawal veto](../Evidence-Explorer.html#withdrawal) helped in a controlled test. In 40 model turns both policies verified **8/20**. Neither booked a withdrawn trip.

My production recommendation is to **block deterministic contradictions, ask for confirmation when meaning is uncertain, and keep insufficiently tested rules in observe mode**. This bench does not implement that production policy.

## Bonus

On [the unanswered question](../Evidence-Explorer.html#c7258af05a24407fbb3f563cee5156ed), `submit_interpretation` was denied. The next chat processed 3,856 prompt tokens (3,834 cached), generated three and stopped. No apply. No receipt. The guard never ran.

[At midnight](../Evidence-Explorer.html#2905cecb11f84ea4855d3f50bb398e30) in the local follow-up, one conflict check failed. The agent retried and booked 00:20 correctly. The tool error stayed in the trace.

I now check both the handshake and the data. A meeting can look right when nobody processed my message. And nine successful calls can still send me out twenty minutes early.
