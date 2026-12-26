# 习传听力助手 · Xichuan Listening Assistant

[![version](https://img.shields.io/badge/version-2.2.0-0f766e)](CHANGELOG.md)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-userscript-ff7b00)](https://www.tampermonkey.net/)

一个只匹配 `https://ting.xichuanwh.com/*` 的 Tampermonkey 用户脚本：为习传英语听力提供**参考答案面板**，并在作业列表增加**勾选篇目 → 全自动作答并提交 → 显示进度**的批量自动化。

> 非官方第三方项目，与习传英语听力无隶属关系。脚本只调用网页前端本身使用的站点接口，不提供任何服务端、不收集任何数据。请阅读[使用与合规提示](#使用与合规提示)后再使用。
>
> 📖 **图文使用指南：[docs/USAGE.md](docs/USAGE.md)** ｜ 🧪 **真实验证记录与限制：[docs/VERIFICATION.md](docs/VERIFICATION.md)**
>
> v2.2.0 已知验证缺口：单篇三种题型均已真实验证；作业列表「逐篇独立题型」的混合批量路径仍待下一批未完成任务端到端验证。

> ### ⚠️ 先安装篡改猴（Tampermonkey），这不是下载就能直接运行的软件
>
> 1. 在**电脑版 Edge / Chrome** 安装 [Tampermonkey（篡改猴）扩展](https://www.tampermonkey.net/)。
> 2. 登录 `https://ting.xichuanwh.com/`，再打开下面的 **Raw 安装链接**，在 Tampermonkey 的安装页点「安装」：
>    <https://raw.githubusercontent.com/Dipsy0xxy/xichuan-listening-assistant/main/userscript/xichuan-listening-assistant.user.js>
> 3. 刷新习传听力页面，右下角会出现「🎧 习传听力参考」按钮。
>
> 手机浏览器一般不能使用篡改猴脚本，请用电脑。还没装篡改猴的人只需要先看这三步；已经装了的人直接点第 2 步的安装链接。

![作业列表右侧面板：每篇有勾选框和独立的题型下拉（选择题/填缝题/听写题）](docs/images/worklist-types.png)

*截图已脱敏（账号名、头像、学校信息已覆盖）。*

## 功能

- **参考答案面板**：题目页自动展示站点详情接口返回的选择题答案、中文解析、听写原文；可复制；可刷新/收起。
- **作业勾选**：作业列表右侧悬浮面板列出全部篇目和完成状态，逐条勾选，或使用「全选未完成」「一级未完成」「二级未完成」「清空选择」。
- **每篇独立选题型**：每个勾选项右侧有一个下拉：`选择题` / `填缝题` / `听写题`。默认沿用该篇原作业题型，可逐篇改成不同题型。已选条数的统计会按这三类分别显示。
- **全自动完成**：点「开始全自动（N 篇）」后逐篇：按该行所选题型读取该篇标准答案 → 调用站点提交接口 → 重新拉取列表状态。显示进度条、当前题型/篇名、成功/失败计数和日志。
- **可停止**：点「停止」会在当前这一篇提交结束后停下；已提交篇目不会回滚。
- **单篇一键提交**：在文章题目页点「⚡ 自动作答并提交当前题型」，按网页当前题型（选择题 / 填缝题 / 听写题）提交该篇。
- **大模型 API 设置窗口**：标题栏的 `API` 按钮可打开预设接口（DeepSeek/OpenAI/硅基流动/阿里云百炼/OpenRouter/自定义）、接口地址、API Key、模型名，支持显示/隐藏 Key、保存、测试连接/拉取 `/models`、清除配置。
- **不依赖外部模型就能答题**：核心的参考答案/自动提交只走站点自己的接口；不填 API 也能正常用，未点测试时不会发外部请求。
- **SPA 适配**：文章列表 → 题目页 → 作业列表之间的站内切换会自动更新面板。

![刷新后：已完成 3/36，剩余 33 篇可勾选](docs/images/worklist-progress.png)

## 安装

### 前置

- Microsoft Edge / Chrome 等 Chromium 浏览器
- [Tampermonkey](https://www.tampermonkey.net/)（验收环境为 5.5.1）
- 已在 `https://ting.xichuanwh.com/` 登录

### 方式一：从 GitHub Raw 地址安装

直接打开下面的 Raw 地址，Tampermonkey 会弹出安装页：

```text
https://raw.githubusercontent.com/Dipsy0xxy/xichuan-listening-assistant/main/userscript/xichuan-listening-assistant.user.js
```

确认后生效。也可以在 [GitHub 仓库](https://github.com/Dipsy0xxy/xichuan-listening-assistant) 里点 `userscript/xichuan-listening-assistant.user.js` → Raw。

### 方式二：从本仓库手动安装

1. 打开 Tampermonkey 仪表盘 → 「添加新脚本」
2. 用 [userscript/xichuan-listening-assistant.user.js](userscript/xichuan-listening-assistant.user.js) 的全部内容替换编辑器内容并保存
3. 刷新习传听力页面

安装后到「已安装脚本」确认版本为 **2.2.0**、状态为启用。也可以把 `.user.js` 文件拖入浏览器由 Tampermonkey 接收。
本版声明了 `GM_getValue` / `GM_setValue`（保存 API 配置）和 `GM_xmlhttpRequest`（可选连接测试，`@connect *` 支持自定义地址）；首次测试一个新域名时 Tampermonkey 会弹「用户脚本试图访问跨源资源」，按需选择「允许一次/总是允许」即可。

## 使用

### 批量完成作业

1. 登录 `https://ting.xichuanwh.com/` → 右上角头像 →「个人中心」→ 左侧「任务管理」→ 找到任务 →「去完成」→ 进入「作业列表」。
2. 页面右侧出现 **「🎧 习传听力 · 全自动作业」** 面板。每行有复选框、篇名、原作业题型、状态，以及右侧的**题型下拉**（默认原题型）。
3. 勾选要做的篇目，或点击快捷按钮：
   - `全选未完成 (N)`：勾选所有未完成篇目
   - `一级未完成 (N)` / `二级未完成 (N)`：按级别勾选
    - `清空选择`：清空当前勾选
    - 每勾选一篇，可按自己的计划把该行右侧的题型改成 `选择题` / `填缝题` / `听写题`；不同篇可以选不同题型
4. 点 **`▶ 开始全自动（N 篇）`**。之后不需要手动操作：
   - 逐篇读取标准答案并提交
   - 顶部显示进度条与当前正在提交的文章
   - 成功后该篇变为「已完成」；失败会记录在「运行日志」里并继续后续篇目
5. 完成后提示 `全自动完成：成功 N / 共 M`。站点顶部统计在刷新页面后更新；助手面板会自行重新拉取最新状态。

> **注意**：点「开始全自动」会真实提交所选篇目的答案，并写入账号的作业/周进度。请确认勾选范围。运行期间不要刷新或关闭页面。

### 单篇题目

从文章列表或作业列表打开任意文章，右侧为「参考答案 + 自动作答」面板：

- 选择题：正确答案绿色高亮，可展开解析、答案速览
- 填缝题：按空号列出参考答案
- 听写：参考原文
- 底部 **`⚡ 自动作答并提交当前题型`**：向当前文章提交网页当前选中的题型
  - 选择：`{题目id: 答案字母}`
  - 填缝：按题号顺序的答案数组
  - 听写：原文
- 提交成功后会显示本次得分/正确率（实测为 `本次得分：10分，正确率：100%`）

> 单篇提交按网页当前蓝色高亮的题型判断，而不是按参考面板里你正在浏览的标签。

### 大模型 API 设置窗口

1. 点面板标题栏的 **`API`** 按钮，面板切换到「🔑 大模型 API 设置」。
2. 可选择预设（默认 DeepSeek），或填任意 OpenAI 兼容接口的 Base URL（填到 `/v1`，不要带 `/chat/completions`）。
3. 填写 `API Key`（默认密码框，可点「显示」切换）和模型名。
4. 点 **`保存配置`**：写入本脚本的 Tampermonkey 存储（`GM_setValue`），刷新页面后仍在。
5. 点 **`测试连接 / 拉取模型`**：`GM_xmlhttpRequest` 发 `GET <BaseURL>/models`，成功显示 `连接成功：<host> · 检测到 N 个模型`；模型名输入框会列出检测到的模型供选择。
6. `清除保存的配置` 会清空已保存的 Key/自定义地址并恢复默认值；`关闭` 回到题目/作业面板。

> API Key 只保存在本机浏览器 Tampermonkey 的脚本存储中，不写入仓库、不写日志、不随代码分发。本窗口目前只做配置保存和连接测试，**尚未把大模型接入答案生成**；自动答题仍然使用站点返回的标准答案。测试新域名时若 Tampermonkey 弹跨源访问确认，按需允许；不要把 Key 贴到 issue/截图里。

![大模型 API 设置窗口](docs/images/api-settings.png)

## 工作方式

```text
作业列表 #/worklist?task_id=...
        │  GET /api/student/workList?page=1&pageSize=100&task_id=...
        │  得到每篇: id, wid, title, grade, type, status
        ▼
   在面板中勾选 → 为每一行选择题型（选择 / 填缝 / 听写）
        ▼
   点击「开始全自动」
        │  对每个勾选篇目：
        │    GET /api/listen/detail?id=<wid>&student_id=0
        │    → 取 test["0"/"1"/"3"] 的标准答案
        │    POST /api/listen/submit
        │    等待返回 code 为真 → 该篇 status=1
        ▼
   重新拉取 workList 状态并更新界面
```

- 所有请求使用当前页面自己的 `localStorage.token`（`token` 请求头），访问 `https://hearing.xichuanwh.com` 的站点接口。
- 不向任何第三方发送数据，不保存答案或 token 到其它位置，不 `eval` 远程代码，无遥测。
- 选择题 `body` 为 `{ "1640": "C", ... }`；填缝 `body` 为答案数组；听写 `body` 为原文。
- 提交 payload 与站点 `ChooseCompontent` / `DictationCompontent` 组件提交时一致：`w_id, type, level, time, category, is_task, task_id`。
- `time` 为会话开始时间戳（供站点计算「用时」）；脚本取当前时间 − 120 秒，避免客户端/服务器时钟偏差导致负数用时。

## 限制与未验证项

- **单篇真实提交已覆盖三种题型**：选择题 10/10（作业内一篇）、填缝题 Robot Teacher 10/10、听写题 Girls Do Better at School 10/10（后两篇是非作业文章，未改变作业进度）。
- **批量逐篇混合题型尚待验证**：当前 36 篇作业已经全部完成，站点已不再允许重复作答。v2.1.2 的「每行独立题型 + 批量按各自题型提交」路径代码和纯函数单测已就绪，但还需要等未完成任务时做一次真实端到端验证。这是 v2.2.0 的已知验证缺口，已在使用指南和验证记录中说明。
- **API 窗口**：先用本地 OpenAI 兼容 mock 验证保存→刷新后仍在→测试成功→模型列表→清除并恢复默认；随后用真实 **DeepSeek** Key 测试成功：`连接成功：api.deepseek.com · 检测到 2 个模型`，保存后刷新重开仍可连接。Key 只保存在本机 Tampermonkey 存储，不在仓库/文档中。它不参与官方答案自动提交。
- 专四听力、雅思听力、考试等页面的特殊结构未专门适配/验证；脚本只匹配 `ting.xichuanwh.com` 的文章详情与作业列表。
- 作业列表接口没有正式文档，依赖为站点前端代码使用的接口；若站点改版需更新。
- 仅根据接口返回的字段展示/提交，不保证长期有效，也不保证成绩/评语。
- 页面顶部统计是组件挂载时取的，批量提交后需要刷新页面才显示新数值（助手面板会自行更新）。
- 生成的截图来自测试时页面，已覆盖个人信息；仓库不含账号、cookie 或 token。
- 发布前未在 Firefox + Violentmonkey / Greasemonkey 上测试。

## 开发

需要 Node.js 18+（仅用于静态检查/逻辑测试，没有 npm 依赖）：

```bash
npm run check
```

它会检查 userscript 的元数据、版本与 `package.json` 一致性、语法、关键入口函数、不允许出现的远程代码/字面量 token，并用合成数据测试三种题型的提交 payload 与每行独立题型查找。

仓库结构：

```
.
├─ .github/                  CI 与 issue 模板
├─ docs/
│  ├─ VERIFICATION.md        真实验收记录（已脱敏）
│  ├─ USAGE.md               图文使用指南
│  └─ images/                README 截图
├─ scripts/
│  ├─ check-userscript.mjs     元数据/语法/范围检查
│  └─ test-payloads.mjs        三种题型 payload + 逐篇题型选择的单元测试
├─ userscript/xichuan-listening-assistant.user.js   最终用户脚本
├─ CHANGELOG.md
├─ CONTRIBUTING.md
├─ SECURITY.md
├─ LICENSE
└─ package.json
```

## 项目地址

- GitHub 仓库：<https://github.com/Dipsy0xxy/xichuan-listening-assistant>
- 安装脚本（Raw）：<https://raw.githubusercontent.com/Dipsy0xxy/xichuan-listening-assistant/main/userscript/xichuan-listening-assistant.user.js>
- 本地仓库使用 `main` 分支，发布标签为 `v2.2.0`；GitHub Actions 的 `check` 工作流会运行元数据/语法/单元测试。

发布新版本时：更新 `userscript/...user.js` 与 `package.json` 的版本，运行 `npm run check`，提交后用 `git tag v2.2.0 && git push --tags`，再在 GitHub Releases 里发布说明。

发布前检查：仓库无真实 token/账号/API Key；截图已脱敏；Raw 链接可被 Tampermonkey 识别安装。

## 贡献

欢迎 issue/PR：先看 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [SECURITY.md](SECURITY.md)。提交前运行 `npm run check`。请勿把账号 token、手机号、真实姓名/学校、未脱敏截图或抓包里的个人字段提交到公开仓库。

## 使用与合规提示

本项目仅用于个人学习、研究和已授权环境中的技术交流。自动提交会改变你的作业/课程平台记录；平台规则、学校要求和账号风险由使用者自行确认和承担。请遵守习传英语听力用户协议及所在学校规定，不要用于替他人作答、售卖或未经授权的批量操作。作者不对使用本脚本产生的任何后果负责。

## License

[MIT](LICENSE)
