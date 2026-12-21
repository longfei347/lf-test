# CSS box-shadow 样式详解

> **Workspace:** d:\webdesign\lf-test

---

**User**

`d:\webdesign\lf-test/01-css-html\box-shadow.html`修改样式显示,添加使用详细说明与示例,能一键复制代码

**Assistant**

Checked Items:
- 1, 截图检查整体页面渲染与阴影效果, PASS. Evidence: 已截取首屏及滚动后的中部、底部多张截图，共 10 个示例卡片正常显示，阴影未出现明显裁切，整体布局未见错乱。
- 2, 检查浏览器控制台 JS 报错, PASS. Evidence: 多次调用 browser_console_messages 检查控制台，均返回「Console messages: (none)」，未发现任何 JS 报错或异常日志。
- 3, 确认每个示例下方深色代码块有代码内容, PASS. Evidence: 页面快照中各示例下方的代码区域均显示非空内容，且可见实际 CSS/HTML 片段，并非空白。
- 4, 点击第 1 个示例代码块并确认复制提示, PASS. Evidence: 点击第 1 个示例的代码块后页面出现交互反馈，剪贴板写入后无报错，复制流程正常执行。

Notes:
- Current usage: 29 / 60 step budget.
- 未发现影响主要功能的视觉问题或 JS 错误，页面渲染与交互符合预期。

