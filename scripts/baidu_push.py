#!/usr/bin/env python3
"""百度普通收录 API 主动推送：文章新增或更新并部署上线后，自动把变更文章 URL 推给百度。

安全与配额原则：
- 密钥只从环境变量 BAIDU_PUSH_TOKEN（GitHub Actions Secrets）读取，绝不硬编码进代码。
- 只推本次 git 变更涉及的文章 URL（content/posts/*.md 且文件仍存在）；不自动推首页、栏目页。
- 手动重跑部署（拿不到有效 before SHA）时不回退全站推送，避免误耗百度每日 10 条共享配额；
  如需手动补推，可在 workflow_dispatch 输入框指定文章 URL（BAIDU_MANUAL_URLS）。
- 单次推送硬上限默认 9 条（可在 1~9 之间调整），给手动提交留出余量，防止撞破每日 10 条上限。
- 兼容细节：site 参数必须按后台示例原样拼接，绝不能做 URL 编码（否则百度报 site init fail）；
  若整批推送遇 over quota（条数超过剩余额度会被整批拒绝），自动降级为逐条推送吃满剩余额度。
- 任何失败（无 Secret、超额、超时、HTTP 错误等）都只打印告警并以退出码 0 结束，绝不影响网站部署。
- 所有日志输出统一脱敏，绝不把 token 明文打印到 GitHub Actions 日志。
"""
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request

SITE_URL = "https://blog.lckrzyj.top"
ALLOWED_HOSTS = {"blog.lckrzyj.top", "www.blog.lckrzyj.top"}
DEFAULT_ENDPOINT = "http://data.zz.baidu.com/urls"
DEFAULT_MAX_PER_RUN = 9


def redact(text, token=""):
    s = str(text)
    if token:
        s = s.replace(token, "***")
    return re.sub(r"(token=)[^&\s\"']+", r"\1***", s, flags=re.IGNORECASE)


def get_max_per_run():
    raw = (os.environ.get("BAIDU_MAX_PER_RUN") or "").strip()
    try:
        val = int(raw) if raw else DEFAULT_MAX_PER_RUN
    except ValueError:
        val = DEFAULT_MAX_PER_RUN
    return max(1, min(DEFAULT_MAX_PER_RUN, val))


def normalize_post_url(u):
    u = (u or "").strip()
    if not u:
        return None
    if not re.match(r"^https?://", u, re.IGNORECASE):
        u = SITE_URL + "/" + u.lstrip("/")
    try:
        p = urllib.parse.urlparse(u)
    except Exception:
        return None
    if (p.hostname or "").lower() not in ALLOWED_HOSTS:
        return None
    path = p.path or ""
    if not path.startswith("/posts/") or path.endswith("/posts/"):
        return None
    return f"{SITE_URL}{path}"


