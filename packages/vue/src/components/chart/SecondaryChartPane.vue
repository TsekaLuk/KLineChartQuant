<!--
  同屏多图分屏副窗格（#429）：
  - 与主图共享同一个 MarketRuntime 连接池与行情缓存；
  - 默认使用 canvas 渲染后端，确保 4 / 6 / 8 宫格并发挂载不耗尽浏览器 WebGL 上下文；
  - 挂载完整绘图区（含 .scroll-content 滚动宽度同步）+ 价格轴 + 时间轴骨架并绑定手势输入；
  - 顶栏采用矢量品牌圆标 + 精简周期芯片 + 图标动作，零冗余文字堆叠。
-->
<template>
  <section
    class="secondary-chart-pane"
    :class="{ 'is-focused': focused }"
    :aria-label="`分屏窗格 ${paneLabel}`"
    @pointerdown="emit('focus')"
    @pointerleave="onPointerLeave"
  >
    <header class="secondary-chart-pane__header">
      <div
        class="secondary-chart-pane__ident"
        :title="symbolName ? `${symbolCode} · ${symbolName}` : symbolCode"
      >
        <SymbolAvatar v-if="avatarSymbol" :symbol="avatarSymbol" size="xs" />
        <span class="secondary-chart-pane__code">{{ symbolCode }}</span>
      </div>

      <div class="secondary-chart-pane__periods" role="group" aria-label="窗格周期切换">
        <button
          v-for="p in QUICK_PERIODS"
          :key="p.value"
          type="button"
          class="secondary-chart-pane__period"
          :class="{ 'is-active': localPeriod === p.value }"
          :aria-pressed="localPeriod === p.value"
          @click.stop="selectPeriod(p.value)"
        >
          {{ p.label }}
        </button>
      </div>

      <div class="secondary-chart-pane__actions">
        <span v-if="syncedBarSummary" class="secondary-chart-pane__readout">
          {{ syncedBarSummary }}
        </span>
        <BaseTooltip :content="maximized ? '还原多图宫格 (Alt+Enter)' : '最大化此窗格 (Alt+Enter)'" placement="bottom">
          <BaseIconButton
            :label="maximized ? '还原多图宫格' : '最大化此窗格'"
            @click.stop="emit('toggle-maximize')"
          >
            <IconTablerMinimize v-if="maximized" aria-hidden="true" />
            <IconTablerMaximize v-else aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
      </div>
    </header>

    <div ref="stageHostRef" class="secondary-chart-pane__stage">
      <div ref="containerRef" class="secondary-chart-pane__container" tabindex="0">
        <div class="scroll-content secondary-chart-pane__scroll">
          <div ref="canvasLayerRef" class="secondary-chart-pane__canvas-layer">
            <canvas
              ref="xAxisCanvasRef"
              class="secondary-chart-pane__x-axis"
              style="width: 100%; height: 22px"
            />
          </div>
        </div>
      </div>
      <div
        ref="rightAxisRef"
        class="secondary-chart-pane__right-axis"
        :style="{ width: `${rightAxisWidthPx}px` }"
        aria-label="价格轴"
      />
      <div
        v-if="syncedCrosshairX !== null"
        class="secondary-chart-pane__sync-line"
        :style="{ transform: `translateX(${syncedCrosshairX}px)` }"
        aria-hidden="true"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
  import {
    createChartController,
    formatLegendPrice,
    type KLineData,
    type MarketRuntime,
    type SymbolSpec,
  } from '@363045841yyt/klinechart-core'
  import { type ChartController, MAIN_PANE_ID } from '@363045841yyt/klinechart-core/controllers'
  import { bindChartInput } from '@363045841yyt/klinechart-core/input'
  import { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { resolveKnownBrandLogoUrl } from '@vue-src/components/symbol/logo/impl/knownBrandLogos.js'
  import SymbolAvatar from '@vue-src/components/symbol/logo/SymbolAvatar.vue'
  import type { SymbolLogoInput } from '@vue-src/components/symbol/logo/types.js'
  import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
  import type { CrosshairTimestampBroadcast } from '@vue-src/features/multi-chart/multiChartGrid.js'
  import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
  import IconTablerMaximize from '~icons/tabler/maximize'
  import IconTablerMinimize from '~icons/tabler/minimize'

  const QUICK_PERIODS: ReadonlyArray<{ value: KLinePeriod; label: string }> = [
    { value: KLinePeriod.Min5, label: '5m' },
    { value: KLinePeriod.Min15, label: '15m' },
    { value: KLinePeriod.Min60, label: '1H' },
    { value: KLinePeriod.Hour4, label: '4H' },
    { value: KLinePeriod.Daily, label: '1D' },
    { value: KLinePeriod.Weekly, label: '1W' },
  ]

  const props = defineProps<{
    cellId: string
    runtime: MarketRuntime
    primarySpec: SymbolSpec | null
    defaultPeriod: KLinePeriod
    theme: 'light' | 'dark'
    focused: boolean
    maximized: boolean
    syncSymbol: boolean
    syncInterval: boolean
    syncCrosshair: boolean
    syncTimeRange: boolean
    syncedRange: { from: number; to: number } | null
    crosshairBroadcast: CrosshairTimestampBroadcast | null
  }>()

  const emit = defineEmits<{
    focus: []
    'toggle-maximize': []
    'controller-ready': [cellId: string, controller: ChartController | null]
    'period-change': [period: KLinePeriod]
    'crosshair-move': [cellId: string, timestamp: number | null]
  }>()

  const stageHostRef = shallowRef<HTMLElement | null>(null)
  const containerRef = shallowRef<HTMLDivElement | null>(null)
  const canvasLayerRef = shallowRef<HTMLDivElement | null>(null)
  const xAxisCanvasRef = shallowRef<HTMLCanvasElement | null>(null)
  const rightAxisRef = shallowRef<HTMLDivElement | null>(null)

  const localController = shallowRef<ChartController | null>(null)
  const localSpec = shallowRef<SymbolSpec | null>(null)
  const localPeriod = ref<KLinePeriod>(props.defaultPeriod)
  const syncedCrosshairX = ref<number | null>(null)
  const syncedBarSummary = ref('')

  const effectiveRightAxis = useControllerSignal(
    localController,
    (ctrl) => ctrl.rightAxisEffectiveWidth,
    () => 68,
  )
  const rightAxisWidthPx = computed(() => Math.max(56, effectiveRightAxis.value))

  let frameGeometryCache: {
    centers: readonly number[]
    start: number
    bars: readonly KLineData[]
  } | null = null
  let disposeInput: (() => void) | null = null
  const unsubs: Array<() => void> = []
  let disposed = false

  const activeInstrument = computed(
    () => localSpec.value?.instrument ?? props.primarySpec?.instrument ?? null,
  )
  const symbolCode = computed(() => activeInstrument.value?.symbol ?? '—')
  const symbolName = computed(() => activeInstrument.value?.name ?? '')
  const avatarSymbol = computed<SymbolLogoInput | null>(() => {
    const inst = activeInstrument.value
    if (!inst) return null
    return {
      symbol: inst.symbol,
      name: inst.name,
      exchange: inst.exchange,
      source: inst.source,
      instrumentType: inst.instrumentType,
      logoUrl: inst.logoUrl ?? resolveKnownBrandLogoUrl(inst.symbol),
    }
  })
  const paneLabel = computed(() => `${symbolCode.value} ${localPeriod.value}`)

  function resolveCompatiblePeriod(base: SymbolSpec | null, desired: KLinePeriod): KLinePeriod {
    const supported = base?.instrument?.capabilities?.bars?.periods
    if (!supported || supported.length === 0 || supported.includes(desired)) {
      return desired
    }
    return supported[0] ?? KLinePeriod.Daily
  }

  function buildTargetSpec(base: SymbolSpec | null, period: KLinePeriod): SymbolSpec | null {
    if (!base) return null
    return {
      ...base,
      period: resolveCompatiblePeriod(base, period),
    }
  }

  async function applySpec(next: SymbolSpec | null): Promise<void> {
    const ctrl = localController.value
    if (!ctrl || !next) return
    localSpec.value = next
    localPeriod.value = next.period as KLinePeriod
    await ctrl.setPrimaryMarket(next)
  }

  function selectPeriod(period: KLinePeriod): void {
    const base = localSpec.value ?? props.primarySpec
    const nextSpec = buildTargetSpec(base, period)
    localPeriod.value = (nextSpec?.period as KLinePeriod | undefined) ?? period
    void applySpec(nextSpec)
    emit('period-change', localPeriod.value)
  }

  function recomputeSyncedCrosshair(): void {
    const broadcast = props.crosshairBroadcast
    if (
      !props.syncCrosshair ||
      !broadcast ||
      broadcast.sourceCellId === props.cellId ||
      !frameGeometryCache ||
      frameGeometryCache.centers.length === 0
    ) {
      syncedCrosshairX.value = null
      syncedBarSummary.value = ''
      return
    }
    const { centers, start, bars } = frameGeometryCache
    let bestVisibleIdx = -1
    let bestTimeDiff = Infinity
    for (let i = 0; i < centers.length; i++) {
      const bar = bars[start + i]
      if (!bar) continue
      const diff = Math.abs(bar.timestamp - broadcast.timestamp)
      if (diff < bestTimeDiff) {
        bestTimeDiff = diff
        bestVisibleIdx = i
      }
    }
    if (bestVisibleIdx < 0) {
      syncedCrosshairX.value = null
      syncedBarSummary.value = ''
      return
    }
    const matchedBar = bars[start + bestVisibleIdx]
    const center = centers[bestVisibleIdx]
    syncedCrosshairX.value = center !== undefined ? Math.round(center) : null
    syncedBarSummary.value = matchedBar ? formatLegendPrice(matchedBar.close) : ''
  }

  function onPointerLeave(): void {
    emit('crosshair-move', props.cellId, null)
  }

  onMounted(async () => {
    const stageHost = stageHostRef.value
    const container = containerRef.value
    const canvasLayer = canvasLayerRef.value
    const xAxisCanvas = xAxisCanvasRef.value
    const rightAxisLayer = rightAxisRef.value
    if (!stageHost || !container || !canvasLayer || !xAxisCanvas || !rightAxisLayer) return

    const desiredInitial =
      props.syncInterval && props.primarySpec?.period
        ? (props.primarySpec.period as KLinePeriod)
        : props.defaultPeriod
    const initialSpec = buildTargetSpec(props.primarySpec, desiredInitial)
    localPeriod.value = (initialSpec?.period as KLinePeriod | undefined) ?? desiredInitial
    localSpec.value = initialSpec

    const ctrl = await createChartController({
      container,
      canvasLayer,
      rightAxisLayer,
      xAxisCanvas,
      bottomAxisHeight: 22,
      rightAxisWidth: 0,
      priceLabelWidth: 56,
      runtime: props.runtime,
      theme: props.theme,
      layoutRestore: false,
      layoutStorageId: `multi-pane-${props.cellId}`,
      settings: {
        rendererBackend: 'canvas',
        theme: props.theme,
      },
    })
    if (disposed) {
      await ctrl.dispose()
      return
    }
    localController.value = ctrl
    disposeInput = bindChartInput(ctrl, {
      surface: container,
      wheelTarget: stageHost,
      axisTargets: [rightAxisLayer],
    })
    if (initialSpec) {
      ctrl.setPrimaryMarket(initialSpec)
    }
    emit('controller-ready', props.cellId, ctrl)

    ctrl.useRenderer({
      id: `sync-probe-${props.cellId}`,
      role: 'overlay',
      pane: MAIN_PANE_ID,
      z: 0,
      visible: true,
      paint: (ctx) => {
        frameGeometryCache = {
          centers: ctx.kLineCenters.slice(),
          start: ctx.range.start,
          bars: (ctx.data as readonly KLineData[]).slice(),
        }
        recomputeSyncedCrosshair()
      },
      dispose: () => {
        frameGeometryCache = null
      },
    })

    unsubs.push(
      ctrl.interactionState.subscribe(() => {
        const snap = ctrl.interactionState.peek()
        const idx = snap.hoveredIndex
        if (idx === null || idx < 0) {
          emit('crosshair-move', props.cellId, null)
          return
        }
        const bar = ctrl.getData()[idx]
        emit('crosshair-move', props.cellId, bar ? bar.timestamp : null)
      }),
    )
  })

  watch(
    () => props.theme,
    (nextTheme) => {
      localController.value?.setTheme(nextTheme)
    },
  )

  watch(
    () => props.primarySpec,
    (nextPrimary) => {
      if (!nextPrimary) return
      if (!localSpec.value || props.syncSymbol) {
        const period =
          props.syncInterval && nextPrimary.period
            ? (nextPrimary.period as KLinePeriod)
            : localPeriod.value
        void applySpec(buildTargetSpec(nextPrimary, period))
      } else if (props.syncInterval && nextPrimary.period) {
        const period = nextPrimary.period as KLinePeriod
        if (period !== localPeriod.value) {
          void applySpec(buildTargetSpec(localSpec.value, period))
        }
      }
    },
  )

  watch(
    () => props.crosshairBroadcast,
    () => {
      recomputeSyncedCrosshair()
    },
  )

  watch(
    () => props.syncedRange,
    (range) => {
      if (!props.syncTimeRange || !range || props.focused) return
      localController.value?.frameTimeRange(range.from, range.to)
    },
  )

  onBeforeUnmount(() => {
    disposed = true
    disposeInput?.()
    disposeInput = null
    for (const unsub of unsubs) unsub()
    unsubs.length = 0
    const ctrl = localController.value
    localController.value = null
    emit('controller-ready', props.cellId, null)
    if (ctrl) void ctrl.dispose()
  })
</script>

<style scoped>
  .secondary-chart-pane {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border: 1px solid var(--klc-color-border-light);
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-background);
    overflow: hidden;
    box-sizing: border-box;
  }

  .secondary-chart-pane.is-focused {
    border-color: var(--klc-color-ui-accent);
  }

  .secondary-chart-pane__header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    height: 28px;
    padding: 0 var(--klc-space-6, 6px) 0 var(--klc-space-8, 8px);
    border-bottom: 1px solid var(--klc-color-border-light);
    background: var(--klc-color-ui-surround-background);
    font-size: var(--klc-text-label-12-font-size, 11px);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .secondary-chart-pane__header::-webkit-scrollbar {
    display: none;
  }

  .secondary-chart-pane__ident {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    min-width: 0;
    white-space: nowrap;
  }

  .secondary-chart-pane__code {
    color: var(--klc-color-ui-text);
    font-variant-numeric: tabular-nums;
  }

  .secondary-chart-pane__periods {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
  }

  .secondary-chart-pane__period {
    padding: var(--klc-space-2, 2px) var(--klc-space-4, 4px);
    border: 0;
    border-radius: var(--klc-radius-xs, 2px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    font: inherit;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    white-space: nowrap;
  }

  .secondary-chart-pane__period:hover {
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-hover);
  }

  .secondary-chart-pane__period.is-active {
    color: var(--klc-color-ui-accent);
    background: var(--klc-color-ui-hover);
  }

  .secondary-chart-pane__actions {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    flex: 0 0 auto;
  }

  .secondary-chart-pane__readout {
    color: var(--klc-color-ui-accent);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .secondary-chart-pane__stage {
    position: relative;
    flex: 1 1 auto;
    display: flex;
    align-items: stretch;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .secondary-chart-pane__container {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    user-select: none;
    touch-action: none;
    outline: none;
  }

  .secondary-chart-pane__container::-webkit-scrollbar {
    display: none;
  }

  .secondary-chart-pane__scroll {
    position: relative;
    height: 100%;
  }

  .secondary-chart-pane__canvas-layer {
    position: sticky;
    left: 0;
    top: 0;
    height: 100%;
    pointer-events: none;
  }

  .secondary-chart-pane__x-axis {
    position: absolute;
    left: 0;
    bottom: 0;
    display: block;
  }

  .secondary-chart-pane__right-axis {
    position: relative;
    flex: 0 0 auto;
    min-height: 0;
    touch-action: none;
    user-select: none;
  }

  .secondary-chart-pane__sync-line {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 0;
    border-left: 1px dashed var(--klc-color-ui-accent);
    opacity: 0.72;
    pointer-events: none;
    z-index: var(--klc-z-index-chart-overlay);
  }
</style>
