# LifeClaw · The twenty-minute bug

**[Try the proposal](Evidence-Explorer.html)** · **[Watch the silent film with English captions](dev-upload/LifeClaw-1.7.mp4)** · **[Read the investigation](dev-upload/DEV_COPY.md)**

My calendar confirmed 07:00 for a 07:20 departure. All four model calls and five tools succeeded. A separate SQLite reader caught the wrong time. A monitor inside the verification MCP transaction caught the same proposal earlier. Turn that check on too broadly and useful requests stop reaching the calendar.

Open index.html on the static site or in a downloaded copy. GitHub's file viewer shows HTML as text. For an offline review download [the source archive](LifeClaw-v1.7-source.zip) and double-click Evidence-Explorer.html inside the extracted folder. No login or cloud account is needed.

## How I Tested the Agent Like a Chip

[Coverage matrix](Evidence-Explorer.html#coverage) · [Meeting trace](Evidence-Explorer.html#coverage-meeting) · [Study design and limits](review/COVERAGE.md) · [Vector diagram](evidence/verification.svg)

![Constrained tests, independent state comparison, Sentry monitoring and coverage](evidence/verification.png)

V1.6 exercised 23/23 reachable MCP sequences without a model. Its separate pairwise study reached 48/48 legal pairs in each pass but verified only 19/26 model turns. The scoreboard found 15/15 initial non-equivalent mutations and missed four later probes. Compare [the three workflows](Evidence-Explorer.html#coverage-ablation) before inspecting the V1.7 write guard.

In V1.7, observation verified 14/18 turns on later wording. Enforcement verified 2/18. Twelve holds paired with observation successes. A production design should enforce deterministic contradictions, ask when intent is uncertain and observe unproven rules. That workflow remains a recommendation.

## Test the monitor

[Rebuild six Sentry groups](Evidence-Explorer.html#audit) · [Test a trace filter](Evidence-Explorer.html#signals) · [Investigate 6:15 p.m.](Evidence-Explorer.html#clock) · [Local-only results](review/CLOCK.md)

The follow-up adds 72 local SDK traces, separate from the 314 cloud intake records. The Clock lab compares two parsers and two policies, then tests what happens if both clocks agree on a booking for the wrong person.

## Check the evidence

* [Source and quick start](github-public/README.md) · [Reproduce the two database outcomes](review/REPRODUCE.md)
* [Results and controls](review/RESULTS.md) · [Timing and token use](review/PERFORMANCE.md)
* [Data dictionary](evidence/README.md) · [Sentry captures](evidence/screens.json) · [Trace-level CSV](evidence/turns.csv)
* [English subtitles](dev-upload/LifeClaw-1.7.en.srt) · [Dependency notices](github-public/NOTICE.md) · [Source checksum](LifeClaw-v1.7-source.zip.sha256)

From github-public with Node 26, run `node review/coverage.cjs evidence`, `node review/check.cjs evidence` and `node review/fork.cjs evidence`. The latter runs real local MCP calls on synthetic data. The hosted page never connects to a calendar. Model experiments and cloud telemetry are separate opt-ins.

The 128 matched turns were selected for diagnosis. In a separate final transfer test, the enforced policy held 16 of 18 requests. Read the limitations before interpreting a prevented write as a successful task.
