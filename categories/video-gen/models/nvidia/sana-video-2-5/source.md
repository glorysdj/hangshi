# SANA-Video 2.5

- 来源：HF `Efficient-Large-Model/SANA-Video_2.5`（NVIDIA Sana 官方 org，createdAt 2026-11-30，dl 153k / likes 66，
  混合线性注意力音视频生成，768p few-step）
- 入库日期：2026-12-28（omni 九榜扫描波）
- 尺寸口径：safetensors header 法实测骨干 `checkpoints/SANA_Video_2.5.safetensors` = 16.917B BF16；
  根 config.json 明文 `"parameters": 16917427648` 完全吻合（双证）。
  `_fewstep` 为同骨干 few-step 导出不累加；text_encoder(Qwen3-VL-4B)/LTX VAE/H3 audio_vae 按剔除先例不计
- config：根 config.json 200（architecture: SanaVideo25，含参数量明文）
