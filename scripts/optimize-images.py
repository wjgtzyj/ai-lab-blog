#!/usr/bin/env python3
"""把站里的图片转成 WebP，并生成 data/images.json（宽高 + WebP 路径）。

为什么需要：
  1. 同一张图 WebP 比 JPG 小一半左右，手机流量下打开更快；
  2. 图片标签写上宽高，浏览器能提前占位，页面不会「跳一下」。

用法（在仓库根目录）：
    python3 scripts/optimize-images.py

什么时候跑：
  - 往 static/images/ 里新加了文章配图之后；
  - 换了 assets/images/ 里的横幅、卡片底图之后。
生成的 .webp 和 data/images.json 要一起提交。

依赖：Pillow（pip3 install pillow）
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = ROOT / "static"
ASSETS_IMAGES = ROOT / "assets" / "images"
DATA_FILE = ROOT / "data" / "images.json"

# 需要处理的图片后缀
EXTS = {".jpg", ".jpeg", ".png"}

# assets/images 里只有这两张需要 WebP（头像由 Hugo 自己缩放，不用转）
ASSET_TARGETS = ["field-banner.jpg", "field-card-bg.jpg"]

# WebP 质量：82 是「肉眼几乎看不出差别、体积明显变小」的常用档
QUALITY = 82


def convert(src: Path, dst: Path) -> tuple[int, int]:
    """把 src 转成 WebP 写到 dst，返回原始宽高。"""
    with Image.open(src) as im:
        if im.mode in ("P", "CMYK"):
            im = im.convert("RGB")
        width, height = im.size
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
            dst.parent.mkdir(parents=True, exist_ok=True)
            im.save(dst, "WEBP", quality=QUALITY, method=6)
    return width, height


def main() -> None:
    manifest: dict[str, dict[str, object]] = {}

    # 1) static/images 下的图：网站直接按 /images/... 访问
    images_dir = STATIC_DIR / "images"
    if images_dir.exists():
        for src in sorted(images_dir.rglob("*")):
            if src.suffix.lower() not in EXTS:
                continue
            webp = src.with_suffix(".webp")
            width, height = convert(src, webp)
            key = "/" + src.relative_to(STATIC_DIR).as_posix()
            manifest[key] = {
                "w": width,
                "h": height,
                "webp": "/" + webp.relative_to(STATIC_DIR).as_posix(),
            }

    # 2) assets/images 下的横幅、卡片底图：只生成 WebP，模板里引用
    for name in ASSET_TARGETS:
        src = ASSETS_IMAGES / name
        if src.exists():
            convert(src, src.with_suffix(".webp"))

    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    DATA_FILE.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )

    saved = 0
    for key in manifest:
        orig = STATIC_DIR / key.lstrip("/")
        webp = orig.with_suffix(".webp")
        if orig.exists() and webp.exists():
            saved += orig.stat().st_size - webp.stat().st_size
    print(f"已登记 {len(manifest)} 张文章配图 → {DATA_FILE.relative_to(ROOT)}")
    print(f"文章配图合计省下约 {saved / 1024 / 1024:.2f} MB")


if __name__ == "__main__":
    main()
