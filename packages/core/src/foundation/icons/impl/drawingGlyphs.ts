/**
 * 金融专业绘图与游标选择图标集（`24×24` 原生网格，主笔触 `1.5px`，解析几何精确圆环外切）。
 *
 * 视觉与契约纪律：
 * - 覆盖全部 39 个 `DrawingKind` 及 3 类游标选择工具 + 空头盈亏比；
 * - 控制锚点统一采用 `r = 1.85` 真透明空心圆环，所有连接线段在圆周切点处以解析几何精确截断（零穿模、零断缝）；
 * - 天然面积工具（通道、斐波黄金带、多空止盈止损区、谐波翼面、几何形）内置烟熏玻璃景深微面；
 * - 每个规格的第一条 `<path>` 严格承载该工具唯一主结构路径，保障工具栏投影契约全绿。
 */

import type { KlcIconSpec } from '../types.js'
import { c, g, l, p, poly, r } from './builders.js'

const drawing = (id: string, label: string, nodes: KlcIconSpec['nodes']): KlcIconSpec => ({
  id,
  label,
  category: 'drawing',
  grid: 24,
  nodes,
})

const BASE_DRAWING_ICON_SPECS: readonly KlcIconSpec[] = [
  // ── 游标与选区（3） ──────────────────────────────────────────────────
  drawing('cursor', '十字游标', [
    p(
      'M4.99 5.57a0.44 0.44 0 0 1 0.57 -0.57l14.08 5.72a0.44 0.44 0 0 1 -0.06 0.83l-5.39 1.39a1.76 1.76 0 0 0 -1.27 1.26l-1.39 5.39a0.44 0.44 0 0 1 -0.83 0.06Z',
      {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
        join: 'round',
        fx: 'cursor-tap',
        ox: 6,
        oy: 6,
      },
    ),
  ]),
  drawing('box-select', '框选缩放', [
    r(5.5, 5.5, 13, 13, 1.5, { w: 0, wash: true, fillTone: 'cyan' }),
    p(
      'M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4H8.5M15.5 4H18.5A1.5 1.5 0 0 1 20 5.5V8.5M20 15.5V18.5A1.5 1.5 0 0 1 18.5 20H15.5M8.5 20H5.5A1.5 1.5 0 0 1 4 18.5V15.5',
      { strokeTone: 'blue', fx: 'search-scan' },
    ),
    p('M12 9.2V14.8M9.2 12H14.8', {
      w: 1.25,
      op: 0.62,
      strokeTone: 'cyan',
      fx: 'badge-pop',
      ox: 12,
      oy: 12,
    }),
  ]),
  drawing('range-select', '时间区间选区', [
    r(5, 5, 14, 14, 1, { w: 0, wash: true, fillTone: 'blue' }),
    p('M5 4.5V19.5M19 4.5V19.5', { strokeTone: 'blue' }),
    g('search-scan', [
      l(8, 12, 16, 12, { w: 1.25, op: 0.65, strokeTone: 'cyan' }),
      p('M10.2 9.5L7.6 12L10.2 14.5M13.8 9.5L16.4 12L13.8 14.5', {
        w: 1.3,
        strokeTone: 'cyan',
        join: 'round',
      }),
    ]),
  ]),

  // ── 趋势与定标线条（9） ──────────────────────────────────────────────
  drawing('trend-line', '趋势线', [
    p('M6.81 17.19L17.19 6.81', { strokeTone: 'blue', fx: 'draw' }),
    c(5.5, 18.5, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(18.5, 5.5, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),
  drawing('ray', '射线', [
    p('M6.81 17.19L20 4', { strokeTone: 'blue', fx: 'draw' }),
    p('M15.2 4H20V8.8', { strokeTone: 'cyan', join: 'round', fx: 'draw', stagger: 1 }),
    c(5.5, 18.5, 1.85, { strokeTone: 'cyan', stagger: 0 }),
  ]),
  drawing('extended-line', '延长线', [
    p('M3.5 20.5L7.19 16.81M9.81 14.19L14.19 9.81M16.81 7.19L20.5 3.5', {
      strokeTone: 'blue',
      fx: 'draw',
    }),
    c(8.5, 15.5, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(15.5, 8.5, 1.85, { strokeTone: 'cyan', stagger: 1 }),
  ]),
  drawing('horizontal-line', '水平线', [
    p('M7.35 12L16.65 12', { strokeTone: 'blue', fx: 'draw' }),
    p('M2.8 12H3.65M20.35 12H21.2', { w: 1.25, op: 0.5, strokeTone: 'cyan' }),
    c(5.5, 12, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(18.5, 12, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),
  drawing('horizontal-ray', '水平射线', [
    p('M7.35 12L20 12', { strokeTone: 'blue', fx: 'draw' }),
    p('M17 9L20 12L17 15', { strokeTone: 'cyan', join: 'round', fx: 'draw', stagger: 1 }),
    c(5.5, 12, 1.85, { strokeTone: 'cyan', stagger: 0 }),
  ]),
  drawing('vertical-line', '垂直线', [
    p('M12 7.35L12 16.65', { strokeTone: 'blue', fx: 'draw' }),
    p('M12 2.8V3.65M12 20.35V21.2', { w: 1.25, op: 0.5, strokeTone: 'cyan' }),
    c(12, 5.5, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(12, 18.5, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),
  drawing('cross-line', '十字线', [
    p('M12 3.5V10.15M12 13.85V20.5M3.5 12H10.15M13.85 12H20.5', {
      strokeTone: 'blue',
      fx: 'draw',
    }),
    c(12, 12, 1.85, { strokeTone: 'cyan', stagger: 1 }),
  ]),
  drawing('info-line', '信息线', [
    p('M6.81 17.69L17.69 6.81', { strokeTone: 'blue', fx: 'draw' }),
    r(4, 4.2, 8.2, 5.2, 1.3, {
      w: 1.25,
      wash: true,
      fillTone: 'cyan',
      strokeTone: 'cyan',
    }),
    l(6, 6.8, 10.2, 6.8, { w: 1.15, op: 0.65, strokeTone: 'cyan' }),
    c(5.5, 19, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(19, 5.5, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),
  drawing('trendangle', '趋势角度', [
    p('M6.81 17.19L17.19 6.81', { strokeTone: 'blue', fx: 'draw' }),
    p('M7.35 18.5L20 18.5', { w: 1.2, dash: '2.2 2.2', op: 0.55, strokeTone: 'cyan', fx: 'flow' }),
    p('M13.5 18.5A8 8 0 0 0 11.16 12.84', {
      w: 1.3,
      strokeTone: 'gold',
      fx: 'draw',
      stagger: 1,
    }),
    c(5.5, 18.5, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(18.5, 5.5, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),

  // ── 通道（4） ────────────────────────────────────────────────────────
  drawing('parallel-channel', '平行通道', [
    poly('4,13.5 19.5,5.5 20,10.5 4.5,18.5', { w: 0, wash: true, fillTone: 'blue' }),
    p('M4 13.5L17.86 6.35', { strokeTone: 'blue', fx: 'draw' }),
    p('M4.25 16L19.75 8', {
      w: 1.15,
      dash: '2.2 2.2',
      op: 0.52,
      strokeTone: 'cyan',
      fx: 'flow',
    }),
    p('M6.14 17.65L20 10.5', { strokeTone: 'blue', fx: 'draw', stagger: 1 }),
    c(19.5, 5.5, 1.85, { strokeTone: 'cyan', stagger: 1 }),
    c(4.5, 18.5, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),
  drawing('regression-channel', '回归趋势', [
    poly('4.2,14.8 19.8,4.8 19.8,12.8 4.2,19.8', { w: 0, wash: true, fillTone: 'blue' }),
    p('M4.2 14.8L19.8 4.8', { strokeTone: 'blue', fx: 'draw' }),
    p('M4.2 17.3L19.8 8.8', {
      w: 1.25,
      dash: '2.2 2',
      op: 0.72,
      strokeTone: 'gold',
      fx: 'flow',
    }),
    p('M4.2 19.8L19.8 12.8', { strokeTone: 'blue', fx: 'draw', stagger: 1 }),
  ]),
  drawing('flat-line', '平滑顶底', [
    poly('4.5,6 19.5,6 19.5,11 4.5,18.5', { w: 0, wash: true, fillTone: 'gold' }),
    p('M6.35 6L17.65 6', { strokeTone: 'gold', fx: 'draw' }),
    p('M6.15 17.67L17.85 11.83', { strokeTone: 'up', fx: 'draw', stagger: 1 }),
    c(4.5, 6, 1.85, { strokeTone: 'gold', stagger: 0 }),
    c(19.5, 6, 1.85, { strokeTone: 'gold', stagger: 1 }),
    c(4.5, 18.5, 1.85, { strokeTone: 'up', stagger: 1 }),
    c(19.5, 11, 1.85, { strokeTone: 'up', stagger: 2 }),
  ]),
  drawing('disjoint-channel', '不相交通道', [
    poly('4,6.5 20,9.5 20,14.5 4,18.5', { w: 0, wash: true, fillTone: 'violet' }),
    p('M4 6.5L18.18 9.16', { strokeTone: 'violet', fx: 'draw' }),
    p('M5.79 18.05L20 14.5', { strokeTone: 'cyan', fx: 'draw', stagger: 1 }),
    c(20, 9.5, 1.85, { strokeTone: 'cyan', stagger: 1 }),
    c(4, 18.5, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),

  // ── 斐波那契与江恩（6） ──────────────────────────────────────────────
  drawing('fib-retracement', '斐波那契回撤', [
    r(3.5, 9.5, 17, 5, 0.5, { w: 0, wash: true, fillTone: 'gold' }),
    p('M3.5 5H6.15M9.85 5H20.5', { strokeTone: 'gold', fx: 'draw' }),
    p('M3.5 9.5H20.5', { w: 1.2, op: 0.62, strokeTone: 'gold', fx: 'draw', stagger: 1 }),
    p('M3.5 14.5H20.5', { w: 1.2, op: 0.62, strokeTone: 'gold', fx: 'draw', stagger: 2 }),
    p('M3.5 19H14.15M17.85 19H20.5', { strokeTone: 'cyan', fx: 'draw', stagger: 3 }),
    c(8, 5, 1.85, { strokeTone: 'gold', stagger: 0 }),
    c(16, 19, 1.85, { strokeTone: 'cyan', stagger: 3 }),
  ]),
  drawing('fib-extension', '斐波那契扩展', [
    r(14, 6.2, 6.8, 5.3, 0.5, { w: 0, wash: true, fillTone: 'gold' }),
    p('M3.5 19L9.2 5L14 13', { strokeTone: 'gold', join: 'round', fx: 'draw' }),
    p('M14 6.2H20.8', { w: 1.25, strokeTone: 'gold', fx: 'draw', stagger: 1 }),
    p('M14 11.5H20.8', { w: 1.2, op: 0.62, strokeTone: 'gold', fx: 'draw', stagger: 2 }),
    p('M14 16.8H20.8', { w: 1.2, op: 0.52, strokeTone: 'cyan', fx: 'draw', stagger: 3 }),
    c(9.2, 5, 1.4, { fillSolid: true, fillTone: 'gold' }),
    c(14, 13, 1.4, { fillSolid: true, fillTone: 'cyan' }),
  ]),
  drawing('fib-extension-trend', '基于趋势的斐波扩展', [
    r(15.5, 7.2, 5.5, 5.3, 0.5, { w: 0, wash: true, fillTone: 'gold' }),
    p('M3.2 19L7.4 6.8L11.4 14.6L15.5 4.8', {
      strokeTone: 'gold',
      join: 'round',
      fx: 'draw',
    }),
    p('M15.5 7.2H21', { w: 1.25, strokeTone: 'gold', fx: 'draw', stagger: 1 }),
    p('M15.5 12.5H21', { w: 1.2, op: 0.62, strokeTone: 'gold', fx: 'draw', stagger: 2 }),
    p('M15.5 17.8H21', { w: 1.15, op: 0.5, strokeTone: 'cyan', fx: 'draw', stagger: 3 }),
    c(15.5, 4.8, 1.4, { fillSolid: true, fillTone: 'gold' }),
  ]),
  drawing('gann-box', '江恩箱', [
    r(4.2, 4.2, 15.6, 15.6, 1.4, { wash: true, fillTone: 'violet', strokeTone: 'violet' }),
    p('M9.4 4.2V19.8M14.6 4.2V19.8M4.2 9.4H19.8M4.2 14.6H19.8', {
      w: 1.05,
      op: 0.4,
      strokeTone: 'cyan',
    }),
    p('M4.6 19.4L19.4 4.6', { strokeTone: 'violet', fx: 'draw' }),
    p('M4.6 19.4L19.4 12M4.6 19.4L12 4.6', {
      w: 1.15,
      op: 0.58,
      strokeTone: 'cyan',
      fx: 'draw',
      stagger: 1,
    }),
  ]),
  drawing('gann-fan', '江恩角度线', [
    poly('5,19 12.5,4 20,11.5', { w: 0, wash: true, fillTone: 'violet' }),
    p('M6.31 17.69L20 4', { strokeTone: 'violet', fx: 'draw' }),
    p('M5.83 17.35L12.5 4M6.65 18.17L20 11.5', {
      w: 1.25,
      op: 0.65,
      strokeTone: 'cyan',
      fx: 'draw',
      stagger: 1,
    }),
    p('M6.84 18.78L20 17.2', { w: 1.15, op: 0.48, strokeTone: 'cyan', fx: 'draw', stagger: 2 }),
    c(5, 19, 1.85, { strokeTone: 'violet', stagger: 0 }),
  ]),
  drawing('gann-square', '江恩正方', [
    r(4.2, 4.2, 15.6, 15.6, 1.4, { wash: true, fillTone: 'violet', strokeTone: 'violet' }),
    p('M4.6 19.4L19.4 4.6', { strokeTone: 'violet', fx: 'draw' }),
    p('M12.2 19.8A8 8 0 0 0 4.2 11.8', {
      w: 1.2,
      strokeTone: 'gold',
      fx: 'draw',
      stagger: 1,
    }),
    p('M19.8 19.8A15.6 15.6 0 0 0 4.2 4.2', {
      w: 1.15,
      op: 0.58,
      strokeTone: 'cyan',
      fx: 'draw',
      stagger: 2,
    }),
  ]),

  // ── 测量与多空计划（3） ──────────────────────────────────────────────
  drawing('date-price-range', '日期与价格范围', [
    r(4, 5, 16, 14, 1.8, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    g('search-scan', [
      p('M12 7.5V16.5M7.2 12H16.8', { w: 1.2, op: 0.65, strokeTone: 'cyan' }),
      p(
        'M10.2 9.3L12 7.5L13.8 9.3M10.2 14.7L12 16.5L13.8 14.7M9 10.2L7.2 12L9 13.8M15 10.2L16.8 12L15 13.8',
        { w: 1.2, strokeTone: 'cyan', join: 'round' },
      ),
    ]),
  ]),
  drawing('position', '多头盈亏比', [
    r(4.2, 4.5, 14.8, 8.5, 1, { w: 0, wash: true, fillTone: 'up' }),
    r(4.2, 13, 14.8, 6.5, 1, { w: 0, wash: true, fillTone: 'down' }),
    p('M4.2 13V5.5A1 1 0 0 1 5.2 4.5H19V11.15', {
      strokeTone: 'up',
      join: 'round',
      fx: 'draw',
    }),
    p('M4.2 13V18.5A1 1 0 0 0 5.2 19.5H19V14.85', {
      w: 1.2,
      dash: '2.2 2',
      op: 0.68,
      strokeTone: 'down',
      fx: 'flow',
    }),
    l(3.2, 13, 17.15, 13, { strokeTone: 'up' }),
    c(19, 13, 1.85, { strokeTone: 'up', stagger: 1 }),
  ]),
  drawing('short-position', '空头盈亏比', [
    r(4.2, 4.5, 14.8, 6.5, 1, { w: 0, wash: true, fillTone: 'down' }),
    r(4.2, 11, 14.8, 8.5, 1, { w: 0, wash: true, fillTone: 'up' }),
    p('M4.2 11V18.5A1 1 0 0 0 5.2 19.5H19V12.85', {
      strokeTone: 'up',
      join: 'round',
      fx: 'draw',
    }),
    p('M4.2 11V5.5A1 1 0 0 1 5.2 4.5H19V9.15', {
      w: 1.2,
      dash: '2.2 2',
      op: 0.68,
      strokeTone: 'down',
      fx: 'flow',
    }),
    l(3.2, 11, 17.15, 11, { strokeTone: 'down' }),
    c(19, 11, 1.85, { strokeTone: 'down', stagger: 1 }),
  ]),

  // ── 几何形状与标注（9） ──────────────────────────────────────────────
  drawing('rectangle', '矩形', [
    r(4.5, 6.2, 15, 11.6, 1, { w: 0, wash: true, fillTone: 'blue' }),
    p('M6.35 6.2H18.5A1 1 0 0 1 19.5 7.2V15.95M17.65 17.8H5.5A1 1 0 0 1 4.5 16.8V8.05', {
      strokeTone: 'blue',
      join: 'round',
      fx: 'draw',
    }),
    c(4.5, 6.2, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(19.5, 17.8, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),
  drawing('rotatedrect', '旋转矩形', [
    poly('4.5,14.2 9.8,4.5 19.5,9.8 14.2,19.5', { w: 0, wash: true, fillTone: 'violet' }),
    p('M4.5 14.2L8.91 6.13M11.42 5.39L19.5 9.8L14.2 19.5L4.5 14.2', {
      strokeTone: 'violet',
      join: 'round',
      fx: 'draw',
    }),
    c(9.8, 4.5, 1.85, { strokeTone: 'cyan', stagger: 1 }),
  ]),
  drawing('circle', '正圆', [
    p('M12 4.2A7.8 7.8 0 1 0 19.8 12A7.8 7.8 0 0 0 12 4.2Z', {
      wash: true,
      fillTone: 'blue',
      strokeTone: 'blue',
      fx: 'draw',
    }),
    l(12, 12, 17.5, 6.5, { w: 1.15, dash: '2 2', op: 0.52, strokeTone: 'cyan' }),
    c(12, 12, 1.35, { fillSolid: true, fillTone: 'cyan' }),
  ]),
  drawing('ellipse', '椭圆', [
    p('M3.5 12A8.5 5.5 0 1 0 20.5 12A8.5 5.5 0 1 0 3.5 12Z', {
      wash: true,
      fillTone: 'blue',
      strokeTone: 'blue',
      fx: 'draw',
    }),
    l(5.5, 12, 18.5, 12, { w: 1.1, dash: '2 2', op: 0.45, strokeTone: 'cyan' }),
  ]),
  drawing('triangle', '三角形', [
    poly('12,4.8 19.5,18.5 4.5,18.5', { w: 0, wash: true, fillTone: 'indigo' }),
    p('M12.89 6.42L19.5 18.5H4.5L11.11 6.42', {
      strokeTone: 'indigo',
      join: 'round',
      fx: 'draw',
    }),
    c(12, 4.8, 1.85, { strokeTone: 'cyan', stagger: 1 }),
  ]),
  drawing('arc', '圆弧', [
    p('M4.73 14.67A7.5 7.5 0 0 1 19.27 14.67', { strokeTone: 'cyan', fx: 'draw' }),
    l(6.35, 16.5, 17.65, 16.5, { w: 1.15, dash: '2 2', op: 0.5, strokeTone: 'blue' }),
    c(4.5, 16.5, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(19.5, 16.5, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),
  drawing('curve', '贝塞尔曲线', [
    p('M5.55 16.74C8.4 6.2 15.6 17.8 18.45 7.26', { strokeTone: 'violet', fx: 'draw' }),
    l(6.7, 17.2, 17.3, 6.8, { w: 1.05, dash: '2 2', op: 0.38, strokeTone: 'cyan' }),
    c(5, 18.5, 1.85, { strokeTone: 'cyan', stagger: 0 }),
    c(19, 5.5, 1.85, { strokeTone: 'cyan', stagger: 2 }),
  ]),
  drawing('arrow', '方向箭头', [
    p('M6.81 17.19L19 5M12.5 5H19V11.5', { strokeTone: 'blue', join: 'round', fx: 'draw' }),
    c(5.5, 18.5, 1.85, { strokeTone: 'cyan', stagger: 0 }),
  ]),
  drawing('label', '文字标注', [
    r(5, 4.5, 14, 15, 2, { w: 0, wash: true, fillTone: 'gold' }),
    p('M7 7.8V6H17V7.8M12 6V18M9.5 18H14.5', { strokeTone: 'gold', fx: 'draw' }),
    p(
      'M4.2 6.8V5.2A1 1 0 0 1 5.2 4.2H6.8M17.2 4.2H18.8A1 1 0 0 1 19.8 5.2V6.8M19.8 17.2V18.8A1 1 0 0 1 18.8 19.8H17.2M6.8 19.8H5.2A1 1 0 0 1 4.2 18.8V17.2',
      { w: 1.15, op: 0.45, strokeTone: 'cyan' },
    ),
  ]),

  // ── 形态、艾略特波浪与谐波（11） ────────────────────────────────────
  drawing('xabcd', 'XABCD 形态', [
    poly('3.2,18.5 7.6,5.5 12,13.5', { w: 0, wash: true, fillTone: 'indigo' }),
    poly('12,13.5 16.4,4.8 20.8,17.5', { w: 0, wash: true, fillTone: 'indigo' }),
    p('M3.2 18.5L7.6 5.5L12 13.5L16.4 4.8L20.8 17.5', {
      strokeTone: 'indigo',
      join: 'round',
      fx: 'draw',
    }),
    p('M7.6 5.5L16.4 4.8M3.2 18.5L12 13.5L20.8 17.5', {
      w: 1.05,
      dash: '2 2',
      op: 0.45,
      strokeTone: 'cyan',
    }),
    c(7.6, 5.5, 1.3, { fillSolid: true, fillTone: 'gold' }),
    c(12, 13.5, 1.3, { fillSolid: true, fillTone: 'cyan' }),
    c(16.4, 4.8, 1.3, { fillSolid: true, fillTone: 'gold' }),
  ]),
  drawing('abcd', 'ABCD 形态', [
    p('M4 18.5L9.2 6.2L14.5 15.2L19.04 6.46', {
      strokeTone: 'cyan',
      join: 'round',
      fx: 'draw',
    }),
    p('M9.2 6.2L18.3 5.2M4 18.5L14.5 15.2', {
      w: 1.05,
      dash: '2 2',
      op: 0.42,
      strokeTone: 'blue',
    }),
    c(9.2, 6.2, 1.3, { fillSolid: true, fillTone: 'gold' }),
    c(14.5, 15.2, 1.3, { fillSolid: true, fillTone: 'gold' }),
    c(19.8, 5, 1.65, { strokeTone: 'gold' }),
  ]),
  drawing('head-shoulders', '头肩形态', [
    poly('6,10.5 9,15.8 12,4.8 15,15.8 18,10.5 18,15.8 6,15.8', {
      w: 0,
      wash: true,
      fillTone: 'indigo',
    }),
    p('M2.8 18.5L6 10.5L9 15.8L12 4.8L15 15.8L18 10.5L21.2 18.5', {
      strokeTone: 'indigo',
      join: 'round',
      fx: 'draw',
    }),
    l(3.5, 15.8, 20.5, 15.8, { w: 1.15, dash: '2.2 2', op: 0.58, strokeTone: 'gold' }),
    c(12, 4.8, 1.4, { fillSolid: true, fillTone: 'gold' }),
  ]),
  drawing('elliott-impulse', '艾略特推动浪 (12345)', [
    p('M3.2 19L7.2 10.6L10.6 15L15 6.6L17.8 11.2L20.8 4.8', {
      strokeTone: 'up',
      join: 'round',
      fx: 'draw',
    }),
    c(7.2, 10.6, 1.25, { fillSolid: true, fillTone: 'up' }),
    c(15, 6.6, 1.25, { fillSolid: true, fillTone: 'up' }),
    c(20.8, 4.8, 1.5, { fillSolid: true, fillTone: 'up' }),
  ]),
  drawing('elliott-correction', '艾略特调整浪 (ABC)', [
    p('M4 6.2L10.5 16.5L15 9.5L20.2 18.8', {
      strokeTone: 'down',
      join: 'round',
      fx: 'draw',
    }),
    c(10.5, 16.5, 1.3, { fillSolid: true, fillTone: 'down' }),
    c(15, 9.5, 1.3, { fillSolid: true, fillTone: 'down' }),
    c(20.2, 18.8, 1.5, { fillSolid: true, fillTone: 'down' }),
  ]),

  // 六大经典谐波：CD 段精确外切至 D 点反转区圆环（零穿模）
  drawing('gartley', '加特利谐波 (0.786)', [
    poly('3.5,18 8,5.5 11.8,13', { w: 0, wash: true, fillTone: 'indigo' }),
    poly('11.8,13 15.6,6.8 19.8,14.8', { w: 0, wash: true, fillTone: 'indigo' }),
    p('M3.5 18L8 5.5L11.8 13L15.6 6.8L19.03 13.34', {
      strokeTone: 'indigo',
      join: 'round',
      fx: 'draw',
    }),
    p('M8 5.5L15.6 6.8M3.5 18L11.8 13', {
      w: 1.05,
      dash: '2 2',
      op: 0.45,
      strokeTone: 'cyan',
      fx: 'flow',
    }),
    c(19.8, 14.8, 1.65, { strokeTone: 'gold' }),
  ]),
  drawing('bat', '蝙蝠谐波 (0.886)', [
    poly('3.5,18 8,5 11.8,11.8', { w: 0, wash: true, fillTone: 'violet' }),
    poly('11.8,11.8 15.6,5.8 19.8,16.6', { w: 0, wash: true, fillTone: 'violet' }),
    p('M3.5 18L8 5L11.8 11.8L15.6 5.8L19.2 15.06', {
      strokeTone: 'violet',
      join: 'round',
      fx: 'draw',
    }),
    p('M8 5L15.6 5.8M3.5 18L11.8 11.8', {
      w: 1.05,
      dash: '2 2',
      op: 0.45,
      strokeTone: 'cyan',
      fx: 'flow',
    }),
    c(19.8, 16.6, 1.65, { strokeTone: 'gold' }),
  ]),
  drawing('butterfly', '蝴蝶谐波 (1.27)', [
    poly('3.5,14.5 8,5 11.8,12.2', { w: 0, wash: true, fillTone: 'cyan' }),
    poly('11.8,12.2 15.6,6 20,19.2', { w: 0, wash: true, fillTone: 'cyan' }),
    p('M3.5 14.5L8 5L11.8 12.2L15.6 6L19.48 17.63', {
      strokeTone: 'cyan',
      join: 'round',
      fx: 'draw',
    }),
    p('M8 5L15.6 6M3.5 14.5L11.8 12.2', {
      w: 1.05,
      dash: '2 2',
      op: 0.45,
      strokeTone: 'cyan',
      fx: 'flow',
    }),
    c(20, 19.2, 1.65, { strokeTone: 'gold' }),
  ]),
  drawing('crab', '螃蟹谐波 (1.618)', [
    poly('3.5,12.8 8,4.5 11.8,10.5', { w: 0, wash: true, fillTone: 'blue' }),
    poly('11.8,10.5 15.4,5.2 20,19.8', { w: 0, wash: true, fillTone: 'blue' }),
    p('M3.5 12.8L8 4.5L11.8 10.5L15.4 5.2L19.5 18.23', {
      strokeTone: 'blue',
      join: 'round',
      fx: 'draw',
    }),
    p('M8 4.5L15.4 5.2M3.5 12.8L11.8 10.5', {
      w: 1.05,
      dash: '2 2',
      op: 0.45,
      strokeTone: 'cyan',
      fx: 'flow',
    }),
    c(20, 19.8, 1.65, { strokeTone: 'gold' }),
  ]),
  drawing('shark', '鲨鱼谐波', [
    poly('3.5,16.5 8,6.8 11.8,12.8', { w: 0, wash: true, fillTone: 'indigo' }),
    poly('11.8,12.8 16.4,4.2 20,15', { w: 0, wash: true, fillTone: 'indigo' }),
    p('M3.5 16.5L8 6.8L11.8 12.8L16.4 4.2L19.48 13.43', {
      strokeTone: 'indigo',
      join: 'round',
      fx: 'draw',
    }),
    p('M8 6.8L16.4 4.2M3.5 16.5L11.8 12.8', {
      w: 1.05,
      dash: '2 2',
      op: 0.45,
      strokeTone: 'cyan',
      fx: 'flow',
    }),
    c(20, 15, 1.65, { strokeTone: 'gold' }),
  ]),
  drawing('cypher', '赛弗谐波', [
    poly('3.5,17 8.4,7 12,13.2', { w: 0, wash: true, fillTone: 'violet' }),
    poly('12,13.2 17.2,4 20,15.6', { w: 0, wash: true, fillTone: 'violet' }),
    p('M3.5 17L8.4 7L12 13.2L17.2 4L19.61 14', { strokeTone: 'violet', join: 'round', fx: 'draw' }),
    p('M8.4 7L17.2 4M3.5 17L12 13.2', {
      w: 1.05,
      dash: '2 2',
      op: 0.45,
      strokeTone: 'cyan',
      fx: 'flow',
    }),
    c(20, 15.6, 1.65, { strokeTone: 'gold' }),
  ]),
]

/** 分叉仓的多头盈亏比种类名为 `long-position`，复用同一几何规格。 */
const LONG_POSITION_ALIAS = BASE_DRAWING_ICON_SPECS.filter((spec) => spec.id === 'position').map(
  (spec): KlcIconSpec => ({ ...spec, id: 'long-position' }),
)

export const KLC_DRAWING_ICON_SPECS: readonly KlcIconSpec[] = [
  ...BASE_DRAWING_ICON_SPECS,
  ...LONG_POSITION_ALIAS,
]
