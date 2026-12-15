/**
 * 初音主题 · 宿主半。
 *
 * 干的事：
 * 1. 把 assets 通过 webServer 暴露出去（前端取图用）
 * 2. 监听会话事件里的 tool/result，把 error 记下来；前端来取
 * 3. 下载进度跟踪、表情包素材索引与模型复核路由
 *
 * 为什么在这里听而不是在前端：工具报错在客户端并不总有独立的 DOM 标记，
 * 宿主这边的 ctx.on("session/event", ...) 能直接拿到 event.data.error。
 */
import { readFile, readdir } from "node:fs/promises";
import { statSync, existsSync } from "node:fs";

const PREFIX = "/plugin-assets/dsh-miku-theme";
const ASSET_DIR = new URL("./../assets/", import.meta.url);
const EVENTS_PATH = "/plugin-assets/dsh-miku-theme-events";
const DOWNLOADS_PATH = "/plugin-assets/dsh-miku-theme-downloads";
const STICKERS_PATH = "/plugin-assets/dsh-miku-theme-stickers";

const TYPES = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

// 最近一条错误。前端轮询它；取走就清空（避免重复弹）。
let latest = null;
let seq = 0;
// 诊断记录默认关：只进内存、不对外暴露。排查时把它改成 true 再重启。
const DEBUG_REPORTS = false;
const recent = [];
const RECENT_MAX = 10;
function pushRecent(entry) {
  if (!DEBUG_REPORTS) return;
  recent.push(entry);
  if (recent.length > RECENT_MAX) recent.shift();
}

// 正在进行的下载：callId → { label, outFile, total, done, at }
const downloads = new Map();

/**
 * 从 tool/call 里认下载。
 *
 * A 基线：只认命令名，不编百分比；有 `-o` / `-O` 时把输出文件记下来，
 * 后面定时 stat 它就能算 20M/120M。
 *
 * 注意 arguments 是 JSON 字符串（`{"command": "...\ncurl ... -o $out..."}`），
 * 所以要先把 command 取出来；`-o` 后面如果是 `$变量` 就没法 stat，直接不记。
 */
