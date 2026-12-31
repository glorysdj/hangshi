#!/usr/bin/env python3
"""Fetch popularity stats (HF downloads/likes or ModelScope Downloads/Stars)
into the manifest, using the repo referenced by each entry's config URL.
HF 条目附带 trendScore（HF 热度）：detail 端点没有 trendingScore（恒 None），
只有 list 端点 sort=trendingScore 才给——分页批量抓 modelId→trendingScore，
与自家 catalog 精确匹配（大小写不敏感兜底）；匹配到的写 stats.trendScore，
匹配不到 / 端点覆盖不到的模型没有该字段，绝不编造。ModelScope 无此指标，留空。
Run: python3 -I tooling/fill_stats.py [--workers 4]
"""
import argparse
import concurrent.futures as cf
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAT = ROOT / 'categories' / 'text-gen'
UA = {'User-Agent': 'Mozilla/5.0 (hangshi stats fetcher; personal use)'}
HF_CFG = re.compile(r'https://(?:hf-mirror\.com|huggingface\.co)/([^/]+/[^/]+)/resolve/')
# HF trending list 端点实测（2026-12-31）：limit 每页最多 1000（再大也只回 1000），
# skip 最深 3000（再深 400）——共覆盖 trendingScore 前 ~4000 名。排得更后的自家模型
# 拿不到分数，没有 trendScore 字段（热度榜自然不列它们）。
TREND_PAGE = 1000
TREND_MAX_PAGES = 4


def get_json(url, timeout=20):
    return json.loads(urllib.request.urlopen(
        urllib.request.Request(url, headers=UA), timeout=timeout).read())


def hf_json(path, timeout=20):
    """HF API（path 从 /api 起）。主路径直连 huggingface.co（glorysdj 2026-12-27 口径）；
    失败回退 hf-mirror.com（社区镜像、同数据；CI 上主路径必通不会触发回退，
    本机代理掐 huggingface.co TLS 时靠它兜底）。"""
    last = None
    for host in ('huggingface.co', 'hf-mirror.com'):
        try:
            return get_json(f'https://{host}{path}', timeout=timeout)
        except Exception as e:  # noqa: BLE001
            last = e
    raise last


def stats_for(entry):
    url = entry.get('config')
    if not url:
        return entry['key'], None
    m = HF_CFG.match(url)
    if m:
        try:
            d = hf_json(f'/api/models/{m.group(1)}')
            return entry['key'], {'downloads30d': d.get('downloads'),
                                  'likes': d.get('likes'), 'src': 'hf'}
        except Exception as e:  # noqa: BLE001
            return entry['key'], {'error': repr(e), 'src': 'hf'}
    m = re.match(r'https://modelscope\.cn/models/([^/]+/[^/]+)/resolve/', url)
    if m:
        try:
            d = get_json(f'https://modelscope.cn/api/v1/models/{m.group(1)}')['Data']
            return entry['key'], {'downloadsTotal': d.get('Downloads'),
                                  'stars': d.get('Stars'), 'src': 'modelscope'}
        except Exception as e:  # noqa: BLE001
            return entry['key'], {'error': repr(e), 'src': 'modelscope'}
    return entry['key'], None


def fetch_trend_scores(want):
    """{modelId: trendingScore}，来自 HF list 端点按 trendingScore 降序的分页
    （expand 只取需要字段）。翻页直到：自家 id 全部匹配 / 页不满 / 端点不再给数据
    （skip 超上限返回错误）。只收端点实际返回的分数，缺失即无字段。"""
    want = set(want)
    scores = {}
    for page in range(TREND_MAX_PAGES):
        try:
            d = hf_json(f'/api/models?sort=trendingScore&direction=-1'
                        f'&limit={TREND_PAGE}&skip={page * TREND_PAGE}'
                        f'&expand[]=trendingScore', timeout=40)
        except Exception as e:  # noqa: BLE001
            # 首 4 页内 skip 越界返回 400 属正常收尾；第 0 页就挂才是真失败
            print(f'trend list stopped after {page} page(s):', repr(e)[:160])
            break
        if not d:
            break
        for x in d:
            mid = x.get('modelId') or x.get('id')
            if mid in want:
                scores[mid] = x.get('trendingScore')
        if len(d) < TREND_PAGE or set(scores) >= want:
            break
    return scores


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--workers', type=int, default=10)
    args = ap.parse_args()
    mf = CAT / 'data' / 'manifest.json'
    ents = json.loads(mf.read_text())
    hf_id = {}
    for e in ents:
        m = HF_CFG.match(e.get('config') or '')
        if m:
            hf_id[e['key']] = m.group(1)
    scores = fetch_trend_scores(hf_id.values())
    lower = {k.lower(): v for k, v in scores.items()}

    def score_for(key):
        mid = hf_id.get(key)
        if mid is None:
            return None
        return scores.get(mid) if scores.get(mid) is not None else lower.get(mid.lower())

    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for key, st in ex.map(stats_for, ents):
            for e in ents:
                if e['key'] == key:
                    if st and 'error' not in st:
                        sc = score_for(key)
                        if st.get('src') == 'hf' and sc is not None:
                            st['trendScore'] = sc
                        e['stats'] = st
                    elif st:
                        print('ERR', key, st)
                        # detail 失败（429/超时等）保留旧 stats；trendScore 来自
                        # list 端点与 detail 无关，当日分数照挂（只挂端点实际给的）
                        sc = score_for(key)
                        if sc is not None and isinstance(e.get('stats'), dict) \
                                and e['stats'].get('src') == 'hf':
                            e['stats']['trendScore'] = sc
                    break
    mf.write_text(json.dumps(ents, indent=2, ensure_ascii=False))
    n = sum(1 for e in ents if 'stats' in e)
    nt = sum(1 for e in ents if 'trendScore' in (e.get('stats') or {}))
    print(f'stats filled {n}/{len(ents)}')
    print(f'trendScore {nt}/{len(hf_id)} HF 模型（list 端点前 '
          f'{TREND_PAGE * TREND_MAX_PAGES} 名内匹配到的才有）')


if __name__ == '__main__':
    main()
