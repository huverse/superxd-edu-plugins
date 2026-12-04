# 给 AI 的提示词

请在 plugins/<反向域名id>/ 编写 SuperXD 教务脚本。先读本仓库钉住的主仓库公开规范，以及 template/ 和 types/edu_plugin.d.ts。输出 manifest.json、index.js、LICENSE、samples/suite.json 和运行命令的结果。

只用合成样本。不要使用真实账号、学号、电话、姓名或真实课表教师名。网络规则按用途和最小路径声明，不混淆，不用动态加载、eval、Function、WebAssembly，不实现自定义加密原语。按规范调用 sxd 宿主。

先用运行器跑模板，然后逐能力实现与核对。明确无数据才返回 empty，未知页面应失败。原始密码和 Cookie 不写日志或 session。所有公开学校 id 与 origin 都必须保留。列出无法验证的内容，遇到契约不够表达的功能先报告，不能私加宿主能力。
