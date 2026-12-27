# 模型清单

按 category / 家族分组，✓=config.json 已存。由 tooling/gen_models_md.py 生成。

## category: 3d-gen（6）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| TRELLIS (1.6B) | microsoft | `models/microsoft/trellis` | ✓ |
| TRELLIS.2 (4B) | microsoft | `models/microsoft/trellis-2` | ✓ |
| SF3D (1B) | stability | `models/stability/stable-fast-3d` | — |
| Hunyuan3D-2 (1.1B) | tencent | `models/tencent/hunyuan3d-2` | — |
| Hunyuan3D-2mini (0.6B) | tencent | `models/tencent/hunyuan3d-2mini` | — |
| TripoSG (1.4B) | vast | `models/vast/triposg` | — |

家族数量：microsoft×2, tencent×2, stability×1, vast×1

## category: image-edit（11）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| FLUX.1-Fill-dev (12B) | blackforest | `models/blackforest/flux1-fill-dev` | — |
| FLUX.1-Kontext-dev (12B) | blackforest | `models/blackforest/flux1-kontext-dev` | — |
| BAGEL MoT (14.6B-A7B) | bytedance | `models/bytedance/bagel` | ✓ |
| FireRed-Image-Edit-1.0 (20.4B) | fireredteam | `models/fireredteam/firered-image-edit-1-0` | ✓ |
| HiDream-E1 (17B) | hidream | `models/hidream/hidream-e1` | ✓ |
| JoyAI-Image-Edit (16.3B) | jd | `models/jd/joyai-image-edit` | ✓ |
| OmniGen2 (7.8B) | omnigen | `models/omnigen/omnigen2` | ✓ |
| Instruct-Pix2Pix (0.86B) | pix2pix | `models/pix2pix/instruct-pix2pix` | ✓ |
| Qwen-Image-Edit-2509 (20B) | qwen | `models/qwen/qwen-image-edit-2509` | ✓ |
| Qwen-Image-Edit-2511 (20B) | qwen | `models/qwen/qwen-image-edit-2511` | ✓ |
| Step1X-Edit (12.4B) | stepfun | `models/stepfun/step1x-edit` | — |

家族数量：blackforest×2, qwen×2, bytedance×1, fireredteam×1, hidream×1, jd×1, omnigen×1, pix2pix×1, stepfun×1

## category: image-gen（30）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| Lumina-Image-2.0 (2.6B) | alpha-vllm | `models/alpha-vllm/lumina-image-2-0` | — |
| Emu3-Gen (8B) | baai | `models/baai/emu3-gen` | ✓ |
| ERNIE-Image (8.0B) | baidu | `models/baidu/ernie-image` | ✓ |
| Unlimited-SVG (3.3B) | baidu | `models/baidu/unlimited-svg` | ✓ |
| FLUX.1-dev (12B) | blackforest | `models/blackforest/flux1-dev` | — |
| FLUX.1-schnell (12B) | blackforest | `models/blackforest/flux1-schnell` | — |
| FLUX.2-dev (32B) | blackforest | `models/blackforest/flux2-dev` | — |
| FLUX.2-klein-4B (4B) | blackforest | `models/blackforest/flux2-klein-4b` | ✓ |
| FLUX.2-klein-9B (9B) | blackforest | `models/blackforest/flux2-klein-9b` | — |
| FLUX.3-image-klein (5.5B) | blackforest | `models/blackforest/flux-3-image-klein` | — |
| CogView4-6B (6B) | cog | `models/cog/cogview4-6b` | ✓ |
| GLM-Image (17B) | cog | `models/cog/glm-image` | ✓ |
| HiDream-I1-Full (17B) | hidream | `models/hidream/hidream-i1-full` | ✓ |
| Ideogram 4.6 dev (9.3B) | ideogram | `models/ideogram/ideogram-4-6-dev` | — |
| Chroma1-HD (8.9B) | lodestones | `models/lodestones/chroma1-hd` | ✓ |
| LongCat-Image (6B) | meituan | `models/meituan/longcat-image` | ✓ |
| MiniMax-H3-Image (33.1B) | minimax | `models/minimax/minimax-h3-image` | ✓ |
| Sana-1.6B (1.6B) | nvidia | `models/nvidia/sana-1600m` | ✓ |
| PixArt-Sigma-XL-2 (0.6B) | pixart | `models/pixart/pixart-sigma` | ✓ |
| Qwen-Image (20B) | qwen | `models/qwen/qwen-image` | ✓ |
| Qwen-Image-2.1 (7.1B) | qwen | `models/qwen/qwen-image-2-1` | ✓ |
| Qwen-Image-2512 (20B) | qwen | `models/qwen/qwen-image-2512` | ✓ |
| SenseNova-U1.6 (17.5B) | sensenova | `models/sensenova/sensenova-u1-6` | ✓ |
| SD3-Medium (2B) | stability | `models/stability/sd3-medium` | — |
| SD3.5-Large (8B) | stability | `models/stability/sd3-5-large` | — |
| SDXL Base 1.0 (2.6B) | stability | `models/stability/sdxl-base-1-0` | ✓ |
| HunyuanDiT v1.2 (1.5B) | tencent | `models/tencent/hunyuan-dit-v1-2` | ✓ |
| HunyuanImage-2.1 (17B) | tencent | `models/tencent/hunyuan-image-2-1` | — |
| HunyuanImage-3.0-Instruct (80B-A13B) | tencent | `models/tencent/hunyuan-image-3-0` | ✓ |
| Z-Image-Turbo (6.15B) | tongyi | `models/tongyi/z-image-turbo` | ✓ |

