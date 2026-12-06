/**
 * 多空头寸（TradingView 风格盈亏比测算工具）渲染定义。
 *
 * 支持 2 锚点实时预览（绘制跟随光标）与 3 锚点持久化图元（[入场左, 止盈右, 止损右]），
 * 绘制半透明绿色止盈区、半透明红色止损区、入场分割虚线，以及实时盈亏比与涨跌幅读数。
 */

import { anchorExtent } from '@/engine/drawing/geometry/impl/drawingExtent.js'
import type { DrawingDefinition } from '@/engine/drawing/types.js'
import type { DrawingPrimitive } from '@/foundation/plugin/types.js'

const PROFIT_STROKE = 'rgb(8, 153, 129)'
const PROFIT_FILL = 'rgb(8, 153, 129)'
const LOSS_STROKE = 'rgb(242, 54, 69)'
const LOSS_FILL = 'rgb(242, 54, 69)'

function formatPriceCompact(value: number): string {
  if (!Number.isFinite(value)) return '0'
  const abs = Math.abs(value)
  if (abs >= 100) return value.toFixed(2)
  if (abs >= 1) return value.toFixed(3)
  return value.toFixed(5)
}

function formatSignedPct(pct: number): string {
  if (!Number.isFinite(pct)) return '0.00%'
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`
}

export function createRiskRewardPositionDefinition(
  kind: 'long-position' | 'short-position',
): DrawingDefinition {
  const isLong = kind === 'long-position'

  return {
    kind,
    extent: (drawing) => anchorExtent(drawing.anchors, 'none'),
    compute(drawing, context) {
      const a0 = drawing.anchors[0]
      const a1 = drawing.anchors[1]
      if (!a0 || !a1 || a0.type === 'vertical' || a1.type === 'vertical') {
        return { primitives: [] }
      }
      if (typeof a0.price !== 'number' || typeof a1.price !== 'number') {
        return { primitives: [] }
      }

      const entryPrice = a0.price
      let targetPrice: number
      let stopPrice: number

      const a2 = drawing.anchors[2]
      if (a2 && a2.type !== 'vertical' && typeof a2.price === 'number') {
        targetPrice = a1.price
        stopPrice = a2.price
      } else {
        // 2-anchor live preview before second click confirms materialization
        const rawSpan = Math.abs(a1.price - entryPrice)
        const rewardSpan = rawSpan > 1e-9 ? rawSpan : Math.max(0.01, Math.abs(entryPrice) * 0.06)
        const riskSpan = rewardSpan / 2
        targetPrice = isLong ? entryPrice + rewardSpan : entryPrice - rewardSpan
        stopPrice = isLong ? entryPrice - riskSpan : entryPrice + riskSpan
      }

      const rightRef = a2 && a2.type !== 'vertical' ? a2 : a1
      const pEntryLeft = context.toScreen(a0)
      const pTargetRight = context.toScreen({ ...a1, price: targetPrice })
      const pStopRight = context.toScreen({ ...rightRef, price: stopPrice })

      const xLeft = Math.min(pEntryLeft.x, pTargetRight.x)
      const xRight = Math.max(pEntryLeft.x, pTargetRight.x)
      const yEntry = pEntryLeft.y
      const yTarget = pTargetRight.y
      const yStop = pStopRight.y

      const rewardAbs = Math.abs(targetPrice - entryPrice)
      const riskAbs = Math.abs(entryPrice - stopPrice)
      const rrRatio = riskAbs > 1e-9 ? rewardAbs / riskAbs : 0
      const targetPct = entryPrice !== 0 ? ((targetPrice - entryPrice) / entryPrice) * 100 : 0
      const stopPct = entryPrice !== 0 ? ((stopPrice - entryPrice) / entryPrice) * 100 : 0

      const primitives: DrawingPrimitive[] = [
        // 1. Profit zone (green translucent rectangle)
        {
          kind: 'area',
          closed: true,
          points: [
            { x: xLeft, y: yEntry },
            { x: xRight, y: yEntry },
            { x: xRight, y: yTarget },
            { x: xLeft, y: yTarget },
          ],
          style: {
            stroke: PROFIT_STROKE,
            strokeWidth: 0,
            fill: PROFIT_FILL,
            fillOpacity: 0.16,
          },
        },
        // 2. Stop-loss zone (red translucent rectangle)
        {
          kind: 'area',
          closed: true,
          points: [
            { x: xLeft, y: yEntry },
            { x: xRight, y: yEntry },
            { x: xRight, y: yStop },
            { x: xLeft, y: yStop },
          ],
          style: {
            stroke: LOSS_STROKE,
            strokeWidth: 0,
            fill: LOSS_FILL,
            fillOpacity: 0.16,
          },
        },
        // 3. Target horizontal border
        {
          kind: 'line',
          a: { x: xLeft, y: yTarget },
          b: { x: xRight, y: yTarget },
          style: { stroke: PROFIT_STROKE, strokeWidth: 1.25, strokeStyle: 'solid' },
        },
        // 4. Stop horizontal border
        {
          kind: 'line',
          a: { x: xLeft, y: yStop },
          b: { x: xRight, y: yStop },
          style: { stroke: LOSS_STROKE, strokeWidth: 1.25, strokeStyle: 'solid' },
        },
        // 5. Entry midline
        {
          kind: 'line',
          a: { x: xLeft, y: yEntry },
          b: { x: xRight, y: yEntry },
          style: {
            stroke: drawing.style.stroke,
            strokeWidth: Math.max(1, drawing.style.strokeWidth ?? 1.25),
            strokeStyle: 'dashed',
          },
        },
      ]

      if (Math.abs(xRight - xLeft) >= 36) {
        const midX = (xLeft + xRight) / 2
        const targetAbove = yTarget <= yEntry
        const stopAbove = yStop <= yEntry

        primitives.push(
          {
            kind: 'text',
            point: { x: midX, y: targetAbove ? yTarget - 5 : yTarget + 5 },
            text: `止盈 ${formatPriceCompact(targetPrice)} (${formatSignedPct(targetPct)})`,
            align: 'center',
            baseline: targetAbove ? 'bottom' : 'top',
            style: { stroke: PROFIT_STROKE, textColor: PROFIT_STROKE, fontSize: 11 },
          },
          {
            kind: 'text',
            point: { x: midX, y: yEntry - 4 },
            text: `${isLong ? '多头' : '空头'} ${formatPriceCompact(entryPrice)} · 盈亏比 1 : ${rrRatio.toFixed(2)}`,
            align: 'center',
            baseline: 'bottom',
            style: {
              stroke: drawing.style.stroke,
              textColor: drawing.style.textColor ?? drawing.style.stroke,
              fontSize: 11,
            },
          },
          {
            kind: 'text',
            point: { x: midX, y: stopAbove ? yStop - 5 : yStop + 5 },
            text: `止损 ${formatPriceCompact(stopPrice)} (${formatSignedPct(stopPct)})`,
            align: 'center',
            baseline: stopAbove ? 'bottom' : 'top',
            style: { stroke: LOSS_STROKE, textColor: LOSS_STROKE, fontSize: 11 },
          },
        )
      }

      return {
        primitives,
        meta: { entryPrice, targetPrice, stopPrice, rrRatio, targetPct, stopPct },
      }
    },
  }
}
