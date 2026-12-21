#!/usr/bin/env python3
"""Wave 7: image-gen/video-gen/image-edit refresh (18 repos), 2026-12-16.
Sizes: HF API safetensors.parameters whole-repo sums (documented in source.md),
or official model-card nominal for wan family (matches existing wan rows)."""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))

# (cat, key, label, family, repo, cfg_candidates, date, dl, likes, note)
ROWS = [
 ('image-gen','qwen-image-2-1','Qwen-Image-2.1 (7.1B)','qwen','Qwen/Qwen-Image-2.1',
  ['transformer/config.json','config.json'],'2026-09-14',325127,3808,
  '尺寸 = HF API safetensors.parameters 整仓求和 7,115,124,736（BF16 7.12B）。官方 Qwen org 仓。'),
 ('image-gen','z-image-turbo','Z-Image-Turbo (6.15B)','tongyi','Tongyi-MAI/Z-Image-Turbo',
  ['transformer/config.json','config.json'],'2025-11-25',849041,5416,
  '尺寸 = 整仓求和 6,154,908,736（F32 6.15B）。官方 org Tongyi-MAI（阿里）。基座仓 Tongyi-MAI/Z-Image（BF16 6.15B，2026-01-23 放权重）同尺寸，不重复入。'),
 ('image-gen','hunyuan-dit-v1-2','HunyuanDiT v1.2 (1.5B)','tencent','Tencent-Hunyuan/HunyuanDiT-v1.2-Diffusers',
  ['transformer/config.json','config.json'],'2024-07-01',403,31,
  '尺寸 = 整仓求和 1,499,952,032（F32 1.5B）。官方 org Tencent-Hunyuan；v1.1-Distilled（1.52B，dl 23.8万）为蒸馏版不重复入。'),
 ('image-gen','chroma1-hd','Chroma1-HD (8.9B)','lodestones','lodestones/Chroma1-HD',
  ['transformer/config.json','unet/config.json','config.json'],'2025-08-08',124022,488,
  '尺寸 = 整仓求和 8,899,983,424（BF16 8.9B）。官方 org lodestones（Chroma 项目本身）。'),
 ('image-gen','ernie-image','ERNIE-Image (8.0B)','baidu','baidu/ERNIE-Image',
  ['transformer/config.json','config.json'],'2026-04-07',2356,619,
  '尺寸 = 整仓求和 8,033,490,048（BF16 8.03B）。官方 org baidu。'),
 ('image-gen','lumina-image-2-0','Lumina-Image-2.0 (2.6B)','alpha-vllm','Alpha-VLLM/Lumina-Image-2.0',
  ['config.json'],'2025-01-22',2333,377,
  '尺寸 = 整仓求和 2,609,769,152（F32 2.61B）。官方 org 是 Alpha-VLLM（榜单上 dl 10 万的是 unsloth 转仓，不收）。'),
 ('image-gen','flux-3-image-klein','FLUX.3-image-klein (5.5B)','blackforest','black-forest-labs/flux-3-image-klein',
  ['transformer/config.json','config.json'],'2026-10-13',127321,1332,
  '尺寸 = 整仓求和 5,548,681,984（BF16 5.55B，gated 仓 metadata 公开）。官方 org black-forest-labs；-base（5.54B）同代不重复入。'),

 ('video-gen','wan2-1-i2v-14b-720p','Wan2.1-I2V-14B-720P (14B)','wan','Wan-AI/Wan2.1-I2V-14B-720P',
  ['config.json'],'2025-03-01',127380,64,
  '14B = 官方标称 DiT（与既有 Wan2.1-T2V-14B 行同口径）；整仓求和 16,395,083,584（含 T5，-Diffusers 仓）。日期/热度取 -Diffusers 仓（created 2025-03-01）。'),
 ('video-gen','wan2-2-i2v-a14b','Wan2.2-I2V (28.6B-A14B)','wan','Wan-AI/Wan2.2-I2V-A14B-Diffusers',
  ['transformer/config.json','config.json'],'2025-07-28',182640,329,
  'MoE 双专家：tree 实测 transformer/ 与 transformer_2/ 各 57.16GB fp32 = 14.29B×2（HF API parameters 只报一组，求和低估）；与 Wan2.2-T2V 行同口径 28.6B-A14B（不含 T5/VAE）。'),
 ('video-gen','wan2-1-vace-14b','Wan2.1-VACE-14B (14B)','wan','Wan-AI/Wan2.1-VACE-14B',
  ['config.json'],'2025-05-13',137566,525,
  '14B = 官方标称 DiT（同 wan 家族口径）；整仓求和 F32 14.29B + BF16 3.05B = 17.34B（含 T5）。VACE = 可控生成（可编辑/延长/参考），仍出视频 → video-gen。'),
 ('video-gen','wan2-1-vace-1-3b','Wan2.1-VACE-1.3B (1.3B)','wan','Wan-AI/Wan2.1-VACE-1.3B',
  ['config.json'],'2025-05-13',54872,165,
  '1.3B = 官方标称 DiT；整仓求和 F32 1.42B + BF16 0.73B = 2.15B（含 T5）。'),
 ('video-gen','wan2-2-s2v-14b','Wan2.2-S2V-14B (14B)','wan','Wan-AI/Wan2.2-S2V-14B',
  ['config.json'],'2025-08-25',60912,516,
  '14B = 官方标称；整仓求和 16,295,755,609（BF16 16.3B）。S2V = 语音驱动视频（数字人），产出是视频 → video-gen。'),
 ('video-gen','wan2-2-animate-14b','Wan2.2-Animate-14B (14B)','wan','Wan-AI/Wan2.2-Animate-14B',
  ['config.json'],'2025-09-11',156964,1333,
  '14B = 官方标称；整仓求和 17,274,817,108（BF16 17.27B）。Animate = 角色动画迁移/替换，产出是视频 → video-gen（glorysdj 2026-12-16："animate模型是不是也要算是视频生成的"→ 是）。'),
 ('video-gen','animatediff-v1-5','AnimateDiff v1.5 (0.45B)','guoyww','guoyww/animatediff-motion-adapter-v1-5-2',
  ['unet/config.json','config.json'],'2023-11-01',33831,31,
  '尺寸 = 仓内 motion module 求和 453,813,440（0.45B）；SD1.5 主干（0.86B）不在仓内、不在本行口径（同 Chatterbox 主干口径先例，注明）。官方作者仓 guoyww。'),
 ('video-gen','ltx-2-5','LTX-2.5 (19B)','lightricks','Lightricks/LTX-2.5',
  ['transformer/config.json','config.json'],'2026-07-23',3297334,15835,
  '尺寸 = -Diffusers 仓整仓求和 18,987,859,200（BF16 18.99B；主仓 gated=auto 不可见分片）。日期/热度取主仓（created 2026-07-23，dl 330万）。官方 org Lightricks；LTX-2.3 无 safetensors 参数证据不入。'),
 ('video-gen','framepack-i2v-hy','FramePack I2V-HY (12.9B)','lllyasviel','lllyasviel/FramePackI2V_HY',
  ['config.json'],'2025-03-29',336845,135,
  '尺寸 = 整仓求和 12,874,314,816（BF16 12.87B，HunyuanVideo 主干权重）。FramePack 官方权重仓（lllyasviel）。'),

 ('image-edit','joyai-image-edit','JoyAI-Image-Edit (16.3B)','jd','jdopensource/JoyAI-Image-Edit-Diffusers',
  ['transformer/config.json','config.json'],'2026-04-10',109339,23,
  '尺寸 = 整仓求和 16,263,675,968（BF16 16.26B）。官方 org jdopensource（京东）。'),
 ('image-edit','firered-image-edit-1-0','FireRed-Image-Edit-1.0 (20.4B)','fireredteam','FireRedTeam/FireRed-Image-Edit-1.0',
  ['transformer/config.json','config.json'],'2026-02-12',43281,358,
  '尺寸 = 整仓求和 20,430,401,088（BF16 20.43B）。官方 org FireRedTeam（小红书）。'),
]