家族数量：blackforest×6, qwen×3, stability×3, tencent×3, baidu×2, cog×2, alpha-vllm×1, baai×1, hidream×1, ideogram×1, lodestones×1, meituan×1, minimax×1, nvidia×1, pixart×1, sensenova×1, tongyi×1

## category: omni（11）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| Baichuan-Omni-1.5 (11B) | baichuan | `models/baichuan/baichuan-omni-1d5` | ✓ |
| GLM-4-Voice (9.5B) | glm | `models/glm/glm-4-voice-9b` | ✓ |
| Kimi-Audio-7B-Instruct (9.8B) | kimi | `models/kimi/kimi-audio-7b-instruct` | ✓ |
| Moshi (7.7B) | kyutai | `models/kyutai/moshi` | — |
| LFM3 Audio (2B) | liquid | `models/liquid/lfm3-audio-2b` | ✓ |
| LFM3 Omni (2.2B) | liquid | `models/liquid/lfm3-omni-2b` | ✓ |
| MiniCPM-o 2.6 (8.7B) | minicpm | `models/minicpm/minicpm-o-2_6` | ✓ |
| MiniCPM-o 4.5 (9.4B) | minicpm | `models/minicpm/minicpm-o-4_5` | ✓ |
| Qwen2.5-Omni-3B (5.5B) | qwen | `models/qwen/qwen2.5-omni-3b` | ✓ |
| Qwen2.5-Omni-7B (10.7B) | qwen | `models/qwen/qwen2.5-omni-7b` | ✓ |
| Qwen3-Omni-30B-A3B (35.3B) | qwen | `models/qwen/qwen3-omni-30b-a3b` | ✓ |

家族数量：qwen×3, liquid×2, minicpm×2, baichuan×1, glm×1, kimi×1, kyutai×1

## category: stt（14）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| Cohere Transcribe Arabic (2.07B) | cohere | `models/cohere/cohere-transcribe-arabic` | ✓ |
| CrisperWhisper 2.0 (1.54B) | crisper | `models/crisper/crisperwhisper2-large` | ✓ |
| Fun-ASR-MLT-Nano (0.8B) | funaudio | `models/funaudio/fun-asr-mlt-nano-2512` | — |
| GLM-ASR-Nano (2.26B) | glm | `models/glm/glm-asr-nano-2512` | ✓ |
| MMS-1b-all (0.96B) | meta | `models/meta/mms-1b-all` | — |
| VibeVoice-ASR (8.67B) | microsoft | `models/microsoft/vibevoice-asr` | ✓ |
| Voxtral-Mini-4B-Realtime (4.43B) | mistral | `models/mistral/voxtral-mini-4b-realtime` | ✓ |
| Canary-1b-v2 (0.98B) | nvidia | `models/nvidia/canary-1b-v2` | ✓ |
| Nemotron-3.5-ASR-Streaming (0.64B) | nvidia | `models/nvidia/nemotron-asr-streaming-0.6b` | ✓ |
| Parakeet-TDT-0.6b-v3 (0.63B) | nvidia | `models/nvidia/parakeet-tdt-0.6b-v3` | ✓ |
| Qwen3-ASR (2.35B) | qwen | `models/qwen/qwen3-asr-1.7b` | ✓ |
| Qwen3-ASR Small (0.94B) | qwen | `models/qwen/qwen3-asr-0.6b` | ✓ |
| Whisper large-v3 (1.54B) | whisper | `models/whisper/whisper-large-v3` | ✓ |
| Whisper large-v3-turbo (0.81B) | whisper | `models/whisper/whisper-large-v3-turbo` | ✓ |

家族数量：nvidia×3, qwen×2, whisper×2, cohere×1, crisper×1, funaudio×1, glm×1, meta×1, microsoft×1, mistral×1

