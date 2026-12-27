# Where the time went

## Descriptive per-turn durations

All figures in seconds except the last column. Medians use individual turns. HTTP is cumulative. Guard interval is the median of observed guard windows only. It can include candidate generation and reconciliation, so it is neither exclusive guard CPU nor added latency.

| Suite | Arm | N | Min | Median | Max | Sum | First median | Warm median | HTTP sum | Guard ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| matched | A | 32 | 5.32 | 8.01 | 39.32 | 364.00 | 32.24 | 7.48 | 202.77 | 4.443 |
| matched | B | 32 | 4.95 | 7.65 | 39.84 | 364.99 | 34.64 | 7.36 | 205.85 | 5.804 |
| matched | C | 32 | 6.74 | 9.05 | 40.05 | 399.67 | 38.91 | 8.97 | 211.20 | 10.356 |
| matched | D | 32 | 5.50 | 8.56 | 40.66 | 376.48 | 35.74 | 7.74 | 202.11 | 9.457 |
| blind | A | 16 | 6.78 | 9.52 | 41.19 | 197.76 | 36.47 | 9.38 | 110.24 | 4.979 |
| blind | B | 16 | 6.56 | 7.20 | 34.11 | 176.27 | 33.58 | 7.08 | 106.08 | 3.592 |
| blind | C | 16 | 6.81 | 9.17 | 34.47 | 188.38 | 33.90 | 8.71 | 111.72 | 7.455 |
| blind | D | 16 | 6.93 | 9.42 | 38.48 | 200.58 | 35.36 | 9.37 | 112.20 | 8.866 |
| boundary | C | 8 | 7.17 | 9.31 | 40.08 | 103.55 | 40.08 | 9.02 | 54.74 | 4.251 |
| boundary | D | 8 | 9.07 | 9.30 | 39.59 | 108.15 | 39.59 | 9.28 | 56.51 | 5.150 |
| retest | D | 16 | 5.28 | 6.91 | 37.08 | 170.63 | 34.62 | 6.89 | 94.68 | 9.944 |
| followup | D | 8 | 6.75 | 6.85 | 35.82 | 87.96 | 35.82 | 6.82 | 50.64 | 9.655 |
| validation | C | 18 | 6.80 | 7.31 | 34.27 | 189.03 | 32.48 | 7.25 | 111.20 | 1.642 |
| validation | D | 18 | 6.71 | 7.23 | 32.66 | 188.16 | 32.55 | 7.15 | 111.30 | 1.670 |

First means the first measured turn after readiness in each process group. Warm means subsequent turns with shared processes, fresh CLI sessions and reset rows. Start is before message staging. Stop is after readback. The first launch readiness waited for llama.cpp and the gateway concurrently. In the matched study the mean wait was 15.46 s across 16 groups, excluded from the turn timer. Sentry flush is also outside it. There are no hosted inference fees or estimates for electricity. Reports describe one laptop and mixed system load. The OS, CLI and model caches may vary.

## Model and MCP totals

| Suite | Arm | Calls | Input | Cached | Generated | Tools | Post-apply calls | Non-OK calls | Retry | Repair phases | Tokens / verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| matched | A | 120 | 473262 | 439413 | 7668 | 148 | 0 | 0 | 0 | 0 | 24047 |
| matched | B | 120 | 472150 | 438395 | 7649 | 134 | 0 | 16 | 0 | 0 | 29987 |
| matched | C | 120 | 472381 | 438631 | 7593 | 148 | 0 | 0 | 0 | 0 | 14999 |
| matched | D | 120 | 472677 | 438853 | 7620 | 148 | 0 | 4 | 0 | 0 | 17153 |
| blind | A | 64 | 254251 | 236834 | 4479 | 76 | 0 | 3 | 2 | 0 | 28748 |
| blind | B | 64 | 254318 | 236859 | 4552 | 69 | 0 | 10 | 2 | 0 | 36981 |
| blind | C | 64 | 254949 | 237388 | 4489 | 76 | 0 | 3 | 2 | 0 | 25944 |
| blind | D | 66 | 262705 | 245045 | 4614 | 71 | 0 | 10 | 3 | 1 | 33415 |
| boundary | C | 32 | 127311 | 118546 | 2170 | 40 | 0 | 0 | 0 | 0 | 16185 |
| boundary | D | 32 | 127431 | 118644 | 2196 | 36 | 0 | 4 | 0 | 0 | 32407 |
| retest | D | 60 | 236239 | 219352 | 3805 | 74 | 0 | 0 | 0 | 0 | 15003 |
| followup | D | 32 | 127618 | 118835 | 2187 | 40 | 0 | 0 | 0 | 0 | 16226 |
| validation | C | 72 | 286381 | 267496 | 4876 | 90 | 0 | 0 | 0 | 0 | 20804 |
| validation | D | 72 | 286028 | 267158 | 4842 | 74 | 0 | 16 | 0 | 0 | 145435 |

