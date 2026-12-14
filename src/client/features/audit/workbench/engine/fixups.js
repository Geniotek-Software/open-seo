/**
 * 修复方案库（纯数据 + 纯函数，node 可测）
 *
 * 背景：规则层给出的 fix 是一句话建议。用户反馈「定位到问题位置之后，
 * 下一步还是不知道具体怎么改」。所以这里按 ruleId 给出：
 *   - fixSteps：按顺序执行的具体步骤（改哪里 → 改成什么 → 怎么验证）
 *   - fixCode ：可直接照抄的代码示例
 *
 * 设计约束：
 *   1. 集中在这里而不是散在 6 个规则文件里 —— 修复建议的措辞要统一审校，
 *      分散会各自演化（参照 escapeHtml 重复实现的教训）。
 *   2. 只做增强，不做覆盖 —— 规则自己的 fix 保留，这里补 steps/code。
 *   3. 查不到条目的问题原样返回 —— 宁可少一条建议，不编造通用废话。
 *   4. 动态 ruleId（如 schema.missing-required-product）用前缀匹配。
 */

const FIX_LIBRARY = {
  /* ───────── 抓取与状态码 ───────── */
  "crawl.fetch-failed": {
    steps: [
      "先确认本机/服务器能否正常访问该 URL（curl 或浏览器直接打开）。",
      "检查 DNS 解析与 TLS 证书是否有效（证书过期会导致抓取失败）。",
      "若站点对无浏览器特征的 UA 拒绝访问，在防火墙/WAF 里放行本工具的 User-Agent。",
      "网络恢复后重新检测。"
    ]
  },
  "crawl.status-5xx": {
    steps: [
      "查看服务器错误日志，定位 5xx 的来源（应用崩溃、数据库连接、上游超时）。",
      "先修复服务端错误，让页面恢复 200，再做任何 SEO 动作。",
      "若 5xx 是间歇性的，检查 PHP/Node 进程数、数据库连接池与 CDN 回源超时配置。",
      "恢复后重新检测，并到 Search Console 确认抓取恢复正常。"
    ]
  },
  "crawl.status-404": {
    steps: [
      "确认这个 URL 是否还应该存在：内容搬家了就做 301 跳转到新地址；彻底废弃就保持 404/410。",
      "不要把所有 404 都跳到首页 —— 这会被当作软 404 处理。",
      "若 404 是误判（URL 实际存在），检查服务器重写规则大小写与尾斜杠。",
      "内链里指向这个 404 的入口也要一并更新，否则搜索引擎会继续从内链发现它。"
    ]
  },
  "crawl.status-4xx": {
    steps: [
      "确认该状态码是否符合预期（401/403 通常是权限设计，不是 SEO 问题）。",
      "若是配置错误（例如 403 本该公开），修正服务器或 CDN 的访问控制。",
      "恢复后重新检测。"
    ]
  },
  "crawl.redirect-chain": {
    steps: [
      "把跳转链的每一环列出来，让最终目标直接被第一环 301 指向。",
      "修改重写规则后用 curl -sI 逐环验证：Location 应一步到位。",
      "更新站内所有指向旧地址的链接，直接链到最终目标。",
      "跳转链每多一环，移动端就多一次完整往返 —— 保留一跳是上限。"
    ],
    code: "# 验证重定向是否一步到位\ncurl -sI https://example.com/old-path | grep -i location\n# 期望直接返回最终地址，而不是又一个中间地址"
  },
  "crawl.http-to-https": {
    steps: [
      "在服务器层做全站 301：http → https，一跳到位。",
      "同时把 http 版本在 Search Console 里提交的站点资源指向 https 版本。",
      "更新 sitemap、canonical、og:url 里的绝对地址全部为 https。",
      "全站检查内链不要残留 http://（混合内容会被浏览器拦截）。"
    ],
    code: "# Nginx 示例\nserver {\n  listen 80;\n  server_name example.com;\n  return 301 https://example.com$request_uri;\n}"
  },
  "crawl.host-normalize": {
    steps: [
      "确定唯一权威主机名（带或不带 www，二选一）。",
      "另一个主机名 301 到权威主机名，一跳到位。",
      "canonical 与 sitemap 统一用权威主机名。"
    ],
    code: "# Nginx 示例（选定 www 为权威）\nserver {\n  server_name example.com;\n  return 301 https://www.example.com$request_uri;\n}"
  },
  "crawl.embed-blocked": {
    steps: [
      "本次预览使用本地快照绕过了嵌入限制，功能不受影响，无需处理。",
      "若想让别人也能嵌入你的页面，去掉对应的 X-Frame-Options / frame-ancestors 限制。"
    ]
  },
  "site.broken-links": {
    steps: [
      "逐个打开列出的失效链接，确认是拼写错误、页面下线还是对方站点问题。",
      "站内链接：修正地址或删除；指向外部失效资源：换成有效来源或移除。",
      "改完后重新检测，确认坏链清零。",
      "坏链浪费抓取预算并伤害用户体验，属于性价比最高的修复项之一。"
    ]
  },
  "site.link-check-failed": {
    steps: [
      "链接核对依赖网络请求，超时或限流会导致这项检查失败。",
      "稍后重新检测即可；持续失败请反馈错误信息。"
    ]
  },
  "site.sitemap-missing-url": {
    steps: [
      "把这些 URL 补进 sitemap.xml，保持 <loc> 与最终地址完全一致（含 https 与域名形式）。",
      "或者反过来：如果这些 URL 已废弃，从站内移除指向它们的链接。",
      "sitemap 里不应该出现 404、跳转中的地址。"
    ]
  },
  "site.sitemap-missing": {
    steps: [
      "生成 sitemap.xml 放在站点根目录，列出所有希望被收录的规范地址。",
      "在 robots.txt 里加一行 Sitemap: https://你的域名/sitemap.xml。",
      "内容少于 10 页的小站收益有限，优先级可以放低。",
      "提交后到 Search Console 的「站点地图」里确认处理状态。"
    ],
    code: '# robots.txt\nUser-agent: *\nAllow: /\n\nSitemap: https://example.com/sitemap.xml'
  },
  "site.link-profile": {
    steps: [
      "核对列出的链接抽样结果，处理其中的坏链与非规范地址。",
      "内链锚文本尽量描述目标内容，避免大量「点击这里」。"
    ]
  },

  /* ───────── 索引控制 ───────── */
  "index.noindex": {
    steps: [
      "先确认这是不是有意为之：正式环境页面带 noindex 通常意味着它不会出现在任何搜索结果里。",
      "若要放开：删除该 meta 标签，或把 content 改为 index,follow。",
      "同时检查 X-Robots-Tag 响应头 —— 页面级与响应头级别的限制会叠加，只删一个不够。",
      "改完后重新检测，并用 Search Console 的网址检查确认「允许编入索引」。"
    ],
    code: '<!-- 删除这一行，或改为 -->\n<meta name="robots" content="index,follow">'
  },
  "index.noindex-none": {
    steps: ["当前页面没有 noindex 限制，无需处理。"]
  },
  "index.robots-disallow": {
    steps: [
      "打开 robots.txt，找到 Disallow 该路径的规则行。",
      "确认发布意图：Disallow 限制抓取，但不能保证 URL 不被索引。",
      "希望参与索引时，删除或收窄误封规则，并确认没有意外的 noindex；重新检测后再用 Search Console 核对。",
      "希望排除索引时，应让爬虫能读取 noindex；不要同时阻止它读取该页面。"
    ]
  },
  "index.nofollow": {
    steps: [
      "确认整页 meta robots 或响应头中的 nofollow 是否符合发布意图；它是链接处理提示，不等于保证目标页面不被发现。",
      "若无意限制，去掉 nofollow 后重新检测。"
    ]
  },

  /* ───────── Canonical ───────── */
  "canonical.missing": {
    steps: [
      "在 <head> 里加一个 canonical link，指向本页的规范地址（与地址栏一致的 https + 域名形式）。",
      "每个页面只放一个 canonical；重复参数、带追踪参数的地址都指向同一个规范版本。",
      "canonical 地址必须返回 200 且不再跳转，否则等于没写。"
    ],
    code: '<link rel="canonical" href="https://example.com/current-page">'
  },
  "canonical.multiple": {
    steps: [
      "保留唯一一个正确的 canonical，删除其余的。",
      "多个 canonical 并存时搜索引擎通常会全部忽略，等同于没写。",
      "常见来源：主题与插件同时输出、服务端渲染与客户端注入各一份。"
    ]
  },
  "canonical.invalid": {
    steps: [
      "检查 canonical href 的取值：必须是绝对地址（含协议与域名），不能是相对路径、空值或占位符。",
      "修正后重新检测确认能解析出合法 URL。"
    ],
    code: '<!-- 错误 --><link rel="canonical" href="/page">\n<!-- 正确 --><link rel="canonical" href="https://example.com/page">'
  },
  "canonical.self": {
    steps: ["canonical 为自引用，符合预期，无需处理。"]
  },
  "canonical.cross-url": {
    steps: [
      "canonical 指向了本站另一个地址 —— 这是在声明「本页不要索引，去索引那一页」。",
      "若是有意的（分页、筛选参数、重复内容），保持现状即可。",
      "若无意让本页失去索引资格，把 canonical 改回本页自身地址。"
    ]
  },
  "canonical.cross-domain": {
    steps: [
      "canonical 指向了其他域名 —— 这会把本页的收录信号全部让给对方。",
      "只有你同时拥有两个域名且有意合并时才这样做。",
      "若是配置错误（例如把模板里的示例域名发上了线），立即改回本站地址。"
    ]
  },
  "canonical.target-error": {
    steps: [
      "canonical 指向的地址返回了错误状态码 —— 这样的 canonical 会被忽略。",
      "把 canonical 改成一个真实存在、返回 200 的地址。"
    ]
  },
  "canonical.target-redirect": {
    steps: [
      "canonical 指向的地址会跳转 —— 把 canonical 直接改为跳转的最终地址。",
      "canonical 指向跳转地址会消耗抓取预算，且信号传递不稳定。"
    ]
  },
  "canonical.target-unreachable": {
    steps: [
      "canonical 目标本次无法访问（超时或连接失败）。",
      "先确认目标地址是否健康，再重新检测；若目标已废弃，更新 canonical。"
    ]
  },
  "canonical.og-mismatch": {
    steps: [
      "og:url 与 canonical 不一致时，社交平台抓取的规范地址与搜索引擎认定的可能不同。",
      "把 og:url 与 canonical 统一为同一个规范地址。"
    ],
    code: '<link rel="canonical" href="https://example.com/page">\n<meta property="og:url" content="https://example.com/page">'
  },

  /* ───────── 标题与描述 ───────── */
  "meta.title-missing": {
    steps: [
      "在 <head> 里补一个 <title>，写清「页面主题 + 站点/品牌」，不要堆砌关键词。",
      "每个页面的标题都要独特，不要全站共用一个标题模板。",
      "改完后重新检测，并到 Search Console 用网址检查确认展示的标题。"
    ],
    code: '<title>页面核心主题 - 品牌名</title>'
  },
  "meta.title-empty": {
    steps: [
      "<title> 标签存在但内容为空 —— 模板变量很可能没有传值。",
      "检查服务端/模板里标题变量的赋值逻辑，补上真实标题。"
    ]
  },
  "meta.title-long": {
    steps: [
      "把标题压缩到搜索结果能完整展示的宽度（约 30 个汉字 / 60 个字母）。",
      "把最重要的词放前面，品牌名放最后；删掉口号、堆砌的修饰语。",
      "标题改写以「忠实描述页面内容」为前提，不要为点击率夸大。"
    ]
  },
  "meta.title-short": {
    steps: [
      "标题过短，信息量不足以区分页面主题。",
      "补充页面核心主题词，让用户不看正文也能知道这页讲什么。"
    ]
  },
  "meta.title-h1-divergence": {
    steps: [
      "title 与 H1 表达的是两个主题 —— 搜索引擎以 title 为主要标题信号，用户看到的却是 H1。",
      "把两者统一为同一个主题表述：title 可以稍作营销化，但核心词必须一致。",
      "通常是模板 title 写死或 CMS 首页标题没跟随内容更新。"
    ]
  },
  "meta.description-missing": {
    steps: [
      "在 <head> 里补一个 meta description，用 1–2 句话概括本页内容（约 70–160 字符）。",
      "描述里自然带上用户会搜的词 —— 搜索引擎会把它加粗展示。",
      "没有描述时搜索引擎会自行摘取正文，展示效果不可控。"
    ],
    code: '<meta name="description" content="一段 70-160 字符、忠实概括本页内容的描述。">'
  },
  "meta.description-long": {
    steps: [
      "描述超出展示宽度会被截断，尾部信息浪费。",
      "压缩到约 70–160 字符，把关键信息放前半句。"
    ]
  },
  "meta.description-short": {
    steps: [
      "描述太短，不足以吸引用户点击。",
      "补充页面能提供的具体价值：解决什么问题、覆盖什么内容。"
    ]
  },
  "meta.og-missing": {
    steps: [
      "补充 og:title、og:description、og:image、og:url 四个基础标签。",
      "og:image 建议 1200×630 像素，使用绝对地址。",
      "改完用社交平台的调试器重新抓取一次，确认生效。"
    ],
    code: '<meta property="og:title" content="页面标题">\n<meta property="og:description" content="页面描述">\n<meta property="og:image" content="https://example.com/cover.jpg">\n<meta property="og:url" content="https://example.com/page">'
  },
  "meta.og-incomplete": {
    steps: [
      "对照列出的缺失项补齐 og 标签。",
      "og:image 缺失时分享卡片通常没有配图，点击率明显下降。",
      "补齐后用分享调试器验证。"
    ]
  },
  "meta.viewport-missing": {
    steps: [
      "在 <head> 里补 viewport 标签 —— 没有它移动端会按桌面宽度渲染再缩小，文字小到不可读。",
      "移动优先索引下，这直接影响移动端排名表现。",
      "补完后用手机或 DevTools 设备模拟验证布局。"
    ],
    code: '<meta name="viewport" content="width=device-width, initial-scale=1">'
  },
  "meta.charset-missing": {
    steps: [
      "在 <head> 前部声明字符编码，避免中文页面在不同环境出现乱码。",
      "charset 声明应出现在前 1024 字节内。"
    ],
    code: '<meta charset="utf-8">'
  },
  "meta.lang-missing": {
    steps: [
      "给 <html> 加 lang 属性，声明页面语言。",
      "读屏软件依赖它选择发音引擎；搜索引擎用它辅助语言判断。",
      "多语言站点配合 hreflang 使用。"
    ],
    code: '<html lang="zh-CN">'
  },

  /* ───────── 标题结构 ───────── */
  "heading.none": {
    steps: [
      "页面完全没有标题标签 —— 为内容区块补上 h1–h6 层级。",
      "一个页面用一个 h1 概括主题，章节用 h2，小节用 h3。",
      "标题顺序要像大纲，不要为了字号跳级使用。"
    ]
  },
  "heading.h1-missing": {
    steps: [
      "给页面补一个 h1，概括本页核心主题（可与 title 表述一致）。",
      "一个页面只需要一个 h1；首页与内容页的 h1 应该不同。"
    ],
    code: '<h1>本页核心主题</h1>'
  },
  "heading.h1-multiple": {
    steps: [
      "把多余的 h1 降级为 h2/h3 —— 保持「一个页面一个主题一句 h1」。",
      "常见于组件库默认样式把卡片标题写成 h1。"
    ]
  },
  "heading.level-jump": {
    steps: [
      "按列出的位置把跳级的标题改为正确的层级（例如 h2 之后直接 h4，应改为 h3）。",
      "标题层级表达的是内容大纲，不是字号 —— 视觉大小交给 CSS。"
    ]
  },
  "heading.thin-content": {
    steps: [
      "标题之外几乎没有正文 —— 页面对用户与搜索引擎都缺乏可消费的内容。",
      "补充实质内容，或把这类空壳页合并/下线。",
      "薄内容页批量存在会拉低整站质量评价。"
    ]
  },

  /* ───────── 图片与链接 ───────── */
  "media.no-links": {
    steps: [
      "用真实的 <a href> 承载导航与跳转，而不是给 div/span 绑定 click 事件 —— 爬虫不执行点击，假链接等于不存在。",
      "若页面确实无内容可链（如极简落地页），至少保留指向首页或主要栏目的内链，避免成为链接孤岛。",
      "链接文字用描述性文本说明去向，避免「点击这里」或空锚文本。"
    ],
    code: '<!-- 正确：真实链接，爬虫可读 -->\n<a href="/products/">产品列表</a>\n<!-- 避免：绑定 click 的假链接 -->\n<div onclick="go()">产品列表</div>'
  },
  "media.no-images": {
    steps: ["页面没有图片。若内容适合配图（产品、教程、案例），补充与内容相关的图片并写好 alt。"]
  },
  "media.alt-missing": {
    steps: [
      "给列出的每张图片补 alt 属性，用一句话描述图片内容（不要写「图片」「photo」）。",
      "装饰性图片写 alt=\"\"（空值），明确告诉读屏软件跳过。",
      "图片加载失败时 alt 文本会展示，也是图片搜索的排名依据。"
    ],
    code: '<!-- 内容图 -->\n<img src="chart.png" alt="2026 年第二季度销售额柱状图">\n<!-- 装饰图 -->\n<img src="divider.png" alt="">'
  },
  "media.lazy-loading": {
    steps: [
      "首屏关键图片不要加 loading=\"lazy\"（会延迟 LCP），首屏之外的图片加上。",
      "列出的图片按「是否首屏」逐个处理。"
    ],
    code: '<img src="photo.webp" alt="…" loading="lazy" width="800" height="600">'
  },
  "media.dimension-missing": {
    steps: [
      "给列出的图片补 width 与 height 属性（写实际像素值即可，CSS 再控制显示尺寸）。",
      "浏览器据此预留空间，消除加载时的布局抖动（CLS）。"
    ],
    code: '<img src="photo.webp" alt="…" width="800" height="600">'
  },
  "media.image-format": {
    steps: [
      "把列出的 BMP/未压缩图片转换为 WebP/AVIF（PNG 适合线条图，JPEG 适合照片，WebP 两者兼得）。",
      "转换时保持视觉质量差异可接受（推荐质量 75–85）。",
      "用 <picture> 提供新格式回退，兼容旧浏览器。"
    ],
    code: '<picture>\n  <source srcset="photo.avif" type="image/avif">\n  <source srcset="photo.webp" type="image/webp">\n  <img src="photo.jpg" alt="…" width="800" height="600">\n</picture>'
  },
  "media.non-crawlable-links": {
    steps: [
      "把这些链接改为标准 <a href> 形式，让爬虫能读取 href 取值。",
      "onclick 跳转、span 伪链接、href=\"javascript:void(0)\" 都会让爬虫无法发现目标页。",
      "需要弹窗/新窗口时保留真实 href，再用 JS 增强行为。"
    ],
    code: '<!-- 错误 --><span onclick="go()">详情</span>\n<!-- 正确 --><a href="/detail">详情</a>'
  },
  "media.empty-anchor-text": {
    steps: [
      "给这些链接补上描述目标的锚文本（图标链接加 aria-label，图片链接补 alt）。",
      "空锚文本链接对爬虫是「无名字的路标」，无法传递主题相关性。"
    ],
    code: '<a href="/specs" aria-label="查看完整参数">完整参数 →</a>'
  },
  "media.external-blank-no-rel": {
    steps: [
      "target=\"_blank\" 的外链补上 rel=\"noopener noreferrer\"（安全：新窗口可反访问你的页面）。",
      "若不信任该来源，再加 rel=\"nofollow\" 或 sponsored/ugc。"
    ],
    code: '<a href="https://other.com" target="_blank" rel="noopener noreferrer">外部来源</a>'
  },

  /* ───────── 结构化数据 ───────── */
  "schema.none": {
    steps: [
      "若页面类型适合（文章/商品/FAQ/活动），添加与内容一致的 JSON-LD。",
      "优先只标记页面上真实可见的信息，不要为富结果虚构字段。",
      "加完后用富结果测试工具验证语法与资格。"
    ],
    code: '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Article",\n  "headline": "文章标题",\n  "author": { "@type": "Person", "name": "作者名" },\n  "datePublished": "2026-09-11"\n}\n</script>'
  },
  "schema.syntax-error": {
    steps: [
      "把列出的 JSON-LD 片段粘到 JSON 校验器，按报错位置修复。",
      "高频错误：尾随逗号、中文引号混用、注释（JSON 不支持）、模板变量未转义。",
      "修复后重新检测确认可解析。"
    ]
  },
  "schema.no-type": {
    steps: [
      "给每个 JSON-LD 块加 \"@type\" 字段，按页面实际类型选择（Article/Product/FAQPage 等）。"
    ],
    code: '{\n  "@context": "https://schema.org",\n  "@type": "Article",\n  …\n}'
  },
  "schema.missing-required-": {
    steps: [
      "在对应类型的节点里补齐列出的必填字段。",
      "取值必须与页面可见内容一致 —— 模板变量为空是最常见原因。",
      "补齐后用富结果测试工具验证该类型是否获得完整资格。"
    ]
  },
  "schema.missing-recommended-": {
    steps: [
      "推荐字段不是硬性要求；若页面确实提供这些信息（作者、日期、评分），补充它们能让展示更完整。",
      "页面上没有的信息不要编造。"
    ]
  },
  "schema.headline-mismatch": {
    steps: [
      "让 JSON-LD 的 headline 与页面实际标题（title 或 H1）一致。",
      "若本页不是文章页，考虑改用语义更准确的 @type。",
      "标记与可见内容不一致可能被判定为误导性标记。"
    ]
  },
  "schema.bloat": {
    steps: [
      "检查是否对每个列表条目都输出了完整实体标记 —— 列表页只需精简的 ItemList。",
      "删掉与页面无关的冗余字段与嵌套。",
      "目标：JSON-LD 占 HTML 的比例降到个位数百分比。"
    ]
  },
  "schema.breadcrumb-ok": {
    steps: [
      "把面包屑各级名称与链接和页面实际导航逐级核对。",
      "层级不足时补齐从首页到当前页的完整路径。"
    ]
  },

  /* ───────── JavaScript 内容 ───────── */
  "render.client-side": {
    steps: [
      "正文完全依赖客户端渲染时，爬虫可能抓到空壳 —— 用「查看源代码」确认原始 HTML 里是否有正文。",
      "对关键内容做服务端渲染（SSR）或静态生成（SSG）；框架用 Next/Nuxt 的对应模式。",
      "过渡方案：至少把标题、描述、H1 与首段放进服务端输出的 HTML。",
      "改完后重新检测，确认正文可从原始 HTML 提取。"
    ]
  },
  "render.noscript-missing": {
    steps: [
      "补一个 <noscript> 块，说明核心内容或提供无 JS 的替代入口。",
      "这不是排名修复，而是兜底：爬虫与禁用 JS 的用户至少能看到页面在讲什么。"
    ],
    code: '<noscript><p>本页需要 JavaScript 才能交互，核心内容摘要见下方。</p></noscript>'
  },
  "render.rendered-diff-unknown": {
    steps: ["本次未执行 JavaScript，无法比较渲染前后差异。如需验证，可用 Search Console 的网址检查「测试实际网页」。"]
  },

  /* ───────── 性能 ───────── */
  "perf.blocking-scripts": {
    steps: [
      "给列出的非关键脚本加 defer（保持顺序执行）或 async（独立加载）。",
      "统计、广告类脚本放 body 末尾或改用延迟加载。",
      "改完重新检测，确认解析阻塞脚本清零。"
    ],
    code: '<script src="app.js" defer></script>'
  },
  "perf.large-html": {
    steps: [
      "检查 HTML 里是否内联了大段 base64 图片、数据或冗余标记。",
      "把数据改为接口按需加载，图片用外链资源。",
      "目标是首屏 HTML 控制在几百 KB 以内。"
    ]
  },
  "perf.no-cache-headers": {
    steps: [
      "给静态资源配置长缓存（Cache-Control: max-age=31536000, immutable），文件名带内容哈希。",
      "HTML 用短缓存或协商缓存（no-cache + ETag），保证更新可见。"
    ],
    code: '# Nginx 示例\nlocation ~* \\.(js|css|png|webp|woff2)$ {\n  add_header Cache-Control "public, max-age=31536000, immutable";\n}'
  },
  "perf.third-party": {
    steps: [
      "盘点列出的第三方域名：统计/营销脚本按需保留，能延后的全部延迟加载。",
      "为关键第三方域加 <link rel=\"preconnect\">，减少握手时间。",
      "第三方脚本是最常见的性能黑盒 —— 每个都要能说清存在理由。"
    ],
    code: '<link rel="preconnect" href="https://third-party.example">'
  },
  "perf.field-data-unknown": {
    steps: ["真实用户性能数据未接入。可到 PageSpeed Insights 手动查询本页 URL，获取 LCP/INP/CLS 实测值后再决定优化项。"]
  },

  /* ───────── GEO 内容诊断 ───────── */
  "geo.subject-clarity": {
    steps: [
      "让页面在开头 2–3 段内直接回答「这页是关于什么的、能给读者什么」。",
      "把核心主题写进 H1 与首段，不要让读者从营销话术里猜。",
      "生成式搜索引用内容时，主题明确的段落被引用概率显著更高。"
    ]
  },
  "geo.qa-structure": {
    steps: [
      "把常见疑问整理成「问题即小标题 + 直接给出答案」的段落结构。",
      "答案先给结论，再展开解释；每段自成一个可被单独引用的完整表述。",
      "这种结构对 FAQPage 标记与 AI 摘要都友好。"
    ]
  },
  "geo.evidence-density": {
    steps: [
      "为关键论断补充具体数据、日期、来源链接或案例。",
      "可验证的具体表述（数字、时间、方法）比形容词更容易被 AI 检索引用。",
      "引用外部数据时注明出处与时间。"
    ]
  },
  "geo.author-attribution": {
    steps: [
      "给文章加真实的作者署名（姓名 + 简介/资历），放在正文开头或结尾。",
      "作者页要有可访问的介绍页，配合 Person 结构化数据。",
      "E-E-A-T 信号里，「谁写的」是生成式引擎判断可信度的重要依据。"
    ],
    code: '<script type="application/ld+json">\n{\n  "@type": "Person",\n  "name": "作者名",\n  "url": "https://example.com/authors/name",\n  "jobTitle": "职务/资历"\n}\n</script>'
  },
  "geo.freshness": {
    steps: [
      "在页面可见位置标注发布日期与最近更新日期，并保持 JSON-LD 的 dateModified 同步。",
      "更新内容时真的更新日期 —— 虚假的新鲜度信号会被识别。",
      "时效性内容（价格、政策、版本号）优先复核更新。"
    ]
  },
  "geo.text-extractability": {
    steps: [
      "核心内容避免整段放在图片、canvas 或复杂组件里 —— 这些内容无法被文本化引用。",
      "把关键信息改写为普通 HTML 文本；确需图片承载时补充等价文字说明。",
      "用「查看源代码」自检：正文关键句能否在原始 HTML 里找到。"
    ]
  },
  "geo.snippet-control": {
    steps: [
      "检查 max-snippet 等机器人限制是否设得过紧 —— 限制越紧，AI 摘要引用你的内容越短。",
      "若希望被 AI 引用，放开限制并保证首段即可独立成立。"
    ]
  },
  "geo.outbound-citations": {
    steps: [
      "为核心论断补充 1–2 个权威外链出处（官方文档、标准、原始研究）。",
      "外链不是泄流量 —— 引用可验证来源是 AI 引擎评估内容可信度的信号。"
    ]
  },
  "geo.llms-txt-present": {
    steps: ["已部署 llms.txt，保持内容与站点结构同步更新即可。"]
  },

  /* ───────── 工具自身错误 ───────── */
  "internal-error": {
    steps: [
      "重新检测一次 —— 多数规则失败是网络抖动或目标站点响应异常。",
      "持续出现时，把错误信息反馈给工具维护方。"
    ]
  },

  /* ───────── 已通过 / 数据不足项（不进标注，进报告） ───────── */
  "crawl.status-ok": { steps: ["页面返回 200，访问层没有问题。"] },
  "site.robots-exists": { steps: ["robots.txt 可访问，保持其内容与站点策略同步即可。"] },
  "site.robots-status": {
    steps: [
      "robots.txt 返回了异常状态码 —— Google 在拿不到 robots.txt 时会按「允许抓取」处理，但这通常意味着配置错误。",
      "确认 robots.txt 部署在域名根目录且可公开访问。"
    ]
  },
  "site.robots-unreachable": {
    steps: [
      "本次无法访问 robots.txt（超时或连接失败），抓取限制类检查因此没有结论。",
      "稍后重新检测；持续无法访问时检查防火墙对该路径的拦截。"
    ]
  },
  "site.links-healthy": { steps: ["抽样的站内链接全部可访问，保持新增链接的质量即可。"] },
  "site.sitemap": { steps: ["sitemap 可访问。若未解析到 URL 条目且非索引文件，请确认其是否为 Google 支持的 XML 格式；否则无需处理。"] },
  "media.alt-present": { steps: ["图片均已提供 alt 属性，后续新增图片时保持这一习惯。"] },
  "media.alt-decorative-ok": { steps: ["装饰图已用 alt=\"\"（或 role/aria-hidden）正确标记，保持这一做法即可。"] },
  "media.links-crawlable": { steps: ["抽样的链接均可被爬虫读取，无需处理。"] },
  "schema.present": {
    steps: [
      "结构化数据语法正确。下一步可用富结果测试工具确认具体类型的功能资格。",
      "解析通过不代表字段完整，也不保证富结果展示。"
    ]
  },
  "meta.title-present": { steps: ["标题存在。关注其长度与信息量（见其余检查项），无需额外处理。"] },
  "meta.description-present": { steps: ["描述存在。关注其长度与信息量（见其余检查项），无需额外处理。"] },
  "heading.h1-ok": { steps: ["存在唯一的 H1，标题结构符合预期。"] },
  "render.hybrid-ok": { steps: ["原始 HTML 已包含正文内容，客户端脚本只是增强 —— 这是搜索引擎最友好的形态。"] },
  "perf.measured-facts": {
    steps: [
      "以下是本次采集到的客观性能事实，按需逐项处理。",
      "结论请结合 PageSpeed Insights 的真实用户数据一起看。"
    ]
  },
  "geo.llms-txt-absent-ok": { steps: ["站点未部署 llms.txt。它不是必需品；若未来希望给 AI 引擎提供站点导读，可参考 llmstxt.org 的约定补充。"] },
  "geo.visibility-unknown": {
    steps: [
      "无法评估本页在 AI 引擎中的可见性 —— 这需要实际向各引擎提问采样，超出单页检测的能力边界。",
      "可手动在主流 AI 引擎中询问与本页主题相关的问题，观察本站是否被引用。"
    ]
  }
};

