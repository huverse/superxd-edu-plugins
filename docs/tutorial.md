# 写一个教务插件

先装 Git、Flutter（版本取 superxd.commit 指向的主仓库 CI）、Node.js 24、Python 3、rsync 和 ICU uconv。主仓库使用 Flutter 解析依赖，运行器本身可由 dart run 执行。纯 Dart SDK 还不能独立解析包含 Flutter SDK 依赖的主工程。

1. 克隆仓库并开分支。

    git clone https://github.com/huverse/superxd-edu-plugins.git
    cd superxd-edu-plugins
    git switch -c feat/synthetic-campus

2. 复制模板。

    cp -R template plugins/org.example.campus

编辑 plugins/org.example.campus/manifest.json，把 id 改为 org.example.campus、name 改为「示例学院适配」、maintainers 改为自己的公开昵称。保留合成学校与合成凭据。

3. 下载固定工具并安装依赖。

    source scripts/tools.sh
    (cd "$tools_dir" && flutter pub get --enforce-lockfile)
    npm ci --prefix "$tools_dir/server" --ignore-scripts

4. 跑合成学校，扫描并打包。

    run_tool edu_runner.dart "$PWD/plugins/org.example.campus"
    node "$tools_dir/tool/edu_scan.mjs" "$PWD/plugins/org.example.campus"
    run_tool edu_plugin_pack.dart "$PWD/plugins/org.example.campus" /tmp/synthetic-campus.sxdedu
    bash scripts/check.sh

修改 index.js 和 samples/suite.json，按公开标准完成自己声明的每项能力。样本按顺序列出方法、完整地址、请求体和响应，并写出期望返回值。没有匹配样本时立即报差异字段，运行器不访问学校。成功、验证码、空结果、会话失效、限流要按插件实际协议补场景。不要复制真实教务页面，先人工构造同样的结构和合成字段。

样本环境固定 Date.now 与 Math.random，适合逐字节核对缓存参数。只改变学校配置的投稿放入 schools.json 的 schools 数组，用 catalog: 前缀。初次发布版本和时间由工作流产生。

5. 再运行相同命令，全部通过后提交到自己的 fork 并开 PR。编辑器可引用 types/edu_plugin.d.ts。CI 会用同一个工具钉子检查清单、包、合成样本、网络和危险写法、学校表。维护者审完再合并。

    git add plugins/org.example.campus
    git commit -m "添加合成学校适配"

推送和 PR 在自己的 fork 上完成。example 学校只作练习，提交练习时标明用途，维护者不会把练习直接上架。

青果参考见 [主仓库青果 JS](https://github.com/huverse/SuperXD/tree/main/edu_plugins/kingo)。它使用同一运行器，另有与内置青果的对拍测试。
