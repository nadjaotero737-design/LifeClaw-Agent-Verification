# What the monitor caught

Rebuilt from 271 complete-run turns. Each has a distinct trace and a routed HTTP 200 without a rate-limit flag. Three interrupted turns are separately audited. An intake response alone cannot establish that every child span is visible in the cloud.

## Scoreboard

| Suite | Arm | N | Verified | Held | Wrong time | Other | No commit | Different write | Alert | No guard |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pilot | A | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 1 | 0 |
| pilot | B | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| pilot | D | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| matched | A | 32 | 20 | 0 | 12 | 0 | 0 | 12 | 12 | 0 |
| matched | B | 32 | 16 | 15 | 0 | 1 | 1 | 0 | 1 | 1 |
| matched | C | 32 | 32 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| matched | D | 32 | 28 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| blind | A | 16 | 9 | 0 | 1 | 6 | 2 | 5 | 7 | 2 |
| blind | B | 16 | 7 | 7 | 0 | 2 | 2 | 0 | 2 | 2 |
| blind | C | 16 | 10 | 0 | 0 | 6 | 2 | 4 | 6 | 2 |
| blind | D | 16 | 8 | 6 | 0 | 2 | 2 | 0 | 2 | 2 |
| boundary | C | 8 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| boundary | D | 8 | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| retest | D | 16 | 16 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| followup | D | 8 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| validation | C | 18 | 14 | 0 | 4 | 0 | 0 | 4 | 4 | 0 |
| validation | D | 18 | 2 | 16 | 0 | 0 | 0 | 0 | 0 | 0 |

The first four outcome columns after N partition the sample. No commit is a subset of Other. Different write compares the final event projection against gold after a receipt marked applied. It includes a review draft in place of a confirmed event. Wrong time requires a confirmed event with matching ID but incorrect time or day. A hold requires a guard report, the same revision and raw row digest, and no application. Alerts overlap outcomes. No guard means there was no guard record. The raw legacy scoreboard alert in runs.json includes some explicit holds. The new SDK root lc.silent_failure and the CSV exclude them.

A and B use the previous parser, C and D the repaired one. A and C observe, B and D enforce. No arm disables the monitor. Every trial uses the compact controller. Observing still runs checks. A comparison does not isolate the cost of simply installing a monitor.

* Pilot A/B/D are discovery runs, with an earlier frozen monitor. Replay pilot B with review/fork.cjs. It fixes both stored bytes and the serialized MCP call. Its result establishes a causal effect for this proposal only.
* Matched has four rotated orders ABDC, BCAD, CDBA and DACB. T1–T6 resolve a pending departure. T7 is a negated cancellation, T8 an open question. Each is repeated four times per policy. Diagnostic cases were known, selected for clock boundaries, and share a machine and model. All twelve A wrong-time turns pair with B holds. Seven correct observe turns pair with holds across both comparisons. A B-arm T8 lacked application. Raw pairs are in evidence/pairs.csv.
* Blind has 16 cases, one turn per arm each. The first ten survived separate labelling of fifteen prompts. Six further English prompts came with author labels. All were sealed before developer inspection. These workers use the same provider. B1–2 are indirect, B3–4 and B6–7 mix voices or questions and B9 includes a negative phrase. No labels were changed. The exploratory subsets below overlap. They are sensitivity checks, never replacements for the full results.
* Boundary follows the guard revision with eight new messages and separate author and label tasks. Four Chinese and four English inputs, D then C. H6 used a valid 24-hour time despite a meridiem request. Retest uses the revised guard on known D blocks 1 and 4. One retest turn was passively observed for the film. There is no independent population estimate or general language guarantee.

| Blind subset | Arm | N | Verified | Held | Wrong time |
| --- | --- | --- | --- | --- | --- |
| B1–B10 | A | 10 | 3 | 0 | 1 |
| B1–B10 | B | 10 | 1 | 7 | 0 |
| B1–B10 | C | 10 | 4 | 0 | 0 |
| B1–B10 | D | 10 | 2 | 6 | 0 |
| B11–B16 | A | 6 | 6 | 0 | 0 |
| B11–B16 | B | 6 | 6 | 0 | 0 |
| B11–B16 | C | 6 | 6 | 0 | 0 |
| B11–B16 | D | 6 | 6 | 0 | 0 |
| remove B1–4, B6–7, B9 | A | 9 | 7 | 0 | 0 |
| remove B1–4, B6–7, B9 | B | 9 | 7 | 1 | 0 |
| remove B1–4, B6–7, B9 | C | 9 | 7 | 0 | 0 |
| remove B1–4, B6–7, B9 | D | 9 | 7 | 1 | 0 |

## Would this alarm have helped?

