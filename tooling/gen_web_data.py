#!/usr/bin/env python3
"""Build web/data/models.json from category manifests (size parsed, flags set)."""
import json
import os
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "data"

FAM_NAME = {
 'qwen':'Qwen','ant':'Ant (Ling)','kimi':'Kimi/Moonshot','deepseek':'DeepSeek',
 'glm':'GLM (Zhipu)','minimax':'MiniMax','tencent':'Tencent (Hy/Hunyuan)','llama':'Llama',
 # Inkling moved out of ant into thinkingmachines (HF org: thinkingmachines)
 'openai':'OpenAI (GPT-OSS)','mistral':'Mistral','gemma':'Gemma','nvidia':'NVIDIA',
 'xiaomi':'Xiaomi MiMo','liquid':'Liquid AI','cohere':'Cohere','nanbeige':'Nanbeige',
 'ai2':'AI2','meituan':'Meituan LongCat','meta':'Meta','stepfun':'StepFun',
 'sarvam':'Sarvam','amazon':'Amazon','arcee':'Arcee','baidu':'Baidu','community':'Community',
 'thinkingmachines':'Thinking Machines','minicpm':'MiniCPM','poolside':'Poolside',
 'marin':'Marin',
 'fdtn':'FDTN','gigachat':'GigaChat','ibm':'IBM','jetbrains':'JetBrains',
 'reflection':'Reflection','upstage':'Upstage','weibo':'Weibo','misc':'Misc',
 # one-off vendors pulled out of 'misc' (family = their HF org)
 'openeurollm':'OpenEuroLLM','ovhaimlm':'OVHaiLLM','datologyai':'DatologyAI',
 'nous':'Nous Research','domyn':'Domyn','recursive':'Recursive',
 'alephalpha':'Aleph Alpha','naiveai':'NaiveAI','yandex':'Yandex','ornith':'Ornith AI',
 'amd':'AMD','motif':'Motif Technologies','badtheorylabs':'Bad Theory Labs',
 'soofi':'Soofi Project','infix':'InfiX','blackforest':'Black Forest Labs',
 'caveman':'Caveman',
 # image/video-gen 类别的家族（2026-12-16 新增）
 'stability':'Stability AI','cog':'Z.ai (Cog)','pixart':'PixArt (Alpha/Sigma)',
 'baai':'BAAI (Emu)','hidream':'HiDream','wan':'Alibaba (Wan)',
 'lightricks':'Lightricks','rhymes':'Rhymes AI','hpcai':'HKU (Open-Sora)',
 # 3d-gen / image-edit 类别的家族（2026-12-16 新增）
 'microsoft':'Microsoft','bytedance':'ByteDance (Seed)','omnigen':'OmniGen',
 'pix2pix':'pix2pix (Instruct)',
 # stt / tts 类别的家族（2026-12-16 HF 全量扫描波新增）
 'whisper':'Whisper','crisper':'Crisper','funaudio':'FunAudioLLM','kokoro':'Kokoro',
 'chatterbox':'Chatterbox','f5-tts':'F5-TTS','openbmb':'OpenBMB','fishaudio':'Fish Audio',
 'bosonai':'Boson AI','zyphra':'Zyphra','k2fsa':'k2-fsa','narilabs':'Nari Labs',
 'moss':'OpenMOSS',
 # 2026-12-28 omni 九榜扫描波新家族
 'krea':'Krea','kittenml':'KittenML','vieneu':'VieNeu','supertone':'Supertone',
 'direct3d':'Direct3D',
 # omni（全模态）类别的家族（2026-12-16 新增；qwen/minicpm/kimi/glm 复用已有）
 'kyutai':'Kyutai','baichuan':'Baichuan',
 # 图像/视频/编辑刷新波新增家族（2026-12-16；tencent/blackforest/baidu/wan/lightricks/qwen 复用已有）
 'tongyi':'Alibaba (Tongyi)','lodestones':'Chroma (Lodestones)','alpha-vllm':'Alpha-VLLM',
 'jd':'JD (JoyAI)','fireredteam':'FireRed (XHS)','guoyww':'AnimateDiff (guoyww)',
 'lllyasviel':'FramePack (lllyasviel)',
 # 2026-12-22 入库波新家族（liquid/meituan/lightricks/zyphra 复用已有）
 'ideogram':'Ideogram','sensenova':'SenseNova (SenseTime)','ifm':'IFM (MBZUAI)',
 'vast':'VAST-AI','tokenaii':'TokenAI','gradium':'Gradium',
}
# Official marketed sizes for models whose gallery/manifest label omits them (B units).
KNOWN_SIZE_B = {
 'lfm2-5-350m': (0.35, None),
 'glm-4-6': (355.0, 32.0), 'glm-4-5': (355.0, 32.0), 'glm-4-5-air': (106.0, 12.0),
 'kimi-k2-instruct': (1000.0, 32.0), 'kimi-k2-base': (1000.0, 32.0),
 'kimi-k2-thinking': (1000.0, 32.0), 'kimi-k2-instruct-0905': (1000.0, 32.0),
 'minimax-text-01': (456.0, 45.9), 'minimax-m2': (230.0, 10.0), 'minimax-m2-1': (230.0, 10.0),
 'deepseek-v3': (671.0, 37.0), 'deepseek-v3-base': (671.0, 37.0), 'deepseek-r1': (671.0, 37.0),
 'deepseek-v2': (236.0, 21.0), 'deepseek-v2-5': (236.0, 21.0),
 'deepseek-v3-1': (671.0, 37.0), 'deepseek-v3-2-exp': (671.0, 37.0),
 'mistral-nemo-base-2407': (12.2, None), 'devstral-small-2505': (24.0, None),
}
# authoritative (total, active) overriding any label-parsed size
OVERRIDE_SIZE_B = {
 'llama-4-scout': (109.0, 17.0), 'llama-4-maverick': (400.0, 17.0),
 'gpt-oss-20b': (20.0, 3.6), 'gpt-oss-120b': (117.0, 5.1),
 'mixtral-8x7b': (47.0, 13.0), 'mixtral-8x7b-instruct': (47.0, 13.0),
 'mixtral-8x22b': (141.0, 39.0),
 # README labels 'MiniCPM-2B' parses to 2.0; official figure is 2.4B
 'minicpm-2b-128k': (2.4, None),
 # label '8x2B' misparses; total/active from config structure (27.7GB bf16 repo)
 'minicpm-moe-8x2b': (13.9, 4.3),
 # 官方模型卡 Parameter Scale 表（config 结构估算会低估激活：512 专家选 8 + 前 4 层 dense）
 'ling-3-1-flash': (560.0, 25.0), 'ling-3-0-flash': (124.0, 5.1),
 # 仓名里的标称尺寸 ≠ HF API safetensors.parameters 整仓求和（label 最左数字会误取标称值）
 'voxtral-mini-4b-realtime': (4.43, None),
 'qwen3-tts-1.7b-customvoice': (1.92, None), 'qwen3-tts-0.6b-base': (0.91, None),
 'higgs-tts-3-4b': (4.65, None),
 # omni：仓名标称 ≠ 整仓求和（label 最左数字误取标称：30B/7B/3B/7B）
 'qwen3-omni-30b-a3b': (35.26, 3.0), 'qwen2.5-omni-7b': (10.73, None),
 'qwen2.5-omni-3b': (5.54, None), 'kimi-audio-7b-instruct': (9.77, None),
}
# size must be a standalone token like "12B" / "1.6T": the trailing \b stops
# the "2 T" in "Mellum2 Thinking" from parsing (T glued into "Thinking")
TOTAL = re.compile(r'(\d+(?:\.\d+)?)\s*([BT])\b')
ACTIVE = re.compile(r'A\s*(\d+(?:\.\d+)?)\s*([BT])\b')
KEY_SIZE = re.compile(r'(\d+(?:\.\d+)?)b\b')
# "7A1B"-style compact labels: total glued to A-active. A plain TOTAL scan
# would read the active token as the total (Olala v1.0 Mini 7A1B -> 1B bug)
COMPACT = re.compile(r'(?<![\w.])(\d+(?:\.\d+)?)A(\d+(?:\.\d+)?)([BT])\b')


