"""欧洲 + 地中海底图：输出 web/packs/punish/data/{land.json, cells.json}。

- land.json：Natural Earth 1:50m 陆地（公有领域，取自 world-atlas 套件），裁到 VIEW，作为地图底色
- cells.json：陆地上的 H3 格（res 4，每格约 1,770 km²），以及跨海的连接：
  两格陆地之间隔着不超过 SEA_HOPS 格的海，且陆路不相邻，就算一条海路（西西里—突尼斯、克里特—伯罗奔尼撒之类）

执行：python -I pipeline/europe.py（原始资料下载到 raw/，不进版本库）
"""
import io
import json
import tarfile
import urllib.request
from collections import deque
from pathlib import Path

import geopandas as gpd
import h3
import shapely

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
OUT = ROOT / "web" / "packs" / "punish" / "data"
LAND = "https://registry.npmjs.org/world-atlas/-/world-atlas-2.0.2.tgz"
VIEW = (-11, 30, 42, 71)       # 西、南、东、北
RES = 4
SEA_HOPS = 4                   # 最多跨几格海（res 4 格心相距约 40 km，4 格约 160 km）


def land_topo():
    path = RAW / "land-50m.json"
    if not path.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(LAND, timeout=120) as r, tarfile.open(fileobj=io.BytesIO(r.read())) as t:
            path.write_bytes(t.extractfile("package/land-50m.json").read())
    return path


def unwrap(geom):
    """跨 180° 经线的多边形（欧亚大陆的楚科奇那一头）把经度 < -100 的点挪到 +360 一侧，裁切时才不会在北边生出假陆地。"""
    def fix(poly):
        xs = [x for x, _ in poly.exterior.coords]
        if max(xs) - min(xs) < 300:
            return poly
        move = lambda ring: [(x + 360 if x < -100 else x, y) for x, y in ring.coords]
        return shapely.Polygon(move(poly.exterior), [move(r) for r in poly.interiors])
    return shapely.MultiPolygon([fix(p) for p in getattr(geom, "geoms", [geom])])


def land_parts(fix=False):
    """陆地多边形，裁到 VIEW。fix = True 时先修跨 180° 经线的多边形（见 unwrap）。
    谱系（punish）的资料是没修的版本建的：挪威海上多出约 280 格假陆地，记在 docs/tasks.md，改了要重跑 30 次。"""
    land = gpd.read_file(land_topo(), layer="land").set_crs(4326, allow_override=True)
    if fix:
        land = gpd.GeoSeries([unwrap(g) for g in land.geometry], crs=4326)
    parts = gpd.GeoSeries(land.make_valid().clip(VIEW), crs=4326).explode(index_parts=False)
    return parts[parts.geom_type == "Polygon"]


def main():
    build(land_parts(), OUT)


def build(parts, out):
    """写出 out/land.json 和 out/cells.json，回传 (格子集合, 海路)。"""
    out.mkdir(parents=True, exist_ok=True)
    shapes = gpd.GeoSeries(shapely.set_precision(parts.simplify(0.02).values, 0.01), crs=4326)
    (out / "land.json").write_text(shapes[~shapes.is_empty].to_json(drop_id=True), encoding="utf-8")

    # 格心落在陆地上的格子；小岛一格都没有时，补上它重心所在的那一格
    cells = set()
    for poly in parts:
        got = h3.geo_to_cells(poly, RES)
        cells |= set(got) if got else {h3.latlng_to_cell(poly.centroid.y, poly.centroid.x, RES)}
    west, south, east, north = VIEW
    cells = {c for c in cells if (lambda p: south <= p[0] <= north and west <= p[1] <= east)(h3.cell_to_latlng(c))}

    # 海路：从每个沿海格子出发，只走海格，最多 SEA_HOPS 步，碰到的陆地格
    links = {}
    for c in cells:
        seen, todo = {c: 0}, deque([c])
        while todo:
            x = todo.popleft()
            for n in h3.grid_disk(x, 1):
                if n in seen:
                    continue
                seen[n] = seen[x] + 1
                if n in cells:
                    if seen[n] > 1 and n not in h3.grid_disk(c, 1):
                        key = tuple(sorted((c, n)))
                        links[key] = min(links.get(key, 99), seen[n] - 1)
                elif seen[n] <= SEA_HOPS:
                    todo.append(n)
    # 只留"陆路走不到或要绕很远"的海路，免得海岸线上到处是捷径
    near = {}
    def land_steps(a, b, cap=12):
        seen, todo = {a: 0}, deque([a])
        while todo:
            x = todo.popleft()
            if x == b:
                return seen[x]
            if seen[x] >= cap:
                continue
            for n in h3.grid_disk(x, 1):
                if n in cells and n not in seen:
                    seen[n] = seen[x] + 1
                    todo.append(n)
        return 99
    sea = [[a, b, s] for (a, b), s in sorted(links.items()) if land_steps(a, b) > 3 * (s + 1)]

    data = {"res": RES, "cells": sorted(cells), "sea": sea}
    (out / "cells.json").write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"  {len(cells)} 格陆地，{len(sea)} 条海路；land.json {(out / 'land.json').stat().st_size / 1e3:.0f} KB，"
          f"cells.json {(out / 'cells.json').stat().st_size / 1e3:.0f} KB")
    return data


if __name__ == "__main__":
    main()
