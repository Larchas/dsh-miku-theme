# dsh-miku-theme

给 DeepSeek Harness 的初音主题。一套浅青配色，加上四个小功能。

Windows / web 端。自用为主，不保证跟 DSH 的每个版本都兼容。

## 功能

| 功能 | 说明 |
|---|---|
| 配色 | 覆盖 `--dsw-alias-*` 和侧栏的 `--dsw-specific-sidebar-fill`，主区 `#E9F7F7`、侧栏 `#CBE9E8` |
| 头像 | AI 那一侧的每条消息前面加一个圆形头像，80 张按日期轮换，同一天不变 |
| 报错贴纸 | 工具失败时右下角浮出一条，点一下复制 `name / code / reason`，8 秒后消失 |
| 下载进度 | 命令里认得出 curl / wget / yt-dlp 这类下载时，显示「20M/120M」 |
| 表情包 | 用户消息命中七个场景（懂了 / 收工 / 跑通 / 破案 / 夸赞 / 问好 / 晚安）时，在回复末尾贴一张；宿主侧模型复核后再发 |
| 开关 | 说「别发表情」临时静音 30 分钟；超过 12 小时没启动，下次消息附一张 greet |

## 安装

**本地（开发用）**：在 profile 的 `package.json` 里加

```json
"dsh-miku-theme": "link:D:/星匣计划/初音计划/code/dsh-miku-theme"
```

再把 `dsh-miku-theme` 加进 `dsh.profile.bundles`。装完重启 DSH。

**从 GitHub**：

```sh
dsh plugin --profile desktop add github:vincent994200691/dsh-miku-theme
```

## 素材

`assets/avatars/` 80 张、`assets/stickers/<场景>/` 若干张。

素材来自 B站 UP 主 **miratsu_米达达**（<https://space.bilibili.com/3546769371695776>）。作者声明：在不损害作者形象且不用于商业用途的情况下，可以自由使用其作品。版权归原作者所有，本仓库仅作个人非商业使用；二次分发请遵守原作者的声明。

## 测试

```sh
node --test tests/classify.test.mjs
```

Node 24 下直接跑 `node --test tests/` 会 MODULE_NOT_FOUND，要指定文件。

## 已知限制

- 时间事件（周末 / 里程碑）不做。
- 主按钮白字对比度 2.88:1，偏浅；用下来能接受，暂时不动。

## 许可

代码 MIT。素材见上面「素材」一节。
