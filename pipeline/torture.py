"""废除司法酷刑（torture）内容包的底图与邦国归属：输出 web/packs/torture/data/{land.json, cells.json, states.json}。

- land.json、cells.json：和谱系同一套做法（europe.py 的 build），但先修掉跨 180° 经线的多边形（挪威海上的假陆地）
- states.json：约 1783 年的邦国。边界取自 historical-basemaps（André Ourednik，GPL-3.0）的 world_1783.geojson，
  固定在 BASEMAP_COMMIT 那一版。每格按格心落在哪一块归到邦国；落在海岸线外一点点的格子归到 NEAR_KM 内最近的一块。
  原始档的时代错置、缺漏、合并，按下面的对照表 STATES 修正；图上分不开或缺的邦国，退回首都落点（mode = point）。

执行：python -I pipeline/torture.py（原始资料下载到 raw/，不进版本库）
"""
import json
import sys
import urllib.request
from pathlib import Path

import geopandas as gpd
import h3
import shapely

sys.path.insert(0, str(Path(__file__).resolve().parent))   # python -I 不会把脚本所在的目录放进搜索路径
from europe import RAW, ROOT, build, land_parts

OUT = ROOT / "web" / "packs" / "torture" / "data"
BASEMAP_COMMIT = "2bc211ee968eef5706857a171e68c199ae47c80f"
BASEMAP = f"https://raw.githubusercontent.com/aourednik/historical-basemaps/{BASEMAP_COMMIT}/geojson/world_1783.geojson"
NEAR_KM = 60

