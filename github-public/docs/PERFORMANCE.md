> **V1.5 archive.** These measurements and instructions describe the earlier build. Use [the V1.7 README](../README.md) for the current study.

# LifeClaw · measurements

All 24 comparison transactions were measured with the official SDK, buffered locally and sent once to Sentry with original timestamps and IDs. Each received HTTP 200. A sample was verified in the Sentry UI, including both A2 traces, the two-turn conversation and a denied tool in a separate pilot. A separate live SDK run (02d64120) sent four more turns as they finished, each with a successful receipt and SQLite verification. These four are excluded from the comparison.

Across 3 runs per arm, median chat requests went from 22 to 14, prompt tokens fell 49.8% and elapsed time changed from 108.87 s to 76.37 s. The original controller passed 12/12 turns. The compact controller passed 12/12.

| Per four-turn run, median | Baseline | Compact |
|---|---:|---:|
| Elapsed including cold first turn | 108.87 s | 76.37 s |
| Remaining three turns | 56.65 s | 25.28 s |
| Model HTTP time | 62.59 s | 42.05 s |
| Chat requests | 22 | 14 |
| Prompt tokens | 114,347 | 57,424 |
| Cached prompt tokens | 107,406 | 52,039 |
| Output tokens | 2,051 | 764 |
| MCP calls | 14 | 17 |
| MCP handler time | 0.16 s | 0.24 s |
| Model calls after apply | 4 | 0 |
| Turns passing all SQLite checks | 12/12 | 12/12 |

| Arm | Run | Order | Pass | Elapsed | LLM | Calls | In | Cached in | Out | Tools | After apply |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
 | baseline | b653e69e | A1-A2-B1-B2 | 4/4 | 95.67 s | 60.75 s | 24 | 126,305 | 119,162 | 2,051 | 15 | 5 | 
 | compact | 41169d99 | A1-A2-B1-B2 | 4/4 | 76.37 s | 42.05 s | 14 | 57,424 | 52,039 | 782 | 17 | 0 | 
 | compact | a25c213b | B1-B2-A1-A2 | 4/4 | 84.91 s | 46.33 s | 14 | 57,267 | 51,886 | 757 | 17 | 0 | 
 | baseline | a1ebc570 | B1-B2-A1-A2 | 4/4 | 112.70 s | 62.59 s | 22 | 113,618 | 106,677 | 1,996 | 14 | 4 | 
 | baseline | b6f9ce57 | A1-A2-B1-B2 | 4/4 | 108.87 s | 63.30 s | 22 | 114,347 | 107,406 | 2,145 | 14 | 4 | 
 | compact | 3a786d94 | A1-A2-B1-B2 | 4/4 | 64.08 s | 37.35 s | 14 | 57,437 | 52,050 | 764 | 17 | 0 | 

## Method

Windows x64, Intel Core i7-12700H, RTX 3070 Ti Laptop GPU via Vulkan, llama.cpp b13581, Qwen3 4B Instruct 2507, OpenClaw 2026.12.17, Sentry Node SDK 11.29.0. The comparison has 68 baseline and 42 compact inference spans. Median elapsed time fell by 29.9%. The three run pairs were executed in the order shown above. A cold first turn can regress even if the full workload improves.

The two cases are an ambiguous departure followed by confirmation (A), and a meeting followed by a denial of cancellation (B). Each run starts a new model server, OpenClaw profile and isolated database. Each arm uses the same Qwen3 4B Q4_K_M weights, one llama.cpp slot, 32,768 context and eight-tool MCP implementation. Compact exposes three tools to the model. The trusted client applies the proposal and reads back the result. The benchmark measures staging, CLI, inference, tool handling and independent verification, excluding initial gateway/model readiness and end-of-turn SDK flushing. Handler time excludes MCP process startup and IPC. Model time is the sum of the measured HTTP calls. These serial phases do not exhaust elapsed time.

This is a small, single-machine experiment with two scripted conversations. The first turn pays cold-start costs. Sampling, prefix cache reuse and system load vary between runs. Input includes cached tokens. Medians are computed independently for each metric. The provider API bill for local inference was $0. Electricity and hardware costs were not measured.

## Diagnosis

In b43613181c5743e6a56984836d7996ba (A2), 8 requests included 2 after apply_proposal, taking 2.53 s and 12,668 input tokens. Some of those requests performed useful verification. The compact path retains the readback and drops model-mediated control flow. Compare 1c22f87cec3c449d9ce40a1444df87f0, with 4 model requests. Issuing more inexpensive local checks is acceptable.

