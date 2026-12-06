# 写一个教务插件

先装 Git、Flutter（版本取 superxd.commit 指向的主仓库 CI）、Node.js 24、Python 3、rsync 和 ICU uconv。主仓库使用 Flutter 解析依赖，运行器本身可由 dart run 执行。纯 Dart SDK 还不能独立解析包含 Flutter SDK 依赖的主工程。

## 准备自己的仓库

在 [适配仓库](https://github.com/huverse/superxd-edu-plugins)右上角点 Fork，建立自己的副本。将下面 YOUR_ACCOUNT 换成你的 GitHub 用户名。这份教程与脚本在主仓库、适配仓库的 P5 PR 合并后才出现在 main。

    git clone https://github.com/YOUR_ACCOUNT/superxd-edu-plugins.git
    cd superxd-edu-plugins
    git remote add upstream https://github.com/huverse/superxd-edu-plugins.git
    git switch -c feat/synthetic-campus
    cp -R template plugins/org.example.campus

编辑 plugins/org.example.campus/manifest.json，把 id 改为 org.example.campus、name 改为「示例学院适配」、maintainers 改为你的公开昵称。先保留合成学校和样本。

    source scripts/tools.sh
    (cd "$tools_dir" && flutter pub get --enforce-lockfile)
    npm ci --prefix "$tools_dir/server" --ignore-scripts

这些命令要在同一个 Bash 终端执行。tools_dir 来自 scripts/tools.sh，工具提交始终按 superxd.commit 核对。

## 先跑模板

    run_tool edu_runner.dart "$PWD/plugins/org.example.campus"
    node "$tools_dir/tool/edu_scan.mjs" "$PWD/plugins/org.example.campus"
    run_tool edu_plugin_pack.dart "$PWD/plugins/org.example.campus" /tmp/synthetic-campus.sxdedu
    bash scripts/check.sh

模板学校用 result、student、semesters、rows 等自己的字段。index.js 将这些字段转换成 SuperXD 契约，演示周次字符串转数组、表单登录、验证码返回、错误码映射与明确无课。

samples/suite.json 有四个独立场景，依次是全部七项能力成功、验证码与错误密码、会话失效与限流、明确无课。每个场景新建适配，场景中的调用共用 session 和 Cookie。不要把未知响应当作无课。

运行器会列出每个场景、步骤和结果，预期失败写 expectedFailure，最后 result=ok 才表示整体成功。扫描写 result=ok，打包写 result=ok 和字节数，check.sh 最后的 result=ok 表示投稿检查完成。Dart 自己的 Running build hooks 属于 SDK 构建阶段；若出现 File modified during build，请等待并按退出码判断，命令未成功就重新运行，不删日志来掩盖失败。

## 修改协议时必须知道的规则

- 输出按[第10节数据契约](https://github.com/huverse/SuperXD/blob/main/docs/edu_plugins/platform.md#10-数据契约-v1p3-定稿与-domain-的-eduadapter-数据类型一一对上)，宿主调用按[第11节](https://github.com/huverse/SuperXD/blob/main/docs/edu_plugins/platform.md#11-宿主能力-v1p3-定稿脚本里能用的全部东西)，合成样本按[第16.2节](https://github.com/huverse/SuperXD/blob/main/docs/edu_plugins/platform.md#162-合成样本格式)。
- 每个 sxd.http.request 就地提供对象，url、method、purpose 必须能静态确定。可使用字符串常量、当前词法作用域内已定义的 const 常量引用、sxd.school.origin 加固定路径；同一个 const 名字不能在 index.js 中重复定义。sxd 的成员必须直接写 sxd.http.request(...)、sxd.fail(...)、sxd.school.origin 等属性访问与调用，解构、赋别名或下标访问会被扫描拒绝。call(path, form) 这类通用请求函数同样会被拒绝，模板把 checked(response) 做成共用函数，各请求仍就地写。
- network 的 pathPrefix 与 pacing 的 pathPrefixes 按路径段匹配：发往 $school 的请求先去掉学校地址的基础路径再比（如学校地址为 https://jw.example.edu/jwweb 时，前缀 /api/ 对应 /jwweb/api/），发往写死来源的按完整路径比；以 / 结尾按字符串前缀，不以 / 结尾只匹配相等或紧跟 / 的路径（/auth 匹配 /auth 与 /auth/x，不匹配 /authorize）。
- requests 按真实执行顺序，精确匹配 method、完整 url 和 body。body 没内容时写空字符串。多余、缺失或不同的请求都失败，错误指出请求序号、字段与第一个不同字符位置。
- 表单用 body: {form: {user: account, password, captcha}, charset: 'utf-8'}。键顺序按 JavaScript 对象枚举顺序（整数键先按数值排列，其余按插入顺序），默认 utf-8；可指定 gbk。每个键和值分别编码后用 = 和 & 拼接，空格编码为 %20，不是 +。例如 {semester: '2026-0', note: 'a b+'} 变成 semester=2026-0&note=a%20b%2B。字符串 body 则原样发送。
- 样本中所有 JSON 与表单正文的身份字段（name、teacher、className、loginId、account、password、user、username、student、studentId 等，含学期名和课程名）以及 HTML 正文中的「姓名：」「学号：」等标签值，非空时都要含 synthetic、example、合成、示例等标记。因此用「示例2026秋」、synthetic-wrong，不能只写「2026秋」或 wrong。审核扫描同时检查响应 JSON、表单正文、HTML 正文和 base64 解码文本。学校特有的缩写字段仍由维护者人工核对合成性。
- 手机号、18位身份证号形状及 HTML 中的8–12位学号形状会拒绝。错误不会回显这类值。请求差异预览最多240字符，常见凭据字段会被掩码，长度与差异位置按原文计算。
- failure 写宿主分类，expect 写完整成功输出，两者二选一。下表是脚本错误与样本的对应关系。

| 插件抛出 | 样本 failure |
| --- | --- |
| INVALID_CREDENTIALS | invalidCredentials |
| ACCOUNT_LOCKED | accountLocked |
| CAPTCHA_REQUIRED | captchaRequired |
| CAPTCHA_WRONG | captchaWrong |
| SESSION_EXPIRED | sessionExpired |
| RATE_LIMITED | rateLimited |
| PAGE_CHANGED | pageChanged |
| NOT_AVAILABLE | notAvailable |
| UNSUPPORTED | unsupported |

例如插件 throw sxd.fail('SESSION_EXPIRED')，对应调用样本写 "failure": "sessionExpired"。宿主发现不合法输出也报 pageChanged；越界调用、预算耗尽等宿主拒绝报 failed。失败场景不能替代每项声明能力必须至少有一次成功的样本。方法名 login 对应 password 能力，refreshCaptcha 对应 captcha 能力。

## 提交 PR

反复运行上面的四条命令，确认输出与退出码。编辑器引用 types/edu_plugin.d.ts。只改变内置青果学校配置时向 schools.json 的 schools 数组添加 catalog: 编号，options 的白名单见公开规范。目录版本和时间由工作流生成。

    git add plugins/org.example.campus
    git commit -m "添加合成学校适配"
    git push -u origin feat/synthetic-campus

在自己的 fork 页面点 Compare & pull request，base 选 huverse/superxd-edu-plugins 的 main，head 选自己的 feat/synthetic-campus。等待「投稿检查」通过，并按[审核清单](review.md)说明证据。维护者审完代码才合并，合并即签名发布许可。合成练习标明用途，不能把练习直接上架。

青果参考见 [主仓库青果 JS](https://github.com/huverse/SuperXD/tree/main/edu_plugins/kingo)，它使用同一运行器，另有与内置青果的对拍测试。
