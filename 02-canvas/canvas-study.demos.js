/*!
 * canvas-study.demos.js —— canvasStudy.html 的实例数据
 * 每个实例只保存标题、说明、画布尺寸和一段可独立运行的 JS 代码：
 *   - 页面通过 new Function('cv', 'ctx', ...) 执行 code，实现“一键绘制 / 重绘”
 *   - 页面把 code 展示在代码块中，点击即可复制成完整可运行的 HTML
 * 代码中可直接使用：cv（canvas 元素）、ctx（2d 上下文）、requestAnimationFrame
 */
window.CANVAS_DEMOS = [
  {
    title: '线条与描边样式',
    desc: 'lineCap 决定线段两端的形状，lineJoin 决定折线拐角处的形状。strokeStyle + lineWidth 控制颜色与粗细。',
    w: 560,
    h: 260,
    code: `
// ===== 线帽 lineCap：线段两端的形状 =====
var caps = ['butt', 'round', 'square'];
caps.forEach(function (cap, i) {
  ctx.lineCap = cap;
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#4f6ef7';
  ctx.beginPath();
  ctx.moveTo(70, 60 + i * 70);
  ctx.lineTo(250, 60 + i * 70);
  ctx.stroke();

  ctx.fillStyle = '#475467';
  ctx.font = '13px Consolas, monospace';
  ctx.fillText('lineCap: ' + cap, 70, 40 + i * 70);
});

// ===== 拐角 lineJoin：折线拐点处的形状 =====
var joins = ['miter', 'round', 'bevel'];
joins.forEach(function (join, i) {
  ctx.lineJoin = join;
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(330, 40 + i * 70);
  ctx.lineTo(380, 90 + i * 70);
  ctx.lineTo(430, 40 + i * 70);
  ctx.lineTo(480, 90 + i * 70);
  ctx.stroke();

  ctx.fillStyle = '#475467';
  ctx.font = '13px Consolas, monospace';
  ctx.fillText('lineJoin: ' + join, 330, 25 + i * 70);
});
`
  },
  {
    title: '矩形与基本路径',
    desc: 'fillRect / strokeRect / clearRect 属于“立即绘制”方法；而三角形这类自由图形要先 beginPath，再用 moveTo / lineTo 连点，最后 fill 或 stroke。',
    w: 560,
    h: 260,
    code: `
// 立即绘制：给出坐标就直接画，不需要 beginPath
ctx.fillStyle = '#eef2ff';
ctx.fillRect(30, 40, 170, 100);
ctx.strokeStyle = '#4f6ef7';
ctx.lineWidth = 3;
ctx.strokeRect(30, 40, 170, 100);

// clearRect：把一块矩形区域擦成透明（露出画布底色）
ctx.fillStyle = '#f59e0b';
ctx.fillRect(55, 65, 120, 50);
ctx.clearRect(80, 80, 70, 20);

// 自由路径：beginPath 开启新路径 → moveTo 落笔 → lineTo 连线 → closePath 收口
ctx.beginPath();
ctx.moveTo(320, 190);
ctx.lineTo(400, 50);
ctx.lineTo(480, 190);
ctx.closePath();
ctx.fillStyle = 'rgba(79, 110, 247, .25)';
ctx.fill();
ctx.lineWidth = 3;
ctx.strokeStyle = '#4f6ef7';
ctx.stroke();

// 同样的路径调用 fill 和 stroke，就能得到“填充 + 描边”效果
ctx.fillStyle = '#475467';
ctx.font = '13px Consolas, monospace';
ctx.fillText('fillRect / strokeRect / clearRect', 30, 175);
ctx.fillText('beginPath → moveTo → lineTo → closePath', 300, 225);
`
  },
  {
    title: '圆弧与饼图',
    desc: 'arc(x, y, 半径, 起始弧度, 结束弧度, 是否逆时针)。角度全部用弧度制，一整圈是 2π；饼图的每一块都从圆心出发，所以先 moveTo 到圆心。',
    w: 560,
    h: 260,
    code: `
// ===== 饼图：把 2π 按比例切成若干扇形 =====
var cx = 150, cy = 130, r = 95;
var data = [
  { v: 38, c: '#4f6ef7' },
  { v: 27, c: '#22c55e' },
  { v: 21, c: '#f59e0b' },
  { v: 14, c: '#ef4444' }
];
var start = -Math.PI / 2;          // 从 12 点方向开始
data.forEach(function (item) {
  var end = start + item.v / 100 * Math.PI * 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);              // 扇形必须从圆心落笔
  ctx.arc(cx, cy, r, start, end);
  ctx.closePath();
  ctx.fillStyle = item.c;
  ctx.fill();
  start = end;
});

// ===== 环形进度条：只描边一段圆弧 =====
ctx.beginPath();
ctx.arc(420, 130, 80, -Math.PI / 2, Math.PI * 2 - Math.PI / 2);
ctx.lineWidth = 22;
ctx.strokeStyle = '#e2e8f0';
ctx.stroke();

ctx.beginPath();
ctx.arc(420, 130, 80, -Math.PI / 2, Math.PI * 0.35);
ctx.strokeStyle = '#4f6ef7';
ctx.stroke();

ctx.fillStyle = '#1e293b';
ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
ctx.textAlign = 'center';
ctx.fillText('65%', 420, 137);
ctx.font = '12px Consolas, monospace';
ctx.fillStyle = '#64748b';
ctx.fillText('arc 描边', 420, 240);
ctx.textAlign = 'left';
`
  },
  {
    title: '贝塞尔曲线',
    desc: 'quadraticCurveTo 只有一个控制点，bezierCurveTo 有两个控制点（能做 S 形）。虚线画出的连线可以帮助理解“曲线是被控制点拉过去的”。',
    w: 560,
    h: 260,
    code: `
// ===== 二次贝塞尔：一个控制点 =====
ctx.beginPath();
ctx.moveTo(40, 200);
ctx.quadraticCurveTo(160, 30, 280, 200);
ctx.strokeStyle = '#4f6ef7';
ctx.lineWidth = 3;
ctx.stroke();

// ===== 三次贝塞尔：两个控制点，可画出 S 形 =====
ctx.beginPath();
ctx.moveTo(320, 200);
ctx.bezierCurveTo(380, 60, 450, 250, 520, 90);
ctx.strokeStyle = '#22c55e';
ctx.stroke();

// ===== 把控制点与连线也画出来 =====
ctx.setLineDash([5, 5]);
ctx.lineWidth = 1;
ctx.strokeStyle = 'rgba(100, 116, 139, .7)';
ctx.beginPath();
ctx.moveTo(40, 200);  ctx.lineTo(160, 30);   ctx.lineTo(280, 200);
ctx.moveTo(320, 200); ctx.lineTo(380, 60);
ctx.moveTo(520, 90);  ctx.lineTo(450, 250);
ctx.stroke();
ctx.setLineDash([]);

function dot(x, y, color) {
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
dot(160, 30, '#4f6ef7');
dot(380, 60, '#22c55e');
dot(450, 250, '#22c55e');

ctx.fillStyle = '#475467';
ctx.font = '13px Consolas, monospace';
ctx.fillText('quadraticCurveTo', 40, 235);
ctx.fillText('bezierCurveTo', 320, 235);
`
  },
  {
    title: '颜色、透明度与叠加',
    desc: 'rgba() 与 hsl() 都能直接写进 fillStyle；globalAlpha 则统一控制“接下来所有绘制”的透明度。多个半透明圆叠在一起，重叠处颜色会自然变深。',
    w: 560,
    h: 260,
    code: `
// ===== globalAlpha：统一降低后续绘制的透明度 =====
var colors = ['#4f6ef7', '#22c55e', '#f59e0b', '#ef4444'];
ctx.globalAlpha = 0.35;
colors.forEach(function (c, i) {
  ctx.beginPath();
  ctx.arc(105 + i * 52, 105, 62, 0, Math.PI * 2);
  ctx.fillStyle = c;
  ctx.fill();
});
ctx.globalAlpha = 1;              // 用完记得复原

// ===== rgba：同一个颜色由浅到深 =====
for (var i = 0; i < 10; i++) {
  ctx.fillStyle = 'rgba(79, 110, 247, ' + (i + 1) / 10 + ')';
  ctx.fillRect(355 + i * 18, 30, 16, 150);
}

// ===== hsl：色相每 30° 取一个颜色 =====
for (var j = 0; j < 12; j++) {
  ctx.fillStyle = 'hsl(' + (j * 30) + ', 75%, 55%)';
  ctx.fillRect(355 + j * 15, 205, 14, 26);
}

ctx.fillStyle = '#475467';
ctx.font = '13px Consolas, monospace';
ctx.fillText('globalAlpha 叠加', 45, 215);
ctx.fillText('rgba 渐变 / hsl 色相', 355, 190);
`
  },
  {
    title: '线性渐变与径向渐变',
    desc: 'createLinearGradient 沿两点连线过渡，createRadialGradient 由内向外扩散。渐变对象是“坐标相关”的，画之前先定好起止点，再交给 fillStyle。',
    w: 560,
    h: 260,
    code: `
// ===== 水平线性渐变 =====
var lg = ctx.createLinearGradient(40, 0, 300, 0);
lg.addColorStop(0, '#4f6ef7');
lg.addColorStop(0.5, '#a855f7');
lg.addColorStop(1, '#ec4899');
ctx.fillStyle = lg;
ctx.fillRect(40, 30, 260, 55);

// ===== 竖直线性渐变 + 文字 =====
var lg2 = ctx.createLinearGradient(0, 120, 0, 175);
lg2.addColorStop(0, '#0ea5e9');
lg2.addColorStop(1, '#22c55e');
ctx.fillStyle = lg2;
ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
ctx.fillText('CANVAS', 40, 170);

// ===== 径向渐变：从高光点到边缘，画一颗球 =====
var rg = ctx.createRadialGradient(435, 90, 8, 435, 105, 75);
rg.addColorStop(0, '#ffffff');
rg.addColorStop(0.35, '#60a5fa');
rg.addColorStop(1, '#1d4ed8');
ctx.beginPath();
ctx.arc(435, 110, 72, 0, Math.PI * 2);
ctx.fillStyle = rg;
ctx.fill();

ctx.fillStyle = '#64748b';
ctx.font = '12px Consolas, monospace';
ctx.fillText('createRadialGradient', 370, 215);
ctx.fillText('createLinearGradient', 40, 215);
`
  },
  {
    title: '状态栈与坐标系变换',
    desc: 'translate / rotate / scale 会累积改变坐标系，而且会影响后面所有绘制。save() 入栈、restore() 出栈，是控制变换范围的标准做法。',
    w: 560,
    h: 260,
    code: `
// ===== 12 瓣花：反复“保存 → 旋转 → 画 → 恢复” =====
ctx.save();
ctx.translate(150, 130);                // 原点挪到画布中心
for (var i = 0; i < 12; i++) {
  ctx.save();
  ctx.rotate(i * Math.PI / 6);          // 每一瓣转 30°
  ctx.beginPath();
  ctx.ellipse(0, -55, 22, 55, 0, 0, Math.PI * 2);
  ctx.fillStyle = i % 2 ? '#a855f7' : '#4f6ef7';
  ctx.fill();
  ctx.restore();
}
ctx.restore();                          // 原点、旋转全部还原

// ===== scale：坐标与线宽一起被放大 =====
ctx.save();
ctx.scale(2, 2);
ctx.strokeStyle = '#22c55e';
ctx.lineWidth = 3;                      // 实际显示为 6px
ctx.strokeRect(180, 20, 45, 35);        // 实际画到 360,40 / 90x70
ctx.restore();

ctx.fillStyle = '#64748b';
ctx.font = '12px Consolas, monospace';
ctx.fillText('scale(2, 2) 后', 380, 175);
ctx.fillText('strokeRect(180, 20, 45, 35)', 380, 195);
ctx.fillText('坐标与线宽都是原来的 2 倍', 380, 215);
`
  },
  {
    title: '文字绘制',
    desc: 'font 的写法和 CSS 一致（必须带字号和字体）。textAlign 控制水平对齐，textBaseline 控制垂直对齐；measureText 能量出文字宽度，用来做居中或排版。',
    w: 560,
    h: 260,
    code: `
ctx.fillStyle = '#1e293b';
ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
ctx.fillText('fillText 填充文字', 30, 62);

ctx.font = '34px "Microsoft YaHei", sans-serif';
ctx.strokeStyle = '#4f6ef7';
ctx.lineWidth = 2;
ctx.strokeText('strokeText 描边文字', 30, 112);

// 用 measureText 量宽度，实现真正的水平居中
var text = 'measured 居中';
ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
var w = ctx.measureText(text).width;
ctx.fillStyle = '#22c55e';
ctx.fillText(text, (cv.width - w) / 2, 172);

// textAlign / textBaseline 的组合
ctx.font = '13px Consolas, monospace';
ctx.fillStyle = '#64748b';
ctx.textAlign = 'left';
ctx.fillText('textAlign: left', 30, 216);
ctx.textAlign = 'center';
ctx.fillText('center', 280, 216);
ctx.textAlign = 'right';
ctx.fillText('right', 530, 216);
ctx.textAlign = 'left';

// 虚线基准线，方便观察对齐效果
ctx.setLineDash([4, 4]);
ctx.strokeStyle = '#cbd5e1';
ctx.lineWidth = 1;
ctx.beginPath();
ctx.moveTo(20, 220); ctx.lineTo(540, 220);
ctx.stroke();
ctx.setLineDash([]);
`
  },
  {
    title: '图片绘制与裁剪',
    desc: 'drawImage 可以把 canvas、video、img 画到画布上。没有外部图片时，可以先用一个离屏 canvas 造贴图；clip() 则先把形状定下来，之后所有绘制都被裁进这个形状。',
    w: 560,
    h: 260,
    code: `
// ===== 造一张“贴图”：离屏 canvas 完全离线可用 =====
var off = document.createElement('canvas');
off.width = off.height = 90;
var o = off.getContext('2d');
var g = o.createLinearGradient(0, 0, 90, 90);
g.addColorStop(0, '#4f6ef7');
g.addColorStop(1, '#a855f7');
o.fillStyle = g;
o.fillRect(0, 0, 90, 90);
o.strokeStyle = 'rgba(255,255,255,.85)';
o.lineWidth = 8;
o.beginPath();
o.arc(45, 45, 24, 0, Math.PI * 2);
o.stroke();

// drawImage(图, dx, dy, dw, dh)：直接铺到画布上
ctx.drawImage(off, 40, 55, 150, 150);

// ===== clip：先定形状，后画的全部被裁剪 =====
ctx.save();
ctx.beginPath();
ctx.arc(410, 130, 85, 0, Math.PI * 2);
ctx.clip();
// 裁剪区域内画一张更大的贴图 + 斜纹
ctx.drawImage(off, 300, 20, 220, 220);
ctx.strokeStyle = 'rgba(255,255,255,.6)';
ctx.lineWidth = 10;
for (var i = -4; i < 8; i++) {
  ctx.beginPath();
  ctx.moveTo(300 + i * 40, 40);
  ctx.lineTo(300 + i * 40 + 180, 230);
  ctx.stroke();
}
ctx.restore();

ctx.fillStyle = '#64748b';
ctx.font = '12px Consolas, monospace';
ctx.fillText('drawImage', 40, 235);
ctx.fillText('clip() 圆形裁剪', 350, 235);
`
  },
  {
    title: '像素级处理',
    desc: 'getImageData 取出像素数组（每 4 个值为一组 RGBA），改完数值再用 putImageData 写回。这个方式能做灰度、反色、马赛克、滤镜等效果。',
    w: 560,
    h: 260,
    code: `
// ===== 先画一张彩色底图 =====
var g = ctx.createLinearGradient(0, 0, 560, 0);
g.addColorStop(0, '#4f6ef7');
g.addColorStop(0.5, '#f59e0b');
g.addColorStop(1, '#ef4444');
ctx.fillStyle = g;
ctx.fillRect(0, 0, 560, 260);
ctx.fillStyle = '#fff';
ctx.font = 'bold 38px "Microsoft YaHei", sans-serif';
ctx.fillText('PIXELS', 45, 145);

// ===== 取出右半边的像素，逐像素改色 =====
var img = ctx.getImageData(280, 0, 280, 260);
var d = img.data;
for (var i = 0; i < d.length; i += 4) {
  var gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  d[i]     = 255 - gray;   // R
  d[i + 1] = gray;         // G
  d[i + 2] = 255 - gray * 0.6; // B
  // d[i + 3] 是 alpha，保持不动
}
ctx.putImageData(img, 280, 0);

ctx.fillStyle = 'rgba(255,255,255,.9)';
ctx.font = '13px Consolas, monospace';
ctx.fillText('原图', 20, 240);
ctx.fillText('getImageData + putImageData 处理过', 300, 240);
`
  },
  {
    title: '合成模式',
    desc: 'globalCompositeOperation 决定“新图元如何叠加到已有像素上”。multiply 变暗、screen 变亮、xor 只留不重叠部分、destination-out 相当于橡皮擦。',
    w: 560,
    h: 260,
    code: `
var modes = ['source-over', 'multiply', 'screen', 'xor', 'destination-out'];
modes.forEach(function (mode, i) {
  var x = 56 + i * 112;

  // 底图：蓝色圆
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#4f6ef7';
  ctx.beginPath();
  ctx.arc(x - 16, 105, 38, 0, Math.PI * 2);
  ctx.fill();

  // 上层的橙色圆按指定模式叠加
  ctx.globalCompositeOperation = mode;
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(x + 16, 105, 38, 0, Math.PI * 2);
  ctx.fill();

  // 立刻复原，避免影响后面的绘制
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#64748b';
  ctx.font = '11px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(mode, x, 195);
  ctx.textAlign = 'left';
});
`
  },
  {
    title: '动画：requestAnimationFrame',
    desc: 'canvas 的动画＝每帧清屏（或盖一层半透明）＋重画。用 requestAnimationFrame 回调代替 setInterval，能跟随屏幕刷新率、切到后台自动降频。',
    w: 560,
    h: 260,
    code: `
var W = cv.width, H = cv.height;
var dots = [];

for (var i = 0; i < 70; i++) {
  dots.push({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 2 + Math.random() * 3,
    vx: (Math.random() - 0.5) * 1.8,
    vy: (Math.random() - 0.5) * 1.8,
    c: 'hsl(' + Math.floor(Math.random() * 360) + ', 80%, 60%)'
  });
}

function frame() {
  // 半透明底色形成拖尾；想要彻底清屏就换成 clearRect
  ctx.fillStyle = 'rgba(248, 250, 252, .2)';
  ctx.fillRect(0, 0, W, H);

  dots.forEach(function (p) {
    p.x += p.vx;
    p.y += p.vy;
    // 撞到边界就反向
    if (p.x < 0 || p.x > W) p.vx *= -1;
    if (p.y < 0 || p.y > H) p.vy *= -1;

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.c;
    ctx.fill();
  });

  requestAnimationFrame(frame);   // 预约下一帧
}

requestAnimationFrame(frame);
`
  },
  {
    title: '交互：随手画画',
    desc: '用 onpointerdown / onpointermove / onpointerup 属性赋值（而不是 addEventListener），重复运行不会重复绑定事件。坐标需要按 CSS 缩放比例换算回画布像素。',
    w: 560,
    h: 260,
    interactive: true,
    code: `
var drawing = false;
var last = { x: 0, y: 0 };
var hue = 210;

// 铺一层白底
ctx.fillStyle = '#fff';
ctx.fillRect(0, 0, cv.width, cv.height);

cv.style.cursor = 'crosshair';
cv.style.touchAction = 'none';     // 避免手机上拖动页面

function pos(e) {
  var r = cv.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * cv.width / r.width,
    y: (e.clientY - r.top) * cv.height / r.height
  };
}

cv.onpointerdown = function (e) {
  drawing = true;
  last = pos(e);
};

cv.onpointermove = function (e) {
  if (!drawing) return;
  var p = pos(e);
  ctx.beginPath();
  ctx.moveTo(last.x, last.y);
  ctx.lineTo(p.x, p.y);
  ctx.strokeStyle = 'hsl(' + hue + ', 75%, 55%)';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  last = p;
  hue = (hue + 3) % 360;           // 颜色慢慢变化
};

cv.onpointerup = cv.onpointerleave = function () {
  drawing = false;
};

ctx.fillStyle = '#94a3b8';
ctx.font = '14px "Microsoft YaHei", sans-serif';
ctx.fillText('按住鼠标（或手指）在画布上拖动试试', 150, 135);
`
  }
];
