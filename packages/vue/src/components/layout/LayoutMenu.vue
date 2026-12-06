<!-- 布局管理菜单：普通按钮作为锚点，顶部支持同屏宫格分屏与跨图同步，保存、创建与布局列表在同一面板内。 -->
<template>
  <button v-bind="menu.buttonProps.value" type="button" class="control-button" :disabled="!controller">
    <span class="symbol-chip__code">
      {{ currentName }}{{ gridBadge }}{{ dirty ? ' *' : '' }}
    </span>
  </button>

  <MenuSurface
    v-bind="menu.menuProps.value"
    :label="currentName"
    :groups="mergedGroups"
    :message="message"
    empty-text="暂无布局"
    placement="bottom"
    semantics="dialog"
    keep-open-on-select
    @open="refresh"
    @select="handleSelect"
  >
    <template v-if="multiGrid" #header>
      <div class="layout-grid-picker" role="group" aria-label="同屏分屏宫格">
        <div class="layout-grid-picker__label">选择分屏宫格</div>
        <div class="layout-grid-picker__buttons">
          <button
            v-for="opt in MULTI_CHART_TOPOLOGIES"
            :key="opt.id"
            type="button"
            class="layout-grid-btn"
            :class="{ 'is-active': multiGrid.topology.value === opt.id }"
            :aria-label="opt.label"
            :aria-pressed="multiGrid.topology.value === opt.id"
            @click.stop="multiGrid.setTopology(opt.id)"
          >
            <svg class="layout-grid-btn__icon" viewBox="0 0 18 14" aria-hidden="true">
              <rect v-if="opt.id === '1x1'" x="1" y="1" width="16" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" />
              <template v-else-if="opt.id === '1x2'">
                <rect x="1" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
                <rect x="9.8" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
              </template>
              <template v-else-if="opt.id === '2x1'">
                <rect x="1" y="1" width="16" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
                <rect x="1" y="7.8" width="16" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
              </template>
              <template v-else-if="opt.id === '1+2'">
                <rect x="1" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
                <rect x="9.8" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
                <rect x="9.8" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
              </template>
              <template v-else-if="opt.id === '2x2'">
                <rect x="1" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
                <rect x="9.8" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
                <rect x="1" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
                <rect x="9.8" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
              </template>
              <template v-else-if="opt.id === '2x3'">
                <rect x="1" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="6.75" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="12.5" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="1" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="6.75" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="12.5" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
              </template>
              <template v-else>
                <rect x="1" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1" />
                <rect x="5.25" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1" />
                <rect x="9.5" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1" />
                <rect x="13.8" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1" />
                <rect x="1" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1" />
                <rect x="5.25" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1" />
                <rect x="9.5" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1" />
                <rect x="13.8" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1" />
              </template>
            </svg>
            <span class="layout-grid-btn__text">{{ opt.shortLabel }}</span>
          </button>
        </div>
      </div>
    </template>

    <template #item="{ group, item, select }">
      <button
        type="button"
        :aria-pressed="rowPressed(group.id, item)"
        class="drop-menu__item-main"
        :disabled="item.disabled"
        @click="select"
      >
        <IconDeviceFloppy v-if="group.id === LAYOUT_MENU.group.actions" aria-hidden="true" />
        <IconPlus v-else-if="group.id === LAYOUT_MENU.group.create" aria-hidden="true" />
        <span>{{ item.label }}</span>
      </button>
    </template>
    <template #item-status="{ group, item }">
      <span v-if="item.id === LAYOUT_MENU.item.autosave" class="drop-menu__switch">
        <ToggleSwitchTrack size="compact" :checked="autoSave" />
      </span>
      <span v-else-if="group.id === SYNC_GROUP_ID && multiGrid" class="drop-menu__switch">
        <ToggleSwitchTrack size="compact" :checked="syncFlagChecked(item.id)" />
      </span>
    </template>
    <template #item-action="{ group, item }">
      <button
        v-if="group.id === LAYOUT_MENU.group.layouts"
        type="button"
        :disabled="busy"
        :aria-label="`复制 ${item.label}`"
        @click.stop="openNaming('duplicate', { id: item.id, name: item.label })"
      ><IconCopy aria-hidden="true" /></button>
      <button
        v-if="group.id === LAYOUT_MENU.group.layouts"
        type="button"
        :disabled="busy"
        :aria-label="`重命名 ${item.label}`"
        @click.stop="openNaming('rename', { id: item.id, name: item.label })"
      ><IconPencil aria-hidden="true" /></button>
      <button
        v-if="group.id === LAYOUT_MENU.group.layouts && item.deletable"
        type="button"
        class="drop-menu__action--danger"
        :disabled="busy"
        :aria-label="`删除 ${item.label}`"
        @click.stop="remove(item.id)"
      ><IconTrash aria-hidden="true" /></button>
    </template>
  </MenuSurface>

  <LayoutNameDialog
    :show="naming !== null"
    :title="namingTitle"
    :confirm-label="namingConfirmLabel"
    :initial-name="naming?.initialName ?? ''"
    :busy="busy"
    :error="namingError"
    @close="closeNaming"
    @submit="submitNaming"
  />
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/control-button.css'

  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import ToggleSwitchTrack from '@vue-src/components/common/form/ToggleSwitchTrack.vue'
  import type { DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import type { DropMenuItem } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import MenuSurface from '@vue-src/components/common/menu/MenuSurface.vue'
  import { useMenuButton } from '@vue-src/components/common/menu/useMenuButton.js'
  import { LAYOUT_MENU, useLayouts } from '@vue-src/composables/chart/useLayouts.js'
  import {
    type ChartSyncFlags,
    MULTI_CHART_GRID_KEY,
    MULTI_CHART_TOPOLOGIES,
  } from '@vue-src/features/multi-chart/multiChartGrid.js'
  import { computed, inject, toRef } from 'vue'
  import IconCopy from '~icons/tabler/copy'
  import IconDeviceFloppy from '~icons/tabler/device-floppy'
  import IconPencil from '~icons/tabler/pencil'
  import IconPlus from '~icons/tabler/plus'
  import IconTrash from '~icons/tabler/trash'
  import LayoutNameDialog from './LayoutNameDialog.vue'

  const SYNC_GROUP_ID = 'multi-chart-sync'
  const SYNC_ITEMS: ReadonlyArray<{ id: keyof ChartSyncFlags; label: string }> = [
    { id: 'symbol', label: '品种联动' },
    { id: 'interval', label: '周期联动' },
    { id: 'crosshair', label: '十字线同步' },
    { id: 'timeRange', label: '时间轴联动' },
  ]

  const props = defineProps<{ controller: ChartController | null }>()
  const multiGrid = inject(MULTI_CHART_GRID_KEY, null)
  const menu = useMenuButton(undefined, 'dialog')
  const {
    groups,
    currentName,
    busy,
    message,
    autoSave,
    dirty,
    naming,
    namingTitle,
    namingConfirmLabel,
    namingError,
    refresh,
    onSelect,
    openNaming,
    closeNaming,
    submitNaming,
    remove,
  } = useLayouts(toRef(props, 'controller'))

  const gridBadge = computed(() => {
    if (!multiGrid || multiGrid.topology.value === '1x1') return ''
    const opt = MULTI_CHART_TOPOLOGIES.find((item) => item.id === multiGrid.topology.value)
    return opt ? ` · ${opt.shortLabel}` : ''
  })

  const mergedGroups = computed<ReadonlyArray<DropMenuGroup>>(() => {
    if (!multiGrid) return groups.value
    const syncGroup: DropMenuGroup = {
      id: SYNC_GROUP_ID,
      label: '多图联动',
      items: SYNC_ITEMS.map((item) => ({
        id: item.id,
        label: item.label,
      })),
    }
    return [syncGroup, ...groups.value]
  })

  function syncFlagChecked(id: string): boolean {
    if (!multiGrid) return false
    if (id === 'symbol' || id === 'interval' || id === 'crosshair' || id === 'timeRange') {
      return multiGrid.sync.value[id]
    }
    return false
  }

  function handleSelect(groupId: string, itemId: string): void {
    if (groupId === SYNC_GROUP_ID && multiGrid) {
      if (itemId === 'symbol' || itemId === 'interval' || itemId === 'crosshair' || itemId === 'timeRange') {
        multiGrid.toggleSync(itemId)
      }
      return
    }
    onSelect(groupId, itemId)
  }

  /** 开关与单选共用按钮的按下态；命令项不设置 aria-pressed。 */
  function rowPressed(groupId: string, item: DropMenuItem): boolean | undefined {
    if (groupId === SYNC_GROUP_ID) return syncFlagChecked(item.id)
    return item.id === LAYOUT_MENU.item.autosave ? autoSave.value : item.checked
  }
</script>

<style scoped>
  .symbol-chip__code {
    display: block;
    max-width: 156px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .layout-grid-picker {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-6, 6px);
    padding: var(--klc-space-6, 6px) var(--klc-space-8, 8px);
    border-bottom: 1px solid var(--klc-color-border-light);
  }

  .layout-grid-picker__label {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .layout-grid-picker__buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--klc-space-4, 4px);
  }

  .layout-grid-btn {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--klc-space-2, 2px);
    min-width: 34px;
    padding: var(--klc-space-4, 4px);
    border: 1px solid var(--klc-color-border-light);
    border-radius: var(--klc-radius-sm, 4px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    cursor: pointer;
  }

  .layout-grid-btn:hover {
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-hover);
  }

  .layout-grid-btn.is-active {
    color: var(--klc-color-ui-accent);
    border-color: var(--klc-color-ui-accent);
    background: var(--klc-color-ui-hover);
  }

  .layout-grid-btn__icon {
    width: 18px;
    height: 14px;
  }

  .layout-grid-btn__text {
    line-height: 12px;
    font-variant-numeric: tabular-nums;
  }
</style>
