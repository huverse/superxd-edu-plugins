# 投稿与审核

PR 必需作业为「投稿检查」，使用 pull_request，权限只有 contents: read，无发布环境和机密。本机命令为 bash scripts/check.sh；已有发布目录时，将下载后的目录路径作为参数。CI 从公开 Pages 读取上一份签名目录。

# 自动拒绝规则

- 清单未知字段、许可不在名单、apiVersion 不兼容、minAppBuild 高于工具所钉主仓库构建号、包或解压体积超限、文件范围异常、链接均拒绝。
- 运行器执行清单全部能力，每种至少有一个成功场景。必须匹配请求方法、地址和正文，不能漏请求或留多余样本。返回数据经宿主契约校验。
- TypeScript AST 扫描静态地址、路径和 sxd.http.request。支持字符串常量、当前词法作用域内的 const 常量引用及加法拼接；同一个 const 名字在文件里重复定义直接拒绝；sxd 的成员只许直接按属性链访问与调用（如 sxd.http.request(...)），解构、别名、下标访问一律拒绝。每个请求的 url、method、purpose 必须静态可判定，动态路径需要拆成可审核的明确请求。路径前缀相对 $school 基础路径（写死来源按完整路径）并按路径段边界匹配（不以 / 结尾只认相等或后跟 /），每个声明学校和自填示例地址都要落在 network 范围内。
- eval、Function、WebAssembly、动态 import、require、fetch、XMLHttpRequest、constructor 逃逸直接拒绝。连续编码字符串达到 512 字符、连续十六进制/Unicode 转义达到 16 个直接拒绝。
- 样本中形似中国大陆手机号、18位身份证号或 HTML 内8–12位学号的串直接拒绝。JSON 与表单正文身份字段（name、teacher、className、loginId、account、password、user、username、student、studentId）以及 HTML 中的姓名、学号、教师、班级标签值只接受带 synthetic、example、合成、示例、同学甲乙、教师甲乙的合成标识。body 中可解析的 JSON、表单、HTML 与 base64 响应正文都扫描。数字扫描可能误报，请改写合成值。
- schools.json 的字段和 options 用主仓库同一解析器检查，与上一份目录对照时学校 id/origin 不能变化，插件新版不得删原学校。tests/rejections.py 的变异样例证明拒绝原因。

扫描错误含文件名、1起算的行列、规则编号；样本错误另含 JSON 字段路径。body 内嵌 JSON 的路径以 <json> 标识，行列定位到外层 body 字符串。身份和号码值不回显；请求差异的短预览由运行器提供。

# 维护者合并前

1. 阅读源码、清单和样本，核对维护者昵称、许可、学校官方来源与最小路径范围。
2. 检查凭据、Cookie 和 session 流向，不能记录密码或将凭据转发给无关服务。
3. 核对空页、限流、登录失效的明确语义，查看样本预期是否掩盖解析失败。确认没有自行计算成绩合计。
4. 自动检查不能证明上游可用或排除所有混淆。真实学校验证要另有明确授权，公开只写脱敏结论。
5. 主分支合并即授予签名发布资格。审核 workflow、scripts、superxd.commit 和类型声明的修改，固定工具提交必须属于主仓库 main。只允许 squash。
