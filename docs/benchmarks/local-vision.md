# Qwen3-VL on a changing desktop

[Explore the results](https://elreco.github.io/opendive/benchmarks/) · [All 72 attempts](local-vision.json) · [Test source](https://github.com/elreco/opendive/blob/de5c8d0931ba6b390b1b5e7bd6f7216d1be80651/scripts/bench.js)

On 27 December 2026 we tested two local vision models on six simulated tasks in an isolated 900 × 600 Electron renderer on Windows. The model received new screenshots after changes. With hints enabled it also received button names, coordinates and input focus. The runner stopped incorrect actions and checked the final screen and confirmation code. It injected input into the test window. This excludes Cua Driver OS dispatch, production apps, voice and user approvals.

| Qwen3-VL Instruct | Images only | Images with hints |
| --- | ---: | ---: |
| 2B | 12/18 | 12/18 |
| 4B | 14/18 | 18/18 |

The 2B model missed the diagram in both settings. With hints it recovered from the reorder but failed on the delayed file. The 4B model without hints missed the agenda three times and returned an unsupported action once. These are repeated layouts with a fixed seed, so the 18 trials in a cell only cover six different tasks. Task times include model calls through the final response. The site calculates medians over successful trials and shows each failure separately.

## Repeat the test

1. Use a graphical session, Node.js 24 and a checkout at `de5c8d0931ba6b390b1b5e7bd6f7216d1be80651`. Run `npm ci`, then `npm run bench:stress` for the six fixture checks without a model. Ignore the Electron version field for identifying the source revision. Use the commit.
2. Get [llama.cpp b13729](https://github.com/ggml-org/llama.cpp/releases/tag/b13729) and the official [2B](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/tree/52d6c8ffea26cc873ac5ad116f8631268d7eb503) or [4B](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/tree/1cd86afb9a95c410a6038ab3b40d8b578c892266) Q4_K_M weights and Q8_0 projector. In a separate PowerShell terminal launch the server in the model directory. For 4B change both filenames and the alias.

```powershell
$env:GGML_VK_DISABLE_COOPMAT = "1"
llama-server --host 127.0.0.1 --port 18654 --offline --no-webui -m Qwen3VL-2B-Instruct-Q4_K_M.gguf --mmproj mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf --alias qwen3-vl-2b -c 12288 -np 1 -ngl 99 --threads 4 --seed 41 --temp 0 --cache-ram 0
```

3. In the repository, run the following for each model, setting the matching alias. Keep the same server running across the six suites for that model. A failed task sets a nonzero exit status. Retain all rows.

```powershell
$env:OPENDIVE_BENCH_LOCAL_URL = "http://127.0.0.1:18654/v1"
$env:OPENDIVE_BENCH_TIMEOUT_MS = "60000"
$model = "qwen3-vl-2b"
foreach ($hints in "1","0","0","1","1","0") {
  $env:OPENDIVE_BENCH_LABELS = $hints
  npm run bench:stress -- custom $model
}
```

4. Shut down the server between models. [Share anonymized results](https://github.com/elreco/opendive/issues/new?template=benchmark.yml). Include unsuccessful attempts. Omit private prompts, screenshots, logs and keys.

## Limits

The machine used an i5-12600K and RTX 2080 with the Vulkan backend. The server emitted a warning about the minimum vision token count for grounding. We kept the defaults for both models. Subsequent requests may benefit from caches. A pilot and one recorded replay preceded the measured 2B series. Neither is counted. The [21-second clip](reorder.mp4) uses the separate 2B replay with hints. It presents recorded frames with added highlights at reduced speed. The fixture changed the order before dispatching the first proposed click and explicitly told the agent to look again.

The launcher sampled the Windows working set of llama-server and total GPU memory reported by nvidia-smi at roughly 600 ms plus sampling overhead. The 2B series has 146 samples and the 4B series has 319. Sampling can miss peaks. Other applications, the desktop and rendering work can affect the measurements. We paid no API fee for local inference. Electricity and hardware costs were outside this test.
