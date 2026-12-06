<!--
  价格维度筹码与市场轮廓覆盖层（#430）：
  - 支持可见范围筹码（VRVP）、交易时段筹码（SVP）与市场轮廓字母矩阵（TPO）；
  - 逐帧与主图 Y 轴 priceToY 严格对齐，自动高亮 POC 控制点及 70% 价值区（VAH / VAL）。
-->
<template>
  <div
    v-if="mode !== 'off' && projected"
    class="volume-profile-overlay"
    aria-hidden="true"
    :style="{
      top: `${projected.paneTop}px`,
      height: `${projected.paneHeight}px`,
    }"
  >
    <!-- 70% 价值区背景带与上下沿（VAH / VAL） -->
    <div
      v-if="projected.vaHeight > 0"
      class="vp-value-area"
      :style="{
        top: `${projected.vaTop}px`,
        height: `${projected.vaHeight}px`,
      }"
    >
      <span class="vp-edge-tag vp-edge-tag--vah">VAH {{ projected.vahLabel }}</span>
      <span class="vp-edge-tag vp-edge-tag--val">VAL {{ projected.valLabel }}</span>
    </div>

    <!-- 各价格档位水平分布条或 TPO 时段字母矩阵 -->
    <div
      v-for="row in projected.rows"
      :key="row.index"
      class="vp-row"
      :class="{
        'is-va': row.inValueArea,
        'is-poc': row.isPoc,
        'is-tpo': mode === 'tpo',
      }"
      :style="{
        top: `${row.top}px`,
        height: `${row.height}px`,
      }"
    >
      <template v-if="mode === 'tpo'">
        <span class="vp-tpo-letters">{{ row.tpoLetters }}</span>
      </template>
      <template v-else>
        <div class="vp-bar-track" :style="{ width: `${row.widthPct}%` }">
          <span class="vp-bar-down" :style="{ width: `${row.downSharePct}%` }" />
          <span class="vp-bar-up" :style="{ width: `${row.upSharePct}%` }" />
        </div>
      </template>
    </div>

    <!-- POC 控制点横贯参考线与价签 -->
    <div
      v-if="projected.pocVisible"
      class="vp-poc-line"
      :style="{ top: `${projected.pocY}px` }"
    >
      <span class="vp-poc-tag">
        {{ mode.toUpperCase() }} POC {{ projected.pocLabel }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import {
    computeMarketProfileSnapshot,
    formatLegendPrice,
    type KLineData,
    type VolumeProfileDisplayMode,
  } from '@363045841yyt/klinechart-core'
  import { type ChartController, MAIN_PANE_ID } from '@363045841yyt/klinechart-core/controllers'
  import { shallowRef, toRef, watch } from 'vue'

  interface ProjectedRow {
    readonly index: number
    readonly top: number
    readonly height: number
    readonly widthPct: number
    readonly upSharePct: number
    readonly downSharePct: number
    readonly inValueArea: boolean
    readonly isPoc: boolean
    readonly tpoLetters: string
  }

  interface ProjectedProfile {
    readonly paneTop: number
    readonly paneHeight: number
    readonly vaTop: number
    readonly vaHeight: number
    readonly vahLabel: string
    readonly valLabel: string
    readonly pocY: number
    readonly pocVisible: boolean
    readonly pocLabel: string
    readonly rows: ReadonlyArray<ProjectedRow>
  }

  const LAYER_ID = 'market-profile-vrvp-overlay'

  const props = withDefaults(
    defineProps<{
      controller: ChartController | null
      mode?: VolumeProfileDisplayMode
    }>(),
    {
      mode: 'off',
    },
  )

  const controllerRef = toRef(props, 'controller')
  const modeRef = toRef(props, 'mode')
  const projected = shallowRef<ProjectedProfile | null>(null)

  watch(
    [controllerRef, modeRef],
    ([chart, activeMode], _, onCleanup) => {
      if (!chart || !activeMode || activeMode === 'off') {
        projected.value = null
        return
      }
      chart.useRenderer({
        id: LAYER_ID,
        role: 'overlay',
        pane: MAIN_PANE_ID,
        z: 0,
        visible: true,
        paint: (ctx) => {
          const allBars = ctx.data as readonly KLineData[]
          const start = Math.max(0, ctx.range.start)
          const end = Math.min(allBars.length, ctx.range.end)
          const slice = allBars.slice(start, end)
          if (slice.length < 2) {
            projected.value = null
            return
          }
          const snapshot = computeMarketProfileSnapshot(slice, {
            mode: activeMode,
            rowCount: activeMode === 'tpo' ? 20 : 24,
            valueAreaPercent: 0.7,
          })
          if (!snapshot || snapshot.maxRowVolume <= 0) {
            projected.value = null
            return
          }
          const { pane } = ctx
          const axis = pane.yAxis
          const vahRawY = axis.priceToY(snapshot.vah)
          const valRawY = axis.priceToY(snapshot.val)
          const vaTop = Math.max(0, Math.min(vahRawY, valRawY))
          const vaBottom = Math.min(pane.height, Math.max(vahRawY, valRawY))
          const pocY = axis.priceToY(snapshot.poc)

          const rows: ProjectedRow[] = []
          for (const row of snapshot.rows) {
            if (row.totalVolume <= 0) continue
            const yHigh = axis.priceToY(row.highPrice)
            const yLow = axis.priceToY(row.lowPrice)
            const top = Math.min(yHigh, yLow)
            const bottom = Math.max(yHigh, yLow)
            if (bottom < 0 || top > pane.height) continue
            const clampedTop = Math.max(0, top)
            const clampedBottom = Math.min(pane.height, bottom)
            const height = Math.max(2, clampedBottom - clampedTop - 1)
            const widthPct = Math.max(3, Math.min(100, (row.totalVolume / snapshot.maxRowVolume) * 100))
            const upSharePct =
              row.totalVolume > 0 ? Math.round((row.upVolume / row.totalVolume) * 100) : 50
            rows.push({
              index: row.index,
              top: clampedTop,
              height,
              widthPct,
              upSharePct,
              downSharePct: 100 - upSharePct,
              inValueArea: row.inValueArea,
              isPoc: row.isPoc,
              tpoLetters: row.tpoLetters,
            })
          }

          projected.value = {
            paneTop: pane.top,
            paneHeight: pane.height,
            vaTop,
            vaHeight: Math.max(0, vaBottom - vaTop),
            vahLabel: formatLegendPrice(snapshot.vah),
            valLabel: formatLegendPrice(snapshot.val),
            pocY,
            pocVisible: pocY >= 0 && pocY <= pane.height,
            pocLabel: formatLegendPrice(snapshot.poc),
            rows,
          }
        },
        dispose: () => {
          projected.value = null
        },
      })
      chart.requestRender()
      onCleanup(() => {
        chart.removeRenderer(LAYER_ID)
        projected.value = null
      })
    },
    { immediate: true },
  )
</script>

<style scoped>
  .volume-profile-overlay {
    position: absolute;
    right: 0;
    width: min(34%, 220px);
    pointer-events: none;
    overflow: hidden;
  }

  .vp-value-area {
    position: absolute;
    right: 0;
    left: 0;
    border-top: 1px dashed var(--klc-color-border-light);
    border-bottom: 1px dashed var(--klc-color-border-light);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 5%, transparent);
  }

  .vp-edge-tag {
    position: absolute;
    left: var(--klc-space-4, 4px);
    padding: 0 var(--klc-space-4, 4px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 14px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .vp-edge-tag--vah {
    top: var(--klc-space-2, 2px);
  }

  .vp-edge-tag--val {
    bottom: var(--klc-space-2, 2px);
  }

  .vp-row {
    position: absolute;
    right: 0;
    left: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    opacity: 0.42;
  }

  .vp-row.is-va {
    opacity: 0.72;
  }

  .vp-row.is-poc {
    opacity: 0.94;
  }

  .vp-bar-track {
    display: flex;
    height: 100%;
    border-radius: var(--klc-radius-xs, 2px) 0 0 var(--klc-radius-xs, 2px);
    overflow: hidden;
  }

  .vp-bar-down {
    height: 100%;
    background: color-mix(in srgb, var(--klc-color-candle-down-body, var(--klc-color-ui-danger-text)) 64%, transparent);
  }

  .vp-bar-up {
    height: 100%;
    background: color-mix(in srgb, var(--klc-color-candle-up-body, var(--klc-color-ui-accent)) 68%, transparent);
  }

  .vp-tpo-letters {
    padding: 0 var(--klc-space-4, 4px);
    border-radius: var(--klc-radius-xs, 2px);
    background: color-mix(in srgb, var(--klc-color-ui-hover) 80%, transparent);
    color: var(--klc-color-ui-text);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 12px;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  .vp-row.is-poc .vp-tpo-letters {
    background: color-mix(in srgb, var(--klc-color-ui-accent) 24%, transparent);
    color: var(--klc-color-ui-accent);
  }

  .vp-poc-line {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px solid var(--klc-color-ui-accent);
  }

  .vp-poc-tag {
    position: absolute;
    left: var(--klc-space-4, 4px);
    bottom: var(--klc-space-2, 2px);
    padding: 0 var(--klc-space-4, 4px);
    border-radius: var(--klc-radius-xs, 2px);
    background: var(--klc-color-ui-accent);
    color: var(--klc-color-ui-on-accent, var(--klc-color-ui-background));
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 14px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
