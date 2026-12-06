import { describe, expect, it } from 'vitest'
import { computeMarketProfileSnapshot } from '../../../components/volumeProfile/index.js'
import { createChartAgentController } from '../../../features/agent/impl/chartAgentController.js'
import type { ChartAgentToolDeps } from '../../../features/agent/types.js'
import { ACTIVE_BUFFER_KIND } from '../../state/dataState.js'
import { createSignal } from '../../../foundation/reactivity/signal.js'
import type { KLineData } from '../../../foundation/types/price.js'
import { computeHeikinAshiBars, computeRenkoBars } from '../derivedBars.js'

const SAMPLE_BARS: KLineData[] = Array.from({ length: 40 }, (_, i) => {
  const base = 100 + Math.sin(i / 4) * 8 + i * 0.4
  return {
    timestamp: Date.UTC(2026, 0, i + 1),
    open: base - 1,
    high: base + 2.5,
    low: base - 2.2,
    close: base + (i % 3 === 0 ? -0.6 : 1.2),
    volume: 1000 + (i % 7) * 400,
  }
})

describe('derivedBars & marketProfile & Agent replay isolation', () => {
  it('computes textbook Heikin-Ashi candles preserving timeline length', () => {
    const ha = computeHeikinAshiBars(SAMPLE_BARS)
    expect(ha).toHaveLength(SAMPLE_BARS.length)
    const b0 = SAMPLE_BARS[0]!
    expect(ha[0]!.close).toBeCloseTo((b0.open + b0.high + b0.low + b0.close) / 4, 8)
    expect(ha[0]!.open).toBeCloseTo((b0.open + b0.close) / 2, 8)
    const b1 = SAMPLE_BARS[1]!
    expect(ha[1]!.open).toBeCloseTo((ha[0]!.open + ha[0]!.close) / 2, 8)
    expect(ha[1]!.high).toBeGreaterThanOrEqual(Math.max(b1.high, ha[1]!.open, ha[1]!.close))
    expect(ha[1]!.low).toBeLessThanOrEqual(Math.min(b1.low, ha[1]!.open, ha[1]!.close))
  })

  it('computes ATR-adaptive Renko bricks filtering flat noise', () => {
    const renko = computeRenkoBars(SAMPLE_BARS)
    expect(renko).toHaveLength(SAMPLE_BARS.length)
    for (const brick of renko) {
      expect(brick.high).toBeGreaterThanOrEqual(brick.low)
      expect(Math.abs(brick.close - brick.open)).toBeGreaterThan(0)
    }
  })

  it('computes VRVP / SVP / TPO with 70% Value Area (POC / VAH / VAL)', () => {
    const vrvp = computeMarketProfileSnapshot(SAMPLE_BARS, { mode: 'vrvp', rowCount: 24 })
    expect(vrvp).not.toBeNull()
    expect(vrvp!.rows).toHaveLength(24)
    expect(vrvp!.vah).toBeGreaterThanOrEqual(vrvp!.poc)
    expect(vrvp!.poc).toBeGreaterThanOrEqual(vrvp!.val)
    expect(vrvp!.valueAreaPercent).toBeGreaterThanOrEqual(0.68)

    const tpo = computeMarketProfileSnapshot(SAMPLE_BARS, { mode: 'tpo', rowCount: 16 })
    expect(tpo).not.toBeNull()
    expect(tpo!.rows.some((r) => r.tpoLetters.includes('A'))).toBe(true)
  })

  it('exposes Volume Profile POC/VAH/VAL and Replay Cutoff guard in ChartAgentController context', () => {
    const cutoffTs = SAMPLE_BARS[19]!.timestamp
    const slicedBars = SAMPLE_BARS.slice(0, 20)
    const activeBuffer = createSignal({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection: {
        kind: 'bars' as const,
        instrumentKey: 'gotdx:stock:1:600519',
        source: 'gotdx',
        period: 'D' as const,
        adjustment: 'qfq' as const,
        aggregation: 'original' as const,
      },
      data: slicedBars,
      loading: false,
      error: null,
      timezone: 'Asia/Shanghai',
      timeShareRange: null,
      timeSharePreClose: null,
    })
    const replayCutoff = createSignal<number | null>(cutoffTs)
    const agent = createChartAgentController({
      activeBuffer: activeBuffer as never,
      currentSpec: createSignal({
        instrument: { id: 'gotdx:stock:1:600519', symbol: '600519', name: '贵州茅台', source: 'gotdx', exchange: 'SH' },
        period: 'D',
        adjust: 'qfq',
      }) as never,
      selectedRange: createSignal({ from: slicedBars[0]!.timestamp, to: cutoffTs }),
      drawings: createSignal([]),
      selectedDrawingIds: createSignal([]),
      replayCutoff,
      readPaneRow: () => 0,
      formatAnchorTime: (ts) => new Date(ts).toISOString(),
      tools: {} as ChartAgentToolDeps,
    })
    const ctx = agent.getContext()
    expect(ctx.selectedKLineBars).toContain('Visible Volume Profile (70% Value Area): POC=')
    expect(ctx.selectedKLineBars).toContain('Bar Replay Active: Historical cutoff =')
    expect(ctx.selectedKLineBars).not.toContain('2026-01-25')
  })
})
