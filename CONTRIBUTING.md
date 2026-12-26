# 贡献指南

欢迎提交 issue 和 pull request。

## 提交 issue 前

1. 确认用的是本仓库**最新版本**的 userscript，并在 Tampermonkey 已启用
2. 尝试刷新页面、在「任务管理 → 作业列表」重新进入
3. 搜索已有 issue
4. 不要在 issue、截图或日志里放 token、密码、账号、姓名、学校、手机号或带这些信息的整页截图

## 开发与检查

- 脚本为单文件：`userscript/xichuan-listening-assistant.user.js`
- 版本号在 `package.json` 与 userscript 的 `@version` 必须一致
- 修改后运行：

```bash
npm run check
```

该命令使用 Node.js 18+ 自带的模块，没有第三方 npm 依赖：检查元数据、版本一致性、JS 语法、允许的 URL、未使用远程代码，以及必要文档/截图是否存在。

## Pull Request

- 从你自己的 fork 开分支，改动尽量聚焦
- 描述变更动机、测试范围、已知限制
- UI 文案、图片、文档保持中文；代码注释可以中文/英文
- 不要提交 `node_modules/`、`.env`、原始抓包、含个人信息的截图或本地 `_dev/` 目录
- 如果改了提交 payload / 接口路径，请附上字段级别说明（**不要附真实 token**）

## 行为准则

友善交流，对事不对人；不提交可用于追踪或伤害他人的个人信息。