def fetch_cfg(repo, cands):
    for c in cands:
        url = f"https://hf-mirror.com/{repo}/resolve/main/{c}"
        r = subprocess.run(['curl','-sfL','--max-time','30',url], capture_output=True)
        if r.returncode == 0 and r.stdout[:1] == b'{':
            json.loads(r.stdout)  # validate JSON
            return url, r.stdout
    return None, None

for cat, key, label, fam, repo, cands, date, dl, likes, note in ROWS:
    d = f"{ROOT}/categories/{cat}/models/{fam}/{key}"
    os.makedirs(d, exist_ok=True)
    url, body = fetch_cfg(repo, cands)
    if body:
        open(f"{d}/config.json", 'wb').write(body)
    src = f"""# {label}

- 官方仓：https://huggingface.co/{repo} （created {date}，dl {dl}，likes {likes}，probe 2026-12-16）
- {note}
- config.json：{'取自 ' + url if url else '该仓无公开可取的 config.json（gated 或非 diffusers 布局）'}
"""
    open(f"{d}/source.md", 'w').write(src)
    mf_path = f"{ROOT}/categories/{cat}/data/manifest.json"
    mf = json.loads(open(mf_path).read())
    assert not any(e['key'] == key for e in mf), f"dup {key}"
    mf.append({'key': key, 'label': label, 'family': fam,
               'path': f"models/{fam}/{key}", 'figure': None, 'config': url,
               'date': date, 'dateSource': 'hf',
               'stats': {'downloads30d': dl, 'likes': likes, 'src': 'hf'}})
    open(mf_path, 'w').write(json.dumps(mf, ensure_ascii=False, indent=1) + "\n")
    print(f"OK {cat:10s} {key:22s} cfg={'Y' if url else '-'}")
print("done", len(ROWS))
