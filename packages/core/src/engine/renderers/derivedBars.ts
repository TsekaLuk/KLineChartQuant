/**
 * 派生降噪 K 线变换：平均 K 线（Heikin-Ashi）与自适应 ATR 砖形图（Renko）。
 *
 * 保持与输入序列 1:1 时间轴索引对应，确保主图叠加指标（MA / BOLL 等）、绘图锚点与十字线读数无缝对齐。
 */
import type { KLineData } from '../../foundation/types/price.js'

/**
 * 计算平均 K 线（Heikin-Ashi）序列。
 *
 * - HA_Close = (O + H + L + C) / 4
 * - HA_Open  = i === 0 ? (O_0 + C_0) / 2 : (HA_Open_{i-1} + HA_Close_{i-1}) / 2
 * - HA_High  = max(H, HA_Open, HA_Close)
 * - HA_Low   = min(L, HA_Open, HA_Close)
 */
export function computeHeikinAshiBars(bars: readonly KLineData[]): KLineData[] {
  const len = bars.length
  if (len === 0) return []
  const out = new Array<KLineData>(len)
  let prevHaOpen = 0
  let prevHaClose = 0
  for (let i = 0; i < len; i++) {
    const bar = bars[i]!
    const haClose = (bar.open + bar.high + bar.low + bar.close) / 4
    const haOpen = i === 0 ? (bar.open + bar.close) / 2 : (prevHaOpen + prevHaClose) / 2
    const haHigh = Math.max(bar.high, haOpen, haClose)
    const haLow = Math.min(bar.low, haOpen, haClose)
    out[i] = {
      ...bar,
      open: haOpen,
      high: haHigh,
      low: haLow,
      close: haClose,
    }
    prevHaOpen = haOpen
    prevHaClose = haClose
  }
  return out
}

/**
 * 计算基于 ATR(14) 自适应盒尺寸的砖形图（Renko）投影序列。
 *
 * 在价格波动未满一个砖块高度（Box Size）时保持当前砖块平台，过滤横盘毛刺；
 * 突破整数倍砖块阈值时阶梯式推进砖体，方向翻转要求跨过双倍砖高（2-Box Reversal）。
 */
export function computeRenkoBars(bars: readonly KLineData[], atrPeriod = 14): KLineData[] {
  const len = bars.length
  if (len === 0) return []

  // 计算序列稳健 ATR 作为砖块高度
  let trSum = 0
  let trCount = 0
  let minLow = Infinity
  let maxHigh = -Infinity
  const sampleStart = Math.max(0, len - Math.max(atrPeriod * 4, 60))
  for (let i = sampleStart; i < len; i++) {
    const cur = bars[i]!
    if (cur.low < minLow) minLow = cur.low
    if (cur.high > maxHigh) maxHigh = cur.high
    const prevClose = i > 0 ? bars[i - 1]!.close : cur.open
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prevClose),
      Math.abs(cur.low - prevClose),
    )
    if (Number.isFinite(tr) && tr > 0) {
      trSum += tr
      trCount += 1
    }
  }
  const span = Number.isFinite(maxHigh - minLow) && maxHigh > minLow ? maxHigh - minLow : 1
  const rawAtr = trCount > 0 ? trSum / trCount : span / 24
  const boxSize = Math.max(rawAtr * 0.85, span * 0.005, 1e-6)

  const first = bars[0]!
  let brickClose = Math.round(first.close / boxSize) * boxSize
  let brickOpen = first.close >= first.open ? brickClose - boxSize : brickClose + boxSize
  let trend: 1 | -1 = first.close >= first.open ? 1 : -1

  const out = new Array<KLineData>(len)
  for (let i = 0; i < len; i++) {
    const bar = bars[i]!
    const price = bar.close
    if (trend === 1) {
      if (price >= brickClose + boxSize) {
        const steps = Math.floor((price - brickClose) / boxSize)
        const nextClose = brickClose + steps * boxSize
        brickOpen = nextClose - boxSize
        brickClose = nextClose
      } else if (price <= brickOpen - boxSize) {
        // 2-Box 反转向下
        const steps = Math.floor((brickOpen - price) / boxSize)
        const nextClose = brickOpen - steps * boxSize
        brickOpen = nextClose + boxSize
        brickClose = nextClose
        trend = -1
      }
    } else {
      if (price <= brickClose - boxSize) {
        const steps = Math.floor((brickClose - price) / boxSize)
        const nextClose = brickClose - steps * boxSize
        brickOpen = nextClose + boxSize
        brickClose = nextClose
      } else if (price >= brickOpen + boxSize) {
        // 2-Box 反转向上
        const steps = Math.floor((price - brickOpen) / boxSize)
        const nextClose = brickOpen + steps * boxSize
        brickOpen = nextClose - boxSize
        brickClose = nextClose
        trend = 1
      }
    }
    const high = Math.max(brickOpen, brickClose)
    const low = Math.min(brickOpen, brickClose)
    out[i] = {
      ...bar,
      open: brickOpen,
      high,
      low,
      close: brickClose,
    }
  }
  return out
}
