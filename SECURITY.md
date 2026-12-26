# 安全与隐私

## 本项目的安全边界

- 用户脚本不加载 `@require` / `@resource`，不执行动态代码（无 eval/new Function），没有遥测。
- 匹配范围只有 `https://ting.xichuanwh.com/*`。答题相关请求只发往 `https://hearing.xichuanwh.com`（站点自己的接口）。
- 登录 token 从当前页面的 `localStorage.getItem('token')` 读取，仅在内存中作为请求头使用；不会写入其它存储，也不会发往第三方。
- v2.2.0 起声明 `GM_getValue` / `GM_setValue` 用来保存可选的大模型 API 配置，声明 `GM_xmlhttpRequest` + `@connect *` 用来测试用户自己填写的 OpenAI 兼容接口地址。
  - 只有在「大模型 API 设置」里填写 API Key 并主动点「测试连接 / 拉取模型」时，才会向 `<所填 Base URL>/models` 发送一次带 `Authorization: Bearer` 的 GET 请求。
  - API 窗口不会发送题目、答案或习传登录 token；当前也不调用大模型生成答案。
  - API Key 保存于本机 Tampermonkey 的脚本存储（按脚本隔离），不是页面 `localStorage`，不会写入仓库、日志或本报告。请像保护其它本机密码一样保护你的浏览器配置文件。
  - 第一次访问新 API 域名时 Tampermonkey 会询问跨源授权；只在你确认接口地址可信时允许。
- 仓库不包含账号、密码、习传 token、cookie、第三方 API Key 或抓包原文。文档截图中的账号标识已被覆盖脱敏。

## 报告问题

如果你发现脚本会把数据发到非 `hearing.xichuanwh.com` 的地址（API 测试除外——它只会去你填的那个地址），或仓库里意外包含凭据，请不要在公开 issue 里贴 token、密码、API Key、账号或原始抓包。

- 优先使用 GitHub 仓库的 **Security → Report a vulnerability** 私密报告
- 或联系仓库维护者，只提供版本号、复现步骤与已脱敏的请求/响应字段名

如果不小心公开了 token 或 API Key，请立刻在对应平台重置/退出登录以使其失效，并检查最近的账号操作记录。

## 使用风险

这是一个未与站点官方合作的第三方用户脚本。自动化提交会改变账号里的学习/作业记录；平台可能更新接口或规则。使用者应自行确认所在平台与学校的规定，风险自负。