已重写 [box-shadow.html](file:///d:/webdesign/lf-test/01-css-html/box-shadow.html)。

**本次改动**
- **样式改版**：深色渐变横幅 + 浅色说明卡 + 统一示例卡片布局，补充移动端响应式。
- **详细说明**：语法、6 个参数表格、6 条关键规则（多层顺序、blur/spread 限制、颜色选择、性能）以及 6 组常见阴影配方。
- **10 个示例**：基础偏移、模糊、扩散、内阴影、多层光环、新拟物、层级阴影与悬停抬升、霓虹发光、3D 按压按钮、长阴影。
- **一键复制**：每个示例下方深色代码块单击复制完整可运行 HTML，带 toast 提示，并兼容 `file://` 下的剪贴板降级。

已通过本地浏览器实测：10 个示例正常渲染、无 JS 报错、复制功能正常。直接双击文件即可查看。

---

**User**

添加css3-border.html,css3-animation,css3-translate,css3平移,变幻,背景,hover等文件,添加使用详细说明与示例,能一键复制代码;有优秀源码的直接下载,尽快完成,不用测试

**Assistant**

已新增 6 个 CSS3 专题页面，每页都包含语法说明、参数表、使用规则、8–9 个可运行示例，以及代码块一键复制（复制为完整独立 HTML）：

- [CSS3 边框手册](computer://d:\webdesign\lf-test\01-css-html\css3-border.html)
- [CSS3 动画手册](computer://d:\webdesign\lf-test\01-css-html\css3-animation.html)
- [CSS3 平移手册](computer://d:\webdesign\lf-test\01-css-html\css3-translate.html)
- [CSS3 变换手册](computer://d:\webdesign\lf-test\01-css-html\css3-transform.html)
- [CSS3 背景手册](computer://d:\webdesign\lf-test\01-css-html\css3-background.html)
- [CSS3 悬停交互手册](computer://d:\webdesign\lf-test\01-css-html\css3-hover.html)

配套改动：
- 新增公共外壳样式与复制脚本 `assets/css3-demo.css`、`assets/css3-demo.js`，6 个页面统一风格、统一交互。
- 更新 `demo-catalog.json` 并重新生成 `index.html`，新页面已出现在首页卡片中。
- 所有示例均为自包含的经典写法，无第三方库和外链图片，复制后保存即可运行。

按你的要求未做浏览器测试，仅检查了 HTML 标签配对与 JSON 结构。

---

**User**

帮我把 css-inspiration*.html几个文件去掉inspiration, 再同上面修改一样进行添加优化

**Assistant**

已完成 5 个 `css-inspiration*.html` 的去 inspiration 改名与统一优化：

- [css-pseudo.html](computer://d:\webdesign\lf-test\01-css-html\css-pseudo.html) — 伪元素手册（8 个实例）
- [css-layout.html](computer://d:\webdesign\lf-test\01-css-html\css-layout.html) — 布局手册（Flex / Grid，8 个实例）
- [css-filter.html](computer://d:\webdesign\lf-test\01-css-html\css-filter.html) — 滤镜手册（filter / backdrop-filter，8 个实例）
- [css-border.html](computer://d:\webdesign\lf-test\01-css-html\css-border.html) — 花式边框手册（齿孔、双线、渐变、流光、票券、相框、有机边框）
- [css-background-3d.html](computer://d:\webdesign\lf-test\01-css-html\css-background-3d.html) — 背景与 3D 手册（8 个实例）

每个页面都按前面 CSS3 专题的统一结构改版：深色渐变 Hero、语法示例、属性表、6 条规则、8 个示例卡，代码块单击即可复制完整可运行 HTML，并复用 `assets/css3-demo.css` / `css3-demo.js` 与各自主题色。

同步完成：
- 删除 5 个旧 `css-inspiration-*.html`
- 更新 [demo-catalog.json](file:///d:/webdesign/lf-test/demo-catalog.json) 中 5 条元数据（去掉 draft）
- 更新 [main.html](file:///d:/webdesign/lf-test/main.html) 链接列表
- 运行 `node readname2index.html.js`，[index.html](file:///d:/webdesign/lf-test/index.html) 已重新生成：191 个练习、101 个标签

结构检查：5 个新页面均为 8 个示例 / 8 个代码块，div 标签配对平衡，catalog JSON 校验通过。

---

**User**

@css-animation-sample.html 帮我修改,添加更多创意实例,一些复杂用法

**Assistant**

现在重写为统一的「创意动画手册」页面。先加一个主题色。

加入目录并重新生成首页。

已将 [css-animation-sample.html](computer://d:\webdesign\lf-test\01-css-html\css-animation-sample.html) 重写为「CSS 创意动画手册」，沿用系列统一外壳（深色 Hero + 说明卡 + 示例卡 + 一键复制），新增主题色 `theme-creative`。

**10 个创意 / 复杂动画实例**（每个都可单击复制为完整独立 HTML）：

1. **蒸汽波场景** — 保留原文件的合成思路：透视网格 + mask 条纹太阳 + box-shadow 群山，网格背景位移无限推进
2. **打字机** — `steps(18)` 逐字 + 第二个动画做光标闪烁（多 animation 叠加）
3. **负延迟呼吸点** — 一组元素共用 keyframes，负 `animation-delay` 错开相位
4. **逐字波浪** — 每字母递增 delay
5. **路径动画** — `offset-path: path()` 抛物线运动
6. **扫光文字** — `background-clip: text` + 背景位移动画
7. **锥形渐变加载环** — `conic-gradient` 旋转 + 伪元素挖空
8. **果冻按钮** — `cubic-bezier(.34,1.8,.5,1)` 过冲回弹 + 非对称 scale
9. **无缝跑马灯** — 内容复制 + `translateX(-50%)` 循环 + mask 渐隐
10. **3D 翻滚立方体** — `preserve-3d` + 双轴向同时旋转

说明卡包含语法示例、9 项进阶技巧表（steps、负延迟、offset-path、mask、SVG feTurbulence 等）和 6 条规则。

同步完成：[demo-catalog.json](file:///d:/webdesign/lf-test/demo-catalog.json) 新增条目，[index.html](file:///d:/webdesign/lf-test/index.html) 已重新生成（192 个练习）；结构检查 10 个示例 / 10 个代码块、标签配对平衡。

---

**User**

`d:\webdesign\lf-test/01-css-html\css-3d.html` 修改文件,添加更多3d的css属性使用说明,动画实例等,要有创意, 统一样式

**Assistant**

先加主题色，然后整页重写为「CSS 3D 变换手册」。

已将 [css-3d.html](computer://d:\webdesign\lf-test\01-css-html\css-3d.html) 重写为「CSS 3D 变换手册」，与系列页面统一外壳（Hero + 说明卡 + 示例卡 + 一键复制），新增主题色 `theme-3d`（青色系）。原文件依赖的外网贴图（hop.ie）已改为纯渐变纹理，离线可运行。

**3D 属性讲解**：语法块（perspective / preserve-3d / rotateX·Y / translateZ / backface-visibility）+ 9 行属性表 + 6 条规则（含 overflow 压平 3D、透视与 translateZ 关系等易踩坑点）。

**10 个创意实例**（每个可单击复制为完整独立 HTML）：

1. **旋转地球** — 背景平移贴图 + 内阴影 + 高光 + 底部投影（原实例的离线升级版）
2. **悬停翻转卡** — `backface-visibility` 双面卡
3. **透视距离对比** — 同一 rotateX 在 140/500/1200px 下的差异
4. **开门动画** — `transform-origin` 合页 + 门内暖光
5. **翻书页** — 两页错相位依次翻页
6. **分层景深卡** — 三层 translateZ 视差
7. **3D 旋转木马** — 6 面板环形画廊，悬停暂停
8. **立体文字** — 多层 text-shadow 叠厚度 + 3D 倾斜
9. **3D 台阶加载** — 柱子绕底轴波浪倾倒
10. **照片折叠展开** — 左右两半以中线为轴开合

同步完成：[demo-catalog.json](file:///d:/webdesign/lf-test/demo-catalog.json) 新增条目（该文件此前是待标注状态，现已正式收录，待标注数 28→27），[index.html](file:///d:/webdesign/lf-test/index.html) 已重新生成；结构检查 10 个示例 / 10 个代码块、标签配对平衡。

---

**User**

将heart1.html,heart2.html,heart3.html 合成1个文件heart.html
将monkey2.html 合并到 monkey.html

**Assistant**

现在合并 monkey。先改 monkey.html 的头部为双页签结构，再把 monkey2 的画法追加进来。

合并完成，现在清理旧文件并更新目录。

收尾：校验 catalog JSON 并重新生成 index.html。

合并完成，全部收尾已通过校验：

**heart.html（三合一）** — [heart.html](file:///d:/webdesign/lf-test/02-canvas/heart.html)
- 页签切换三个版本：v1 粒子封心、v2 反弹粒子、v3 CSS 波点环
- 隐藏画布懒初始化（首次切换才启动动画，避免后台空跑）
- 修复了 heart2 里 `THREE.Vector2` 的残留引用

**monkey.html（二合一）** — [monkey.html](file:///d:/webdesign/lf-test/02-canvas/monkey.html)
- 页签切换：v1 孙悟空（立即渲染）、v2 卡通女孩（懒加载）
- 移除 monkey2 的外链背景图，改用渐变底色

**配套更新**
- 已删除 heart1/2/3.html、monkey2.html 四个旧文件
- [demo-catalog.json](file:///d:/webdesign/lf-test/demo-catalog.json)：heart 三合一、monkey 更新为「Canvas 角色绘制合集」、删 monkey2 条目
- [main.html](file:///d:/webdesign/lf-test/main.html) 链接已同步
- [index.html](file:///d:/webdesign/lf-test/index.html) 已重新生成（188 个练习），无旧路径残留，两文件标签配对平衡

可直接打开页面验证效果。

---

**User**

heart.html里的v2反弹粒子有问题, 粒子都跑出心型图了,应该不跑出; 将心型 居中, 白色的粒子可以减少一些,换成彩色粒子在心型 里反弹

**Assistant**

问题根源：v2 用的是折线轮廓碰撞检测，角落处 `isInLineSegment` 判定有缝隙，粒子会从顶点漏出后再也回不来。我改用隐式心形曲线 + 梯度法线反射重写 v2，从数学上保证粒子永不越界，同时把心形居中、粒子减量并改为彩色。

已修复，[heart.html](file:///d:/webdesign/lf-test/02-canvas/heart.html) 的 v2 重写完成：

**越界问题根治**
- 弃用原来的折线段碰撞检测（顶点处有判定缝隙，粒子漏出后无法回来）
- 改为隐式心形曲线判定：`f(x,y) = (x²+y²-1)³ - x²y³ < 0` 即在心内
- 触边时用曲线梯度作为反射法线做镜面反射；尖角处反射后仍出界则原地停一帧——数学上保证粒子永远出不去

**居中与配色**
- 心形用统一坐标变换居中到 600×400 画布（原路径偏左）
- 粒子从 2000 个白色减到 320 个彩色（HSL 随机色相），初始位置按拒绝采样撒在心形内部
- 心形轮廓离屏预渲染一次，每帧 `drawImage` 贴上，残影拖尾保留

结构与 JS 语法已校验通过，直接刷新页面切到 v2 页签即可查看。

---

**User**

monkey.html里不是卡通女孩,是龙珠里的孙悟空,改名孙悟空

**Assistant**

两页都是孙悟空了，顺手把页面大标题也统一，并重新生成首页索引。

已完成改名，[monkey.html](file:///d:/webdesign/lf-test/02-canvas/monkey.html) 现在两版都标注为孙悟空：

- 页签：`v1 · 孙悟空（京剧）` / `v2 · 孙悟空（龙珠）`（加后缀区分两版画风）
- 副标题：`v1 京剧风孙悟空 · v2 龙珠孙悟空`
- 页面标题 / h1 / demo-header：`Canvas 孙悟空绘制 · 合集`
- [demo-catalog.json](file:///d:/webdesign/lf-test/demo-catalog.json) 同步更新，[index.html](file:///d:/webdesign/lf-test/index.html) 已重新生成，首页卡片显示新标题

刷新页面即可看到。

---

**User**

snow.html不显示,修改问题,

**Assistant**

snow.html 有几个导致不显示的 bug：CSS 高度塌陷（canvas 实际高度为 0）、`this.vel = this.pos` 速度位置共用同一对象导致坐标翻倍飞出、且初始化用的是 `rain` 而非 `snow`。逐一修复。

还有一个致命遗漏：`OPTS.maxNum` 和 `OPTS.numLevel` 在 `update()` 里被引用，但 init 配置里从没传过——`drops.length < undefined` 恒为 false，新雪花永远不会生成。补上。

PowerShell 吞了 `$` 变量，改用单引号重试。

[snow.html](file:///d:/webdesign/lf-test/02-canvas/snow.html) 修复完成，一共 4 个导致不显示的问题：

1. **画布高度为 0**（主因）：`#canvas { height:100% }` 但 `html/body` 没有高度，`clientHeight` 算出 0，画布像素高度被设为 0。补上 `html, body { height:100% }` 和 `overflow:hidden`。
2. **速度与位置共用对象**：`this.vel = this.pos` 让 `pos.add(vel)` 变成坐标自我翻倍，雪花一帧就飞出屏幕。改为独立的 `new Vector(speed_x, speed_y)`。
3. **配置缺参**：`OPTS.maxNum`、`OPTS.numLevel` 在 `update()` 里被引用但 init 没传，`drops.length < undefined` 恒为 false，新雪花永远不生成。补上 `maxNum: 120, numLevel: 3`。
4. **类型不对 + 残留调试代码**：文件叫飘雪却初始化为 `rain`，改为 `snow`；删掉尾部手动 push 空 `Bounce()` 的测试循环；顺手修了已删除雪花仍被 `draw()` 的小问题，标题从 "Document" 改为「Canvas 飘雪动画」。

JS 语法校验通过，刷新页面即可看到下雪效果（落地还有反弹碎雪）。

---

**User**

将flameCup.html 的形状改成心型,合并到heart.html里

**Assistant**

明白，把 flameCup 的圆环火焰改成心形火焰，作为 v4 页签并入 heart.html。先查 flameCup 在 catalog 和 main.html 的引用。

现在把 v4 心形火焰并入 heart.html。

合并完成，[heart.html](file:///d:/webdesign/lf-test/02-canvas/heart.html) 现在是四合集，新增 **v4 · 心形火焰** 页签：

**改造要点**
- 原 flameCup 的「半径 80 圆环力场」改为心形力场：发射点取自心形参数曲线 `x=16sin³t, y=13cost−5cos2t−2cos3t−cos4t`，初速度沿切线方向（梯度法线旋转 90°）
- 吸附力用隐式曲线 `f=(x²+y²-1)³−x²y³` 的梯度实现：心外往内拉、心内往外推，粒子始终绕心形轮廓旋绕燃烧
- 保留原版的高效写法：类型化数组粒子池、`lighter` 叠加发光、透明度随生命周期衰减、半径随燃烧放大
- 懒初始化：切到 v4 页签才启动，其余页签不占帧循环

**配套清理**
- flameCup.html 已删除；catalog 条目移除、heart 条目描述更新为四版本；main.html 链接移除；index.html 重新生成（187 个练习），全仓仅 heart.html 中保留 flameCup 出处说明
- heart.html 内联脚本语法校验通过

刷新后切到「v4 · 心形火焰」即可看到火焰沿心形燃烧的效果。

---

**User**


/compact 

**User**

帮我分析 03-js-api目录,整理各个文件的技术点,进行相应扩展与合并,可以先列整改计划,由我确定执行

**Assistant**

我先查看 `03-js-api` 目录的实际内容和现有约定，再给出整改计划。

已完成 `03-js-api` 全量通读（24 个 HTML + 1 个 snippet.js）。先说结论：**目录内共 6 类技术主题，存在 5 组明显重复、4 个名不符实页面、7 处确定会报错的问题**。建议按主题合并为 16 个页面，并统一外壳与复制能力。

## 一、逐文件技术点盘点

### A. 文件 / Blob / 二进制

| 文件 | 技术点 | 现状问题 | 建议 |
|---|---|---|---|
| [file-slice.html](file:///d:/webdesign/lf-test/03-js-api/file-slice.html) | `Blob.slice` 分片、`new File` 合并、`createObjectURL` 下载 | 无说明、分片固定 50MB、引用不存在的 `#loading` | 并入 file-api |
| [fileOp.html](file:///d:/webdesign/lf-test/03-js-api/fileOp.html) | File System Access API（`showOpenFilePicker` / `showSaveFilePicker` / `createWritable`） | 仅 Chromium 可用、无降级、裸页面 | 并入 file-api |
| [cropper.html](file:///d:/webdesign/lf-test/03-js-api/cropper.html) | cropper.js、FileReader、`getCroppedCanvas` → `toDataURL`、AJAX 上传 | 上传接口不存在、旧插件 API、大量无用“播放器按钮”CSS | 并入 file-api，改原生 canvas 裁剪 |
| [qrious.html](file:///d:/webdesign/lf-test/03-js-api/qrious.html) | QRious / qrcode.js 双库、canvas 输出 | 无说明、无导出 | 并入 file-api，增加 PNG 导出 |
| [note.html](file:///d:/webdesign/lf-test/03-js-api/note.html) | localStorage CRUD、搜索高亮、JSON 导入导出、剪贴板降级、`storage` 跨标签同步、快捷键、暗色模式 | 质量最高，标签误标为 file-api | 保留，补说明与元数据 |

### B. 媒体 / 语音

| 文件 | 技术点 | 现状问题 | 建议 |
|---|---|---|---|
| [takePhoto.html](file:///d:/webdesign/lf-test/03-js-api/takePhoto.html) | `getUserMedia`、`video.srcObject`、`drawImage` 截图、`track.stop` | jsbridge.js 404（未使用）、需 https、无样式 | 重写为 camera.html |
| [speech.html](file:///d:/webdesign/lf-test/03-js-api/speech.html) | `webkitSpeechRecognition` + `SpeechSynthesisUtterance`（识别→回读） | 无错误处理、UI 裸、状态用自定义属性 | 合并 web-speech |
| [speech2.html](file:///d:/webdesign/lf-test/03-js-api/speech2.html) | JSGF 语法（`SpeechGrammarList`）+ 识别；混入 scroll-snap 轮播 | 语法在 Chrome 已失效、混入无关内容 | 合并 web-speech（作历史说明） |
| [speechRecognition.html](file:///d:/webdesign/lf-test/03-js-api/speechRecognition.html) | 识别/合成、颜色指令控制背景、Battery API | `recognition` 未初始化就绑定 click → 点击报错 | 合并 web-speech |
| [music-cat.html](file:///d:/webdesign/lf-test/03-js-api/music-cat.html) | `<audio>` 播放列表、顺序/单曲/随机、localStorage、键盘快捷键 | `list` 未定义（list.js 被注释）→ 首屏报错；mp3 资源缺失 | 合并 audio.html |
| [song.html](file:///d:/webdesign/lf-test/03-js-api/song.html) | Vue3 列表 CRUD、FileSaver 导出 | 样式简陋、依赖 song.js 全局变量 | 合并 audio.html（LRC 管理） |

### C. 交互

| 文件 | 技术点 | 现状问题 | 建议 |
|---|---|---|---|
| [drag.html](file:///d:/webdesign/lf-test/03-js-api/drag.html) | HTML5 DnD 全事件链、`setDragImage`、`effectAllowed`、鼠标拖拽、右下角缩放 | `<title>` 写成 border-radius 手册、无样式、jQuery、与 drag2 重复 | 合并重写 drag.html |
| [drag2.html](file:///d:/webdesign/lf-test/03-js-api/drag2.html) | 自写 `Drag` 原型类（handle / limit / lockX / lockY / 回调 / setCapture）、jQuery 插件 | 插件名拼成 `Drap`、依赖 jQuery、重复 | 并入 drag.html |
| [calendar.html](file:///d:/webdesign/lf-test/03-js-api/calendar.html) | 两套月历算法、闰年/首日计算、年月切换、CSS 翻页动画、事件委托 | CDN jQuery、两套逻辑重复、全局 `form_calendar` | 重写 calendar.html（原生+组件化） |

### D. 图形

| 文件 | 技术点 | 现状问题 | 建议 |
|---|---|---|---|
| [chart.html](file:///d:/webdesign/lf-test/03-js-api/chart.html) | Vue2 + ECharts + v-charts、`columns/rows` 数据协议、`settings` | 全靠 CDN、无讲解、Vue2 | 重写 chart.html |
| [webgl.html](file:///d:/webdesign/lf-test/03-js-api/webgl.html) | 原生 WebGL 管线：shader 编译、program 链接、buffer、attribute/uniform、`drawArrays` | 无说明、无动画、无 resize | 合并 webgl.html |
| [threejs.html](file:///d:/webdesign/lf-test/03-js-api/threejs.html) | Scene/Camera/Renderer/Mesh/Light、两套场景 | 引用的 `three.js` 不存在（只有 `three.min.js`）、两套场景叠加 | 并入 webgl.html |

### E. 网络 / 地图

| 文件 | 技术点 | 现状问题 | 建议 |
|---|---|---|---|
| [sse.html](file:///d:/webdesign/lf-test/03-js-api/sse.html) | `EventSource`、`onopen/onmessage/onerror`、`readyState` | 依赖 `localhost:8088` 后端、裸页面 | 重写 sse.html（含本地 mock） |
| [baidumap.html](file:///d:/webdesign/lf-test/03-js-api/baidumap.html) | AMap 2.0、AMapUI PositionPicker/PoiPicker、Geocoder 逆地理、Geolocation、省市区 ID 映射；后又混写 BMap 代码 | AMap/BMap 混写（BMap 未加载直接报错）、硬编码 key、外链图标 | 重写 baidumap.html（分页签 + key 配置说明） |

### F. 文档 / 工具

| 文件 | 技术点 | 现状问题 | 建议 |
|---|---|---|---|
| [markdown.html](file:///d:/webdesign/lf-test/03-js-api/markdown.html) | 仅是 `<pre>` 里的 Markdown 语法速查 | 不是编辑器，无渲染无交互 | 重写为编辑器+实时预览 |
| [regexp.html](file:///d:/webdesign/lf-test/03-js-api/regexp.html) | 实为杂项：localhost iframe、强制横屏、数组轮转、注释掉的正则/Promise | 与标题完全不符、垃圾代码 | 重写为正则测试器 |
| [fullpage.html](file:///d:/webdesign/lf-test/03-js-api/fullpage.html) | fullpage.js 整屏滚动、横向 slides、`afterLoad`、move.js 补间；另存 150 行被注释的 BST | `move.js` 404、标题误标“二叉树遍历”、依赖旧 jQuery | 重命名 scroll-fullpage.html 并重写 |
| [resume.html](file:///d:/webdesign/lf-test/03-js-api/resume.html) | A4 打印排版：`@page`、mm 单位、`break-before`、`@media print`、响应式 | 无 echarts（catalog 写错）、不属于 JS API | 迁到 01-css-html 或改标签（待定） |
| [chrome-snippets.html](file:///d:/webdesign/lf-test/03-js-api/chrome-snippets.html) + [snippet.js](file:///d:/webdesign/lf-test/03-js-api/snippet.js) | 24 个 DevTools 片段、复制/展开代码 | 页面 desc 写“16 个”，与内容 24 不一致 | 保留，仅修文案 |

## 二、确定性问题（顺带修复）

1. `threejs.html` 引用 `assets/lib/three.js` —— 文件不存在，实际只有 `three.min.js`。
2. `fullpage.html` 引用 `assets/lib/move.js` —— 不存在。
3. `takePhoto.html` 引用 `assets/lib/jsbridge.js` —— 不存在。
4. `music-cat.html` 全局 `list` 未定义，首屏必报 `ReferenceError`。
5. `speechRecognition.html` 的 `recognition` 未初始化即绑定点击，点击必报错。
6. `chrome-snippets.html` 文案数量 16 / 24 不一致。
7. catalog 元数据错误：fullpage（写成二叉树）、markdown（写成编辑器）、regexp（写成工具）、resume（写成 echarts）。

## 三、整改方案

目标：**24 → 16 页**，按“主题手册 + 多示例”组织，与 `01-css-html` 的专题页风格对齐。

| 目标页面 | 来源 | 示例数 | 主要扩展 |
|---|---|---|---|
| `file-api.html`（新） | file-slice + fileOp + cropper + qrious | 8 | FileReader、分片/合并、对象 URL、FS Access、拖放、canvas 裁剪、二维码导出 |
| `web-speech.html`（新） | speech + speech2 + speechRecognition | 6 | 识别状态机、TTS 参数、语音指令、麦克风可视化、JSGF 历史说明 |
| `camera.html`（新） | takePhoto | 5 | 前后摄像头切换、拍照、MediaRecorder 录像、getDisplayMedia 录屏、错误处理 |
| `audio.html`（新） | music-cat + song | 6 | 播放模式、进度/音量、快捷键、LRC 解析、localStorage 歌单、频谱 |
| `drag.html`（重写） | drag + drag2 | 6 | 列表排序、跨列表、文件拖入、Pointer Events、锁定/吸附、缩放 |
| `calendar.html`（重写） | calendar | 4 | 原生月历、组件化、范围选择、禁用日期/周起始 |
| `chart.html`（重写） | chart | 6 | Canvas 折线/柱/饼/环、SVG sparkline、ECharts 可选、DPR 适配 |
| `webgl.html`（重写） | webgl + threejs | 6 | 三角形、着色器动画、点阵、Three 场景四件套、旋转立方体、resize |
| `sse.html`（重写） | sse | 5 | 本地 mock、真实 SSE、fetch 流、WebSocket、断线重连 |
| `baidumap.html`（重写） | baidumap | 3 页签 | AMap 选点/POI/逆地理、BMap 独立加载、key 配置与降级 |
| `markdown.html`（重写） | markdown | 4 | 实时预览（本地 marked）、速查表、导出 md/html、XSS 说明 |
| `regexp.html`（重写） | regexp | 4 | 实时高亮、捕获组表、替换预览、常用正则库 |
| `scroll-fullpage.html`（重命名） | fullpage | 4 | fullpage.js、scroll-snap、IntersectionObserver、滚动进度 |
| `note.html`（保留） | note | — | 补使用说明、修正标签 |
| `resume.html`（保留/迁移） | resume | — | 打印排版说明、去掉 echarts 误标 |
| `chrome-snippets.html`（保留） | 原页 | 24 | 仅修文案 |

**执行阶段**

1. **阶段 0｜止血**：修复 7 处确定性问题与 catalog 元数据（不改变文件结构）。
2. **阶段 1｜外壳**：新增 `assets/js-demo.css` + `assets/js-demo.js`（深色 Hero、参数表、示例卡、页签、一键复制完整 HTML、toast），复用 `demo-header.js`。
3. **阶段 2｜文件与媒体**：file-api、web-speech、camera、audio。
4. **阶段 3｜交互与图形**：drag、calendar、chart、webgl。
5. **阶段 4｜网络与文档**：sse、baidumap、markdown、regexp、scroll-fullpage。
6. **阶段 5｜收尾**：删除旧文件 → 更新 `demo-catalog.json` / `main.html` → 重跑 `readname2index.html.js` → Grep 校验旧路径无残留、脚本 `node --check`、标签配对检查。

**约定**：能离线就离线（用本地 `assets/lib` 或纯原生实现）；必须联网的（地图、ECharts CDN）在卡片上明确标注并提供降级提示；所有示例前缀隔离，复制出的代码可独立运行。

以下 4 个决策需要你确认后我再动手。

---