/**
 * 按 ruleId 匹配修复条目：先精确，再最长前缀（覆盖 schema.missing-required-* 这类动态 ID）。
 */
function lookupFix(ruleId) {
  if (!ruleId) return null;
  if (FIX_LIBRARY[ruleId]) return FIX_LIBRARY[ruleId];
  const keys = Object.keys(FIX_LIBRARY).filter((k) => k.endsWith("-"));
  keys.sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (ruleId.startsWith(k)) return FIX_LIBRARY[k];
  }
  return null;
}

/**
 * 为问题补充 fixSteps / fixCode。只增强，不覆盖；passed / unknown 不补。
 * 返回同一数组（原地修改），方便与 attachSeq 串联。
 */
export function enrichFixes(issues) {
  if (!Array.isArray(issues)) return issues;
  for (const it of issues) {
    if (!it || it.severity === "passed" || it.severity === "unknown") continue;
    if (it.fixSteps && it.fixCode) continue;
    const entry = lookupFix(it.ruleId) || lookupFix(it.ruleId && it.ruleId.includes(".internal-error") ? "internal-error" : null);
    if (!entry) continue;
    if (!it.fixSteps && Array.isArray(entry.steps) && entry.steps.length) it.fixSteps = entry.steps;
    if (!it.fixCode && typeof entry.code === "string" && entry.code) it.fixCode = entry.code;
  }
  return issues;
}