const DOWNLOAD_HINTS = [
  /\bcurl\b[^|]*?-o\s+["']?([^\s"']+)/i,
  /\bwget\b[^|]*?-O\s+["']?([^\s"']+)/i,
  /\byt-dlp\b[^|]*?-o\s+["']?([^\s"']+)/i,
];
const DOWNLOAD_CMDS = [
  /\bcurl\b/i, /\bwget\b/i, /\byt-dlp\b/i,
  /\bInvoke-WebRequest\b/i, /\bStart-BitsTransfer\b/i,
  /\bpip(3)?\s+download\b/i, /\bnpm\s+(install|i)\b/i,
];

/** arguments 可能是 JSON（{command: "..."}），也可能是纯命令串。 */
function commandOf(event) {
  const raw = String(event?.data?.arguments ?? "");
  if (!raw) return "";
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === "object" && typeof obj.command === "string") return obj.command;
  } catch { /* 不是 JSON，当命令串用 */ }
  return raw;
}

function describeDownload(event) {
  const args = commandOf(event);
  if (!args) {
    pushRecent({ at: Date.now(), type: "dl", why: "命令行是空的" });
    return null;
  }
  const isDownload = DOWNLOAD_CMDS.some((re) => re.test(args));
  pushRecent({
    at: Date.now(),
    type: "dl",
    isDownload,
    logCmd: true,
    cmdHead: args.slice(0, 120),
  });
  if (!isDownload) return null;

  // 有明确输出文件就记下来（用来算大小）；`$变量` / `%VAR%` 这种解析不了的就不记
  let outFile = "";
  for (const re of DOWNLOAD_HINTS) {
    const m = args.match(re);
    if (m?.[1]) {
      const candidate = m[1].trim();
      if (!candidate.startsWith("$") && !candidate.startsWith("%")) outFile = candidate;
      break;
    }
  }

  // 命令里的 URL —— 拿来发 HEAD 求 Content-Length（分母）
  const urlMatch = args.match(/https?:\/\/[^\s"'`]+/i);

  return {
    callId: String(event?.data?.callId ?? ""),
    // 没有文件名时用 URL 的最后一段当标签，比「正在下载」有信息量
    label: outFile
      ? outFile.split(/[\\/]/).pop()
      : (urlMatch ? urlMatch[0].split(/[\\/]/).pop().slice(0, 40) : "正在下载"),
    outFile,
    url: urlMatch ? urlMatch[0] : "",
    total: null,
    done: 0,
    headTried: false,
    // createdAt 记「这条是什么时候开始的」，at 是「上次刷新是什么时候」。
    // 早先只用一个 at，ticker 每秒刷它，前端算 age 永远只有几百毫秒，门槛永远不满足。
    createdAt: Date.now(),
    at: Date.now(),
  };
}

/**
 * 对 URL 发 HEAD 读 Content-Length，作为总大小。
 *
 * 做法抄 dsh-task-control 的 queryDownloadStatus：分母不在命令输出里，
 * 只能自己发一次 HEAD 问服务器。
 */
async function probeTotal(info) {
  if (info.headTried || !info.url) return;
  info.headTried = true;
  try {
    const resp = await fetch(info.url, { method: "HEAD" });
    const len = resp.headers.get("content-length");
    const n = len ? Number(len) : 0;
    if (Number.isFinite(n) && n > 0) info.total = n;
  } catch {
    // 拿不到就算了，显示里就只有分子
  }
}

/**
 * 判断一次 tool/result 是不是失败。
 *
 * 老师指出的关键补充：除了 `error` 字段，`message.isError` 才是「大半类」——
 * agent-loop 里写的是 `isError: result.isError`。工具**正常返回**、但结果被标记为失败时
 * 走的是这个字段（命令 exit 非 0、edit 没找到 old_string、读文件失败都可能）。
 * 之前只看 `error`，等于漏掉了命令失败这一整片。
 */
function isFailed(event) {
  return event?.data?.message?.isError === true || event?.data?.error != null;
}

/** 从事件里抠出 {name, code, reason}；不是失败就返回 null。 */
function describeError(event) {
  if (!isFailed(event)) return null;
  const err = event?.data?.error;
  const message = event?.data?.message;

  // 有 error 就用它；只有 isError 时，从 content 里找 [XXX] 形式的错误名
  const rawText = typeof message?.content === "string"
    ? message.content
    : JSON.stringify(message?.content ?? "");
  const tagMatch = rawText.match(/\[([A-Za-z_]{3,})\]/);
  const codeMatch = rawText.match(/\b(E[A-Z_]{2,}|[A-Z_]{4,})\b/);

  const name = err
    ? String(err.name ?? "")
    : String(tagMatch?.[1] ?? "");
  const code = err
    ? String(err.code ?? "")
    : String(codeMatch?.[1] ?? "");

  const reason = err
    ? String(err.reason ?? err.message ?? "")
    : rawText.split("\n")[0];

  return {
    name,
    code,
    reason: reason.slice(0, 200),
    kind: "error",
    at: Date.now(),
    seq: ++seq,
  };
}

/**
 * 命令超时的兜底判断。
 *
 * 老师收窄过的条件，按可信度从高到低：
 *   1. 结构化 timedOut —— 拿不到：它在 bash-local 的 classify() 里，没写进 tool/result
 *   2. 退出码 124（GNU timeout）/ 137（被 SIGKILL）
 *   3. stderr 首行以 "timeout" 开头或含 "timed out"，**并且** exit code 是 124
 *
 * 第 3 条必须和 124 绑在一起——只看文本会把「脚本自己打印 timeout」也当成超时。
 */
function describeTimeout(event) {
  const message = event?.data?.message;
  if (!message) return null;

  // content 里找退出码：形如 "exit code 124" / "Exit code: 124"
  const text = typeof message.content === "string"
    ? message.content
    : JSON.stringify(message.content ?? "");

  const m = text.match(/exit\s*code[^0-9]{0,4}(\d{1,3})/i);
  const exitCode = m ? Number(m[1]) : null;

  // 结构化兜底：有些实现把 timedOut 放在 meta 里
  if (event?.data?.meta?.timedOut === true) {
    return {
      name: "Timeout",
      code: "124",
      reason: "命令超时了",
      kind: "timeout",
      at: Date.now(),
      seq: ++seq,
    };
  }

  if (exitCode === 124 || exitCode === 137) {
    return {
      name: exitCode === 124 ? "Timeout" : "Killed",
      code: String(exitCode),
      reason: exitCode === 124 ? "命令超时了" : "命令被强杀",
      kind: "timeout",
      at: Date.now(),
      seq: ++seq,
    };
  }

  return null;
}

// ---- 表情包复核（文档第 2 节）------------------------------------------
//
// 为什么放在宿主：浏览器里调不到模型。宿主有 ctx.llm.stream，
// 用法照 dsh-bili-eyes 的 src/surf-agent.js（chunk 是 block-end / usage / finish 三种）。

const REVIEW_PATH = "/plugin-assets/dsh-miku-theme-review";

// 最近一次会话里看到的 provider/model。会话事件里有 session，
// requestHeader().config 就是当前这一轮用的目标（跟 auto-compaction 的 routedTarget 同源）。
let reviewTarget = null;

function rememberTarget(session) {
  try {
    const c = session?.requestHeader?.()?.config;
    if (c?.provider && c?.model) {
      reviewTarget = { provider: c.provider, model: c.model };
    }
  } catch { /* 拿不到就保持上一次的 */ }
}

/** 没缓存到就退回 DSH 的默认模型。 */
function resolveReviewTarget(ctx) {
  if (reviewTarget) return reviewTarget;
  try {
    const sel = ctx.get?.("agentDefaultModel")?.currentSelection?.();
    if (sel?.provider && sel?.model) {
      return { provider: sel.provider, model: sel.model };
    }
  } catch { /* 继续往下 */ }
  return null;
}

const REVIEW_SYSTEM = [
  "你只做判断，不聊天。输入是用户消息 U、DSH 上一条回复 A、场景名 S。",
  '按 checklist 逐条回答 yes/no，只输出 JSON：{"send":true|false,"reason":"第N条：..."}',
  "规则：任何一条为 no，send=false，reason 写第几条和原文依据；不确定时 send=false；不要解释、不要建议、不要输出 checklist 以外的内容。",
  "checklist：",
  "1 对象：这条消息是用户对 DSH 说的（不是转述别人、不是自言自语）。",
  "2 指向：这条消息指向 DSH 上一条回复，不是开启一个全新话题。",
  "3 否定：消息里没有否定词（不、没、别、未、失败、不行、跑不通）。",
  "4 假设：消息不是假设句（如果、要是、万一、假设、假如、到时候）。",
  "5 长度：消息不超过 60 个汉字。",
  "6 转换：消息里没有转折词（但是、不过、可是、然而、问题是）。",
  "场景附加条：",
  "understand：上一条是 DSH 的解释/方案/代码说明，不是闲聊。",
  "offwork：没有「下班前还要 X」这类未完成任务。",
  "done：确实指某一次运行/编译成功，不是「理论上能跑」。",
  "rootcause：上下文里出现过错误/报错/排查，不是「我找到一篇文档」。",
  "praise：称赞对象是「你」、DSH、或刚才生成的代码，不是第三方。",
  "greet：这是当天第一次问候。",
  "latenight：用户自己要结束一天去睡，不是劝 DSH 睡；不是「睡不着 / 失眠」。",
].join("\n");

function buildReviewPrompt({ userText, lastAssistantText, scene }) {
  return [
    `场景：${scene}`,
    `用户消息 U：${String(userText ?? "").slice(0, 500)}`,
    `DSH 上一条回复 A：${String(lastAssistantText ?? "").slice(0, 800)}`,
  ].join("\n");
}

/** 从模型输出里抠 JSON。抠不出来就当不通过——「不确定时 send=false」。 */
function parseReview(text) {
  const m = String(text ?? "").match(/\{[\s\S]*\}/);
  if (!m) return { send: false, reason: "复核输出不是 JSON，按不通过处理" };
  try {
    const j = JSON.parse(m[0]);
    return { send: j?.send === true, reason: String(j?.reason ?? "").slice(0, 200) };
  } catch {
    return { send: false, reason: "复核输出解析失败，按不通过处理" };
  }
}

async function runReview(ctx, body, llm) {
  const target = resolveReviewTarget(ctx);
  if (!target) return { send: false, reason: "复核跳过：拿不到 provider/model" };
  if (!llm?.stream) return { send: false, reason: "复核跳过：没有 llm 服务（ctx.inject(['llm']) 没拿到）" };

  const blocks = [];
  let finish = null;
  try {
    const stream = llm.stream({
      provider: target.provider,
      model: target.model,
      system: REVIEW_SYSTEM,
      messages: [{ role: "user", content: [{ type: "text", text: buildReviewPrompt(body) }] }],
      maxTokens: 200,
      temperature: 0,
    });
    for await (const ch of stream) {
      if (ch?.type === "block-end" && ch.block) blocks.push(ch.block);
      else if (ch?.type === "finish") finish = ch;
    }
  } catch (error) {
    return { send: false, reason: `复核失败：${String(error?.message ?? error).slice(0, 120)}` };
  }

  const kind = finish?.reason?.kind;
  if (kind === "error" || kind === "aborted") {
    return { send: false, reason: `复核失败：${kind}` };
  }
  const text = blocks.filter((b) => b?.type === "text").map((b) => b.text).join("");
  return parseReview(text);
}

export function apply(ctx) {
  // 模型服务：复核要用。跟 bili-eyes 一样用子插件注入拿，直接 ctx.llm 在新版不稳。
  let llm = null;
  try {
    ctx.inject(["llm"], (sub) => {
      llm = sub.llm;
      return () => { llm = null; };
    });
  } catch { /* 没有模型服务也能跑，只是复核会跳过 */ }

  // 1) 会话事件：工具报错 / 命令超时
  ctx.on("session/event", (session, event) => {
    // 顺手记下这一轮用的 provider/model，复核要用
    rememberTarget(session);
    if (!event) return;
    if (event.type !== "tool/result") return;

    // 诊断：不管成没成都记一条，看清 isError / error / content 到底长什么样
    try {
      const m = event?.data?.message;
      const raw = typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? "");
      pushRecent({
        at: Date.now(),
        hasError: event?.data?.error != null,
        errorName: event?.data?.error?.name ?? null,
        isError: m?.isError ?? null,
        contentHead: raw.slice(0, 200),
      });
    } catch { /* 诊断失败不影响主流程 */ }

    // 超时优先：命令失败时 isError 也是 true，describeError 会被先命中，
    // 那样超时永远落进 error → other（图 3），图 1 就出不来。
    const timeoutInfo = describeTimeout(event);
    if (timeoutInfo) {
      latest = timeoutInfo;
      return;
    }
    const errInfo = describeError(event);
    if (errInfo) {
      latest = errInfo;
      return;
    }

    // 注意：这里**不**再清下载状态。
    // 后台任务的 tool/result 会在开跑后立刻回来（"started background job"），
    // 拿它当结束判断会把正在跑的下载提前清掉。结束由 ticker 按文件大小判断。
  });

  // 1.1) 下载：A 基线 —— 从 tool/call 的命令里认出下载，显示「正在下载」
  ctx.on("session/event", (_session, event) => {
    if (!event) return;
    if (event.type !== "tool/call") return;
    const callId = String(event?.data?.callId ?? "");
    pushRecent({
      at: Date.now(),
      type: "call-id",
      callId,
      dataKeys: Object.keys(event?.data ?? {}).join(","),
    });

    const info = describeDownload(event);
    if (info) {
      if (!callId) {
        pushRecent({ at: Date.now(), type: "dl-skip", why: "callId 是空的" });
        return;
      }
      downloads.set(callId, info);
      pushRecent({ at: Date.now(), type: "dl-set", callId, size: downloads.size });
      // 有 URL 就顺手探一次总大小（异步，不挡事件）
      probeTotal(info).catch(() => {});
    }
  });

  // 1.2) 有输出文件时，定时 stat 它算进度（20M/120M）
  //
  // 结束判断**不能靠 tool/result**：命令是后台任务时（`run_in_background`），
  // pwsh 会立刻返回 "started background job ..."，宿主一到 result 就清，
  // 下载明明还在跑却被当成结束了。
  // 所以改成看文件大小有没有停止增长：连续 3 次（3 秒）没变，才算结束。
  let tickCount = 0;
  const ticker = setInterval(() => {
    tickCount += 1;
    // 心跳：每 10 秒记一次，确认定时器真的在跑（诊断用）
    if (tickCount % 10 === 0) {
      pushRecent({ at: Date.now(), type: "tick", count: tickCount, size: downloads.size });
    }
    for (const [callId, info] of downloads) {
      // 没有输出文件（pip/npm 或命令里用变量）：没法看大小，按时间兜底清。
      // 早先这里直接 continue，导致这类记录永远留在列表里。
      if (!info.outFile) {
        if (Date.now() - (info.at ?? 0) > 15000) downloads.delete(callId);
        continue;
      }
      try {
        const size = statSync(info.outFile).size;
        if (size === info.done) {
          info.stall = (info.stall ?? 0) + 1;
          if (info.stall >= 3) downloads.delete(callId);
        } else {
          info.stall = 0;
        }
        info.done = size;
        info.at = Date.now();
      } catch {
        // 文件还没建出来；连续 10 次都没有就放弃
        info.stall = (info.stall ?? 0) + 1;
        if (info.stall >= 10) downloads.delete(callId);
      }
    }
  }, 1000);
  if (typeof ticker.unref === "function") ticker.unref();

  // 2) 资源路由 + 事件轮询
  ctx.inject(["webServer"], (webCtx) => {
    const server = webCtx.get("webServer");

    webCtx.effect(() => server.register({
      kind: "prefix",
      path: PREFIX,
      handler: async (req, res) => {
        if (req.method !== "GET" && req.method !== "HEAD") {
          res.writeHead(405, { Allow: "GET, HEAD" }).end();
          return;
        }
        const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
        if (!pathname.startsWith(`${PREFIX}/`)) {
          res.writeHead(404).end();
          return;
        }
        const file = decodeURIComponent(pathname.slice(PREFIX.length + 1));
        // 只放行 assets 下的普通文件，挡掉 .. 之类
        if (!file || file.includes("..") || file.includes("\\")) {
          res.writeHead(404).end();
          return;
        }
        let bytes;
        try {
          bytes = await readFile(new URL(file, ASSET_DIR));
        } catch (error) {
          if (error.code !== "ENOENT") {
            console.error(`[miku-asset-read] ${file} | ${error.message} | 检查 assets 目录`);
            res.writeHead(500).end();
            return;
          }
          res.writeHead(404).end();
          return;
        }
        const ext = file.slice(file.lastIndexOf(".")).toLowerCase();
        res.writeHead(200, {
          "Content-Type": TYPES[ext] ?? "application/octet-stream",
          "Cache-Control": "public, max-age=3600",
          "X-Content-Type-Options": "nosniff",
          "Content-Length": bytes.length,
        });
        res.end(req.method === "HEAD" ? undefined : bytes);
      },
    }), "miku-theme: assets");

    // 前端来取最近一条错误：取到就清空
    webCtx.effect(() => server.register({
      kind: "exact",
      path: EVENTS_PATH,
      handler: (req, res) => {
        const payload = latest;
        latest = null;
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(payload ?? null));
      },
    }), "miku-theme: error poll");

    // 下载状态：前端轮询这个，返回当前正在下载的列表
    webCtx.effect(() => server.register({
      kind: "exact",
      path: DOWNLOADS_PATH,
      handler: (req, res) => {
        const list = [...downloads.values()].map((d) => ({
          label: d.label,
          done: d.done,
          total: d.total,
          at: d.at,
          createdAt: d.createdAt ?? d.at,
        }));
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(list));
      },
    }), "miku-theme: downloads poll");

    // 表情包索引：前端拿不到目录列表，只能由宿主读一遍 assets/stickers 报给它。
    // 只报文件名，前端自己拼 URL（拼接逻辑在客户端，宿主不管场景语义）。
    webCtx.effect(() => server.register({
      kind: "exact",
      path: STICKERS_PATH,
      handler: async (req, res) => {
        const out = {};
        for (const dir of ["understand", "offwork", "done", "rootcause", "praise", "greet", "latenight"]) {
          try {
            const names = await readdir(new URL(`stickers/${dir}/`, ASSET_DIR));
            out[dir] = names.filter((n) => /\.(gif|png|webp|jpe?g)$/i.test(n));
          } catch {
            out[dir] = [];
          }
        }
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(out));
      },
    }), "miku-theme: stickers index");

    // 表情包复核：前端正则命中后把上下文 POST 过来，宿主跑一次模型判断。
    // 返回 {"send":bool,"reason":"第N条：..."}，前端只认 send。
    webCtx.effect(() => server.register({
      kind: "exact",
      path: REVIEW_PATH,
      handler: async (req, res) => {
        if (req.method !== "POST") {
          res.writeHead(405, { Allow: "POST" }).end();
          return;
        }
        let body = "";
        try {
          for await (const chunk of req) body += chunk;
          if (body.length > 200_000) throw new Error("body too large");
        } catch {
          res.writeHead(413).end();
          return;
        }
        let payload = {};
        try {
          payload = JSON.parse(body || "{}");
        } catch {
          res.writeHead(400).end("bad json");
          return;
        }
        const result = await runReview(ctx, payload, llm).catch((error) => ({
          send: false,
          reason: `复核异常：${String(error?.message ?? error).slice(0, 120)}`,
        }));
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(result));
      },
    }), "miku-theme: meme review");
  });
}