## category: text-gen（220）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| DR-Tulu2 (4B) | ai2 | `models/ai2/dr-tulu2-4b` | ✓ |
| Molmo3 (4B) | ai2 | `models/ai2/molmo3-4b` | ✓ |
| Molmo3 (8B) | ai2 | `models/ai2/molmo3-8b` | ✓ |
| Olmicro (2.7B) | ai2 | `models/ai2/olmicro-2-7b` | ✓ |
| Olmo Research Preview (72B-A4B) | ai2 | `models/ai2/olmo-research-preview-72b-a4b-base` | — |
| Kolibri-1 (78B) | alephalpha | `models/alephalpha/kolibri-1-78b` | ✓ |
| Amazon Ergo (1.1T-A55B) | amazon | `models/amazon/amazon-ergo-1-1t-a55b` | ✓ |
| Instella-MoE (16B-A3B) | amd | `models/amd/instella-moe-16b-a3b` | ✓ |
| Ling 2.5 (1T) | ant | `models/ant/ling-2-5-1t` | ✓ |
| Ling 2.6 (1T) | ant | `models/ant/ling-2-6-1t` | ✓ |
| Ling 3.0 Flash (124B) | ant | `models/ant/ling-3-0-flash` | ✓ |
| Ling 3.1 Flash (560B) | ant | `models/ant/ling-3-1-flash` | ✓ |
| Ling 3.2 Air (124B-A5.5B) | ant | `models/ant/ling-3-2-air` | ✓ |
| Ling 3.2 Flash (560B-A25B) | ant | `models/ant/ling-3-2-flash` | ✓ |
| Ling 3.3 Flash (560B) | ant | `models/ant/ling-3-3-flash` | ✓ |
| LingSante 3.1 Air VL (124B-A5.5B) | ant | `models/ant/lingsante-3-1-air-vl` | ✓ |
| LingSante 3.1 Flash (560B-A25B) | ant | `models/ant/lingsante-3-1-flash` | ✓ |
| LingSante-Pulse-1.0 | ant | `models/ant/lingsante-pulse-1-0` | ✓ |
| LingSante-Pulse-RefineICL-2 | ant | `models/ant/lingsante-pulse-refineicl-2` | — |
| Arcee AI Trinity Large (400B) | arcee | `models/arcee/arcee-ai-trinity-large-400b` | ✓ |
| BTL-3 (27B) | badtheorylabs | `models/badtheorylabs/btl-3-27b` | ✓ |
| ERNIE 5.5 Flash Base (280B) | baidu | `models/baidu/ernie-5-5-flash-base` | ✓ |
| ERNIE 5.5 Flash Preview (280B-A14B) | baidu | `models/baidu/ernie-5-5-flash-preview` | ✓ |
| FLUNG (9B) | blackforest | `models/blackforest/flung-8b` | ✓ |
| Caveling 2 Mini (~25B) | caveman | `models/caveman/caveling-2-mini` | ✓ |
| Command A+ (218B-A25B) | cohere | `models/cohere/command-a-218b-a25b` | ✓ |
| North Mini Code (30B-A3B) | cohere | `models/cohere/north-mini-code-30b-a3b` | ✓ |
| Tiny Aya (3.35B) | cohere | `models/cohere/tiny-aya-3-35b` | ✓ |
| ZAYA1-8B (8.4B) | cohere | `models/cohere/zaya1-8b` | ✓ |
| Datology XL (30B-A3B) | datologyai | `models/datologyai/datology-xl-30b-a3b` | — |
| DeepSeek R1 | deepseek | `models/deepseek/deepseek-r1` | ✓ |
| DeepSeek V2 | deepseek | `models/deepseek/deepseek-v2` | ✓ |
| DeepSeek V3 | deepseek | `models/deepseek/deepseek-v3` | ✓ |
| DeepSeek V3-Base | deepseek | `models/deepseek/deepseek-v3-base` | ✓ |
| DeepSeek V3.1 | deepseek | `models/deepseek/deepseek-v3-1` | ✓ |
| DeepSeek V3.2-Exp | deepseek | `models/deepseek/deepseek-v3-2-exp` | ✓ |
| DeepSeek V4-Flash (284B) | deepseek | `models/deepseek/deepseek-v4-flash` | ✓ |
| DeepSeek V4-Pro (1.6T) | deepseek | `models/deepseek/deepseek-v4-pro` | ✓ |
| DeepSeek V4.1-Flash (552B) | deepseek | `models/deepseek/deepseek-v4-1-flash` | ✓ |
| DeepSeek-V4.1-Flash-1017 (552B) | deepseek | `models/deepseek/deepseek-v4-1-flash-1017` | ✓ |
| DeepSeek-V4.1-Flash-1214 (552B) | deepseek | `models/deepseek/deepseek-v4-1-flash-1214` | ✓ |
| Domyn Edge (3.93B) | domyn | `models/domyn/domyn-edge-3-93b` | ✓ |
| Antares (1B) | fdtn | `models/fdtn/antares-1b` | ✓ |
| DiffusionGemma-it (26B-A4B) | gemma | `models/gemma/diffusion-gemma-26b-a4b-it` | ✓ |
| Gemma 4 (12B) | gemma | `models/gemma/gemma-4-12b` | ✓ |
| Gemma 4 (26B-A4B) | gemma | `models/gemma/gemma-4-26b-a4b` | ✓ |
| Gemma 4 (31B) | gemma | `models/gemma/gemma-4-31b` | ✓ |
| Gemma 4 (E2B) | gemma | `models/gemma/gemma-4-e2b` | ✓ |
| Gemma 4 (E4B) | gemma | `models/gemma/gemma-4-e4b` | ✓ |
| cellgemma-e4b | gemma | `models/gemma/cellgemma-e4b` | ✓ |
| medgemma-2-26B-A4B-it | gemma | `models/gemma/medgemma-2-26b-a4b-it` | ✓ |
| medgemma-2-E4B-it | gemma | `models/gemma/medgemma-2-e4b-it` | ✓ |
| GigaChat 4 (708B-A41B) | gigachat | `models/gigachat/gigachat-4-708b-a41b` | ✓ |
| GLM-4-9B | glm | `models/glm/glm-4-9b` | ✓ |
| GLM-4.5 | glm | `models/glm/glm-4-5` | ✓ |
| GLM-4.5-Air | glm | `models/glm/glm-4-5-air` | ✓ |
| GLM-4.6 | glm | `models/glm/glm-4-6` | ✓ |
| GLM-5 (744B) | glm | `models/glm/glm-5-744b` | ✓ |
| GLM-5.1 (744B) | glm | `models/glm/glm-5-1` | ✓ |
| GLM-5.2 (744B) | glm | `models/glm/glm-5-2` | ✓ |
| GLM-5.3-Flash (320B) | glm | `models/glm/glm-5-3-flash` | ✓ |
| GLM-5.4 (744B) | glm | `models/glm/glm-5-4` | — |
| Granite 4.1 (30B) | ibm | `models/ibm/granite-4-1-30b` | ✓ |
| Agent-Venus-125BA6B | inclusionai | `models/inclusionai/agent-venus-125ba6b` | ✓ |
| Agent-Venus-35BA3B | inclusionai | `models/inclusionai/agent-venus-35ba3b` | ✓ |
| InfiX-V1 (209B-A14B) | infix | `models/infix/infix-v1-209b-a14b` | ✓ |
| JetBrains Mellum2 Thinking (12B-A2.5B) | jetbrains | `models/jetbrains/jetbrains-mellum2-thinking-12b-a2-5b` | ✓ |
| Kimi K2-Base | kimi | `models/kimi/kimi-k2-base` | ✓ |
| Kimi K2-Instruct | kimi | `models/kimi/kimi-k2-instruct` | ✓ |
| Kimi K2-Instruct-0905 | kimi | `models/kimi/kimi-k2-instruct-0905` | ✓ |
| Kimi K2-Thinking | kimi | `models/kimi/kimi-k2-thinking` | ✓ |
| Kimi K2.5 (1T) | kimi | `models/kimi/kimi-k2-5` | ✓ |
| Kimi K2.6 (1T) | kimi | `models/kimi/kimi-k2-6` | ✓ |
| Kimi K2.7 Code (1T) | kimi | `models/kimi/kimi-k2-7-code` | ✓ |
| Kimi K3 (2.8T) | kimi | `models/kimi/kimi-k3` | ✓ |
| Kimi K3.1 Pro (2.8T) | kimi | `models/kimi/kimi-k3-1-pro` | ✓ |
| Kimi Linear (48B-A3B) | kimi | `models/kimi/kimi-linear-48b-a3b` | ✓ |
| Moonlight (16B-A3B) | kimi | `models/kimi/moonlight-16b-a3b` | ✓ |
| LFM2.5 (1.2B) | liquid | `models/liquid/lfm2-5-1-2b` | ✓ |
| LFM2.5 (350M) | liquid | `models/liquid/lfm2-5-350m` | ✓ |
| LFM2.5 (8B-A1B) | liquid | `models/liquid/lfm2-5-8b-a1b` | ✓ |
| LFM3 (1.7B) | liquid | `models/liquid/lfm3-1-7b` | ✓ |
| Llama 3.1 405B-Instruct | llama | `models/llama/llama-3.1-405b` | ✓ |
| Llama 3.1 70B-Instruct | llama | `models/llama/llama-3.1-70b` | ✓ |
| Llama 3.1 8B-Instruct | llama | `models/llama/llama-3.1-8b` | ✓ |
| Llama 3.2 1B-Instruct | llama | `models/llama/llama-3.2-1b` | ✓ |
| Llama 3.2 3B-Instruct | llama | `models/llama/llama-3.2-3b` | ✓ |
| Llama 3.3 70B-Instruct | llama | `models/llama/llama-3.3-70b` | ✓ |
| Llama 4 Maverick-17B-128E | llama | `models/llama/llama-4-maverick` | ✓ |
| Llama 4 Scout-17B-16E | llama | `models/llama/llama-4-scout` | ✓ |
| Llama-2 13B | llama | `models/llama/llama-2-13b` | ✓ |
| Llama-2 70B | llama | `models/llama/llama-2-70b` | ✓ |
| Llama-2 7B | llama | `models/llama/llama-2-7b` | ✓ |
| Meta-Llama-3 70B | llama | `models/llama/llama-3-70b` | ✓ |
| Meta-Llama-3 8B | llama | `models/llama/llama-3-8b` | ✓ |
| Marin Mochi (535B-A23B) | marin | `models/marin/marin-mochi-535b-a23b` | ✓ |
| LongCat-2.5 (1.6T-A48B) | meituan | `models/meituan/longcat-2-5-1-6t-a48b` | ✓ |
| LongCat-Flash-Lite (68.5B-A3B) | meituan | `models/meituan/longcat-flash-lite-68-5b-a3b` | ✓ |
| Muse Glimmer (30B) | meta | `models/meta/muse-glimmer-30b` | ✓ |
| Muse Glimmer 1.5 (30B) | meta | `models/meta/muse-glimmer-1-5-30b` | ✓ |
| Muse Spark Open (816B-A42B) | meta | `models/meta/muse-spark-open-816b-a42b` | ✓ |
| MiniCPM-2B-128k (2.4B) | minicpm | `models/minicpm/minicpm-2b-128k` | ✓ |
| MiniCPM-MoE-8x2B (13.9B-A4.3B) | minicpm | `models/minicpm/minicpm-moe-8x2b` | ✓ |
| MiniCPM-S (1B) | minicpm | `models/minicpm/minicpm-s-1b-sft` | ✓ |
| MiniCPM-SALA (8B) | minicpm | `models/minicpm/minicpm-sala` | ✓ |
| MiniCPM3 (4B) | minicpm | `models/minicpm/minicpm3-4b` | ✓ |
| MiniCPM4 (0.5B) | minicpm | `models/minicpm/minicpm4-0-5b` | ✓ |
| MiniCPM4 (8B) | minicpm | `models/minicpm/minicpm4-8b` | ✓ |
| MiniCPM4.1 (8B) | minicpm | `models/minicpm/minicpm4-1-8b` | ✓ |
| MiniCPM5 (15B-A2.5B) | minicpm | `models/minicpm/minicpm5-15b-a2-5b` | ✓ |
| MiniCPM5 (1B) | minicpm | `models/minicpm/minicpm5-1b` | ✓ |
| MiniCPM5 (2B) | minicpm | `models/minicpm/minicpm5-2b` | ✓ |
| MiniMax M2 | minimax | `models/minimax/minimax-m2` | ✓ |
| MiniMax M2.1 | minimax | `models/minimax/minimax-m2-1` | ✓ |
| MiniMax M2.7 (230B) | minimax | `models/minimax/minimax-m2-7-230b` | ✓ |
| MiniMax M3 (428B) | minimax | `models/minimax/minimax-m3-428b` | ✓ |
| MiniMax M3.1-Flash (428B) | minimax | `models/minimax/minimax-m3-1-flash-428b` | ✓ |
| MiniMax M4 (2.74T-A66B) | minimax | `models/minimax/minimax-m4-2-74t-a66b` | — |
| MiniMax-M2.5 (230B) | minimax | `models/minimax/minimax-m2-5-230b` | ✓ |
| MiniMax-Text-01 | minimax | `models/minimax/minimax-text-01` | ✓ |
| Ember-1 (2.8T) | misc | `models/misc/ember-1` | ✓ |
| INTELLECT-4 (284B) | misc | `models/misc/intellect-4` | ✓ |
| Sage-NCP-Preview (9B) | misc | `models/misc/sage-ncp-preview-9b` | — |
| Devstral-Small 2505 | mistral | `models/mistral/devstral-small-2505` | ✓ |
| Ministral-8B-Instruct 2410 | mistral | `models/mistral/ministral-8b-instruct-2410` | ✓ |
| Mistral 5 Flash Preview (422B-A24B) | mistral | `models/mistral/mistral-5-flash-preview-422b-a24b` | ✓ |
| Mistral 5 Nano Preview (95B-A7B) | mistral | `models/mistral/mistral-5-nano-preview-95b-a7b` | ✓ |
| Mistral Large 4 (1T) | mistral | `models/mistral/mistral-large-4` | ✓ |
| Mistral Nemo Base 2407 | mistral | `models/mistral/mistral-nemo-base-2407` | ✓ |
| Mistral Small 3.2 24B | mistral | `models/mistral/mistral-small-3.2-24b` | ✓ |
| Mistral Small 4 (119B) | mistral | `models/mistral/mistral-small-4` | ✓ |
| Mistral-7B v0.1 | mistral | `models/mistral/mistral-7b-v0.1` | ✓ |
| Mistral-7B-Instruct v0.2 | mistral | `models/mistral/mistral-7b-instruct-v0.2` | ✓ |
| Mistral-7B-Instruct v0.3 | mistral | `models/mistral/mistral-7b-instruct-v0.3` | ✓ |
| Mixtral-8x22B v0.1 | mistral | `models/mistral/mixtral-8x22b` | ✓ |
| Mixtral-8x7B v0.1 | mistral | `models/mistral/mixtral-8x7b` | ✓ |
| Mixtral-8x7B-Instruct v0.1 | mistral | `models/mistral/mixtral-8x7b-instruct` | ✓ |
| NemoChonk-Flash-422B-A24B-Preview | mistralai | `models/mistralai/nemochonk-flash-422b-a24b-preview` | — |
| NemoChonk-Nano-95B-A7B-Preview | mistralai | `models/mistralai/nemochonk-nano-95b-a7b-preview` | — |
| Motif 3 Beta (314B) | motif | `models/motif/motif-3-beta` | ✓ |
| Naive-N0.5-Flash (309B) | naiveai | `models/naiveai/naive-n0-5-flash-309b` | ✓ |
| Nanbeige 4.1 (3B) | nanbeige | `models/nanbeige/nanbeige-4-1-3b` | ✓ |
| Nanbeige 4.2 (3B) | nanbeige | `models/nanbeige/nanbeige-4-2-3b` | ✓ |
| Nanbeige 4.3 (33B) | nanbeige | `models/nanbeige/nanbeige-4-3-33b` | ✓ |
| Nous Research Arete (27B) | nous | `models/nous/nous-research-arete-27b` | ✓ |
| Dory1.0 (4B) | nvidia | `models/nvidia/dory1-0-4b` | ✓ |
| Dory2.0 (4B) | nvidia | `models/nvidia/dory-2-0-4b` | — |
| FoundationFlow | nvidia | `models/nvidia/foundationflow` | — |
| Kumo-Labs-Tabular-Language-Predictor | nvidia | `models/nvidia/kumo-labs-tabular-language-predictor` | ✓ |
| Nemotron 3 Nano (4B) | nvidia | `models/nvidia/nemotron-3-nano-4b` | ✓ |
| Nemotron 3 Super (120B-A12B) | nvidia | `models/nvidia/nemotron-3-super-120b-a12b` | ✓ |
| Nemotron 3 Ultra (550B-A55B) | nvidia | `models/nvidia/nemotron-3-ultra-550b-a55b` | ✓ |
| Nemotron 3.5 Bolt (74B-A9B) | nvidia | `models/nvidia/nemotron-3-5-bolt-74b-a9b` | ✓ |
| Nemotron 3.5 Lightning (30B-A3B) | nvidia | `models/nvidia/nemotron-3-5-lightning-30b-a3b` | ✓ |
| Nemotron 3.5 Super VL (120B-A12B) | nvidia | `models/nvidia/nemotron-3-5-super-vl-120b-a12b` | ✓ |
| Nemotron Cascade 3 (30B-A3B) | nvidia | `models/nvidia/nemotron-cascade-3-30b-a3b` | ✓ |
| GPT-OSS 120B | openai | `models/openai/gpt-oss-120b` | ✓ |
| GPT-OSS 20B | openai | `models/openai/gpt-oss-20b` | ✓ |
| OpenEuroLLM Prelude (9B) | openeurollm | `models/openeurollm/openeurollm-prelude-9b` | ✓ |
| Ornith 1.5 (35B-A3B) | ornith | `models/ornith/ornith-1-5-35b-a3b` | ✓ |
| Olala v1.0 Mini (7A1B) | ovhaimlm | `models/ovhaimlm/olala-v1-0-mini-7a1b` | ✓ |
| Laguna S 2.1 (118B) | poolside | `models/poolside/laguna-s-2-1` | ✓ |
| Laguna XS 2.1 (33B) | poolside | `models/poolside/laguna-xs-2-1` | ✓ |
| Laguna XS.2 (33B) | poolside | `models/poolside/laguna-xs-2` | ✓ |
| Qwen3 (0.6B) | qwen | `models/qwen/qwen3-0-6b` | ✓ |
| Qwen3 (1.7B) | qwen | `models/qwen/qwen3-1-7b` | ✓ |
| Qwen3 (14B) | qwen | `models/qwen/qwen3-14b` | ✓ |
| Qwen3 (235B-A22B) | qwen | `models/qwen/qwen3-235b-a22b` | ✓ |
| Qwen3 (30B-A3B) | qwen | `models/qwen/qwen3-30b-a3b` | ✓ |
| Qwen3 (32B) | qwen | `models/qwen/qwen3-32b` | ✓ |
| Qwen3 (4B) | qwen | `models/qwen/qwen3-4b` | ✓ |
| Qwen3 (8B) | qwen | `models/qwen/qwen3-8b` | ✓ |
| Qwen3-Next (80B-A3B) | qwen | `models/qwen/qwen3-next-80b-a3b` | ✓ |
| Qwen3.5 (0.8B) | qwen | `models/qwen/qwen3-5-0-8b` | ✓ |
| Qwen3.5 (122B-A10B) | qwen | `models/qwen/qwen3-5-122b` | ✓ |
| Qwen3.5 (27B) | qwen | `models/qwen/qwen3-5-27b` | ✓ |
| Qwen3.5 (2B) | qwen | `models/qwen/qwen3-5-2b` | ✓ |
| Qwen3.5 (35B-A3B) | qwen | `models/qwen/qwen3-5-35b-a3b` | ✓ |
| Qwen3.5 (397B) | qwen | `models/qwen/qwen3-5-397b` | ✓ |
| Qwen3.5 (4B) | qwen | `models/qwen/qwen3-5-4b` | ✓ |
| Qwen3.5 (9B) | qwen | `models/qwen/qwen3-5-9b` | ✓ |
| Qwen3.6 (27B) | qwen | `models/qwen/qwen3-6-27b` | ✓ |
| Qwen3.6 (35B-A3B) | qwen | `models/qwen/qwen3-6-35b-a3b` | ✓ |
| Qwen3.8 (27B) | qwen | `models/qwen/qwen3-8-27b` | ✓ |
| Qwen3.8-Flash-Next (125B-A6B) | qwen | `models/qwen/qwen3-8-flash-next-125b-a6b` | ✓ |
| Qwen4 (35B-A3B) | qwen | `models/qwen/qwen4-35b-a3b` | ✓ |
| Recursive Flint (40B-A2.5B) | recursive | `models/recursive/recursive-flint-40b-a2-5b` | ✓ |
| Recursive Flint v1.1 (40B-A2.5B) | recursive | `models/recursive/flint-v1-1` | ✓ |
| Reflection Beam (501B) | reflection | `models/reflection/reflection-beam-501b` | ✓ |
| Sarvam (105B) | sarvam | `models/sarvam/sarvam-105b` | ✓ |
| Sarvam (30B) | sarvam | `models/sarvam/sarvam-30b` | ✓ |
| Soofi S (30B-A3B) | soofi | `models/soofi/soofi-s-30b-a3b` | — |
| Step 3.5 Flash (196B) | stepfun | `models/stepfun/step-3-5-flash-196b` | ✓ |
| Step-5 Preview (600B) | stepfun | `models/stepfun/step-5-preview-600b` | ✓ |
| Hunyuan 0.5B-Instruct | tencent | `models/tencent/hunyuan-0-5b` | ✓ |
| Hunyuan 1.8B-Instruct | tencent | `models/tencent/hunyuan-1-8b` | ✓ |
| Hunyuan 4B-Instruct | tencent | `models/tencent/hunyuan-4b` | ✓ |
| Hunyuan 7B-Instruct | tencent | `models/tencent/hunyuan-7b` | ✓ |
| Hy-MT3-1.8B | tencent | `models/tencent/hy-mt3-1-8b` | ✓ |
| Hy-MT3-30B-A3B | tencent | `models/tencent/hy-mt3-30b-a3b` | ✓ |
| Hy-MT3-7B | tencent | `models/tencent/hy-mt3-7b` | ✓ |
| Hy-Memory-30B-A3B | tencent | `models/tencent/hy-memory-30b-a3b` | ✓ |
| Hy4 | tencent | `models/tencent/hy4` | ✓ |
| Hy4-base | tencent | `models/tencent/hy4-base` | ✓ |
| Hy4.1-flash | tencent | `models/tencent/hy4-1-flash` | ✓ |
| Tencent Hy3-preview (295B-A21B) | tencent | `models/tencent/tencent-hy3-preview-295b-a21b` | ✓ |
| Tencent Hy4 (770B-A49B) | tencent | `models/tencent/tencent-hy4-770b-a49b` | ✓ |
| Tencent Hy4-flash (220B-A12B) | tencent | `models/tencent/tencent-hy4-flash-220b-a12b` | ✓ |
| Tencent Hy4-preview (770B-A49B) | tencent | `models/tencent/tencent-hy4-preview-770b-a49b` | ✓ |
| Inkling (975B) | thinkingmachines | `models/thinkingmachines/inkling` | ✓ |
| Inkling 2 Mini (26.4B) | thinkingmachines | `models/thinkingmachines/inkling-2-mini` | ✓ |
| Inkling 2 Small (594B) | thinkingmachines | `models/thinkingmachines/inkling-2-small` | ✓ |
| Solar Open 2 (250B) | upstage | `models/upstage/solar-open-2` | ✓ |
| VibeThinker-3B (3B) | weibo | `models/weibo/vibethinker-3b` | ✓ |
| MiMo-7B-RL | xiaomi | `models/xiaomi/mimo-7b-rl` | ✓ |
| Xiaomi MiMo-V2.5 (310B) | xiaomi | `models/xiaomi/xiaomi-mimo-v2-5-310b` | ✓ |
| Xiaomi MiMo-V2.5-Pro (1.02T) | xiaomi | `models/xiaomi/xiaomi-mimo-v2-5-pro-1-02t` | ✓ |
| Xiaomi MiMo-V2.6-Flash-RL (309B) | xiaomi | `models/xiaomi/xiaomi-mimo-v2-6-flash-rl-309b` | ✓ |
| Xiaomi MiMo-V2.6-Pro-RL (1.02T) | xiaomi | `models/xiaomi/xiaomi-mimo-v2-6-pro-rl-1-02t` | ✓ |
| AliceAI-Foundation (80B-A3B-Base) | yandex | `models/yandex/aliceai-foundation-80b-a3b-base` | ✓ |

