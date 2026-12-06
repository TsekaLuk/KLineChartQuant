<!--
  TradingView 风格 K 线历史回放控制面（#428）：
  - selecting 态在主图画布叠加跟随光标的垂直裁剪虚线，点击任意历史柱即刻截断；
  - paused / playing 态在主图底部居中悬浮紧凑回放控制条，零网络开销步进，同步隔离 AI Agent 未来函数。
-->
<template>
  <div v-if="mode !== 'idle'" class="bar-replay-layer">
    <div
      v-if="mode === 'selecting'"
      ref="selectorMaskRef"
      class="bar-replay-selector"
      role="button"
      tabindex="0"
      aria-label="点击任意历史 K 线设定回放起点"
      @pointermove="onSelectorMove"
      @pointerleave="hoverCandidate = null"
      @click.stop="confirmHoverCutoff"
      @keydown.esc.stop="exitReplay"
    >
      <div
        v-if="hoverCandidate"
        class="bar-replay-scissor"
        :style="{ transform: `translateX(${hoverCandidate.x}px)` }"
      >
        <span class="bar-replay-scissor__tag">
          从此柱回放 · {{ formatDateLabel(hoverCandidate.timestamp) }}
        </span>
      </div>
    </div>

    <div class="bar-replay-dock" role="toolbar" aria-label="K 线历史回放控制栏" @pointerdown.stop>
      <template v-if="mode === 'selecting'">
        <span class="bar-replay-dock__hint">点击图上任意 K 线截断，或快捷定位：</span>
        <BaseButton size="sm" variant="chip" @click="applyOffsetCutoff(30)">30 根前</BaseButton>
        <BaseButton size="sm" variant="chip" @click="applyOffsetCutoff(60)">60 根前</BaseButton>
        <BaseButton size="sm" variant="chip" @click="applyMidpointCutoff">半程切点</BaseButton>
      </template>

      <template v-else>
        <BaseTooltip content="重新在图上选择回放切点" placement="top">
          <BaseButton size="sm" variant="chip" aria-label="重选切点" @click="enterSelecting">
            <IconTablerCut class="bar-replay-dock__icon" aria-hidden="true" />
            <span>切点</span>
          </BaseButton>
        </BaseTooltip>

        <BaseTooltip :content="mode === 'playing' ? '暂停回放' : '开始自动回放'" placement="top">
          <BaseButton
            size="sm"
            variant="primary"
            :aria-label="mode === 'playing' ? '暂停回放' : '播放回放'"
            :disabled="atEnd"
            @click="togglePlay"
          >
            <IconTablerPlayerPause v-if="mode === 'playing'" class="bar-replay-dock__icon" aria-hidden="true" />
            <IconTablerPlayerPlay v-else class="bar-replay-dock__icon" aria-hidden="true" />
            <span>{{ mode === 'playing' ? '暂停' : '播放' }}</span>
          </BaseButton>
        </BaseTooltip>

        <BaseTooltip content="单步推进一根 K 线" placement="top">
          <BaseButton
            size="sm"
            variant="chip"
            aria-label="下一根 K 线"
            :disabled="atEnd"
            @click="stepOnce"
          >
            <IconTablerPlayerTrackNext class="bar-replay-dock__icon" aria-hidden="true" />
            <span>下一根</span>
          </BaseButton>
        </BaseTooltip>

        <BaseTooltip content="切换回放倍速" placement="top">
          <BaseButton size="sm" variant="chip" aria-label="切换回放倍速" @click="cycleSpeed">
            <span class="bar-replay-dock__num">{{ currentSpeed.label }}</span>
          </BaseButton>
        </BaseTooltip>

        <span class="bar-replay-dock__divider" aria-hidden="true" />

        <span class="bar-replay-dock__status" title="回放期间指标与 AI 智能体均严格受截断点约束">
          <span class="bar-replay-dock__num">{{ cutoffDateLabel }}</span>
          <span class="bar-replay-dock__progress bar-replay-dock__num">
            {{ currentBarOrder }} / {{ totalBarCount }}
          </span>
          <span class="bar-replay-dock__guard">无未来函数</span>
        </span>

        <BaseTooltip content="跳回最新实时 K 线" placement="top">
          <BaseButton size="sm" variant="chip" aria-label="回到实时" @click="exitReplay">
            <span>回到实时</span>
          </BaseButton>
        </BaseTooltip>
      </template>

      <BaseIconButton label="退出历史回放" @click="exitReplay">
        <IconTablerX aria-hidden="true" />
      </BaseIconButton>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { type ChartController, MAIN_PANE_ID } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
  import { computed, onBeforeUnmount, ref, shallowRef, toRef, watch } from 'vue'
  import IconTablerCut from '~icons/tabler/cut'
  import IconTablerPlayerPause from '~icons/tabler/player-pause'
  import IconTablerPlayerPlay from '~icons/tabler/player-play'
  import IconTablerPlayerTrackNext from '~icons/tabler/player-track-next'
  import IconTablerX from '~icons/tabler/x'

  export type ReplayUiMode = 'idle' | 'selecting' | 'paused' | 'playing'

  const SPEEDS = [
    { label: '0.5x', ms: 1100 },
    { label: '1x', ms: 600 },
    { label: '2x', ms: 300 },
    { label: '5x', ms: 130 },
    { label: '10x', ms: 65 },
  ] as const

  const LAYER_ID = 'bar-replay-cursor-probe'

  const props = defineProps<{
    controller: ChartController | null
    active: boolean
  }>()

  const emit = defineEmits<{
    'update:active': [active: boolean]
  }>()

  const controllerRef = toRef(props, 'controller')
  const replayCutoff = useControllerSignal(
    controllerRef,
    (api) => api.replayCutoff,
    () => null,
  )
  const visibleData = useControllerSignal(
    controllerRef,
    (api) => api.data,
    () => [],
  )

  const mode = ref<ReplayUiMode>('idle')
  const speedIdx = ref(1)
  const selectorMaskRef = shallowRef<HTMLElement | null>(null)
  const hoverCandidate = shallowRef<{ x: number; timestamp: number } | null>(null)

  let frameSnapshot: {
    centers: readonly number[]
    start: number
    timestamps: readonly number[]
  } | null = null
  let timer: ReturnType<typeof setInterval> | null = null

  const currentSpeed = computed(() => SPEEDS[speedIdx.value] ?? SPEEDS[1])

  const rawBars = computed(() => {
    void visibleData.value
    void replayCutoff.value
    return props.controller?.getRawData() ?? []
  })

  const totalBarCount = computed(() => rawBars.value.length)
  const currentBarOrder = computed(() => {
    const cutoff = replayCutoff.value
    if (cutoff === null) return totalBarCount.value
    const count = rawBars.value.filter((b) => b.timestamp <= cutoff).length
    return Math.max(1, count)
  })

  const atEnd = computed(
    () => totalBarCount.value === 0 || currentBarOrder.value >= totalBarCount.value,
  )

  const cutoffDateLabel = computed(() => {
    const cutoff = replayCutoff.value ?? visibleData.value.at(-1)?.timestamp
    return cutoff !== undefined ? formatDateLabel(cutoff) : '—'
  })

  function clearPlayTimer(): void {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  function startPlayTimer(): void {
    clearPlayTimer()
    timer = setInterval(() => {
      const ctrl = props.controller
      if (!ctrl) {
        stopPlaying()
        return
      }
      ctrl.stepReplay(1)
      if (atEnd.value) {
        stopPlaying()
      }
    }, currentSpeed.value.ms)
  }

  function stopPlaying(): void {
    clearPlayTimer()
    if (mode.value === 'playing') mode.value = 'paused'
  }

  function enterSelecting(): void {
    clearPlayTimer()
    hoverCandidate.value = null
    mode.value = 'selecting'
  }

  function applyCutoffTimestamp(ts: number): void {
    const ctrl = props.controller
    if (!ctrl) return
    clearPlayTimer()
    ctrl.setReplayCutoff(ts)
    hoverCandidate.value = null
    mode.value = 'paused'
  }

  function applyOffsetCutoff(barsBack: number): void {
    const bars = rawBars.value
    if (bars.length < 3) return
    const targetIdx = Math.max(1, bars.length - 1 - barsBack)
    applyCutoffTimestamp(bars[targetIdx]!.timestamp)
  }

  function applyMidpointCutoff(): void {
    const bars = rawBars.value
    if (bars.length < 3) return
    const targetIdx = Math.max(1, Math.floor(bars.length * 0.6))
    applyCutoffTimestamp(bars[targetIdx]!.timestamp)
  }

  function onSelectorMove(event: PointerEvent): void {
    const mask = selectorMaskRef.value
    const snap = frameSnapshot
    if (!mask || !snap || snap.centers.length === 0) return
    const rect = mask.getBoundingClientRect()
    const localX = event.clientX - rect.left
    let bestIdx = 0
    let bestDist = Infinity
    for (let i = 0; i < snap.centers.length; i++) {
      const d = Math.abs(snap.centers[i]! - localX)
      if (d < bestDist) {
        bestDist = d
        bestIdx = i
      }
    }
    const barIndex = snap.start + bestIdx
    const ts = snap.timestamps[barIndex]
    const center = snap.centers[bestIdx]
    if (ts !== undefined && center !== undefined) {
      hoverCandidate.value = { x: Math.round(center), timestamp: ts }
    }
  }

  function confirmHoverCutoff(): void {
    if (hoverCandidate.value) {
      applyCutoffTimestamp(hoverCandidate.value.timestamp)
      return
    }
    applyOffsetCutoff(30)
  }

  function togglePlay(): void {
    if (mode.value === 'playing') {
      stopPlaying()
      return
    }
    if (atEnd.value) return
    mode.value = 'playing'
    startPlayTimer()
  }

  function stepOnce(): void {
    stopPlaying()
    props.controller?.stepReplay(1)
  }

  function cycleSpeed(): void {
    speedIdx.value = (speedIdx.value + 1) % SPEEDS.length
    if (mode.value === 'playing') startPlayTimer()
  }

  function exitReplay(): void {
    clearPlayTimer()
    hoverCandidate.value = null
    props.controller?.setReplayCutoff(null)
    mode.value = 'idle'
    emit('update:active', false)
  }

  function formatDateLabel(ts: number): string {
    const d = new Date(ts)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const hh = d.getHours()
    const mm = d.getMinutes()
    if (hh === 0 && mm === 0) return `${y}-${m}-${day}`
    return `${m}-${day} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
  }

  watch(
    () => props.active,
    (next) => {
      if (next) {
        if (mode.value === 'idle') {
          if (replayCutoff.value !== null) mode.value = 'paused'
          else enterSelecting()
        }
      } else if (mode.value !== 'idle') {
        exitReplay()
      }
    },
    { immediate: true },
  )

  watch(replayCutoff, (cutoff) => {
    if (cutoff === null && mode.value !== 'selecting' && mode.value !== 'idle') {
      mode.value = 'idle'
      emit('update:active', false)
    }
  })

  watch(
    controllerRef,
    (chart, _, onCleanup) => {
      if (!chart) return
      chart.useRenderer({
        id: LAYER_ID,
        role: 'overlay',
        pane: MAIN_PANE_ID,
        z: 0,
        visible: true,
        paint: (ctx) => {
          frameSnapshot = {
            centers: ctx.kLineCenters.slice(),
            start: ctx.range.start,
            timestamps: ctx.data.map((d) => d.timestamp),
          }
        },
        dispose: () => {
          frameSnapshot = null
        },
      })
      onCleanup(() => chart.removeRenderer(LAYER_ID))
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    clearPlayTimer()
  })
</script>

<style scoped>
  .bar-replay-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: var(--klc-z-index-chart-overlay);
  }

  .bar-replay-selector {
    position: absolute;
    inset: 0;
    pointer-events: auto;
    cursor: crosshair;
  }

  .bar-replay-scissor {
    position: absolute;
    top: 0;
    bottom: var(--klc-space-24, 24px);
    left: 0;
    width: 0;
    border-left: 1px dashed var(--klc-color-ui-accent);
    pointer-events: none;
  }

  .bar-replay-scissor__tag {
    position: absolute;
    top: var(--klc-space-12, 12px);
    left: var(--klc-space-6, 6px);
    padding: var(--klc-space-2, 2px) var(--klc-space-8, 8px);
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-accent);
    color: var(--klc-color-ui-on-accent, var(--klc-color-ui-background));
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 16px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .bar-replay-dock {
    position: absolute;
    left: 50%;
    bottom: var(--klc-space-32, 32px);
    transform: translateX(-50%);
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    max-width: calc(100% - var(--klc-space-24, 24px));
    padding: var(--klc-space-4, 4px) var(--klc-space-8, 8px);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md, 8px);
    background: var(--klc-color-ui-background);
    box-shadow: var(--klc-shadow-popover, none);
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    pointer-events: auto;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .bar-replay-dock::-webkit-scrollbar {
    display: none;
  }

  .bar-replay-dock__hint {
    color: var(--klc-color-ui-muted);
    white-space: nowrap;
    padding: 0 var(--klc-space-4, 4px);
  }

  .bar-replay-dock__icon {
    width: var(--klc-space-12, 12px);
    height: var(--klc-space-12, 12px);
    flex: 0 0 auto;
  }

  .bar-replay-dock__divider {
    width: 1px;
    height: var(--klc-space-16, 16px);
    background: var(--klc-color-border-light);
    flex: 0 0 auto;
  }

  .bar-replay-dock__status {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    white-space: nowrap;
    padding: 0 var(--klc-space-4, 4px);
  }

  .bar-replay-dock__progress {
    color: var(--klc-color-ui-muted);
  }

  .bar-replay-dock__guard {
    padding: 0 var(--klc-space-6, 6px);
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-accent);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 18px;
  }

  .bar-replay-dock__num {
    font-variant-numeric: tabular-nums;
  }
</style>