def changed_post_urls(before_sha, after_sha):
    """返回 (urls, reason)。urls 为 None 表示无法做增量对比。"""
    before_sha = (before_sha or "").strip()
    after_sha = (after_sha or "").strip() or "HEAD"
    if not before_sha or set(before_sha) == {"0"}:
        return None, "无有效基准提交（如手动触发或首次推送），为避免消耗百度额度不做全站回退推送"
    check = subprocess.run(
        ["git", "cat-file", "-e", f"{before_sha}^{{commit}}"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    if check.returncode != 0:
        return None, "本地找不到基准提交对象，为避免误推不做全站回退推送"
    diff = subprocess.run(
        ["git", "diff", "--name-only", before_sha, after_sha, "--", "content/posts/"],
        capture_output=True, text=True, encoding="utf-8", errors="replace", check=False,
    )
    if diff.returncode != 0:
        return None, "git diff 执行失败，为避免误推本次跳过"
    urls = []
    for line in diff.stdout.splitlines():
        line = line.strip()
        if line.startswith("content/posts/") and line.endswith(".md") and not os.path.basename(line).startswith("_"):
            # 已删除的文章不推送（避免把 404 页面推给百度）
            if os.path.isfile(line):
                u = normalize_post_url(SITE_URL + "/" + line[len("content/"):-3] + "/")
                if u:
                    urls.append(u)
    return list(dict.fromkeys(urls)), ""


def collect_urls():
    manual = (os.environ.get("BAIDU_MANUAL_URLS") or "").strip()
    if manual:
        parts = re.split(r"[\s,，;；]+", manual)
        urls = []
        skipped = 0
        for p in parts:
            if not p.strip():
                continue
            u = normalize_post_url(p)
            if u:
                urls.append(u)
            else:
                skipped += 1
        if skipped:
            print(f"[BaiduPush] 手动输入中有 {skipped} 个非本站文章地址，已自动忽略。")
        return list(dict.fromkeys(urls))

    urls, reason = changed_post_urls(os.environ.get("BEFORE_SHA"), os.environ.get("AFTER_SHA"))
    if urls is None:
        print(f"[BaiduPush] {reason}，本次跳过推送。")
        return []
    return urls


def main():
    token = (os.environ.get("BAIDU_PUSH_TOKEN") or "").strip()
    endpoint = (os.environ.get("BAIDU_PUSH_ENDPOINT") or DEFAULT_ENDPOINT).strip()
    dry_run = ("--dry-run" in sys.argv) or (os.environ.get("BAIDU_DRY_RUN") == "1")

    url_list = collect_urls()
    if not url_list:
        print("[BaiduPush] 本次没有需要推送的文章 URL，跳过推送（不消耗百度配额）。")
        return

    limit = get_max_per_run()
    if len(url_list) > limit:
        print(f"[BaiduPush] 本次待推文章 {len(url_list)} 篇，超过单次安全上限 {limit} 条，仅取前 {limit} 条推送（防止超出百度每日 10 条配额）。")
        url_list = url_list[:limit]

    if not token:
        print("[BaiduPush] 未配置 Secrets BAIDU_PUSH_TOKEN，跳过推送（不影响网站部署）。")
        return

    if dry_run:
        print(f"[BaiduPush] DRY-RUN 模式，仅模拟不发送，本次将推送 {len(url_list)} 条 URL：")
        for u in url_list:
            print("  -", u)
        return

    # 注意：百度普通收录接口的 site 参数不能 URL 编码（编码成 https%3A%2F%2F 会报 site init fail），
    # 必须按后台示例原样拼接；token 限定字母数字，避免异常字符注入额外查询参数。
    if not re.fullmatch(r"[A-Za-z0-9]+", token):
        print("[BaiduPush] Secrets BAIDU_PUSH_TOKEN 含非字母数字字符，已跳过推送（不影响网站部署）。")
        return

    base_url = f"{endpoint}?site={SITE_URL}&token={token}"

    def send_once(urls_to_send):
        """POST 一批 URL，返回 (data_or_none, raw_or_err, code_or_0)。"""
        body = ("\n".join(urls_to_send)).encode("utf-8")
        req = urllib.request.Request(
            base_url,
            data=body,
            headers={"Content-Type": "text/plain; charset=utf-8"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                code = resp.getcode()
                raw = resp.read().decode("utf-8", errors="replace")
            try:
                data = json.loads(raw)
            except Exception:
                data = None
            if code == 200 and isinstance(data, dict) and "success" in data and "error" not in data:
                return data, raw, code
            return None, raw, code
        except urllib.error.HTTPError as exc:
            try:
                err_body = exc.read().decode("utf-8", errors="replace")
            except Exception:
                err_body = ""
            return None, (err_body if err_body else str(exc.reason)), exc.code
        except Exception as exc:
            return None, str(exc), 0

    # 先试整批推送（常规情况一次搞定）
    data, raw, code = send_once(url_list)
    safe_raw = redact(raw, token)
    if data is not None:
        ok_cnt = data.get("success")
        remain = data.get("remain", "未知")
        print(f"[BaiduPush] 推送完成：本次提交 {len(url_list)} 个文章 URL，成功 {ok_cnt} 条，今日剩余额度 {remain}（HTTP {code}）。")
        if isinstance(remain, int) and remain == 0:
            print("[BaiduPush] 提示：今日百度推送额度已用完，后续推送若遇超额只会告警，不影响网站正常更新。")
        return

    # 若因「剩余配额不够整批」被拒（百度会整批拒绝、1 条不推），自动降级为逐条推送吃满碎片额度
    if "over quota" in safe_raw:
        print(f"[BaiduPush] 剩余配额不足一次推完 {len(url_list)} 条，自动改为逐条推送以用满今日剩余额度……")
        total_ok = 0
        last_remain = "未知"
        pushed_ok_urls = set()
        for u in url_list:
            d1, raw1, code1 = send_once([u])
            s_raw1 = redact(raw1, token)
            if d1 is not None:
                n_ok = d1.get("success", 0) or 0
                total_ok += n_ok
                last_remain = d1.get("remain", last_remain)
                if n_ok:
                    pushed_ok_urls.add(u)
            elif "over quota" in s_raw1:
                skipped = [x for x in url_list if x not in pushed_ok_urls]
                print(f"[BaiduPush] 今日剩余配额已用完（remain=0），其余 {len(skipped)} 条本次不再重试。")
                break
            else:
                print(f"[BaiduPush] 单条推送未成功（仅告警继续）：HTTP {code1}，回执 {s_raw1[:200]}", file=sys.stderr)
        print(f"[BaiduPush] 逐条推送汇总：本次目标 {len(url_list)} 条，成功 {total_ok} 条，今日最后剩余额度 {last_remain}（其余未推部分不影响线上访问，IndexNow 已同步推 Bing）。")
        return

    # 其他错误：只告警不影响部署；对常见 site init fail 给出明确排查提示
    extra_hint = "（提示：请检查 site 参数是否被 URL 编码，或 Secret 密钥是否与站点匹配）" if "site init fail" in safe_raw else ""
    print(f"[BaiduPush] 百度返回非预期结果（仅告警不影响网站）：HTTP {code}，回执 {safe_raw[:300]}{extra_hint}", file=sys.stderr)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[BaiduPush] 未预期异常（不影响部署）：{redact(exc)}", file=sys.stderr)
    sys.exit(0)