Cached is included in input. The final column divides input plus output from all turns by verified tasks only. Tool retries and controller repair phases are different counters. Holds can shorten work. The sample is clustered by prompt and block and too small to justify precise tail or confidence claims.

## What does a faster hold actually save?

| Pair | Subset | Pairs | Median Δ wall s | Median Δ HTTP s | Median Δ tools | Median Δ tokens |
| --- | --- | --- | --- | --- | --- | --- |
| AB | all | 32 | -0.073 | 0.012 | 0.0 | -41.0 |
| AB | both verified | 16 | 0.014 | 0.008 | 0.0 | -41.5 |
| AB | enforce held | 15 | -0.092 | 0.026 | -1.0 | -22.0 |
| CD | all | 32 | -0.212 | -0.135 | 0.0 | -3.5 |
| CD | both verified | 28 | -0.105 | -0.117 | 0.0 | -0.5 |
| CD | enforce held | 4 | -0.971 | -0.300 | 0.0 | -10.5 |

Subtract observation from enforcement within block, input and parser before taking each median. Negative means less work on the enforcing arm. Both monitors execute checks, independent model outputs can differ and the arms run in different process groups. Restricting to completed turns conditions on an outcome. A faster return after a refusal cannot be priced as a faster successful booking. The conditional rows do not partition the entire cohort.

## Exclusive intervals for the 128 matched turns

| Window | Sum s | Time share | Mean first s | Mean warm s |
| --- | --- | --- | --- | --- |
| modelHTTP | 821.934 | 54.61% | 21.829 | 4.220 |
| mcpHandler | 8.202 | 0.54% | 0.061 | 0.065 |
| mcpTransport | 36.139 | 2.40% | 0.272 | 0.284 |
| oracle | 0.151 | 0.01% | 0.002 | 0.001 |
| spawnToPreload | 14.439 | 0.96% | 0.128 | 0.111 |
| cliBeforeConnect | 262.164 | 17.42% | 2.127 | 2.037 |
| gatewayConnect | 0.355 | 0.02% | 0.003 | 0.003 |
| cliAfterClose | 5.437 | 0.36% | 0.035 | 0.043 |
| unattributed | 2.247 | 0.15% | 0.023 | 0.017 |
| toFirstFrame | 2.121 | 0.14% | 0.123 | 0.001 |
| beforeWork | 286.689 | 19.05% | 10.074 | 1.121 |
| betweenCalls | 51.533 | 3.42% | 0.470 | 0.393 |
| afterWork | 13.732 | 0.91% | 0.320 | 0.077 |

The time base is 1505.142 s. Split each turn at every measured boundary. Allocate each segment once to the first containing interval in this order.

1. Model HTTP or MCP handler, MCP transport outside its handler, then oracle.
2. Launch to Node preload, CLI until connection, gateway connection and CLI after close.
3. Connected to first frame, first frame to first observed work, gaps during work, and final work to last frame.
4. Any remainder stays unattributed.

Each observed CLI phase has a single sampled gateway socket. The reviewer rejects multiple sockets in this dataset. Before-work includes waiting for the first observable activity, not a server-side CPU profile. The observed 54.61% HTTP share belongs to this workload. Earlier claims from different controller workloads do not transfer. The guard lies inside an MCP call and is never added a second time. See evidence/time.csv for each turn of these suites and summary.json for sorted distributions.

## Historical context only

The 1.6 controller ablation used four turns per workload and six process groups per arm, three primary and three extension. V0 used the original workflow. V1 reduced prompt and tool exposure. V2 moved application and readback to a controller. These totals use the archived workload summaries, separate from the 1.7 per-turn experiments. A browser interaction is a different unit again.

| 1.6 arm | Groups | Median workload s | Turns | Verified | Calls | Input | Output | Tools | Post-apply calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V0 | 6 | 88.65 | 24 | 24 | 142 | 751671 | 12779 | 90 | 30 |
| V1 | 6 | 88.95 | 24 | 23 | 127 | 603897 | 14778 | 85 | 25 |
| V2 | 6 | 53.31 | 24 | 24 | 84 | 346990 | 4721 | 102 | 0 |

Earlier figures from the archived draft, quoted here for provenance only, are not recomputed from 1.7 data. A scripted browser comparison reported 64% fewer interactions at 3.7 times the elapsed time. The separate 1.5 CLI study reported 29.9% lower median latency, 49.8% fewer median prompt tokens, 62.8% fewer aggregate output tokens and 18.6% more aggregate MCP calls. See the 1.6 archive tab for the later ablation. No cohort pooling.