# ---------- 对照表：邦国 → 图上区块 ----------
# id：观测数据（observations.js）用来指邦国的代号；name：画面上的名称
# parts：world_1783.geojson 里 NAME 是这几块的格子归这个邦；point：图上没有这个邦（或分不开），退回首都落点 [纬度, 经度, 城名]
# boxes：原始档漏掉的地方（多半是岛），格心落在这些经纬度框里、又没有归属的格子补给这个邦 [南, 西, 北, 东]
# note：和原始档哪里不同、为什么
STATES = [
    # 西欧
    dict(id="france", name="法兰西", parts=["France"], boxes=[[41.3, 8.4, 43.1, 9.7]], note="科西嘉 1768 年归法国，原始档漏了这个岛，补上"),
    dict(id="spain", name="西班牙", parts=["Spain"]),
    dict(id="portugal", name="葡萄牙", parts=["Portugal"]),
    dict(id="great_britain", name="大不列颠", parts=["United Kingdom"], note="原始档写作 United Kingdom，那是 1801 年和爱尔兰合并以后的名称；1783 年是大不列颠王国"),
    dict(id="ireland", name="爱尔兰", parts=["Kingdom of Ireland"]),
    dict(id="dutch_republic", name="尼德兰联省", parts=["Netherlands"]),
    dict(id="austrian_netherlands", name="奥属尼德兰", parts=["Austrian Netherlands", "Luxembourg"], note="卢森堡在 1783 年属奥属尼德兰，原始档画成独立一块，并进来"),
    dict(id="switzerland", name="瑞士邦联", parts=["Swiss Confederation"]),
    dict(id="valais", name="瓦莱（七区共和国）", parts=["Republic of the Seven Zenden"]),
    dict(id="geneva", name="日内瓦共和国", parts=["Geneva"]),
    # 意大利
    dict(id="sardinia", name="撒丁王国（萨伏依—皮埃蒙特）", parts=["Kingdom of Sardinia"], boxes=[[38.8, 8.0, 41.3, 9.9]], note="原始档漏了撒丁岛，补上"),
    dict(id="genoa", name="热那亚共和国", point=[44.41, 8.93, "热那亚"], note="原始档没有热那亚，它的领土被画进了撒丁王国，只能用首都落点"),
    dict(id="milan", name="米兰公国（奥属）", parts=["Milano (Austria)"]),
    dict(id="venice", name="威尼斯共和国", parts=["Venetia"]),
    dict(id="parma", name="帕尔马", parts=["Parma"]),
    dict(id="modena", name="摩德纳", parts=["Modena"]),
    dict(id="massa", name="马萨", parts=["Massa"]),
    dict(id="lucca", name="卢卡共和国", parts=["Lucca"]),
    dict(id="tuscany", name="托斯卡纳", parts=["Tuscany", "Fivizzano", "Pontremoli"], note="菲维扎诺、蓬特雷莫利是托斯卡纳的飞地，原始档画成独立几块，并进来"),
    dict(id="papal_states", name="教皇国", parts=["Papal States"]),
    dict(id="naples_sicily", name="那不勒斯与西西里", parts=["Kingdom of the Two Sicilies"], note="原始档写作两西西里王国，那是 1816 年才有的名称；1783 年是同一位国王治下的那不勒斯、西西里两个王国，图上分不开"),
    # 德意志与中欧
    dict(id="habsburg", name="哈布斯堡君主国", parts=["Austrian Empire"], note="原始档写作奥地利帝国，那是 1804 年才有的名称。这一块包括奥地利、波希米亚、匈牙利等，图上分不开；匈牙利另用首都落点"),
    dict(id="hungary", name="匈牙利王国", point=[48.14, 17.11, "普雷斯堡"], note="图上并在哈布斯堡君主国里，只能用首都落点（1783 年议会所在的普雷斯堡，今布拉迪斯拉发）"),
    dict(id="prussia", name="普鲁士", parts=["Prussia"]),
    dict(id="saxony", name="萨克森", parts=["Saxony"]),
    dict(id="bavaria", name="巴伐利亚（普法尔茨—巴伐利亚）", parts=["Bavaria"]),
    dict(id="hanover", name="汉诺威", parts=["Hanover", "Mecklenburg-Strelitz"], note="原始档把汉诺威选侯国的大块标成 Mecklenburg-Strelitz（位置在汉诺威、不来梅一带），只有南边一小块标作 Hanover，两块合起来才是汉诺威"),
    dict(id="mecklenburg_strelitz", name="梅克伦堡—施特雷利茨", point=[53.36, 13.06, "新施特雷利茨"], note="原始档里这个名字标错了地方（见汉诺威），真正的梅克伦堡—施特雷利茨只能用首都落点"),
    dict(id="mecklenburg_schwerin", name="梅克伦堡—什未林", parts=["Mecklenburg-Schwerin"]),
    dict(id="brunswick", name="不伦瑞克", parts=["Brunswick"]),
    dict(id="wurttemberg", name="符腾堡", parts=["Württemberg"]),
    dict(id="baden", name="巴登", parts=["Baden"]),
    dict(id="hohenzollern", name="霍亨索伦诸邦", parts=["Hohenzollern"], note="原始档把几个霍亨索伦小邦合成一块"),
    dict(id="thuringia", name="图林根诸邦", parts=["Thuringia"], note="原始档把萨克森—魏玛、萨克森—哥达等小邦合成一块，邦名对不上时只能整块一起上色"),
    dict(id="anhalt", name="安哈尔特", parts=["Anhalt"]),
    dict(id="oldenburg", name="奥尔登堡", parts=["Oldenburg"]),
    dict(id="holstein", name="荷尔斯泰因", parts=["Holstein"]),
    dict(id="waldeck", name="瓦尔德克", parts=["Waldeck"]),
    dict(id="lippe", name="利珀", parts=["Lippe-Detmold"]),
    dict(id="schaumburg_lippe", name="绍姆堡—利珀", parts=["Schaumburg-Lippe"]),
    dict(id="hamburg", name="汉堡", parts=["Hamburg", "Cuxhaven"], note="库克斯港在 1783 年属汉堡，并进来"),
    dict(id="bremen", name="不来梅", parts=["Bremen"]),
    dict(id="lubeck", name="吕贝克", parts=["Lübeck"]),
    # 北欧、东欧
    dict(id="denmark_norway", name="丹麦—挪威", parts=["Denmark-Norway"]),
    dict(id="sweden", name="瑞典（含芬兰）", parts=["Sweden"]),
    dict(id="poland", name="波兰—立陶宛", parts=["Poland"]),
    dict(id="russia", name="俄罗斯帝国", parts=["Russian Empire"]),
    # 地中海南岸、东岸
    dict(id="ottoman", name="奥斯曼帝国", parts=["Ottoman Empire"]),
    dict(id="morocco", name="摩洛哥", parts=["Morocco"]),
    dict(id="algiers", name="阿尔及尔", parts=["Algiers"]),
    dict(id="tunis", name="突尼斯", parts=["Tunis"]),
    dict(id="tripoli", name="的黎波里", parts=["Tripolitania", "Cyrenaica"], note="昔兰尼加在 1783 年由的黎波里的卡拉曼利王朝统治，并进来"),
]
# 原始档里有、但不归给任何邦国的区块（格子留白，画面上算「图上没有归属」）
DROP = {
    "Lombardy": "边界精度 0、和米兰公国重叠的一块，位置是贝加莫、布雷西亚、瓦尔泰利纳一带（1783 年分属威尼斯和格劳宾登），归属不明，不上色",
}