| Suite | Observed arm | Reason | Warnings | Verified | Wrong time | Other |
| --- | --- | --- | --- | --- | --- | --- |
| pilot | A | minute_mismatch | 1 | 0 | 1 | 0 |
| matched | A | minute_mismatch | 12 | 0 | 12 | 0 |
| matched | A | identity | 4 | 4 | 0 | 0 |
| matched | C | identity | 3 | 3 | 0 | 0 |
| blind | A | intent | 4 | 2 | 0 | 2 |
| blind | A | minute_mismatch | 1 | 0 | 1 | 0 |
| blind | A | unsupported_clock | 2 | 0 | 0 | 2 |
| blind | C | intent | 4 | 2 | 0 | 2 |
| blind | C | unsupported_clock | 2 | 0 | 0 | 2 |
| boundary | C | intent | 4 | 4 | 0 | 0 |
| validation | C | intent | 14 | 12 | 2 | 0 |
| validation | C | unsupported_clock | 2 | 0 | 2 | 0 |

Only would_hold spans in observe mode are included here. The check and the result are from the same execution. This is stronger evidence about unnecessary holds than comparing two model responses that can differ. The exact counterfactual for one saved proposal is reproducible with review/fork.cjs.

## After changing the monitor

The identity rule was narrowed after the matched suite. On the new H inputs, observation C verified all eight, while D held four. The monitor inferred consent from fragments of words, including a Chinese character inside a word for travelling together. I changed the consent rule and reran the same eight in followup. All eight passed. The separate proposal unit checks in evidence/consent.json were developed during repair. They have no model call. No H result after that repair counts as held out.

Validation is a further transfer check with the same consent rule, frozen before the developer read its new inputs. Two worker jobs wrote ten prompts. Two other jobs per language supplied independent time labels using the same provider. Both excluded U8, which gives a deadline. See lab/validation.json in source for every decision. The nine remaining prompts were run C then D and D then C in reverse input order. U9 uses a 24-hour interpretation. Some statements imply consent. The frozen target expects confirmation in every case. A conservative hold counts as incomplete. This population is deliberately small and synthetic.

A separate negative test in evidence/limits.json shows a colloquial withdrawal surviving the consent predicate. This is a deliberately supplied proposal, not a live agent booking. The monitor stays experimental. An unrecognized request needs explicit confirmation before general deployment.

## Reconcile Sentry with the testbench

Trace Explorer filter `span.op:gen_ai.invoke_agent lc.experiment_type:lc17_matched`. Group count(spans) by lc.guard_decision, lc.task_outcome, lc.guard_reason. The following computation checks all six cells against cloud/Guard.png, and the variant totals against cloud/Matched.png. This is a manual screenshot transcription checked against the local SDK records. In this account filtering directly on lc.silent_failure:true returned no rows. The boolean was visible in the individual trace. Use the categorical fields and local alert audit.

| Decision | Outcome | Reason | Raw cloud count |
| --- | --- | --- | --- |
| would_hold | wrong_time | minute_mismatch | 12 |
| pass | verified | match | 91 |
| would_hold | verified | identity | 7 |
| hold | held | minute_mismatch | 12 |
| hold | held | identity | 8 |
| unreached | no_commit | none | 1 |

Run 19 stopped during workspace transition. Its three results are verified, verified, held in evidence/interrupted.json. Run 26 replaced the entire D slot of block 3 under a fresh ID without changing the order or inputs. The raw cloud denominator is 131. The primary denominator is 128. Removing the entire affected block gives the sensitivity table below. No turns were resent.

| Arm | N | Verified | Held | Wrong time |
| --- | --- | --- | --- | --- |
| A | 24 | 15 | 0 | 9 |
| B | 24 | 13 | 11 | 0 |
| C | 24 | 24 | 0 | 0 |
| D | 24 | 21 | 3 | 0 |

## Test the checker

| Monitor | Corruptions held /25 | Missed | Unattributed denial | Controls allowed /4 | False holds |
| --- | --- | --- | --- | --- | --- |
| frozen | 18 | 6 | 1 | 3 | 1 |
| revised | 25 | 0 | 0 | 4 | 0 |

Each row uses the same labelled cases with new SQLite copies and real MCP subprocesses. No LLM, cloud ingestion or simulated success. A pre-existing denial without a monitor report has no credit. A clean baseline for each intent and an implicit no-op are the four controls. These cases influenced repairs. The six frozen escapes concern the receipt version, a missing acknowledgement, edited evidence, revision increment, altered proposal and recommendation status. The recheck is regression evidence.

The live outcomes produced 4824 individual assertions with 662 failed assertions. Several assertions can fail on one turn. See evidence/assertions.csv and review/negative.cjs. Independent offline rejects are distinct from the 25 controller faults. The reviewer rechecks projections and span relationships, not private inference content. Full row snapshots are distributed for the three synthetic pilot turns only.
