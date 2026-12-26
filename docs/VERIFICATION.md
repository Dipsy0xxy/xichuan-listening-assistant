# 验收记录（已脱敏）

- 日期：2026-12-26
- 版本：userscript **v2.2.0**
- 环境：Microsoft Edge / Tampermonkey 5.5.1，已登录的测试账号
- 站点：`https://ting.xichuanwh.com/`
- 范围：一个进行中的听力作业任务，共 36 篇；全部为「选择题」；验收开始时 36 篇均未完成
- 原则：文档不包含账号、昵称、学校、token、cookie 或原始抓包；截图已覆盖账号标识

## 结论

「作业列表勾选篇目 → 一键全自动提交 → 状态更新」已经在真实任务上端到端跑通。为了验证接口/计分/状态持久化，**实际提交了 3 篇**。刷新后站点显示：

- 已完成 **3 / 36**
- 周任务 **3 / 3 篇**
- 学习效率 **100 / 100**
- 正确率 **100%**
- 剩余 **33 篇未提交**（用于测试「全选未完成」和「清空选择」，没有点开始）

三篇均返回 `code` 为真，单篇响应包含 `本次得分：10分，正确率：100%`。

> **追加（v2.1.2）**：初轮验收后，测试任务剩下 33 篇也以选择题完成，变为 36/36 已完成。随后为「每一篇单独选择题型」补了填缝/听写的真实验证，并加了每行题型下拉；平台对已完成篇目返回「请不要重复作答」，因此逐篇混合题型的批量路径还要等未完成任务才能端到端验证。这是随 v2.2.0 发布时保留的已知验证缺口。

> **追加（v2.2.0）**：按要求加了「大模型 API 设置」窗口。它只负责把接口地址/Key/模型保存到 Tampermonkey 存储及测试 `/models` 连接，不参与站点标准答案自动提交。先以本地 mock 做过验证；后用用户提供的 DeepSeek Key 连接 `https://api.deepseek.com/v1/models` 成功，见用例 16–17（报告不记录 Key）。

## 接口依据

以下字段名来自站点前端自己的回调/提交组件与页面实际响应，不是猜测。

### 作业列表

`GET https://hearing.xichuanwh.com/api/student/workList?page=1&pageSize=100&task_id=<taskId>`

`data.list[]` 关键字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 任务内记录 id（脚本用它作勾选的稳定 key） |
| `wid` | 文章 id，传给详情接口的 `id` |
| `tid` | 任务 id |
| `type` | 0=选择题；本任务 36 篇均为 0 |
| `grade` | 「一级听力」「二级听力」等 |
| `question_type` | 题型中文名 |
| `status` | 0=未做，1=已完成 |
| `title` | 篇名 |

### 详情答案

`GET /api/listen/detail?id=<wid>&student_id=0`

`data.test`：

- `test["0"]`：4 个题目对象；`id` 为题目 id，`answer` 为标准答案字母（如 `"C"`）
- `test["1"].answer`：逗号分隔的填空标准答案
- `test["3"].body`：听写参考原文

### 提交 payload

`POST https://hearing.xichuanwh.com/api/listen/submit`

```json
{
  "body": { "<题目id>": "C" },
  "w_id": "<文章id>",
  "type": 0,
  "level": "<详情返回的 grade>",
  "time": 1760000000,
  "category": "2",
  "is_task": "1",
  "task_id": "<taskId>"
}
```

选择题 `body` 为题目 id → 字母；填空为答案数组；听写为原文字符串。
`category` 使用作业列表前端在跳转文章详情时生成的 `2`；`is_task=1`、`task_id` 来自作业列表查询参数。

## 端到端用例

| # | 操作 | 实际结果 | 结果 |
| --- | --- | --- | --- |
| 1 | v2.0.0 在作业列表勾选第一篇 → `开始全自动（1 篇）` | 进度 `全自动完成：成功 1 / 共 1`，该行「提交成功」；重新拉取接口后未完成 35 / 已完成 1 | 通过 |
| 2 | 打开 Lunchtime Dilemma → `⚡ 自动作答并提交当前题型` | 提示 `已提交选择题：本次得分：10分，正确率：100%`；之后剩余 34 / 已完成 2 | 通过 |
| 3 | v2.0.1 勾选 Keeping a Diary for Your Health → `开始全自动（1 篇）` | 成功 1/1；刷新后周任务 3/3、已完成 3/36、正确率 100%、用时 38 | 通过 |
| 4 | v2.0.1 点 `全选未完成 (33)` | 面板 `已勾选 33 篇`，开始按钮 `开始全自动（33 篇）` | 通过 |
| 5 | 点 `清空选择` | `已勾选 0 篇`，开始按钮禁用；未提交这 33 篇 | 通过 |
| 6 | 刷新页面后检查已提交篇目 | 对应 3 篇显示「已完成」，复选框禁用；剩余 33 篇可选择 | 通过 |
| 7 | 非作业文章 Robot Teacher，URL `type=1`，点单篇自动提交 | `已提交填空题：本次得分：10分，正确率：100%`（文案为当时版本；现已统一为「填缝题」） | 通过 |
| 8 | 非作业文章 Girls Do Better at School，点站点「听写题」标签后点单篇自动提交 | `已提交听写题：本次得分：10分，正确率：100%` | 通过 |
| 9 | 在已完成的 Only Half… 详情里选填缝题再提交 | `提交失败（填缝题）：请不要重复作答`，确认平台不允许已完成篇目重做 | 记录限制 |
| 10 | URL `type=0` 打开已完成的 Girls Do Better…，点站点「填缝题」标签，再点单篇提交 | 返回 `提交失败（填缝题）：请不要重复作答`；说明 v2.1.2 已能按站点实际高亮标签识别「填缝题」，而不是误发选择题 | 通过（识别/类型正确） |
| 11 | v2.1.2 打开作业列表 | 36 行每行都出现 `ComboBox`（题型：标题；当前值「选择题」），全部为 disabled（因为任务已完成，不能重复）；说明选型 UI 已渲染，但未能在未完成篇目上走真实批量 | UI 已确认；批量待下个任务 |
| 12 | v2.2.0 点标题栏 `API` | 打开「🔑 大模型 API 设置」：预设、接口地址、API Key、模型名、保存/测试/清除/关闭均出现 | 通过 |
| 13 | 填本地 mock 地址与 dummy Key → `保存配置` | 提示「已保存配置（API Key 已保存到 Tampermonkey 存储）」；刷新页面重开仍读回相同地址/模型/Key（密码框） | 通过 |
| 14 | `测试连接 / 拉取模型` | Tampermonkey 跨源提示点「允许一次」后：`连接成功：127.0.0.1:8768 · 检测到 2 个模型`；模型名框有模型候选 | 通过（本地 mock） |
| 15 | `清除保存的配置` 后刷新重开 | 地址恢复 `https://api.deepseek.com/v1`、模型 `deepseek-chat`、API Key 为空，无残留 dummy 配置 | 通过 |
| 16 | 填真实 DeepSeek Key → `测试连接 / 拉取模型` | Tampermonkey 对 `api.deepseek.com` 的跨源确认选「总是允许此域名」→ `连接成功：api.deepseek.com · 检测到 2 个模型` | 通过（真实 DeepSeek） |
| 17 | `保存配置` → F5 → 重开 API 窗口 → 再点测试 | Base URL/模型仍在、Key 以密码框恢复；再次 `连接成功：api.deepseek.com · 检测到 2 个模型`（无需重输 Key） | 通过 |

