# SuperXD 教务适配

为 SuperXD 提供学校配置与 JavaScript 教务插件。维护者审核 PR 后，main 的发布工作流签名并分发到开发者中转与 GitHub Pages。plugins/ 和 schools.json 目前没有上架内容，template/ 用于离线开发和 CI 自检。

- 从 [教程](docs/tutorial.md) 复制模板并用合成数据跑通。
- [公开接口标准](https://github.com/huverse/SuperXD/blob/main/docs/edu_plugins/platform.md)规定包、请求能力、输出和限制。
- [投稿与审核](docs/review.md)列出检查规则和人工审查项。
- [各系统差异](docs/systems.md)记录有证据的适配情况。
- [AI 提示词](docs/ai-prompt.md)用于辅助开发。
- [维护者配置](docs/setup.md)说明分支保护、签名环境、受限传输和 Pages。
- [发布与恢复](docs/publishing.md)说明保留、失败恢复和本机演练。

工具统一从 superxd.commit 指向的 SuperXD 提交加载，类型声明从同一提交生成。项目用 GPL-3.0，模板单独为 MIT，投稿插件须在清单和 LICENSE 标明标准允许的许可。维护者昵称公开，不提交真实账号、电话、学号、姓名或原始教务页面。
