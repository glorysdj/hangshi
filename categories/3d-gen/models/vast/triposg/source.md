# TripoSG (1.4B)

repo: https://huggingface.co/VAST-AI/TripoSG
config: 根目录无 config.json（权重在子目录、config 随 ckpt）→ null 虚线

尺寸 = HF API safetensors.parameters F32 求和 1.44B → 1.4B。官方 org VAST-AI（Tripo 系），image-to-3D 生成骨干 ShapeVAE+SparseTriPlane? 架构见官方 README。上一波 TripoSR 因 .pt-only 无明文 DROP；TripoSG 有 safetensors API 实据故收。
