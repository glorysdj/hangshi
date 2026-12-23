"""Family classification shared by scrape/update/MODELS tooling."""

# (substrings that identify the family in a gallery key, family slug)
FAMILIES = [
    ('deepseek', 'deepseek'), ('qwen', 'qwen'), ('kimi', 'kimi'), ('glm', 'glm'),
    ('minimax', 'minimax'), ('gemma', 'gemma'), ('mistral', 'mistral'),
    ('nemotron', 'nvidia'), ('inkling', 'thinkingmachines'),
    ('laguna', 'poolside'), ('ling', 'ant'),
    ('lfm', 'liquid'), ('longcat', 'meituan'), ('mimo', 'xiaomi'),
    ('hy3', 'tencent'), ('hy4', 'tencent'), ('hy-', 'tencent'),
    ('hunyuan', 'tencent'), ('tencent', 'tencent'),
    ('ernie', 'baidu'), ('gigachat', 'gigachat'), ('sarvam', 'sarvam'),
    ('granite', 'ibm'), ('aya', 'cohere'), ('command', 'cohere'), ('zaya', 'cohere'),
    ('trinity', 'arcee'), ('mellum', 'jetbrains'), ('ergo', 'amazon'),
    ('tulu', 'ai2'), ('olmicro', 'ai2'), ('antares', 'fdtn'), ('solar', 'upstage'),
    ('muse', 'meta'), ('beam', 'reflection'), ('step', 'stepfun'),
    ('vibethinker', 'weibo'), ('nanbeige', 'nanbeige'), ('marin', 'marin'),
    # one-off vendors (2026-12 audit: pulled out of 'misc')
    ('openeurollm', 'openeurollm'), ('olala', 'ovhaimlm'), ('datology', 'datologyai'),
    ('arete', 'nous'), ('domyn', 'domyn'), ('flint', 'recursive'),
    ('kolibri', 'alephalpha'), ('naive', 'naiveai'), ('aliceai', 'yandex'),
    ('ornith', 'ornith'), ('instella', 'amd'), ('motif', 'motif'),
    ('btl', 'badtheorylabs'), ('soofi', 'soofi'), ('dory', 'nvidia'), ('north-mini', 'cohere'),
    ('infix', 'infix'), ('flung', 'blackforest'), ('caveling', 'caveman'),
]


def family(key: str) -> str:
    for pat, slug in FAMILIES:
        if pat in key:
            return slug
    return 'misc'