### v2.1.2 逐篇题型实现（代码层）

- `batch.chosenTypes[任务记录 id]` 保存每行的选择题型，默认取作业列表原 `type`；改变某行下拉只影响该行。
- 「开始全自动」时 `chosenTypeFor(task)` 按行读取题型，传给 `submitWorkItem(task, chosenType)`；请求的 `type`、答案 `body` 形态（选择对象 / 填缝数组 / 听写原文）随所选题型变化，日志与成功统计也带题型。
- 纯函数单测 `scripts/test-payloads.mjs` 覆盖三种 payload 和逐篇题型查找，`npm run check` 通过。
- 作业列表表头的已选汇总会分别显示「选择题 N · 填缝题 N · 听写题 N」。

### v2.2.0 API 设置窗口实现

- `GM_getValue` / `GM_setValue` 仅存一个 JSON 配置 `xlr-api-settings-v1`；不写页面 localStorage，不打印 API Key。
- 接口测试用 `GM_xmlhttpRequest` 的 `GET <BaseURL>/models`，带 `Authorization: Bearer <key>`；不发送题目/答案。
- 预设：DeepSeek、OpenAI、硅基流动、阿里云百炼、OpenRouter、自定义；默认 DeepSeek + `deepseek-chat`。
- 先用本地 `127.0.0.1:8768` mock 验证，已清除 dummy 并停止 mock；后用真实 DeepSeek Key 验证成功，该 Key 仅保存在本机 Tampermonkey 的脚本存储，不写入本报告/仓库。
- Tampermonkey 首次访问新域名会弹出跨源确认（已验证可点「允许一次」）。`@connect *` 仅用于用户自定义接口，未测试时不发外网请求。

### 关于 time / 用时

第一次实现（v2.0.0）在提交瞬间取当前 Unix 秒作为 `time`。站点随后显示 `用时 -2`，统计 `workGradeStatistics.avg_time=-2`。
站点原组件是在页面加载时取 `Math.floor(Date.now()/1000)` 并随提交发送，服务器按它与当前时间的差计算用时。
v2.0.1 改为 `Math.floor(Date.now()/1000) - 120` 后，第三篇成功提交，刷新后「用时 38」（三次平均；前两次仍是旧值），学习时间分布中选择题也为正值。

## 截图

- `docs/images/worklist-checked.png`：勾选 33 篇的效果（已覆盖账号信息）
- `docs/images/worklist-progress.png`：刷新后进度 3/36、剩余 33 可勾选
- `docs/images/batch-success.png`：批量提交成功提示（v2.0.1 第三次调用的即时状态，站点顶部数据在刷新前仍是上次的）
- `docs/images/detail-panel.png`：文章页参考答案与单篇提交按钮
- `docs/images/tampermonkey.png`：安装列表检查（截图时本脚本为 v2.0.1；之后已升级到 v2.2.0，列表仍只有原 U 校园助手与本脚本）
- `docs/images/worklist-types.png`：v2.1.2 作业列表——每行右侧都出现题型下拉（当前任务已全部完成，因此置灰）
- `docs/images/api-settings.png`：v2.2.0 的大模型 API 设置窗口（默认 DeepSeek 预设，Key 为空已脱敏）

## 未验证 / 限制

- 选择题、填缝题、听写题的单篇真实提交均已验证；但「作业列表按每行所选题型批量混合提交」还需要在未完成任务上验证（当前 36 篇已全部完成，平台拒绝重复作答）。
- 专四/雅思/考试页面未专门测试。
- 批量提交后页面顶部统计需刷新后才变；助手面板本身会重新读取接口。
- 停止只能在当前请求结束后生效；已经发出的提交不可撤销。

## 清理

- 所有临时探查脚本、local server、下载的站点 bundle、临时 token、原始截图已删除
- Tampermonkey 中只保留原本的 `UnipusAI-Helper` 与本项目 v2.2.0
- 环境端口 8766/8767 不再监听