家族数量：qwen×22, tencent×15, mistral×14, llama×13, ant×11, deepseek×11, kimi×11, minicpm×11, nvidia×11, gemma×9, glm×9, minimax×8, ai2×5, xiaomi×5, cohere×4, liquid×4, meta×3, misc×3, nanbeige×3, poolside×3, thinkingmachines×3, baidu×2, inclusionai×2, meituan×2, mistralai×2, openai×2, recursive×2, sarvam×2, stepfun×2, alephalpha×1, amazon×1, amd×1, arcee×1, badtheorylabs×1, blackforest×1, caveman×1, datologyai×1, domyn×1, fdtn×1, gigachat×1, ibm×1, infix×1, jetbrains×1, marin×1, motif×1, naiveai×1, nous×1, openeurollm×1, ornith×1, ovhaimlm×1, reflection×1, soofi×1, upstage×1, weibo×1, yandex×1

## category: tts（23）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| Higgs-TTS-3-4B (4.65B) | bosonai | `models/bosonai/higgs-tts-3-4b` | ✓ |
| Chatterbox (0.53B) | chatterbox | `models/chatterbox/chatterbox` | — |
| F5-TTS (0.34B) | f5-tts | `models/f5-tts/f5-tts-v1` | — |
| Fish Speech Drama-3 (35.9B-A3B) | fishaudio | `models/fishaudio/fish-drama-3` | ✓ |
| Fish Speech S2-Pro (4.56B) | fishaudio | `models/fishaudio/fish-s2-pro` | ✓ |
| CosyVoice2-0.5B (0.5B) | funaudio | `models/funaudio/cosyvoice2-0.5b` | — |
| Fun-CosyVoice3-0.5B (0.5B) | funaudio | `models/funaudio/fun-cosyvoice3-0.5b` | ✓ |
| Phonon (0.04B) | gradium | `models/gradium/phonon-31m-en` | ✓ |
| OmniVoice (0.61B) | k2fsa | `models/k2fsa/omnivoice` | ✓ |
| Kokoro-82M (0.08B) | kokoro | `models/kokoro/kokoro-82m` | ✓ |
| LongCat-AudioDiT2 AR (2.5B) | meituan | `models/meituan/longcat-audiodit2-ar` | ✓ |
| LongCat-AudioDiT2 NAR (3.5B) | meituan | `models/meituan/longcat-audiodit2-nar` | ✓ |
| VibeVoice (2.7B) | microsoft | `models/microsoft/vibevoice-1.5b` | ✓ |
| VibeVoice-Realtime (1.02B) | microsoft | `models/microsoft/vibevoice-realtime-0.5b` | ✓ |
| MOSS-TTS (8.49B) | moss | `models/moss/moss-tts-v1.5` | ✓ |
| Dia-1.6b (1.61B) | narilabs | `models/narilabs/dia-1.6b` | ✓ |
| VoxCPM (0.5B) | openbmb | `models/openbmb/voxcpm-0.5b` | ✓ |
| VoxCPM2 (2.29B) | openbmb | `models/openbmb/voxcpm2` | ✓ |
| Qwen3-TTS-0.6B-Base (0.91B) | qwen | `models/qwen/qwen3-tts-0.6b-base` | ✓ |
| Qwen3-TTS-1.7B-CustomVoice (1.92B) | qwen | `models/qwen/qwen3-tts-1.7b-customvoice` | ✓ |
| Replica-Harf (0.6B) | tokenaii | `models/tokenaii/replica-harf-eg` | ✓ |
| Zonos-v0.1 (1.62B) | zyphra | `models/zyphra/zonos-v0.1` | ✓ |
| Zonos3 Mini (0.9B) | zyphra | `models/zyphra/zonos3-mini` | ✓ |