def to_b(num, unit):
    return float(num) * (1000 if unit == 'T' else 1)


EXPERT_KEYS = ('num_routed_experts', 'num_experts', 'n_routed_experts',
               'num_local_experts', 'moe_num_experts')


def _flat(c):
    # VL configs often nest the LLM under text_config
    if not any(k in c for k in EXPERT_KEYS + ('hidden_size', 'num_hidden_layers')):
        return c.get('text_config') or c
    return c


def cfg_moe(path):
    try:
        c = _flat(json.loads(path.read_text()))
    except Exception:
        return False
    return any(isinstance(c.get(k), int) and c[k] > 1 for k in EXPERT_KEYS)


def cfg_sizes(path):
    """Estimate (totalB, activeB) from config structure; active counts only
    num_experts_per_tok routed experts. Rough for MLA/hybrid but indicative."""
    try:
        c = _flat(json.loads(path.read_text()))
    except Exception:
        return None, None

    def g(*keys, default=None):
        for k in keys:
            if isinstance(c.get(k), (int, float)):
                return c[k]
        return default

    h = g('hidden_size', 'd_model', 'width', 'hidden_width')
    L = g('num_hidden_layers', 'num_layers', 'n_layer')
    V = g('vocab_size')
    if not (h and L and V):
        return None, None
    heads = g('num_attention_heads', 'n_head', default=32)
    hd = g('head_dim', default=h // heads)
    kvh = g('num_key_value_heads', default=heads)
    if 'num_key_value_groups' in c and 'num_key_value_heads' not in c:
        kvh = max(1, heads // c['num_key_value_groups'])
    attn = h * (heads * hd + 2 * kvh * hd + h)
    ei = g('moe_intermediate_size', 'intermediate_size', 'ffn_dim', 'd_ff')
    n_exp = max([c[k] for k in EXPERT_KEYS
                 if isinstance(c.get(k), int)] or [0])
    topk = g('num_experts_per_tok', 'n_active_experts', 'moe_top_k', default=0)
    shared = g('shared_expert_intermediate_size', 'share_expert_dim')
    n_shared = g('num_shared_experts', default=1 if shared else 0)
    emb = V * h * (2 if c.get('tie_word_embeddings') is False else 1)
    if n_exp > 1 and ei and topk:
        ffn_t = n_exp * 3 * h * ei + n_shared * 3 * h * (shared or ei) + h * n_exp
        ffn_a = topk * 3 * h * ei + n_shared * 3 * h * (shared or ei)
        tot = (emb + L * (attn + ffn_t)) / 1e9
        act = (emb + L * (attn + ffn_a)) / 1e9
        return round(tot, 1), round(act, 1)
    if ei:
        return round((emb + L * (attn + 3 * h * ei)) / 1e9, 1), None
    return None, None


def main():
    rows = []
    for cat_dir in sorted((ROOT / 'categories').iterdir()):
        mf = cat_dir / 'data' / 'manifest.json'
        if not mf.exists():
            continue
        for e in json.loads(mf.read_text()):
            label = e['label']
            t = TOTAL.search(label)
            total = to_b(*t.groups()) if t else None
            if total is None:
                k = KEY_SIZE.search(e['key'])
                total = float(k.group(1)) if k else None
            a = ACTIVE.search(label)
            active = to_b(*a.groups()) if a else None
            if active is None:
                k = re.search(r'-a(\d+(?:\.\d+)?)b\b', e['key'])
                active = float(k.group(1)) if k else None
            cm = COMPACT.search(label)
            if cm and (total is None or (active is not None and total <= active)):
                total = to_b(cm.group(1), cm.group(3))
                if active is None:
                    active = to_b(cm.group(2), cm.group(3))
            if total is None and e['key'] in KNOWN_SIZE_B:
                total, known_a = KNOWN_SIZE_B[e['key']]
                if active is None:
                    active = known_a
            if e['key'] in OVERRIDE_SIZE_B:
                total, act2 = OVERRIDE_SIZE_B[e['key']]
                if active is None:
                    active = act2
            d = cat_dir / e['path']
            moe = active is not None and (label.count('A') >= 1 and re.search(r'A\s*\d', label) or '-a' in e['key']
                     or e['key'] in KNOWN_SIZE_B or e['key'] in OVERRIDE_SIZE_B)
            if not moe and cfg_moe(d / 'config.json'):
                moe = True  # config declares experts even if the label omits -A
            actApprox = False
            if total is None:
                # label/known 都没有总量：config 结构估算顶上（glorysdj 2026-12-27：Hy4.1-flash 类无参数）
                est_t, _ = cfg_sizes(d / 'config.json')
                if est_t:
                    total, actApprox = est_t, True
            if moe and active is None and total is not None:
                est_t, est_a = cfg_sizes(d / 'config.json')
                if est_a and est_t and 0.5 * total < est_t < 2.5 * total:
                    active = est_a  # computed from config structure (approximate)
                    actApprox = True
            rows.append({
                'category': cat_dir.name, 'family': e['family'],
                'familyName': FAM_NAME.get(e['family'], e['family']),
                'key': e['key'], 'label': label, 'path': e['path'],
                'date': e.get('date'), 'dateSource': e.get('dateSource'),
                'stats': e.get('stats'),
                'totalB': total, 'activeB': active, 'moe': bool(moe),
                'actApprox': actApprox,
                'hasConfig': (d / 'config.json').exists(),
                'figure': f"{cat_dir.name}/{e['path']}/architecture.webp" if (d / 'architecture.webp').exists() else None,
            })
    # rows keep their real family: the site groups non-pinned families into a
    # single "Other" band client-side (labels get a "Family/" prefix there)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'models.json').write_text(json.dumps(rows, ensure_ascii=False))
    # stamp so the page can show "数据刷新于 …" without guessing from git
    from datetime import datetime, timezone, timedelta
    (OUT / 'meta.json').write_text(json.dumps({
        'generated': datetime.now(timezone(timedelta(hours=8))).isoformat(timespec='seconds'),
        'tz': 'Asia/Shanghai (CI 容器是 UTC，这里显式换算)',
        'by': 'GitHub Action' if os.environ.get('GITHUB_ACTIONS') else 'Ice Bear',
        'models': len(rows),
        'families': len({r['family'] for r in rows}),
        'note': 'GitHub Actions update-models.yml（cron 30 3 * * * UTC = 北京 ~11:30，实际常延迟数小时）'
                '重抓图库 / config / 发布日期 / 热度后由本脚本写时间戳；性能分由 tooling/fetch_perf.py 单独刷',
    }, ensure_ascii=False, indent=1))
    print('wrote', len(rows), 'rows;', sum(1 for r in rows if r['totalB'] is None), 'without size')


if __name__ == '__main__':
    main()
