<!-- K 线形态与筹码轮廓选择：触发器与菜单项统一采用原生 18×18 KCQ Hairline Precision 几何矢量图标。 -->
<template>
  <DropMenu :label="settingLabel" :groups="groups" tooltip-placement="bottom" @select="select">
    <template #trigger>
      <component :is="selectedShapeIcon" class="kline-shape-glyph" aria-hidden="true" />
      <span class="selection-menu__value">{{ selectedLabel }}</span>
      <span v-if="volumeProfileMode && volumeProfileMode !== 'off'" class="kline-shape-profile-pill">
        {{ volumeProfileMode.toUpperCase() }}
      </span>
      <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
    </template>
  </DropMenu>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/selection-menu.css'

  import { type ChartSettings, DEFAULT_SETTINGS } from '@363045841yyt/klinechart-core/config'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import {
    getKlcIconComponent,
    IconCandlestick,
    IconChevronDown,
    IconProfileOff,
    IconProfileSvp,
    IconProfileTpo,
    IconProfileVrvp,
  } from '@vue-src/icons/index.js'
  import { computed } from 'vue'

  type KLineShape = NonNullable<ChartSettings['klineShape']>
  type ProfileMode = NonNullable<ChartSettings['volumeProfileMode']>
  const props = withDefaults(
    defineProps<{
      modelValue?: KLineShape
      volumeProfileMode?: ProfileMode
      /** 当前品种不支持、需要置灰的形态值（如缺少原始逐笔成交时的足迹图）。 */
      disabledValues?: readonly string[]
    }>(),
    {
      modelValue: 'candlestick',
      volumeProfileMode: 'off',
      disabledValues: () => [],
    },
  )
  const emit = defineEmits<{
    'update:modelValue': [shape: KLineShape]
    'update:volumeProfileMode': [mode: ProfileMode]
  }>()

  const KLINE_SHAPE_SETTING_KEY = 'klineShape'
  const PROFILE_MODE_SETTING_KEY = 'volumeProfileMode'
  const klineShapeSetting = DEFAULT_SETTINGS.find(
    (setting) => setting.key === KLINE_SHAPE_SETTING_KEY,
  )
  const profileModeSetting = DEFAULT_SETTINGS.find(
    (setting) => setting.key === PROFILE_MODE_SETTING_KEY,
  )
  const settingLabel = klineShapeSetting?.label ?? ''
  const options = klineShapeSetting?.options ?? []
  const profileOptions = profileModeSetting?.options ?? []

  function resolveShapeIcon(shape: string) {
    return getKlcIconComponent(shape) ?? IconCandlestick
  }

  function resolveProfileIcon(mode: string) {
    if (mode === 'off') return IconProfileOff
    if (mode === 'svp') return IconProfileSvp
    if (mode === 'tpo') return IconProfileTpo
    return IconProfileVrvp
  }

  const selectedShapeIcon = computed(() => resolveShapeIcon(props.modelValue))

  const groups = computed<DropMenuGroup[]>(() => [
    {
      id: KLINE_SHAPE_SETTING_KEY,
      label: settingLabel,
      items: options.map((option) => ({
        id: option.value,
        label: option.label,
        icon: resolveShapeIcon(option.value),
        disabled: props.disabledValues.includes(option.value),
        checked: option.value === props.modelValue,
        selection: 'radio',
      })),
    },
    ...(profileOptions.length > 0
      ? [
          {
            id: PROFILE_MODE_SETTING_KEY,
            label: profileModeSetting?.label ?? '筹码与市场轮廓',
            items: profileOptions.map((option) => ({
              id: option.value,
              label: option.label,
              icon: resolveProfileIcon(option.value),
              checked: option.value === props.volumeProfileMode,
              selection: 'radio' as const,
            })),
          },
        ]
      : []),
  ])
  const selectedLabel = computed(
    () => options.find((option) => option.value === props.modelValue)?.label,
  )
  function select(groupId: string, itemId: string): void {
    if (groupId === PROFILE_MODE_SETTING_KEY) {
      const target = profileOptions.find((option) => option.value === itemId)
      if (target) emit('update:volumeProfileMode', target.value as ProfileMode)
      return
    }
    const option = options.find((option) => option.value === itemId)
    if (option) emit('update:modelValue', option.value as KLineShape)
  }
</script>

<style scoped>
  .kline-shape-glyph {
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
  }

  .kline-shape-profile-pill {
    padding: 0 var(--klc-space-4, 4px);
    border-radius: var(--klc-radius-xs, 2px);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 14%, transparent);
    color: var(--klc-color-ui-accent);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 15px;
  }
</style>