/**
 * 为「问题真实、但没有定位信息」的规则补一个诚实的锚点：
 *   - 标题/描述/meta 类：锚到 <head>（预览里会归入页头标注群，不伪造正文位置）
 *   - 内容类（缺 H1、薄内容）：锚到 <body> 起点
 *   - 图片类：锚到第一张有该问题的图片
 * 只补缺，不覆盖规则已给出的定位。
 */
export function attachAnchors(issues, doc) {
  if (!Array.isArray(issues) || !doc || !doc.stats) return issues;
  const stats = doc.stats;

  const anchor = (it, range, snippet) => {
    // 只补缺：已有定位（或 range 无效）就不动，绝不覆盖规则给出的真实定位。
    if (it.locator || !range || typeof range.start !== "number") return;
    it.locator = {
      kind: "selector",
      value: `offset:${range.start}-${range.end}`,
      offset: range.start,
      endOffset: range.end,
      index: null,
      snippet: snippet || null
    };
  };

  const firstImage = (pred) => (doc.images || []).find(pred) || null;

  for (const it of issues) {
    if (!it || it.locator || it.severity === "passed") continue;
    switch (it.ruleId) {
      case "meta.description-missing":
      case "meta.viewport-missing":
      case "meta.charset-missing":
      case "meta.lang-missing":
      case "meta.og-missing":
      case "meta.og-incomplete":
      case "canonical.missing":
        anchor(it, stats.headRange, null);
        break;
      case "heading.none":
      case "heading.h1-missing":
      case "heading.thin-content":
        anchor(it, stats.bodyRange, null);
        break;
      case "heading.h1-multiple": {
        const h1 = (doc.headings || []).find((h) => h.level === 1);
        if (h1) anchor(it, { start: h1.start, end: h1.end }, null);
        break;
      }
      case "media.dimension-missing": {
        const img = firstImage((im) => !im.width || !im.height);
        if (img) anchor(it, { start: img.start, end: img.end }, null);
        break;
      }
      case "media.image-format": {
        const img = firstImage((im) => /\.(bmp|tiff?)($|\?)/i.test(im.src || ""));
        if (img) anchor(it, { start: img.start, end: img.end }, null);
        break;
      }
      case "media.lazy-loading": {
        const img = firstImage((im) => !im.loading);
        if (img) anchor(it, { start: img.start, end: img.end }, null);
        break;
      }
      default:
        break;
    }
  }
  return issues;
}

export { FIX_LIBRARY };
