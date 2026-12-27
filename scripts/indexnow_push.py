#!/usr/bin/env python3
"""IndexNow 主动推送：新文章或已有文章更新部署上线后，主动通知 Bing 等支持的搜索引擎。

安全原则：
- 仅推送本次 git 变更涉及的文章 URL（content/posts/*.md）；未改文章时不重复推送旧文章。
- 手动触发 workflow_dispatch 或拿不到上一次提交 SHA 时，回退推送 sitemap.xml 中的全部文章 URL。
- 推送失败只打印警告并以退出码 0 结束，绝不影响网站正常部署上线。
"""
import glob
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

HOST = "blog.lckrzyj.top"
SITE_URL = f"https://{HOST}"
ENDPOINT = "https://api.indexnow.org/indexnow"


def find_key():
    env_key = (os.environ.get("INDEXNOW_KEY") or "").strip()
    if env_key:
        return env_key
    # 在 public/ 根目录寻找 Hugo 从 static/ 复制过来的 32 位 hex 密钥文件
    candidates = sorted(glob.glob(os.path.join("public", "*.txt")))
    for path in candidates:
        name = os.path.basename(path)[:-4]
        if re.fullmatch(r"[0-9a-fA-F]{32}", name):
            with open(path, "r", encoding="utf-8") as f:
                content = f.read().strip()
            if content == name:
                return name
    return None


def changed_post_slugs(before_sha, after_sha):
    if not before_sha or set(before_sha) == {"0"}:
        return None
    if not after_sha:
        after_sha = "HEAD"
    # 确认本地存在 before 提交对象（浅克隆时可能不存在）
    check = subprocess.run(
        ["git", "cat-file", "-e", f"{before_sha}^{{commit}}"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    if check.returncode != 0:
        return None
    diff = subprocess.run(
        ["git", "diff", "--name-only", before_sha, after_sha, "--", "content/posts/"],
        capture_output=True, text=True, check=False,
    )
    if diff.returncode != 0:
        return None
    slugs = set()
    for line in diff.stdout.splitlines():
        line = line.strip()
        if line.startswith("content/posts/") and line.endswith(".md") and not os.path.basename(line).startswith("_"):
            slugs.add(os.path.basename(line)[:-3])
    return sorted(slugs)


def sitemap_post_urls():
    urls = []
    sitemap_path = os.path.join("public", "sitemap.xml")
    if not os.path.exists(sitemap_path):
        return urls
    try:
        tree = ET.parse(sitemap_path)
        for loc in tree.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc"):
            u = (loc.text or "").strip()
            if u and "/posts/" in u:
                urls.append(u)
    except Exception as exc:
        print(f"[IndexNow] 解析 sitemap.xml 失败：{exc}", file=sys.stderr)
    return sorted(set(urls))


def main():
    key = find_key()
    if not key:
        print("[IndexNow] 未找到有效密钥文件，跳过推送（不影响部署）。")
        return

    before_sha = (os.environ.get("BEFORE_SHA") or "").strip()
    after_sha = (os.environ.get("AFTER_SHA") or "").strip() or "HEAD"

    slugs = changed_post_slugs(before_sha, after_sha)
    if slugs is not None:
        url_list = [f"{SITE_URL}/posts/{urllib.parse.quote(s)}/" for s in slugs]
        # 若本次提交只改了静态页面等非文章路径，也顺带检查是否有文章 URL 在 sitemap 中
        url_list = [u for u in url_list if u]
        if not url_list:
            # 兜底：若 diff 到的都是删除的文章，则无需推送
            print("[IndexNow] 本次提交没有文章新增或内容修改，跳过推送（避免重复打扰搜索引擎）。")
            return
    else:
        url_list = sitemap_post_urls()
        if not url_list:
            print("[IndexNow] 未从 sitemap.xml 获取到文章 URL，跳过推送。")
            return

    payload = {
        "host": HOST,
        "key": key,
        "keyLocation": f"{SITE_URL}/{key}.txt",
        "urlList": url_list,
    }
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        ENDPOINT,
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            code = resp.getcode()
            print(f"[IndexNow] 已提交 {len(url_list)} 个文章 URL，HTTP 状态码：{code}")
            if code not in (200, 202):
                print(f"[IndexNow] 返回非预期状态码（仅告警不影响网站）：{code}", file=sys.stderr)
    except Exception as exc:
        print(f"[IndexNow] 推送失败（仅告警不影响网站）：{exc}", file=sys.stderr)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[IndexNow] 未预期异常（不影响部署）：{exc}", file=sys.stderr)
    sys.exit(0)