Across all 12 baseline turns, 13 requests followed a successful apply. They took 23.45 s in total. Of their 73,836 input tokens, 73,093 were cache reads. llama.cpp reported 21.43 s spent decoding. These are sums across three runs. OpenClaw CLI invocations fell from 25 to 12 across the 12 turns per arm. The change combines shorter prompts, a smaller tool surface and fewer trips through the CLI. This experiment cannot isolate their individual effects.

In an early compact run (681374b3, B2), the model chose clarify for a negated cancellation. The tool rejected the proposal. SQLite still contained the correct meeting, but there was no applied ignore decision. A second pilot (b2c8e163, A1) proposed create for an undated question. The controller refused it and the follow-up lost its target. I separated those prompts, moved the no-date guard before proposal persistence and allowed one rejected, uncommitted interpretation to be corrected. An uncertain write is never repeated.

The earlier integration smoke run 3dc6d62a is invalid for benchmarking. Its fixture used the same timestamp for successive messages, counted other threads as duplicates and omitted phase spans in the local transport. A one-second increment, cross-thread invariants and an SDK envelope audit now protect the comparison. dc9c194a was an intermediate successful test before the second pilot exposed a branch problem. Both pilots and that intermediate test are excluded from final-arm metrics.


## Trace index

| Run | Turn | SDK trace ID | Conversation | Chats | Oracle |
|---|---|---|---|---:|---|
| b653e69e | A1 | 9061eca0c0ac4477a2974411b6f9c996 | lc-lab-b653e69e-A | 4 | pass |
| b653e69e | A2 | b43613181c5743e6a56984836d7996ba | lc-lab-b653e69e-A | 8 | pass |
| b653e69e | B1 | d65cccc96e1340daa4c92d41669247c5 | lc-lab-b653e69e-B | 7 | pass |
| b653e69e | B2 | c87abc4749db4676b9e5e143a4baedbc | lc-lab-b653e69e-B | 5 | pass |
| 41169d99 | A1 | 3a6d12aa9eb5452aaaa03f5e3a3f7b60 | lc-lab-41169d99-A | 3 | pass |
| 41169d99 | A2 | 1c22f87cec3c449d9ce40a1444df87f0 | lc-lab-41169d99-A | 4 | pass |
| 41169d99 | B1 | fab7babc51544d218f2b3ba1f5ecc6d7 | lc-lab-41169d99-B | 4 | pass |
| 41169d99 | B2 | f6734c83776f4399abbf1eee3568b03f | lc-lab-41169d99-B | 3 | pass |
| a25c213b | B1 | 8504099199794de9bb509f0018d4bec4 | lc-lab-a25c213b-B | 4 | pass |
| a25c213b | B2 | e12b7314280343b59603ff26f52dc03a | lc-lab-a25c213b-B | 3 | pass |
| a25c213b | A1 | 949479c7b9234d83b33372c487bf2d8e | lc-lab-a25c213b-A | 3 | pass |
| a25c213b | A2 | 8e9feb54ed52461bbbf0f61ce5d5954e | lc-lab-a25c213b-A | 4 | pass |
| a1ebc570 | B1 | bf2aad2b841d4a0b87cc530eb8386598 | lc-lab-a1ebc570-B | 7 | pass |
| a1ebc570 | B2 | 3f5b0e74948241b983de2f933a27ed79 | lc-lab-a1ebc570-B | 5 | pass |
| a1ebc570 | A1 | 418988c2e24c4aa6b92aa588e2c78f01 | lc-lab-a1ebc570-A | 4 | pass |
| a1ebc570 | A2 | 146ec2ef49c7493293ab1ab3bfa2a379 | lc-lab-a1ebc570-A | 6 | pass |
| b6f9ce57 | A1 | 90c48d7678e44aa7b40b91e5454b3610 | lc-lab-b6f9ce57-A | 4 | pass |
| b6f9ce57 | A2 | 300174af4667406a9f6afb82965102f7 | lc-lab-b6f9ce57-A | 6 | pass |
| b6f9ce57 | B1 | 7293f8636f244b09ab7cad7e24c67248 | lc-lab-b6f9ce57-B | 7 | pass |
| b6f9ce57 | B2 | a69e18edb5a3467f8c91cf2a1912e515 | lc-lab-b6f9ce57-B | 5 | pass |
| 3a786d94 | A1 | 55fc2cb20c0b4aef911cd3c96f8c3639 | lc-lab-3a786d94-A | 3 | pass |
| 3a786d94 | A2 | 2d3942f8557e4b6a82093a5c10c8fc8f | lc-lab-3a786d94-A | 4 | pass |
| 3a786d94 | B1 | 7182180426a748f7a8475389194d7764 | lc-lab-3a786d94-B | 4 | pass |
| 3a786d94 | B2 | bd95c700079d43638da70279d1048ea2 | lc-lab-3a786d94-B | 3 | pass |

