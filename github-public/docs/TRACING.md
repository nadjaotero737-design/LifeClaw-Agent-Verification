> **V1.5 archive.** These measurements and instructions describe the earlier build. Use [the V1.7 README](../README.md) for the current study.

# Reproducing the investigation

The CLI benchmark is the instrumented entry point. The browser preview is separate. All lab cases are fixed synthetic conversations from tools/workflow.js. A starts with an ambiguous departure and should update a single pending item to 17:30 tomorrow. B confirms a 15:00 meeting and then says it was not cancelled. A read-only second SQLite connection checks final identity, version, intent, state, time, tool receipts, single application and isolation of the other conversation.

## Trace structure

- trace/lab.js starts a fresh gateway, model and verification database. Each turn gets an actual Sentry gen_ai.invoke_agent root and a random lab conversation ID reused within that two-turn session.
- tools/runtime.js points this private OpenClaw profile at a loopback-only relay. trace/relay.js accepts a single model and chat endpoint, passes generation parameters through, requests streaming usage and parses final provider accounting. It never writes request or response bodies. Cached input is a subset of input. The first visible chunk metric includes tool deltas and is not guaranteed to be the first generated token.
- The controller blocks during each CLI call. trace/bridge.js carries the SDK phase's sentry-trace header in a per-run exclusive file. The relay and stdio MCP worker append measured start/end times with that header. The parent emits gen_ai.chat and gen_ai.execute_tool siblings with those timestamps and the matching parent span. These are native SDK spans recorded at phase close. There is no distributed HTTP instrumentation inside OpenClaw or llama.cpp. One controller, one active phase and one model slot are required.
- SDK 11.29.0 uses static trace lifecycle here. The transport preserves ordinary phase and database spans on the transaction plus v2 AI items. trace/report.js checks the two formats against each other. Parallel requests sharing a lab ID are unsupported.
- trace/compact.js gives the model get_context, check_conflicts and submit_interpretation. Approval of a compatible proposal is handled by a separate local MCP client. The tool server still enforces a single-use ID and current revision and reruns the original semantic checks. The client can retry the interpretation once only for a rejected non-mutating proposal with missing date or blocked change. It never retries a write. trace/oracle.js judges the result independently.

## Operator checklist

1. Create a dedicated Node.js Sentry Cloud project. Free Developer plan suffices for a small test. Keep sampling at 100% only in this isolated lab. Run SET_SENTRY.cmd locally. The SDK alone needs the DSN. No project management token is used.
2. Run `npm run lab -- --variant=baseline --cases=AB --telemetry=send` and then repeat for compact. Check .local/bench/<run>/delivery.jsonl for every receipt. Require 2xx, no rate limit, matching IDs and the expected span count. Run the report command with both labels. Keep failed attempts. Do not upload replayed or invented traces.
3. In Sentry, filter the project and environment challenge. Search for the trace IDs printed by the CLI in Traces. Expand the complete waterfall to see the SQL verification span and use AI Spans to compare tool calls with chat usage. Inspect Dashboards → AI Agents → Models and Tools. Look up both turns by gen_ai.conversation.id in Conversations. This lab intentionally omits prompt text and completion content. Some message views may be empty.
4. Capture the full baseline A2 waterfall, comparable compact A2, usage detail, and a business verification span. Add the B2 pair and a genuine denial if present. Hide account and project identifiers. Record which trace each screenshot shows. Do not use the local replay as a Sentry screenshot.
5. Omit the telemetry argument to turn tracing off. No Sentry SDK is loaded in that mode. With the local mode the dummy local routing value never opens a network connection. Both variants still use the real model. The lab records local test outcomes even in off mode. Unobserved model and tool counters are null. Run the SDK report only on local or send runs. Local data stays in .local.

[Manual instrumentation](https://docs.sentry.io/platforms/javascript/guides/node/agent-tracing/manual-instrumentation/) · [Conversations](https://docs.sentry.io/platforms/javascript/guides/node/agent-tracing/) · [Challenge](https://dev.to/challenges/sentry-2026-12-02)
