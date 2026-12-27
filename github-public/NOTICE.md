# LifeClaw 1.7 • dependencies and data

The ZIP contains application source, dependency manifests, synthetic examples and a small set of derived forecast values. Dependencies are obtained separately. Keep the applicable license files and notices if distributing dependencies or weights. No new license grant for the application is implied by these notices.

* [Sentry JavaScript SDK](https://github.com/getsentry/sentry-javascript/blob/develop/LICENSE) provides the Node.js tracing implementation. The submission includes cropped dashboard views of the author's test project. Sentry and its user interface belong to their respective owners.
* [Node.js](https://github.com/nodejs/node/blob/main/LICENSE) includes MIT-licensed code and separately licensed components.
* [OpenClaw](https://github.com/openclaw/openclaw/blob/main/LICENSE) is distributed under MIT. Its npm dependencies retain separate terms. The installer uses a locked dependency graph.
* [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/LICENSE) is MIT-licensed. Keep the distribution’s bundled notices for its dependencies.
* [Qwen3 4B Instruct 2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) and the [Unsloth GGUF model card](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) identify Apache 2.0. Weights are downloaded separately.
* Weather data by [Open-Meteo](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The public replay uses a 21 Dec 2026 21:24 UTC Marseille forecast, reduced to selected time windows and peak or range values. Calendar data is fictional. [Free API terms](https://open-meteo.com/en/terms) restrict free access to non-commercial use and impose request limits. Check service terms before any other use.
* Optional live transport queries use the datasets linked in the application. Check the [French transport catalogue](https://transport.data.gouv.fr/) for the applicable producer and dataset terms. No transit feed is bundled.
* Demo footage uses LifeClaw's run monitor, measurements of synthetic interactions and the Sentry captures described above. No soundtrack, font file, browser executable or third-party stock footage is bundled.