def basemap():
    path = RAW / "world_1783.geojson"
    if not path.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(BASEMAP, timeout=120) as r:
            path.write_bytes(r.read())
    return gpd.read_file(path)


def main():
    data = build(land_parts(fix=True), OUT)
    cells = data["cells"]
    g = basemap()
    names = set(g["NAME"].dropna())
    owner = {}
    for k, s in enumerate(STATES):
        for p in s.get("parts", []):
            assert p in names, f"原始档里没有 {p}"
            assert p not in owner, f"{p} 归了两个邦"
            owner[p] = k
    g = g[g["NAME"].isin(owner)].copy()
    g["state"] = g["NAME"].map(owner)

    pts = gpd.GeoDataFrame(geometry=[shapely.Point(h3.cell_to_latlng(c)[::-1]) for c in cells], crs=4326)
    hit = gpd.sjoin(pts, g[["state", "geometry"]], how="left", predicate="within")
    hit = hit[~hit.index.duplicated()]
    state = hit["state"].fillna(-1).astype(int).tolist()
    # 原始档漏掉的岛
    for k, s in enumerate(STATES):
        for south, west, north, east in s.get("boxes", []):
            for i, c in enumerate(cells):
                lat, lng = h3.cell_to_latlng(c)
                if state[i] < 0 and south <= lat <= north and west <= lng <= east:
                    state[i] = k
    # 海岸线画得粗：格心落在区块外一点点的，归到 NEAR_KM 内最近的一块
    left = [i for i, v in enumerate(state) if v < 0]
    if left:
        near = gpd.sjoin_nearest(pts.loc[left].to_crs(3035), g[["state", "geometry"]].to_crs(3035), distance_col="d")
        near = near[~near.index.duplicated()]
        for i, row in near.iterrows():
            if row["d"] <= NEAR_M:
                state[i] = int(row["state"])

    out = []
    for k, s in enumerate(STATES):
        n = state.count(k)
        if "point" in s:
            lat, lng, city = s["point"]
            mode, at = "point", [lng, lat]
        else:   # 小邦一格都分不到（res 4 一格约 1,770 km²）：落点放在区块里，画法和首都落点一样
            p = g[g["state"] == k].geometry.union_all().representative_point()
            mode, at, city = "area" if n else "point", [round(p.x, 3), round(p.y, 3)], None
        out.append({k2: v for k2, v in dict(id=s["id"], name=s["name"], mode=mode, at=at, city=city, cells=n,
                                             parts=s.get("parts", []), note=s.get("note")).items() if v not in (None, [])})
    doc = {"source": {"name": "historical-basemaps · world_1783.geojson", "author": "André Ourednik", "license": "GPL-3.0",
                      "url": f"https://github.com/aourednik/historical-basemaps/tree/{BASEMAP_COMMIT}"},
           "drop": DROP, "states": out, "state": state}
    (OUT / "states.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    none = state.count(-1)
    print(f"  {len(STATES)} 个邦国（{sum(s['mode'] == 'point' for s in out)} 个用首都落点），"
          f"{len(cells) - none} 格有归属，{none} 格没有")
    for s in out:
        if s["mode"] == "area" and s["cells"] < 3:
            print(f"  注意：{s['name']} 只分到 {s['cells']} 格")


NEAR_M = NEAR_KM * 1000

if __name__ == "__main__":
    main()
