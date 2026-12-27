# 数字试验田 · blog.lckrzyj.top

耕夫的个人博客《数字试验田》源码仓库。用大白话记录 AI 试验、数字生活与读史处世随笔——「好不好用，得自己下地试试。」

- **线上地址**：<https://blog.lckrzyj.top>
- **内容栏目**：
  - **耕夫学 AI**：普通人学 AI、AI 工具实测、工作流搭建与模型取舍的真实踩坑记录
  - **数字生活**：NAS、网盘、自动备份、数据安全与家庭数字资产整理的折腾复盘
  - **读史与人生**：借古人旧事，记一己之思。读史以识人，处世以守心

## 代表作选读

- [同一台 NAS 里的两块盘，不等于两份备份](https://blog.lckrzyj.top/posts/20261226-two-disks-not-one-backup/)
- [以为每天都在自动备份，直到查出一个 12-24 的缺口](https://blog.lckrzyj.top/posts/20261225-auto-backup-missing/)
- [匹夫无罪，怀璧其罪](https://blog.lckrzyj.top/posts/20261225-huai-bi-qi-zui/)
- [折腾了一圈 AI 工具，我开始做减法](https://blog.lckrzyj.top/posts/20261225-ai-tools-subtraction/)

## 技术栈

- 静态站点生成器：[Hugo](https://gohugo.io/) `0.173.0`（extended 版本）
- 主题：[PaperMod](https://github.com/adityatelange/hugo-PaperMod)（git submodule 引入）
- 部署：GitHub Actions 自动构建，同步至自有服务器 Nginx 提供静态访问

## 本地预览

需要本机已安装 Hugo 0.173+（extended）。

```bash
# 克隆仓库（包含 PaperMod 子模块）
git clone --recursive https://github.com/wjgtzyj/ai-lab-blog.git
cd ai-lab-blog

# 若已克隆但漏了子模块，补拉：
git submodule update --init --recursive

# 启动本地预览（默认 http://localhost:1313）
hugo server
```

生成纯静态文件：

```bash
hugo --minify
```

构建产物输出在 `public/` 目录。仓库根目录下的 `README.md`、自动推送脚本 `scripts/indexnow_push.py` 与 `static/` 中的搜索引擎验证文件不会出现在文章列表中。

## 目录结构简述

- `content/posts/`：正式文章内容（Markdown）
- `content/categories/`：栏目定义
- `layouts/`：对 PaperMod 的局部模板覆盖与定制（首页、文章页、搜索页等）
- `assets/`：自定义样式与交互脚本（评论懒加载之外的站点交互、搜索摘要高亮等）
- `static/`：原样发布的静态文件（音乐、验证文件等）
- `scripts/`：构建期图片优化与部署后搜索引擎主动推送脚本

## 搜索与收录

- 站内搜索：`layouts/search.html` 提供即时筛选与正文摘要高亮。
- 搜索引擎主动推送：每次内容部署上线后，GitHub Actions 通过 IndexNow 协议向 Bing 等支持该协议的搜索引擎主动推送本次变更的文章 URL，加快新文章被发现的速度。

## 版权与使用说明

- 本站原创文章著作权归作者 **耕夫** 所有。欢迎在注明作者与原文链接的前提下进行非商业分享；未经授权请勿用于商业用途。
- 文中插图如无特别说明，为作者借助 AI 工具制作的示意配图，部分带有作者水印，请勿去除水印后再分发。
- 本站基于开源主题 PaperMod 搭建，PaperMod 主题代码遵循其原有的 MIT 开源许可证。