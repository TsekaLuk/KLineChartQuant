/**
 * 同屏多图分屏协调器（#429）：
 * - 支持 1x1 / 1x2 / 2x1 / 1+2 / 2x2 / 2x3 / 2x4 七种标准宫格拓扑；
 * - 维护四项跨窗格联动开关（品种 symbol / 周期 interval / 时间戳十字线 crosshair / 时间范围 timeRange）；
 * - 提供单格最大化（Alt+Enter）与跨格时间戳十字线广播总线。
 */
import type { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
import { computed, type InjectionKey, type Ref, ref, shallowRef } from 'vue'

export type MultiChartTopology = '1x1' | '1x2' | '2x1' | '1+2' | '2x2' | '2x3' | '2x4'

export interface ChartSyncFlags {
  readonly symbol: boolean
  readonly interval: boolean
  readonly crosshair: boolean
  readonly timeRange: boolean
}

export interface CrosshairTimestampBroadcast {
  readonly sourceCellId: string
  readonly timestamp: number
}

export interface TopologyOption {
  readonly id: MultiChartTopology
  readonly label: string
  readonly shortLabel: string
  readonly paneCount: number
}

export const MULTI_CHART_TOPOLOGIES: ReadonlyArray<TopologyOption> = [
  { id: '1x1', label: '单图布局 (1)', shortLabel: '1', paneCount: 1 },
  { id: '1x2', label: '双图并列 (1×2)', shortLabel: '1×2', paneCount: 2 },
  { id: '2x1', label: '双图上下 (2×1)', shortLabel: '2×1', paneCount: 2 },
  { id: '1+2', label: '主副三图 (1+2)', shortLabel: '1+2', paneCount: 3 },
  { id: '2x2', label: '四宫格 (2×2)', shortLabel: '2×2', paneCount: 4 },
  { id: '2x3', label: '六宫格 (2×3)', shortLabel: '2×3', paneCount: 6 },
  { id: '2x4', label: '八宫格 (2×4)', shortLabel: '2×4', paneCount: 8 },
]

/** 多周期共振默认副窗格周期序列（60m -> 15m -> 周线 -> 5m -> 4h -> 30m -> 月线）。 */
export const SECONDARY_DEFAULT_PERIODS: ReadonlyArray<KLinePeriod> = [
  '60' as KLinePeriod,
  '15' as KLinePeriod,
  'W' as KLinePeriod,
  '5' as KLinePeriod,
  '240' as KLinePeriod,
  '30' as KLinePeriod,
  'M' as KLinePeriod,
]

export interface MultiChartGridContext {
  readonly topology: Ref<MultiChartTopology>
  readonly sync: Ref<ChartSyncFlags>
  readonly activeCellId: Ref<string>
  readonly maximizedCellId: Ref<string | null>
  readonly paneCount: Ref<number>
  readonly secondaryCellIds: Ref<ReadonlyArray<string>>
  readonly crosshairBroadcast: Ref<CrosshairTimestampBroadcast | null>
  setTopology(next: MultiChartTopology): void
  toggleSync(key: keyof ChartSyncFlags): void
  focusCell(cellId: string): void
  toggleMaximize(cellId?: string): void
  broadcastCrosshair(sourceCellId: string, timestamp: number | null): void
}

export const MULTI_CHART_GRID_KEY: InjectionKey<MultiChartGridContext> = Symbol(
  'klinechart-multi-chart-grid',
)

const STORAGE_PREFIX = '@363045841yyt/klinechart/multi-grid/v1:'

const DEFAULT_SYNC: ChartSyncFlags = {
  symbol: true,
  interval: false,
  crosshair: true,
  timeRange: false,
}

function isTopology(value: unknown): value is MultiChartTopology {
  return MULTI_CHART_TOPOLOGIES.some((item) => item.id === value)
}

export function createMultiChartGridState(storageScope = 'default'): MultiChartGridContext {
  const storageKey = `${STORAGE_PREFIX}${storageScope}`
  let initialTopology: MultiChartTopology = '1x1'
  let initialSync: ChartSyncFlags = { ...DEFAULT_SYNC }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as {
          topology?: unknown
          sync?: Partial<ChartSyncFlags>
        }
        if (isTopology(parsed.topology)) initialTopology = parsed.topology
        if (parsed.sync && typeof parsed.sync === 'object') {
          initialSync = {
            symbol: typeof parsed.sync.symbol === 'boolean' ? parsed.sync.symbol : DEFAULT_SYNC.symbol,
            interval:
              typeof parsed.sync.interval === 'boolean'
                ? parsed.sync.interval
                : DEFAULT_SYNC.interval,
            crosshair:
              typeof parsed.sync.crosshair === 'boolean'
                ? parsed.sync.crosshair
                : DEFAULT_SYNC.crosshair,
            timeRange:
              typeof parsed.sync.timeRange === 'boolean'
                ? parsed.sync.timeRange
                : DEFAULT_SYNC.timeRange,
          }
        }
      }
    } catch {
      // 忽略受限存储环境
    }
  }

  const topology = ref<MultiChartTopology>(initialTopology)
  const sync = ref<ChartSyncFlags>(initialSync)
  const activeCellId = ref<string>('cell-0')
  const maximizedCellId = ref<string | null>(null)
  const crosshairBroadcast = shallowRef<CrosshairTimestampBroadcast | null>(null)

  function persist(): void {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ topology: topology.value, sync: sync.value }),
      )
    } catch {
      // 忽略受限存储环境
    }
  }

  const paneCount = computed(
    () => MULTI_CHART_TOPOLOGIES.find((item) => item.id === topology.value)?.paneCount ?? 1,
  )

  const secondaryCellIds = computed<ReadonlyArray<string>>(() => {
    const count = paneCount.value
    if (count <= 1) return []
    return Array.from({ length: count - 1 }, (_, i) => `cell-${i + 1}`)
  })

  function setTopology(next: MultiChartTopology): void {
    topology.value = next
    maximizedCellId.value = null
    const maxIdx = (MULTI_CHART_TOPOLOGIES.find((item) => item.id === next)?.paneCount ?? 1) - 1
    const curMatch = /^cell-(\d+)$/.exec(activeCellId.value)
    if (curMatch && Number(curMatch[1]) > maxIdx) {
      activeCellId.value = 'cell-0'
    }
    persist()
  }

  function toggleSync(key: keyof ChartSyncFlags): void {
    sync.value = {
      ...sync.value,
      [key]: !sync.value[key],
    }
    if (key === 'crosshair' && !sync.value.crosshair) {
      crosshairBroadcast.value = null
    }
    persist()
  }

  function focusCell(cellId: string): void {
    activeCellId.value = cellId
  }

  function toggleMaximize(cellId?: string): void {
    if (paneCount.value <= 1) return
    const target = cellId ?? activeCellId.value
    maximizedCellId.value = maximizedCellId.value === target ? null : target
  }

  function broadcastCrosshair(sourceCellId: string, timestamp: number | null): void {
    if (!sync.value.crosshair) {
      if (crosshairBroadcast.value !== null) crosshairBroadcast.value = null
      return
    }
    if (timestamp === null) {
      if (crosshairBroadcast.value?.sourceCellId === sourceCellId) {
        crosshairBroadcast.value = null
      }
      return
    }
    const cur = crosshairBroadcast.value
    if (cur && cur.sourceCellId === sourceCellId && cur.timestamp === timestamp) return
    crosshairBroadcast.value = { sourceCellId, timestamp }
  }

  return {
    topology,
    sync,
    activeCellId,
    maximizedCellId,
    paneCount,
    secondaryCellIds,
    crosshairBroadcast,
    setTopology,
    toggleSync,
    focusCell,
    toggleMaximize,
    broadcastCrosshair,
  }
}
