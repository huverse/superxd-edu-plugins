# 维护者配置

先合并主仓库，再更新适配仓库工具钉子。必须在合并适配仓库初始化 PR 之前完成以下环境、机密、Pages 和规则配置，否则 GitHub 可能自动创建不受保护的同名环境。第一次发布内容和中转 authorized_keys 修改还需当次确认。私钥只从本机文件直接填进 GitHub，不放进 PR、Issue 或聊天。

1. 工具钉子。先合并 SuperXD 的 P5 PR，把 superxd.commit 改成该主仓库 main 的完整40位提交号，再从那个提交复制 types/edu_plugin.d.ts。开发时的分支提交只能用于本机演练。
2. 在 GitHub 仓库 Settings → Environments 新建 publish。Deployment branches and tags 选 Selected branches and tags，只允许 main。Required reviewers 留空，维护者合并 PR 即为发布授权。
3. publish 环境添加五个 Secrets。
- EDU_SIGNING_KEY，维护者本机 ~/.local/share/superxd-signing/content_signing_eduplugin.pem 的完整内容，公钥已在 SuperXD 的 eduplugin-2026-12 受信表登记。
- RELAY_URL，中转 HTTPS 基址，不带结尾斜杠。
- RELAY_SSH_TARGET，专用用户@主机，使用 SSH 默认端口。脚本的远端目录从 edu/ 的受限根开始。
- RELAY_SSH_KEY，下一步专用传输私钥的完整内容。
- RELAY_KNOWN_HOSTS，经维护者可信渠道核对的主机公钥行。不要直接信任未经比对的 ssh-keyscan 结果。
4. 本机生成独立传输钥。执行前确认目标文件不存在，ssh-keygen 遇到已有文件时保留原钥。

    mkdir -p -m 700 ~/.local/share/superxd-signing
    ssh-keygen -t ed25519 -f ~/.local/share/superxd-signing/edu_relay -C superxd-edu-publish -N ''

只把 edu_relay.pub 中的公钥交给部署人员。中转上专用用户的 authorized_keys 增加一行，替换尖括号部分，实际 rrsync 路径先用 command -v rrsync 核对。

    restrict,command="/usr/bin/rrsync -wo /<发布目录>/edu" ssh-ed25519 <公钥内容> superxd-edu-publish

edu/ 归受限用户可写，服务容器只读挂载。rrsync 的 -wo 限制为上传与删除，密钥不提供 shell、端口转发或父目录访问。当前脚本需要删除不再引用的包，因此不加 -no-del。把私钥填到 RELAY_SSH_KEY 后，本机原件继续按维护者备份策略保存。

5. Settings → Pages → Build and deployment → Source 选择 GitHub Actions。使用 publish 环境，主分支限制必须生效。工作流通过官方 upload-pages-artifact/deploy-pages 动作发布。
6. Settings → Rules → Rulesets 为 main 设置 Pull request required 和必需状态「投稿检查」，阻止强推与删除。Settings → General → Pull Requests 只开启 Allow squash merging。
7. 检查 Actions 的运行权限只有本仓库工作流所需的公开源码读取和发布作业 Pages/id-token 权限。不要让 pull_request 作业使用 publish 环境。
8. 主仓库与适配仓库都合并、环境配置完成后，确认首批内容再合并首条真实插件或学校 PR。空目录初始提交会完成检查并跳过对外发布。核对中转和 Pages 返回的目录与包逐字节一致后再告知用户可用。
