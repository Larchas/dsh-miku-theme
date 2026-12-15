/**
 * 初音主题 · 前端半。
 * 配色、头像、报错贴纸、下载进度、场景表情包。
 */
window.__ModuleLoader__.load({
  id: 'dsh-miku-theme',
  factory(require) {
    const React = require("react")
    const CSS = `
      :root {
        --dsw-alias-bg-base: #E9F7F7 !important;
        --dsw-alias-bg-l1: #DAF0F0 !important;
        --dsw-alias-border-l1: #A8D8D3 !important;
        --dsw-alias-interactive-bg-hover: #B4DFDB !important;
        --dsw-alias-brand-primary: #2FA9A0 !important;
        --dsw-alias-button-primary-fill: #2FA9A0 !important;
        --dsw-alias-button-primary-hover: #258C84 !important;
        --dsw-specific-sidebar-fill: #CBE9E8 !important;
      }
      body {
        /* 变量定义在 body 上，只改 :root 会被它盖掉——两处都写 */
        --dsw-alias-bg-base: #E9F7F7 !important;
        --dsw-alias-bg-l1: #DAF0F0 !important;
        --dsw-specific-sidebar-fill: #CBE9E8 !important;
        background: #E9F7F7 !important;
      }
      /* 外壳和侧栏也要跟着变，否则只有中间一块是青的 */
      html, #root, [class*="app"], [class*="App"], [class*="shell"], [class*="Shell"] {
        background: #E9F7F7 !important;
      }
      /* 侧栏单独一块色。选择器必须是 data-slot——真实类名是 CSS Modules 哈希，
         [class*=sidebar] 匹配不到。变量和背景两处都写，跟 bg-base 一个道理。
         这段必须放在上面那组 [class*="app"] 之后：同为 !important 时，后出现的胜出。 */
      [data-slot="sidebar.workspaces"] {
        background: #CBE9E8 !important;
      }
      /* 卡片和背景只差 1.01，不补边框就分不出来 */
      [class*="card"], [class*="Card"] {
        border: 1px solid #A8D8D3 !important;
      }

      /* 鲸鱼尾换大葱：2026-11-05 晚放弃了。
         试到第十几版，14px 的位置上怎么调都不对——白身不够白、分叉不是大了就是小了、
         和文字基线的对齐也一直偏。老师原话「放弃吧，还原鲸鱼尾，我们搞不定这个」。 */

      /* 头像：只加 AI 那一侧，圆形，每天换一张。
         选择器是从 dsh-chat-avatar 抄的（它用 DOM 注入，不用 slot）。
         用绝对定位而不是 inline-block：塞进 flex 行里会把整行撑宽，左边留一大片空白。 */
      .miku-avatar-row {
        position: relative !important;
        padding-left: 40px !important;
      }
      .miku-avatar {
        position: absolute !important;
        left: 0;
        /* 32px 的头像比一行字高，往上提，让两者的横向中心线对齐 */
        top: -6px;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        overflow: hidden;
        border: 1px solid #A8D8D3;
        background: #E9F7F7;
      }
      .miku-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        /* 原来 scale(1.25) 放大后圆裁掉四周，脸被切了；收到 1.05 基本保留原图 */
        transform: scale(1.05);
        display: block;
      }

      /* 表情包：跟在助手回复末尾，不换行、不撑高 */
      .miku-meme {
        display: inline-block;
        vertical-align: middle;
        margin-left: 6px;
        height: 28px;
        max-width: 120px;
        object-fit: contain;
        border-radius: 4px;
      }

      /* 报错小条：右下角浮出来，6 秒自己消失。不挡按钮。 */
      .miku-error {
        position: fixed;
        right: 16px;
        /* 往上提一些，别压住底部输入框和发送按钮 */
        bottom: 96px;
        z-index: 900;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 14px 8px 8px;
        background: #FFE5E7;
        border: 1px solid #FF4B5A;
        border-radius: 12px;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
        pointer-events: none;
        font-size: 13px;
        color: #B3232F;
        max-width: 360px;
      }
      .miku-error img {
        width: 48px;
        height: 48px;
        object-fit: contain;
        flex: none;
      }
      .miku-error span {
        line-height: 1.35;
      }

      /* 下载小条：右下角，比报错低一档（报错在上面） */
      .miku-download {
        position: fixed;
        right: 16px;
        bottom: 44px;
        z-index: 899;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 14px 6px 6px;
        background: #E4F3F2;
        border: 1px solid #A8D8D3;
        border-radius: 12px;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.10);
        pointer-events: none;
        font-size: 12px;
        color: #1F5C58;
        max-width: 320px;
      }
      .miku-download img {
        width: 36px;
        height: 36px;
        object-fit: contain;
        flex: none;
      }
      .miku-download .miku-dl-name {
        display: block;
        max-width: 200px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .miku-download .miku-dl-size {
        display: block;
        opacity: 0.75;
      }
    `

    // ---- 每日头像 ----
    // 80 张，用日期当种子：同一天刷新还是同一张，隔天换。
    function dailyAvatarIndex() {
      const d = new Date()
      const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
      let h = 0
      for (let i = 0; i < key.length; i += 1) {
        h = (h * 31 + key.charCodeAt(i)) >>> 0
      }
      return (h % 80) + 1
    }

    function avatarUrl() {
      const n = String(dailyAvatarIndex()).padStart(3, "0")
      return `/plugin-assets/dsh-miku-theme/avatars/avatar_${n}.png`
    }

    const AI_ROW = '[data-chat-flow-kind="assistant-step"]'

    function decorate(row) {
      if (!row || row.querySelector(":scope > .miku-avatar")) return
      const wrap = document.createElement("span")
      wrap.className = "miku-avatar"
      const img = document.createElement("img")
      img.src = avatarUrl()
      img.alt = "初音"
      wrap.appendChild(img)
      row.classList.add("miku-avatar-row")
      row.prepend(wrap)
    }

    let rowScanTimer = 0
    function observeRows() {
      const scan = () => document.querySelectorAll(AI_ROW).forEach(decorate)
      scan()
      const mo = new MutationObserver(() => {
        if (rowScanTimer) return
        rowScanTimer = setTimeout(() => {
          rowScanTimer = 0
          try { scan() } catch { /* 扫挂了不影响宿主 */ }
        }, 300)
      })
      mo.observe(document.body, { childList: true, subtree: true })
      return mo
    }

    // ---- 工具报错时弹一张初音的报错图 ----
    // 宿主半（lib/index.js）在 ctx.on("session/event") 里听 tool/result 的 error，
    // 存一条「最近错误」；前端每 2 秒来取一次，取走就清空。
    // 之前在前端找 DOM 标记（data-error / turnErrorRow）都不成立——工具报错没有稳定的 DOM 标记。
    const EVENTS_URL = '/plugin-assets/dsh-miku-theme-events'
    const COOLDOWN_MS = 60 * 1000
    let lastErrorAt = 0

    // 三类（老师 21:10 定、22:15 改过语义）：
    //   超时/卡住 → 图1    权限/文件 → 图2    其他 → 图3
    // 图1 原来叫「网络」，改掉了——命令超时不是网络问题，网络类留给工具真的抛网络异常。
    const KIND_GIF = { timeout: 'ERROR_01.gif', perm: 'ERROR_02.gif', other: 'ERROR_03.gif' }
    // fserror 也放进来：之前 FsError 单独喂进来会落到 other，全靠 content 里的 ENOENT 兜
    const PERM_WORDS = ['eacces', 'eperm', 'enoent', 'eisdir', 'enotdir', 'permission', 'denied', 'forbidden', 'sandbox', 'fs_', 'fserror']

    function classify(name, code, kind) {
      if (kind === 'timeout') return 'timeout'
      if (String(name || '').toLowerCase().includes('timeout')) return 'timeout'
      const s = `${name || ''} ${code || ''}`.toLowerCase()
      if (PERM_WORDS.some((w) => s.includes(w))) return 'perm'
      return 'other'
    }

    // 宿主给的已经是 { name, code, reason, at, seq }，直接用
    function normalize(payload) {
      if (!payload || typeof payload !== 'object') return null
      return {
        name: String(payload.name || ''),
        code: String(payload.code || ''),
        reason: String(payload.reason || ''),
        kind: String(payload.kind || 'error'),
        at: Number(payload.at) || 0,
        seq: Number(payload.seq) || 0,
      }
    }

    // 文案规则（老师 20:45 改）：
    //   【类别/点击此处复制报错信息】错误名
    //   不写建议、不写 reason；错误名为空就是「未知错误」。
    //   类别：超时 / 文件 / 失败
    const KIND_LABEL = { timeout: '超时', perm: '文件', other: '失败' }
    const HINT = '点击此处复制报错信息'

    function errorText(parsed) {
      const kind = classify(parsed.name, parsed.code, parsed.kind)
      const label = KIND_LABEL[kind] ?? '失败'
      const name = (parsed.name || parsed.code || '').trim() || '未知错误'
      return `【${label}/${HINT}】${name}`
    }

    /** 点一下弹窗，把完整的 name/code/reason 复制走。 */
    function copyErrorDetail(parsed) {
      const body = [
        `name: ${parsed.name || '(空)'}`,
        `code: ${parsed.code || '(空)'}`,
        `reason: ${parsed.reason || '(空)'}`,
      ].join('\n')
      try {
        navigator.clipboard.writeText(body)
        return true
      } catch {
        return false
      }
    }

    function showErrorBubble(node) {
      const now = Date.now()
      if (now - lastErrorAt < COOLDOWN_MS) return
      lastErrorAt = now

      try {
        const parsed = normalize(node)
        if (!parsed) return
        // 把实际拿到的值打出来——老师要用它定最终的 name/code 映射
        console.log('[miku-error] name=', parsed.name, 'code=', parsed.code, 'reason=', parsed.reason)

        const kind = classify(parsed.name, parsed.code, parsed.kind)
        const gif = KIND_GIF[kind]
        console.log('[miku-error] kind=', kind, 'gif=', gif)

        const box = document.createElement('div')
        box.className = 'miku-error'
        const img = document.createElement('img')
        img.src = `/plugin-assets/dsh-miku-theme/stickers/ERROR/${gif}`
        img.alt = '出错了'
        const text = document.createElement('span')
        text.textContent = errorText(parsed)
        box.append(img, text)

        // 点一下复制完整信息（name / code / reason）
        box.style.cursor = 'pointer'
        box.style.pointerEvents = 'auto'
        box.title = '点一下复制错误详情'
        box.addEventListener('click', () => {
          const ok = copyErrorDetail(parsed)
          // 复制成功就把提示文字换一下，两秒后还原
          const before = text.textContent
          text.textContent = ok ? '已复制' : '复制失败'
          setTimeout(() => { text.textContent = before }, 1500)
        })

        document.body.appendChild(box)
        // 原来 6 秒，现在 8 秒（留出复制的余地）
        setTimeout(() => box.remove(), 8000)
      } catch (err) {
        console.error('[miku-error] 弹图失败 |', err && err.message ? err.message : err)
      }
    }

    // 轮询宿主存的「最近错误」。2 秒一次，很轻；取到就弹，取不到什么都不做。
    // 不用 MutationObserver：前端没有稳定的报错 DOM 标记，盯着整页反而会拖慢宿主。
    const POLL_MS = 2000
    function pollErrors() {
      const tick = async () => {
        try {
          const resp = await fetch(EVENTS_URL, { cache: 'no-store' })
          if (resp.ok) {
            const payload = await resp.json()
            if (payload) showErrorBubble(payload)
          }
        } catch { /* 取不到（宿主没起来/路由没注册）就跳过这一轮 */ }
        setTimeout(tick, POLL_MS)
      }
      setTimeout(tick, POLL_MS)
    }

    // ---- 下载提示 ----
    // 宿主从 tool/call 认出下载，有输出文件时还会定时 stat 它算大小。
    // 前端每 2 秒来取一次，有就画一个小条。
    const DOWNLOADS_URL = '/plugin-assets/dsh-miku-theme-downloads'
    let dlBox = null

    function humanSize(n) {
      if (!n || n < 0) return ''
      if (n < 1024) return `${n}B`
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}K`
      if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(0)}M`
      return `${(n / 1024 / 1024 / 1024).toFixed(1)}G`
    }

    // 只提示「大文件」：两个条件要同时成立（老师 21:45 定）
    //   ① 下载开始 ≥ 5 秒
    //   ② 文件大小 > 100MB（总大小或已下，取大的那个）
    const MIN_AGE_MS = 5000
    const MIN_BYTES = 100 * 1024 * 1024

    function isWorthShowing(d) {
      // 用 createdAt（创建时刻），不是 at（每秒被刷新）
      const age = Date.now() - (d.createdAt ?? d.at ?? 0)
      if (age < MIN_AGE_MS) return false
      const bytes = Math.max(d.total ?? 0, d.done ?? 0)
      return bytes > MIN_BYTES
    }

    function renderDownloads(list) {
      // 过滤掉不够格的（太新的、太小的），剩下的才展示
      const raw = list ?? []
      const eligible = raw.filter(isWorthShowing)
      // 诊断：有数据但一条都不合格时，把判断依据打出来
      if (raw.length > 0 && eligible.length === 0) {
        const d = raw[0]
        console.log(
          '[miku-dl] 全部不合格 | age=', Date.now() - (d.createdAt ?? d.at ?? 0),
          'ms, total=', d.total, ', done=', d.done,
          ', 门槛: age>=', MIN_AGE_MS, ', bytes>', MIN_BYTES,
        )
      }
      if (eligible.length === 0) {
        if (dlBox) { dlBox.remove(); dlBox = null }
        return
      }
      if (!dlBox) {
        dlBox = document.createElement('div')
        dlBox.className = 'miku-download'
        const img = document.createElement('img')
        img.src = '/plugin-assets/dsh-miku-theme/stickers/DOWNLOADING/DOWNLOADING_01.gif'
        img.alt = '下载中'
        const body = document.createElement('div')
        dlBox.append(img, body)
        document.body.appendChild(dlBox)
      }
      // 可能同时挂着几条（旧的后台任务不会马上消失）；
      // 优先显示有实际进度的那条，全都 0 才回落到第一条。
      const d = eligible.find((x) => x.done > 0) ?? eligible[0]
      const body = dlBox.lastChild
      // 有输出文件才有大小；没有就只写「正在下载」
      const sizeText = d.done > 0
        ? (d.total ? `${humanSize(d.done)}/${humanSize(d.total)}` : humanSize(d.done))
        : ''
      body.innerHTML = ''
      const nameEl = document.createElement('span')
      nameEl.className = 'miku-dl-name'
      nameEl.textContent = d.label || '正在下载'
      const sizeEl = document.createElement('span')
      sizeEl.className = 'miku-dl-size'
      sizeEl.textContent = sizeText || '正在下载'
      body.append(nameEl, sizeEl)
    }

    function pollDownloads() {
      const tick = async () => {
        try {
          const resp = await fetch(DOWNLOADS_URL, { cache: 'no-store' })
          if (resp.ok) renderDownloads(await resp.json())
        } catch { /* 跳过这一轮 */ }
        setTimeout(tick, POLL_MS)
      }
      setTimeout(tick, POLL_MS)
    }

    // ---- 表情包 ----
    // 规则：rule\初音表情包_触发规则.md（v2）。
    // 词表和排除词按 rule\初音表情包_触发规则.md 第 1 节逐条抄。
    // 长词排在短词前面：includes 取第一个命中的，短的先命中会吃掉长的。
    const MEME_ORDER = ['rootcause', 'done', 'understand', 'praise', 'offwork', 'latenight', 'greet']

    const MEME_WORDS = {
      understand: ['原来是这样啊', '原来是这样子', '原来是这样', '原来如此我懂了', '原来如此', '懂了懂了', '懂了哦', '懂了啊', '我懂了', '这下懂了', '懂了', '明白了明白了', '明白了啊', '我明白了', '明白了', '理解了理解了', '我理解了', '理解了', '恍然大悟', '茅塞顿开', '豁然开朗', '还有这种操作', '原来还能这样', '还能这样', '妙啊', '妙极了', '学到了', '受教了', '涨知识了', 'get到了', 'get 到了', '我 get 了', '是这样啊', '哦原来', '啊原来', '思路打开了', '思维打开了', '我悟了', '悟了悟了'],
      offwork: ['下班下班', '我下班了', '终于下班', '下班了', '下班', '收工收工', '收工了', '今天收工', '收工', '今天就到这', '今天先到这', '今天到这里', '就先这样', '明天再弄', '明天再搞', '明天继续', '明天见', '先这样', '先到这', '先撤了', '我撤了', '溜了溜了', '溜了', '关机了', '我关机', '准备睡了', '早点睡'],
      done: ['跑通了跑通了', '终于跑通了', '跑通了', '跑起来了', '编译不报错了', '编译成功了', '编译过了', '编译通过', '不报错了', '没有报错', '没报错', '修好了修好了', '修好了', '修完了', '改好了', '改完了', '终于成功了', '成功了', '测试通过了', '通过了', '能跑了', '能用了', '恢复正常了', '正常了', '搞定了搞定了', '搞定了', '解决了', '大功告成', '可以用了', '可以了', '没问题了', '成了'],
      rootcause: ['找到了找到了', '终于找到了', '找到了', '找出来了', '破案了', '案子破了', '破案', '原来是这里', '原来是这个', '原来是它', '原来问题在这', '问题在这', '问题找到了', '原因找到了', '定位到问题了', '定位到了', '就是这个', '就是这里', '是它', '抓到你了', '逮到了', '找到 bug 了', '找到问题了', '找到根因了'],
      praise: ['太强了吧', '太强了', '强啊', '好强', '牛逼', '牛批', '牛啊', '牛蛙', '太厉害了', '厉害', '大佬牛逼', '大佬', '这代码写得好', '写得真好', '代码写得不错', '这波写得好', '帮了我大忙', '帮大忙了', '帮大忙', '太感谢了', '多亏了你', '正是我要的', '靠谱', '给力', '绝了', '可以啊', '不错嘛', '完美', '666', '牛', '赞', '顶'],
      greet: ['早上好呀', '早上好', '早安', '早啊', '开始今天的', '开始干活', '开始工作', '开工了', '开工', '我上线了', '上线了', '来了来了', '我来了', '我开始上班', '上班了', '今天也要加油', '又是新的一天'],
      latenight: ['我先睡了啊', '我睡了啊', '那我去睡了', '晚安晚安', '我晚安了', '晚安啦', '晚安了', '晚安', '关灯睡觉', '准备睡觉', '睡觉去了', '我先睡了', '我睡了', '去睡了', '睡了睡了', '该睡了', '要睡了'],
    }

    // 排除词同样按文档第 1 节。understand 那组里的单字（但是 / 不过 / 可是 / 然而 / 但）
    // 会误杀一批正常句子，但文档是标准，防误发由宿主侧的模型复核挡。
    const MEME_EXCLUDES = {
      understand: ['懂了，但是', '懂了,但是', '懂了，不过', '懂了,不过', '懂了，可是', '懂了,可是', '懂了，然而', '懂了,然而', '问题是', '只是', '但是', '不过', '可是', '然而', '但'],
      offwork: ['下班前', '收工前', '明天再弄完', '明天继续改', '还要', '还得', '没弄完', '没做完'],
      done: ['如果', '要是', '万一', '假设', '假如', '还没', '没有成功', '失败', '报错', '不行', '跑不通', '编译不过', '没跑通', '没修好', '没好'],
      rootcause: ['找到文档', '找到资料', '找到链接', '找到教程', '搜到了', '我找到了一个库'],
      praise: ['这个开源库', '那个项目', '这个插件', '这个模型', 'github 上', 'GitHub 上', 'B站', '视频', '别人', '他', '她', '网上', '社区'],
      greet: ['早上好，但是', '早上好,但是', '今天不上班', '不想上班', '不想开工', '又要上班'],
      latenight: ['你早点睡', '你也早点睡', '你睡吧', '睡吧睡吧', '睡不着', '失眠', '还不困', '再玩一会', '再玩会儿', '不想睡', '晚安，但是', '晚安,但是'],
    }

    const MEME_STATE_KEY = 'miku-meme-state-v1'
    const MEME_STICKERS_URL = '/plugin-assets/dsh-miku-theme-stickers'
    const MEME_REVIEW_URL = '/plugin-assets/dsh-miku-theme-review'
    const MEME_GAP_MS = 10 * 60 * 1000      // 全局两条之间至少 10 分钟
    const MEME_SCENE_GAP_MS = 30 * 60 * 1000 // 同场景 30 分钟
    const MEME_DAY_MAX = 20                  // 每日上限

    /** 命中哪个场景。返回 {scene, word} 或 null。 */
    function memeDecide(text) {
      const t = String(text || '').trim()
      if (!t || t.length > 60) return null
      for (const scene of MEME_ORDER) {
        const words = MEME_WORDS[scene] || []
        const hit = words.find((w) => t.includes(w))
        if (!hit) continue
        const bad = (MEME_EXCLUDES[scene] || []).find((w) => t.includes(w))
        if (bad) continue   // 这个场景被排除，继续看下一个
        return { scene, word: hit }
      }
      return null
    }

    function memeLoadState() {
      try {
        return JSON.parse(localStorage.getItem(MEME_STATE_KEY) || '{}')
      } catch {
        return {}
      }
    }

    function memeSaveState(s) {
      try {
        localStorage.setItem(MEME_STATE_KEY, JSON.stringify(s))
      } catch { /* 存不了就算了，最多多发一张 */ }
    }

    /**
     * 表情包主循环。
     *
     * 做法跟头像一样走 DOM：等最后一条助手回复出现后停 1.2 秒（流式还没写完时插会丢），
     * 再读最后一条用户消息做判断。等不到素材索引就什么都不做。
     */
    function initMeme() {
      let index = null
      const handled = new WeakSet()
      let muteUntil = 0

      // 启动路径：久别（>12h）后，下一次消息给一张 greet（文档第 1 节 greet 启动路径）
      {
        const bootState = memeLoadState()
        const nowBoot = Date.now()
        if (typeof bootState.lastBootAt === 'number' && nowBoot - bootState.lastBootAt > 12 * 60 * 60 * 1000) {
          bootState.pendingGreet = true
        }
        bootState.lastBootAt = nowBoot
        memeSaveState(bootState)
      }

      fetch(MEME_STICKERS_URL, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (j && typeof j === 'object') index = j })
        .catch(() => {})

      const canSend = (state, scene, now) => {
        if (now - (state.lastAt || 0) < MEME_GAP_MS) {
          console.log(`[meme] 冷却中（全局），跳过 scene=${scene}，距上次 ${Math.round((now - (state.lastAt || 0)) / 60000)} 分钟`)
          return false
        }
        const sceneAt = state.sceneAt || {}
        if (now - (sceneAt[scene] || 0) < MEME_SCENE_GAP_MS) {
          console.log(`[meme] 冷却中 scene=${scene}，跳过（距上次 ${Math.round((now - (sceneAt[scene] || 0)) / 60000)} 分钟）`)
          return false
        }
        const today = new Date().toISOString().slice(0, 10)
        if (state.day !== today) { state.day = today; state.count = 0 }
        if ((state.count || 0) >= MEME_DAY_MAX) {
          console.log(`[meme] 今日已发 ${state.count} 张，到上限了，跳过 scene=${scene}`)
          return false
        }
        return true
      }

      const appendMeme = (row, scene, file, state, now) => {
        const img = document.createElement('img')
        img.className = 'miku-meme'
        img.alt = scene
        img.src = `/plugin-assets/dsh-miku-theme/stickers/${scene}/${encodeURIComponent(file)}`
        row.appendChild(img)
        state.count = (state.count || 0) + 1
        state.lastAt = now
        const sceneAt = state.sceneAt || {}
        state.sceneAt = sceneAt
        sceneAt[scene] = now
        memeSaveState(state)
      }

      const maybeFire = async (row) => {
        const users = document.querySelectorAll('[data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]')
        const lastUser = users[users.length - 1]
        const text = lastUser ? (lastUser.innerText || '') : ''
        const now = Date.now()

        // 临时静音：说「别发表情」后 30 分钟不触发，不写配置
        if (text.includes('别发表情')) {
          muteUntil = now + 30 * 60 * 1000
          console.log('[meme] 收到「别发表情」，静音 30 分钟')
          return
        }
        if (now < muteUntil) {
          console.log(`[meme] 静音中，跳过（还剩 ${Math.ceil((muteUntil - now) / 60000)} 分钟）`)
          return
        }

        const hit = memeDecide(text)
        const state = memeLoadState()
        let pendingGreet = state.pendingGreet === true

        if (pendingGreet) {
          const suppress = text.length > 60 || /报错|崩了|失败|急/.test(text)
          if (suppress) {
            state.pendingGreet = false
            memeSaveState(state)
            pendingGreet = false
          } else if (!hit) {
            // 启动路径不跑模型复核，只跑长度和关键词过滤
            const files = index['greet'] || []
            if (files.length && canSend(state, 'greet', now)) {
              const file = files[Math.floor(Math.random() * files.length)]
              appendMeme(row, 'greet', file, state, now)
              state.pendingGreet = false
              memeSaveState(state)
              console.log(`[meme] greet 启动路径 → 发了一张 ${file}`)
            }
            return
          }
          // 同时命中别的场景时先发那个场景，pendingGreet 顺延到下一条
        }

        if (!hit) {
          console.log('[meme] 未命中任何场景')
          return
        }
        if (!canSend(state, hit.scene, now)) return

        // 第二层：宿主侧模型复核（文档第 2 节）。拿不到就按不通过处理。
        let verdict = { send: false, reason: '复核请求失败' }
        try {
          const resp = await fetch(MEME_REVIEW_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userText: text,
              lastAssistantText: row.innerText || '',
              scene: hit.scene,
            }),
          })
          if (resp.ok) verdict = await resp.json()
        } catch { /* 保持默认的 send=false */ }
        if (!verdict || verdict.send !== true) {
          console.log(`[meme] 命中 scene=${hit.scene} word=${hit.word} → 复核 send=false reason=${(verdict && verdict.reason) || '空'}`)
          return
        }

        const files = index[hit.scene] || []
        if (!files.length) return
        const file = files[Math.floor(Math.random() * files.length)]
        appendMeme(row, hit.scene, file, state, now)
        console.log(`[meme] 命中 scene=${hit.scene} word=${hit.word} → 复核 send=true（${verdict.reason || '无理由'}）→ 发了一张 ${file}`)
      }

      let pending = null
      const scan = () => {
        if (!index) return
        const rows = document.querySelectorAll('[data-chat-flow-kind="assistant-step"]')
        const last = rows[rows.length - 1]
        if (!last || handled.has(last)) return
        handled.add(last)
        // 流式回复还在写的时候插进去会被重渲染冲掉，等它停一会儿
        clearTimeout(pending)
        pending = setTimeout(() => {
          maybeFire(last).catch((err) => {
            console.error(`[meme] 判断失败 | ${err && err.message ? err.message : err}`)
          })
        }, 1200)
      }

      const observer = new MutationObserver(() => {
        // 跟头像同一套节流：只盯 childList，不盯 class，不然流式输出会把主线程拖死
        if (scan.timer) return
        scan.timer = setTimeout(() => { scan.timer = null; scan() }, 300)
      })
      observer.observe(document.body, { childList: true, subtree: true })
      scan()
    }

    function mount() {
      if (document.getElementById('miku-theme')) return
      const style = document.createElement('style')
      style.id = 'miku-theme'
      style.textContent = CSS
      document.head.appendChild(style)
      try {
        observeRows()
      } catch (err) {
        console.error(`[miku-avatar-init] 挂头像失败 | ${err && err.message ? err.message : err} | 检查 AI 消息行的 data-chat-flow-kind`)
      }
      try {
        pollErrors()
      } catch (err) {
        console.error(`[miku-error-init] 报错轮询没起来 | ${err && err.message ? err.message : err} | 检查宿主路由是否注册`)
      }
      try {
        pollDownloads()
      } catch (err) {
        console.error(`[miku-download-init] 下载轮询没起来 | ${err && err.message ? err.message : err} | 检查宿主路由是否注册`)
      }
      try {
        initMeme()
      } catch (err) {
        console.error(`[miku-meme-init] 表情包没起来 | ${err && err.message ? err.message : err} | 检查宿主路由是否注册`)
      }
    }

    // 设置页那一节「主题」已经移除（初音计划只留自用，不对外分享）。
    // 配色、头像、报错、下载都没动，还是靠 CSS / DOM 注入和宿主事件。

    return {
      apply(ctx) {
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', mount, { once: true })
        } else {
          mount()
        }
      },
    }
  },
})