家族数量：fishaudio×2, funaudio×2, meituan×2, microsoft×2, openbmb×2, qwen×2, zyphra×2, bosonai×1, chatterbox×1, f5-tts×1, gradium×1, k2fsa×1, kokoro×1, moss×1, narilabs×1, tokenaii×1

## category: video-gen（32）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| CogVideoX-2B (2B) | cog | `models/cog/cogvideox-2b` | ✓ |
| CogVideoX-5B (5B) | cog | `models/cog/cogvideox-5b` | ✓ |
| CogVideoX1.5-5B (5B) | cog | `models/cog/cogvideox1-5-5b` | ✓ |
| AnimateDiff v1.5 (0.45B) | guoyww | `models/guoyww/animatediff-v1-5` | ✓ |
| Open-Sora-v2 (11B) | hpcai | `models/hpcai/open-sora-v2` | — |
| PAN 2 (29B) | ifm | `models/ifm/pan2` | ✓ |
| LTX-2 (19B) | lightricks | `models/lightricks/ltx-2` | ✓ |
| LTX-2.3 (21B) | lightricks | `models/lightricks/ltx-2-3` | — |
| LTX-2.5 (19B) | lightricks | `models/lightricks/ltx-2-5` | — |
| LTX-Video (2B) | lightricks | `models/lightricks/ltx-video` | ✓ |
| FramePack I2V-HY (12.9B) | lllyasviel | `models/lllyasviel/framepack-i2v-hy` | ✓ |
| LongCat-Video (13.6B) | meituan | `models/meituan/longcat-video` | ✓ |
| MiniMax-H3 (33B) | minimax | `models/minimax/minimax-h3` | ✓ |
| Cosmos-Predict2-14B (14B) | nvidia | `models/nvidia/cosmos-predict2-14b-v2w` | — |
| Cosmos-Predict2-2B (2B) | nvidia | `models/nvidia/cosmos-predict2-2b-v2w` | — |
| Cosmos-Predict2.5-14B (14B) | nvidia | `models/nvidia/cosmos-predict2-5-14b` | — |
| Cosmos-Predict2.5-2B (2B) | nvidia | `models/nvidia/cosmos-predict2-5-2b` | — |
| Allegro (2.8B) | rhymes | `models/rhymes/allegro` | ✓ |
| SVD-XT (1.5B) | stability | `models/stability/svd-img2vid-xt` | ✓ |
| Step-Video-T2V (30B) | stepfun | `models/stepfun/stepvideo-t2v` | ✓ |
| HunyuanVideo (13B) | tencent | `models/tencent/hunyuanvideo` | — |
| HunyuanVideo-1.5 (8.3B) | tencent | `models/tencent/hunyuanvideo-1-5` | ✓ |
| Wan2.1-I2V-14B-720P (14B) | wan | `models/wan/wan2-1-i2v-14b-720p` | ✓ |
| Wan2.1-T2V-1.3B (1.3B) | wan | `models/wan/wan2-1-t2v-1-3b` | ✓ |
| Wan2.1-T2V-14B (14B) | wan | `models/wan/wan2-1-t2v-14b` | ✓ |
| Wan2.1-VACE-1.3B (1.3B) | wan | `models/wan/wan2-1-vace-1-3b` | ✓ |
| Wan2.1-VACE-14B (14B) | wan | `models/wan/wan2-1-vace-14b` | ✓ |
| Wan2.2-Animate-14B (14B) | wan | `models/wan/wan2-2-animate-14b` | ✓ |
| Wan2.2-I2V (28.6B-A14B) | wan | `models/wan/wan2-2-i2v-a14b` | ✓ |
| Wan2.2-S2V-14B (14B) | wan | `models/wan/wan2-2-s2v-14b` | ✓ |
| Wan2.2-T2V (28.6B-A14B) | wan | `models/wan/wan2-2-t2v-a14b` | ✓ |
| Wan2.2-TI2V-5B (5B) | wan | `models/wan/wan2-2-ti2v-5b` | ✓ |

家族数量：wan×10, lightricks×4, nvidia×4, cog×3, tencent×2, guoyww×1, hpcai×1, ifm×1, lllyasviel×1, meituan×1, minimax×1, rhymes×1, stability×1, stepfun×1

## category: video-upscale（3）

| 模型 | 家族 | 文件夹 | config |
|---|---|---|---|
| SeedVR (7B) | bytedance | `models/bytedance/seedvr-7b` | — |
| SeedVR2 (3B) | bytedance | `models/bytedance/seedvr2-3b` | — |
| SeedVR2 (7B) | bytedance | `models/bytedance/seedvr2-7b` | — |

家族数量：bytedance×3
