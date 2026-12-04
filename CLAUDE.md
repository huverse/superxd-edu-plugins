# 适配仓库

- plugins/ 放真实投稿，template/ 是合成模板且不发布。schools.json 初始空表。
- 所有工具在 superxd.commit 钉住的主仓库中。发布前钉子必须属于主仓库 main。
- template/index.js 示范字段转换、验证码与错误码，samples/suite.json 覆盖全部能力、预期失败与明确空结果。
- samples 全部合成，公开内容不含真实身份与凭据。投稿与发布脚本的规则见 docs/review.md、docs/publishing.md。
- 修改工具去主仓库；修改教程后逐条运行命令。执行真实上传、设置机密、Pages 或中转配置前取得当次授权。
- 本机检查 bash scripts/check.sh、python3 tests/rejections.py；本机发布演练 tests/publish_local.py 使用测试钥、临时目录和回环 HTTP。工作流用 actionlint 核对。
