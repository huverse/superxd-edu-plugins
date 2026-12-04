# 发布与恢复

发布工作流只在 push 到 main 时运行，使用 publish 环境，concurrency 串行且不取消在途发布。工具提交取 superxd.commit，Flutter 版本读取该提交的主仓库 CI，Node.js 24。ICU 固定 76.1 源码和 SHA-256，scripts/icu.sh 编译在 .tools/icu；本机系统 ICU 可能不同，要复现签名产物请使用同一个脚本并把 .tools/icu/bin 放到 PATH。

发布计算 version=上一份+1，publishedAt 取合并提交的 UTC 时间。清单内容相同时只核对已发布内容并跳过。没有任何学校和插件的第一次初始化跳过发布，模板不进入发布包。

脚本顺序为 prepare、relay、Pages官方部署动作、verify、prune。先上传哈希命名的包，再由 rsync 的临时文件重命名替换目录。Pages 产物包含新旧两份目录引用的在架包（下架版本的标记永久结转在目录里，其包文件不再要求保留），部署同时移除更老及已下架的包文件；中转在两边公网核对成功后才清理。每次暂存都在 build/publish 中，重跑前删除该暂存目录。

中转目录已更换但 Pages 失败时，重跑相同提交会保持目录版本，用公开 Pages 的旧目录恢复在架保留集再补部署。公网核对失败不会取得 verified 标记，也不会执行中转清理。若中转在架旧包已被人为删除，脚本停止，需先恢复缺失的在架包；人工删掉已下架版本的包不会阻塞发布。流水线内不会使用 shell 回滚旧目录。

本机演练命令如下，只使用固定测试钥和临时目录、本机 HTTP 服务。

    SUPERXD_TOOLS=/path/to/SuperXD python3 tests/publish_local.py /tmp/edu-publish-evidence

演练验证空表跳过、同输入同输出、无变化不发布、镜像失败后的重跑、版本递增、新旧两份包保留、核对失败。正式客户端不信任演练目录。生产发布不得设置 LOCAL_RELAY、LOCAL_PAGES。

故障时可使用主仓库 tool/edu_publish.sh 由维护者在本机应急签名上传。应急操作须单独授权，并对照两边当前目录处理；应急脚本的旧路径不自动部署 Pages。
