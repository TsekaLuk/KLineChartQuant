<!--
  跨市场标的筛选器与 d3-hierarchy 正交矩形树图（Squarified Treemap）热力图（#431）：
  - 资产池入口集成官方地区/加密 SVG CDN 徽标（CN / BTC / US），视图切换采用纯图标分段器；
  - 热力图采用业界标准 d3-hierarchy (treemapSquarify) 引擎实时计算二维市值面积嵌套排布，
    配合 TradingView 七阶涨跌色阶、居中光学对齐（Logo + 代码 + 涨跌幅）与面积自适应 LOD；
  - 点击任意筛选行或树图色块一键秒切主图品种。
-->
<template>
  <section
    class="market-screener"
    aria-label="跨市场标的筛选器与板块热图"
    :style="{ height: `${drawerHeight}px` }"
  >
    <div
      class="market-screener__resize"
      role="separator"
      aria-orientation="horizontal"
      aria-label="调整筛选器抽屉高度"
      @pointerdown="startResize"
    />

    <header class="market-screener__bar">
      <div class="market-screener__pools" role="tablist" aria-label="市场资产池">
        <button
          v-for="pool in ASSET_POOLS"
          :key="pool.id"
          type="button"
          class="screener-pool-tab"
          :class="{ 'is-active': activePool === pool.id }"
          role="tab"
          :aria-label="pool.ariaLabel"
          :aria-selected="activePool === pool.id"
          @click="activePool = pool.id"
        >
          <img
            class="screener-pool-tab__badge"
            :src="pool.badgeUrl"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="async"
            referrerpolicy="no-referrer"
          />
          <span>{{ pool.label }}</span>
        </button>
      </div>

      <div class="screener-view-toggle" role="tablist" aria-label="筛选器视图切换">
        <BaseTooltip content="多因子筛选列表" placement="top">
          <button
            type="button"
            class="screener-view-btn"
            :class="{ 'is-active': activeView === 'table' }"
            role="tab"
            aria-label="多因子筛选"
            :aria-selected="activeView === 'table'"
            @click="switchView('table')"
          >
            <IconTablerListDetails aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip content="板块市值热力图 (Squarified Treemap)" placement="top">
          <button
            type="button"
            class="screener-view-btn"
            :class="{ 'is-active': activeView === 'heatmap' }"
            role="tab"
            aria-label="板块市值热图"
            :aria-selected="activeView === 'heatmap'"
            @click="switchView('heatmap')"
          >
            <IconTablerChartTreemap aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>

      <div v-if="activeView === 'table'" class="market-screener__filters" role="group" aria-label="多因子快捷条件">
        <button
          v-for="preset in FACTOR_PRESETS"
          :key="preset.id"
          type="button"
          class="screener-factor-chip"
          :class="{ 'is-active': activeFactor === preset.id }"
          :aria-label="preset.ariaLabel"
          :aria-pressed="activeFactor === preset.id"
          @click="activeFactor = preset.id"
        >
          <IconTablerFlame v-if="preset.id === 'breakout'" class="screener-factor-chip__icon" aria-hidden="true" />
          <IconTablerTrendingDown v-else-if="preset.id === 'oversold'" class="screener-factor-chip__icon" aria-hidden="true" />
          <IconTablerTrendingUp v-else-if="preset.id === 'bullish'" class="screener-factor-chip__icon" aria-hidden="true" />
          <IconTablerBolt v-else-if="preset.id === 'leaders'" class="screener-factor-chip__icon" aria-hidden="true" />
          <span>{{ preset.label }}</span>
        </button>
      </div>

      <div v-else class="treemap-legend" aria-label="涨跌幅色阶图例">
        <span class="treemap-legend__label">-3%</span>
        <span class="treemap-legend__swatch is-down-3" />
        <span class="treemap-legend__swatch is-down-2" />
        <span class="treemap-legend__swatch is-down-1" />
        <span class="treemap-legend__swatch is-flat" />
        <span class="treemap-legend__swatch is-up-1" />
        <span class="treemap-legend__swatch is-up-2" />
        <span class="treemap-legend__swatch is-up-3" />
        <span class="treemap-legend__label">+3%</span>
      </div>

      <div class="market-screener__actions">
        <div class="market-screener__search">
          <BaseInput
            v-model="keyword"
            placeholder="搜索代码 / 板块"
            aria-label="过滤筛选结果"
          />
        </div>
        <BaseTooltip content="刷新实时多因子指标" placement="top">
          <BaseIconButton
            label="刷新行情快照"
            :disabled="hydrating"
            @click="hydratePool(activePool, true)"
          >
            <IconTablerRefresh aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
        <BaseIconButton label="收起筛选器" @click="emit('close')">
          <IconTablerX aria-hidden="true" />
        </BaseIconButton>
      </div>
    </header>

    <div
      v-if="activeView === 'table'"
      class="market-screener__body"
      @pointerenter="onBodyPointerEnter"
      @pointerleave="onBodyPointerLeave"
    >
      <table v-if="filteredRows.length > 0" class="screener-table">
        <thead>
          <tr>
            <th>标的</th>
            <th>板块</th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('price')">
                <span>最新价</span>
                <span v-if="sortKey === 'price'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('changePct')">
                <span>涨跌幅</span>
                <span v-if="sortKey === 'changePct'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('turnoverScore')">
                <span>成交额</span>
                <span v-if="sortKey === 'turnoverScore'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('rsi14')">
                <span>RSI(14)</span>
                <span v-if="sortKey === 'rsi14'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('ma20DevPct')">
                <span>MA20 偏离</span>
                <span v-if="sortKey === 'ma20DevPct'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-spark">20 柱趋势</th>
            <th>信号</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in filteredRows"
            :key="row.id"
            class="screener-row"
            :class="{
              'is-selected': activeSymbol === row.symbol,
              'is-switching': pendingSymbol === row.symbol,
            }"
            tabindex="0"
            role="button"
            :aria-busy="pendingSymbol === row.symbol || undefined"
            :aria-label="`切换图表至 ${row.name} (${row.symbol})`"
            @pointerenter="schedulePrefetch(row)"
            @focus="schedulePrefetch(row)"
            @click="selectRow(row)"
            @keydown.enter.prevent="selectRow(row)"
          >
            <td>
              <div class="screener-ident">
                <SymbolAvatar :symbol="toLogoInput(row)" size="sm" />
                <span class="screener-ident__name">{{ row.shortName }}</span>
                <span
                  class="screener-ident__sub"
                  :class="{ 'is-code': row.shortName !== row.symbol }"
                >
                  {{ row.shortName === row.symbol ? row.name : row.symbol }}
                </span>
                <IconTablerLoader2
                  v-if="pendingSymbol === row.symbol"
                  class="screener-ident__spinner"
                  aria-hidden="true"
                />
              </div>
            </td>
            <td class="screener-sector-cell">{{ row.sector }}</td>
            <td class="is-num">{{ formatPrice(row.price) }}</td>
            <td class="is-num" :class="toneClass(row.changePct)">
              {{ row.changePct >= 0 ? '+' : '' }}{{ row.changePct.toFixed(2) }}%
            </td>
            <td class="is-num">{{ row.turnoverLabel }}</td>
            <td class="is-num">{{ row.rsi14.toFixed(1) }}</td>
            <td class="is-num" :class="toneClass(row.ma20DevPct)">
              {{ row.ma20DevPct >= 0 ? '+' : '' }}{{ row.ma20DevPct.toFixed(2) }}%
            </td>
            <td class="is-spark">
              <svg class="screener-spark" viewBox="0 0 80 22" preserveAspectRatio="none" aria-hidden="true">
                <polyline
                  :points="sparkPoints(row.sparkline)"
                  fill="none"
                  :stroke="row.changePct >= 0 ? 'var(--klc-color-performance-positive, var(--klc-color-ui-accent))' : 'var(--klc-color-performance-negative, var(--klc-color-ui-danger-text))'"
                  stroke-width="1.5"
                />
              </svg>
            </td>
            <td>
              <span class="screener-rating" :class="`is-${row.ratingTone}`">
                <IconTablerArrowUpRight v-if="row.ratingTone === 'bull'" class="screener-rating__icon" aria-hidden="true" />
                <IconTablerArrowDownRight v-else-if="row.ratingTone === 'bear'" class="screener-rating__icon" aria-hidden="true" />
                <IconTablerMinus v-else class="screener-rating__icon" aria-hidden="true" />
                <span>{{ row.ratingLabel }}</span>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="market-screener__empty">
        暂无匹配当前多因子过滤条件的标的，请切换条件或清空搜索词。
      </div>
    </div>

    <div ref="heatmapHostRef" v-else class="treemap-stage">
      <template v-if="treemapLayout.leaves.length > 0">
        <!-- 板块分组顶栏（由 d3-hierarchy 计算精确二维外框） -->
        <div
          v-for="sec in treemapLayout.sectors"
          :key="sec.sector"
          class="treemap-sector-head"
          :style="{
            transform: `translate(${sec.x}px, ${sec.y}px)`,
            width: `${sec.w}px`,
          }"
        >
          <span v-if="sec.w >= 72" class="treemap-sector-head__name">{{ sec.sector }} ›</span>
          <span
            v-if="sec.w >= 118"
            class="treemap-sector-head__chg"
            :class="toneClass(sec.avgChangePct)"
          >
            {{ sec.avgChangePct >= 0 ? '+' : '' }}{{ sec.avgChangePct.toFixed(2) }}%
          </span>
        </div>

        <!-- 成分股二维 Squarified Treemap 矩形块 -->
        <button
          v-for="cell in treemapLayout.leaves"
          :key="cell.row.id"
          type="button"
          class="treemap-cell"
          :class="[
            heatmapBandClass(cell.row.changePct),
            {
              'is-selected': activeSymbol === cell.row.symbol,
              'is-switching': pendingSymbol === cell.row.symbol,
            },
          ]"
          :style="{
            transform: `translate(${cell.x}px, ${cell.y}px)`,
            width: `${cell.w}px`,
            height: `${cell.h}px`,
          }"
          :title="`${cell.row.shortName} (${cell.row.symbol}) · 最新 ${formatPrice(cell.row.price)} · ${cell.row.changePct >= 0 ? '+' : ''}${cell.row.changePct.toFixed(2)}% · 成交 ${cell.row.turnoverLabel}`"
          :aria-label="`${cell.row.shortName} (${cell.row.symbol}) ${cell.row.changePct >= 0 ? '+' : ''}${cell.row.changePct.toFixed(2)}%`"
          @pointerenter="schedulePrefetch(cell.row)"
          @focus="schedulePrefetch(cell.row)"
          @click="selectRow(cell.row)"
        >
          <SymbolAvatar
            v-if="cell.lod === 'xl' || cell.lod === 'lg'"
            class="treemap-cell__avatar"
            :symbol="toLogoInput(cell.row)"
            :size="cell.lod === 'xl' ? 'md' : 'xs'"
          />
          <span v-if="cell.lod !== 'dot'" class="treemap-cell__label">
            {{ cell.displayTitle }}
          </span>
          <span
            v-if="cell.lod === 'xl' || cell.lod === 'lg' || cell.lod === 'md'"
            class="treemap-cell__chg"
          >
            {{ cell.row.changePct >= 0 ? '+' : '' }}{{ cell.row.changePct.toFixed(2) }}%
          </span>
          <span v-if="cell.lod === 'xl'" class="treemap-cell__sub">
            {{ cell.row.turnoverLabel }}
          </span>
        </button>
      </template>
      <div v-else class="market-screener__empty">
        暂无匹配搜索词的板块热图成分股。
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import type { MarketRuntime } from '@363045841yyt/klinechart-core'
  import {
    type InstrumentCapabilities,
    InstrumentType,
    isKLineAdjustment,
    isKLinePeriod,
    KLineAdjustment,
    KLinePeriod,
  } from '@363045841yyt/klinechart-core/market-data'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import {
    MARKET_BADGE_SVG_URLS,
    resolveKnownBrandLogoUrl,
  } from '@vue-src/components/symbol/logo/impl/knownBrandLogos.js'
  import SymbolAvatar from '@vue-src/components/symbol/logo/SymbolAvatar.vue'
  import type { SymbolLogoInput } from '@vue-src/components/symbol/logo/types.js'
  import type { SearchableSymbol } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy'
  import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
  import IconTablerArrowDownRight from '~icons/tabler/arrow-down-right'
  import IconTablerArrowUpRight from '~icons/tabler/arrow-up-right'
  import IconTablerBolt from '~icons/tabler/bolt'
  import IconTablerChartTreemap from '~icons/tabler/chart-treemap'
  import IconTablerFlame from '~icons/tabler/flame'
  import IconTablerListDetails from '~icons/tabler/list-details'
  import IconTablerLoader2 from '~icons/tabler/loader-2'
  import IconTablerMinus from '~icons/tabler/minus'
  import IconTablerRefresh from '~icons/tabler/refresh'
  import IconTablerTrendingDown from '~icons/tabler/trending-down'
  import IconTablerTrendingUp from '~icons/tabler/trending-up'
  import IconTablerX from '~icons/tabler/x'

  type PoolId = 'cn' | 'crypto' | 'us'
  type FactorPresetId = 'all' | 'breakout' | 'oversold' | 'bullish' | 'leaders'
  type SortKey = 'price' | 'changePct' | 'turnoverScore' | 'rsi14' | 'ma20DevPct'
  type CellLod = 'xl' | 'lg' | 'md' | 'sm' | 'dot'

  interface SeedInstrument {
    readonly id: string
    readonly symbol: string
    readonly name: string
    readonly shortName: string
    readonly source: string
    readonly exchange: string
    readonly instrumentType: InstrumentType
    readonly sector: string
    readonly weight: number
    readonly basePrice: number
    readonly baseChangePct: number
    readonly turnoverScore: number
    readonly turnoverLabel: string
    readonly baseRsi: number
    readonly baseMaDev: number
  }

  interface ScreenerRow extends SeedInstrument {
    readonly price: number
    readonly changePct: number
    readonly rsi14: number
    readonly ma20DevPct: number
    readonly relVol: number
    readonly sparkline: ReadonlyArray<number>
    readonly ratingLabel: string
    readonly ratingTone: 'bull' | 'neutral' | 'bear'
  }

  interface TreemapTreeDatum {
    readonly kind: 'root' | 'sector' | 'leaf'
    readonly name: string
    readonly avgChangePct?: number
    readonly row?: ScreenerRow
    readonly children?: ReadonlyArray<TreemapTreeDatum>
  }

  const ASSET_POOLS: ReadonlyArray<{
    id: PoolId
    label: string
    ariaLabel: string
    badgeUrl: string
  }> = [
    { id: 'cn', label: '沪深', ariaLabel: '沪深核心 (A 股)', badgeUrl: MARKET_BADGE_SVG_URLS.cn },
    {
      id: 'crypto',
      label: '加密',
      ariaLabel: '加密主流 (Crypto)',
      badgeUrl: MARKET_BADGE_SVG_URLS.crypto,
    },
    { id: 'us', label: '美股', ariaLabel: '美股科技 (US)', badgeUrl: MARKET_BADGE_SVG_URLS.us },
  ]

  const FACTOR_PRESETS: ReadonlyArray<{
    id: FactorPresetId
    label: string
    ariaLabel: string
  }> = [
    { id: 'all', label: '全部', ariaLabel: '全部标的' },
    { id: 'breakout', label: '放量异动', ariaLabel: '放量异动' },
    { id: 'oversold', label: 'RSI 超卖', ariaLabel: 'RSI 超卖' },
    { id: 'bullish', label: '均线多头', ariaLabel: '均线多头' },
    { id: 'leaders', label: '强势领涨', ariaLabel: '强势领涨' },
  ]

  const POOL_SEEDS: Record<PoolId, ReadonlyArray<SeedInstrument>> = {
    cn: [
      {
        id: 'gotdx:stock:1:600519',
        symbol: '600519',
        name: '贵州茅台',
        shortName: '贵州茅台',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '消费与医药',
        weight: 21,
        basePrice: 1513.0,
        baseChangePct: 1.89,
        turnoverScore: 86.4,
        turnoverLabel: '86.4亿',
        baseRsi: 61.4,
        baseMaDev: 3.42,
      },
      {
        id: 'gotdx:stock:0:000858',
        symbol: '000858',
        name: '五粮液',
        shortName: '五粮液',
        source: 'gotdx',
        exchange: 'SZ',
        instrumentType: InstrumentType.Stock,
        sector: '消费与医药',
        weight: 8,
        basePrice: 146.8,
        baseChangePct: 1.35,
        turnoverScore: 41.2,
        turnoverLabel: '41.2亿',
        baseRsi: 56.2,
        baseMaDev: 2.15,
      },
      {
        id: 'gotdx:stock:0:000333',
        symbol: '000333',
        name: '美的集团',
        shortName: '美的集团',
        source: 'gotdx',
        exchange: 'SZ',
        instrumentType: InstrumentType.Stock,
        sector: '消费与医药',
        weight: 9,
        basePrice: 73.6,
        baseChangePct: 0.92,
        turnoverScore: 36.8,
        turnoverLabel: '36.8亿',
        baseRsi: 54.8,
        baseMaDev: 1.76,
      },
      {
        id: 'gotdx:stock:1:600276',
        symbol: '600276',
        name: '恒瑞医药',
        shortName: '恒瑞医药',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '消费与医药',
        weight: 6,
        basePrice: 48.9,
        baseChangePct: -0.78,
        turnoverScore: 29.4,
        turnoverLabel: '29.4亿',
        baseRsi: 44.2,
        baseMaDev: -1.12,
      },
      {
        id: 'gotdx:stock:0:300750',
        symbol: '300750',
        name: '宁德时代',
        shortName: '宁德时代',
        source: 'gotdx',
        exchange: 'SZ',
        instrumentType: InstrumentType.Stock,
        sector: '新能源制造',
        weight: 16,
        basePrice: 268.5,
        baseChangePct: 2.74,
        turnoverScore: 112.5,
        turnoverLabel: '112.5亿',
        baseRsi: 66.8,
        baseMaDev: 5.18,
      },
      {
        id: 'gotdx:stock:0:002594',
        symbol: '002594',
        name: '比亚迪',
        shortName: '比亚迪',
        source: 'gotdx',
        exchange: 'SZ',
        instrumentType: InstrumentType.Stock,
        sector: '新能源制造',
        weight: 12,
        basePrice: 294.2,
        baseChangePct: 1.62,
        turnoverScore: 74.8,
        turnoverLabel: '74.8亿',
        baseRsi: 58.9,
        baseMaDev: 2.86,
      },
      {
        id: 'gotdx:stock:0:300274',
        symbol: '300274',
        name: '阳光电源',
        shortName: '阳光电源',
        source: 'gotdx',
        exchange: 'SZ',
        instrumentType: InstrumentType.Stock,
        sector: '新能源制造',
        weight: 8,
        basePrice: 86.2,
        baseChangePct: 2.18,
        turnoverScore: 54.1,
        turnoverLabel: '54.1亿',
        baseRsi: 61.2,
        baseMaDev: 3.45,
      },
      {
        id: 'gotdx:stock:1:601012',
        symbol: '601012',
        name: '隆基绿能',
        shortName: '隆基绿能',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '新能源制造',
        weight: 7,
        basePrice: 18.42,
        baseChangePct: -1.94,
        turnoverScore: 28.6,
        turnoverLabel: '28.6亿',
        baseRsi: 34.6,
        baseMaDev: -3.95,
      },
      {
        id: 'gotdx:stock:1:688981',
        symbol: '688981',
        name: '中芯国际',
        shortName: '中芯国际',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '半导体算力',
        weight: 13,
        basePrice: 96.4,
        baseChangePct: 3.85,
        turnoverScore: 138.2,
        turnoverLabel: '138.2亿',
        baseRsi: 69.2,
        baseMaDev: 6.74,
      },
      {
        id: 'gotdx:stock:1:601138',
        symbol: '601138',
        name: '工业富联',
        shortName: '工业富联',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '半导体算力',
        weight: 9,
        basePrice: 24.8,
        baseChangePct: 2.65,
        turnoverScore: 64.5,
        turnoverLabel: '64.5亿',
        baseRsi: 63.4,
        baseMaDev: 4.35,
      },
      {
        id: 'gotdx:stock:0:002371',
        symbol: '002371',
        name: '北方华创',
        shortName: '北方华创',
        source: 'gotdx',
        exchange: 'SZ',
        instrumentType: InstrumentType.Stock,
        sector: '半导体算力',
        weight: 7,
        basePrice: 412.0,
        baseChangePct: 2.31,
        turnoverScore: 53.9,
        turnoverLabel: '53.9亿',
        baseRsi: 62.5,
        baseMaDev: 4.12,
      },
      {
        id: 'gotdx:stock:1:688256',
        symbol: '688256',
        name: '寒武纪',
        shortName: '寒武纪',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '半导体算力',
        weight: 8,
        basePrice: 628.0,
        baseChangePct: -1.32,
        turnoverScore: 67.1,
        turnoverLabel: '67.1亿',
        baseRsi: 45.8,
        baseMaDev: -1.25,
      },
      {
        id: 'gotdx:stock:0:002475',
        symbol: '002475',
        name: '立讯精密',
        shortName: '立讯精密',
        source: 'gotdx',
        exchange: 'SZ',
        instrumentType: InstrumentType.Stock,
        sector: '半导体算力',
        weight: 6,
        basePrice: 42.1,
        baseChangePct: 1.18,
        turnoverScore: 48.2,
        turnoverLabel: '48.2亿',
        baseRsi: 55.6,
        baseMaDev: 1.95,
      },
      {
        id: 'gotdx:stock:1:601398',
        symbol: '601398',
        name: '工商银行',
        shortName: '工商银行',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '金融与资源',
        weight: 15,
        basePrice: 6.42,
        baseChangePct: 0.47,
        turnoverScore: 42.6,
        turnoverLabel: '42.6亿',
        baseRsi: 52.1,
        baseMaDev: 0.85,
      },
      {
        id: 'gotdx:stock:1:600036',
        symbol: '600036',
        name: '招商银行',
        shortName: '招商银行',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '金融与资源',
        weight: 12,
        basePrice: 39.65,
        baseChangePct: 0.76,
        turnoverScore: 49.3,
        turnoverLabel: '49.3亿',
        baseRsi: 53.4,
        baseMaDev: 1.28,
      },
      {
        id: 'gotdx:stock:1:601318',
        symbol: '601318',
        name: '中国平安',
        shortName: '中国平安',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '金融与资源',
        weight: 11,
        basePrice: 54.18,
        baseChangePct: -0.64,
        turnoverScore: 58.7,
        turnoverLabel: '58.7亿',
        baseRsi: 37.9,
        baseMaDev: -1.62,
      },
      {
        id: 'gotdx:stock:1:600900',
        symbol: '600900',
        name: '长江电力',
        shortName: '长江电力',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '金融与资源',
        weight: 9,
        basePrice: 28.9,
        baseChangePct: -0.28,
        turnoverScore: 26.4,
        turnoverLabel: '26.4亿',
        baseRsi: 49.2,
        baseMaDev: -0.35,
      },
      {
        id: 'gotdx:stock:1:601899',
        symbol: '601899',
        name: '紫金矿业',
        shortName: '紫金矿业',
        source: 'gotdx',
        exchange: 'SH',
        instrumentType: InstrumentType.Stock,
        sector: '金融与资源',
        weight: 8,
        basePrice: 17.65,
        baseChangePct: 2.15,
        turnoverScore: 51.8,
        turnoverLabel: '51.8亿',
        baseRsi: 60.8,
        baseMaDev: 3.12,
      },
      {
        id: 'gotdx:stock:0:300059',
        symbol: '300059',
        name: '东方财富',
        shortName: '东方财富',
        source: 'gotdx',
        exchange: 'SZ',
        instrumentType: InstrumentType.Stock,
        sector: '金融与资源',
        weight: 7,
        basePrice: 26.4,
        baseChangePct: -2.42,
        turnoverScore: 146.0,
        turnoverLabel: '146.0亿',
        baseRsi: 36.5,
        baseMaDev: -2.84,
      },
    ],
    crypto: [
      {
        id: 'binance:spot:BTCUSDT',
        symbol: 'BTCUSDT',
        name: 'Bitcoin / USDT',
        shortName: 'BTC',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '价值存储与支付',
        weight: 38,
        basePrice: 46892.0,
        baseChangePct: 2.46,
        turnoverScore: 342.0,
        turnoverLabel: '$34.2亿',
        baseRsi: 64.5,
        baseMaDev: 4.62,
      },
      {
        id: 'binance:spot:XRPUSDT',
        symbol: 'XRPUSDT',
        name: 'XRP / USDT',
        shortName: 'XRP',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '价值存储与支付',
        weight: 11,
        basePrice: 2.38,
        baseChangePct: 3.84,
        turnoverScore: 118.0,
        turnoverLabel: '$11.8亿',
        baseRsi: 68.4,
        baseMaDev: 6.12,
      },
      {
        id: 'binance:spot:DOGEUSDT',
        symbol: 'DOGEUSDT',
        name: 'Dogecoin / USDT',
        shortName: 'DOGE',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '价值存储与支付',
        weight: 8,
        basePrice: 0.412,
        baseChangePct: -1.62,
        turnoverScore: 84.5,
        turnoverLabel: '$8.45亿',
        baseRsi: 43.2,
        baseMaDev: -1.85,
      },
      {
        id: 'binance:spot:ETHUSDT',
        symbol: 'ETHUSDT',
        name: 'Ethereum / USDT',
        shortName: 'ETH',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '智能合约公链',
        weight: 22,
        basePrice: 3685.0,
        baseChangePct: 3.18,
        turnoverScore: 198.4,
        turnoverLabel: '$19.8亿',
        baseRsi: 67.1,
        baseMaDev: 5.45,
      },
      {
        id: 'binance:spot:SOLUSDT',
        symbol: 'SOLUSDT',
        name: 'Solana / USDT',
        shortName: 'SOL',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '智能合约公链',
        weight: 14,
        basePrice: 236.4,
        baseChangePct: 4.52,
        turnoverScore: 146.2,
        turnoverLabel: '$14.6亿',
        baseRsi: 71.3,
        baseMaDev: 7.85,
      },
      {
        id: 'binance:spot:BNBUSDT',
        symbol: 'BNBUSDT',
        name: 'BNB / USDT',
        shortName: 'BNB',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '智能合约公链',
        weight: 11,
        basePrice: 658.2,
        baseChangePct: 0.94,
        turnoverScore: 52.8,
        turnoverLabel: '$5.28亿',
        baseRsi: 55.2,
        baseMaDev: 1.92,
      },
      {
        id: 'binance:spot:ADAUSDT',
        symbol: 'ADAUSDT',
        name: 'Cardano / USDT',
        shortName: 'ADA',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '高性能新生态',
        weight: 6,
        basePrice: 1.08,
        baseChangePct: -0.84,
        turnoverScore: 39.2,
        turnoverLabel: '$3.92亿',
        baseRsi: 46.5,
        baseMaDev: -0.92,
      },
      {
        id: 'binance:spot:SUIUSDT',
        symbol: 'SUIUSDT',
        name: 'Sui / USDT',
        shortName: 'SUI',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '高性能新生态',
        weight: 7,
        basePrice: 3.84,
        baseChangePct: 5.64,
        turnoverScore: 68.5,
        turnoverLabel: '$6.85亿',
        baseRsi: 73.6,
        baseMaDev: 9.12,
      },
      {
        id: 'binance:spot:AVAXUSDT',
        symbol: 'AVAXUSDT',
        name: 'Avalanche / USDT',
        shortName: 'AVAX',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: '高性能新生态',
        weight: 6,
        basePrice: 42.6,
        baseChangePct: -2.18,
        turnoverScore: 31.4,
        turnoverLabel: '$3.14亿',
        baseRsi: 36.8,
        baseMaDev: -2.94,
      },
      {
        id: 'binance:spot:LINKUSDT',
        symbol: 'LINKUSDT',
        name: 'Chainlink / USDT',
        shortName: 'LINK',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: 'DeFi 与预言机',
        weight: 7,
        basePrice: 24.6,
        baseChangePct: 2.95,
        turnoverScore: 44.2,
        turnoverLabel: '$4.42亿',
        baseRsi: 64.1,
        baseMaDev: 4.75,
      },
      {
        id: 'binance:spot:AAVEUSDT',
        symbol: 'AAVEUSDT',
        name: 'Aave / USDT',
        shortName: 'AAVE',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: 'DeFi 与预言机',
        weight: 5,
        basePrice: 284.5,
        baseChangePct: 1.82,
        turnoverScore: 26.9,
        turnoverLabel: '$2.69亿',
        baseRsi: 61.2,
        baseMaDev: 3.38,
      },
      {
        id: 'binance:spot:UNIUSDT',
        symbol: 'UNIUSDT',
        name: 'Uniswap / USDT',
        shortName: 'UNI',
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sector: 'DeFi 与预言机',
        weight: 5,
        basePrice: 13.42,
        baseChangePct: -2.64,
        turnoverScore: 22.1,
        turnoverLabel: '$2.21亿',
        baseRsi: 33.9,
        baseMaDev: -3.76,
      },
    ],
    us: [
      {
        id: 'tradingview:NASDAQ:NVDA',
        symbol: 'NVDA',
        name: 'NVIDIA Corp.',
        shortName: 'NVDA',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '半导体算力',
        weight: 34,
        basePrice: 138.81,
        baseChangePct: -7.81,
        turnoverScore: 480.0,
        turnoverLabel: '$480亿',
        baseRsi: 34.6,
        baseMaDev: -11.63,
      },
      {
        id: 'tradingview:NASDAQ:AVGO',
        symbol: 'AVGO',
        name: 'Broadcom Inc.',
        shortName: 'AVGO',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '半导体算力',
        weight: 11,
        basePrice: 317.18,
        baseChangePct: -7.82,
        turnoverScore: 89.7,
        turnoverLabel: '$89.7亿',
        baseRsi: 45.9,
        baseMaDev: -3.56,
      },
      {
        id: 'tradingview:NYSE:TSM',
        symbol: 'TSM',
        name: 'TSMC ADR',
        shortName: 'TSM',
        source: 'tradingview',
        exchange: 'NYSE',
        instrumentType: InstrumentType.Unknown,
        sector: '半导体算力',
        weight: 10,
        basePrice: 358.41,
        baseChangePct: -4.69,
        turnoverScore: 50.0,
        turnoverLabel: '$50.0亿',
        baseRsi: 44.2,
        baseMaDev: -3.16,
      },
      {
        id: 'tradingview:NASDAQ:AMD',
        symbol: 'AMD',
        name: 'Adv. Micro Devices',
        shortName: 'AMD',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '半导体算力',
        weight: 6,
        basePrice: 451.14,
        baseChangePct: -8.01,
        turnoverScore: 156.5,
        turnoverLabel: '$156亿',
        baseRsi: 45.6,
        baseMaDev: -5.86,
      },
      {
        id: 'tradingview:NASDAQ:QCOM',
        symbol: 'QCOM',
        name: 'Qualcomm Inc.',
        shortName: 'QCOM',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '半导体算力',
        weight: 5,
        basePrice: 161.97,
        baseChangePct: -4.18,
        turnoverScore: 18.1,
        turnoverLabel: '$18.1亿',
        baseRsi: 44.8,
        baseMaDev: -3.61,
      },
      {
        id: 'tradingview:NASDAQ:MU',
        symbol: 'MU',
        name: 'Micron Tech.',
        shortName: 'MU',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '半导体算力',
        weight: 4,
        basePrice: 727.08,
        baseChangePct: -4.47,
        turnoverScore: 264.9,
        turnoverLabel: '$265亿',
        baseRsi: 47.9,
        baseMaDev: 2.6,
      },
      {
        id: 'tradingview:NASDAQ:MSFT',
        symbol: 'MSFT',
        name: 'Microsoft Corp.',
        shortName: 'MSFT',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '云与 AI 软件',
        weight: 28,
        basePrice: 450.0,
        baseChangePct: -3.66,
        turnoverScore: 127.0,
        turnoverLabel: '$127亿',
        baseRsi: 27.1,
        baseMaDev: -10.18,
      },
      {
        id: 'tradingview:NASDAQ:GOOGL',
        symbol: 'GOOGL',
        name: 'Alphabet Inc.',
        shortName: 'GOOGL',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '云与 AI 软件',
        weight: 20,
        basePrice: 285.39,
        baseChangePct: -2.17,
        turnoverScore: 82.2,
        turnoverLabel: '$82.2亿',
        baseRsi: 45.6,
        baseMaDev: 0.04,
      },
      {
        id: 'tradingview:NASDAQ:META',
        symbol: 'META',
        name: 'Meta Platforms',
        shortName: 'META',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '云与 AI 软件',
        weight: 15,
        basePrice: 625.7,
        baseChangePct: -0.29,
        turnoverScore: 85.3,
        turnoverLabel: '$85.3亿',
        baseRsi: 48.8,
        baseMaDev: 0.81,
      },
      {
        id: 'tradingview:NYSE:ORCL',
        symbol: 'ORCL',
        name: 'Oracle Corp.',
        shortName: 'ORCL',
        source: 'tradingview',
        exchange: 'NYSE',
        instrumentType: InstrumentType.Unknown,
        sector: '云与 AI 软件',
        weight: 10,
        basePrice: 97.52,
        baseChangePct: -9.44,
        turnoverScore: 55.4,
        turnoverLabel: '$55.4亿',
        baseRsi: 35.2,
        baseMaDev: -13.73,
      },
      {
        id: 'tradingview:NASDAQ:NFLX',
        symbol: 'NFLX',
        name: 'Netflix Inc.',
        shortName: 'NFLX',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '云与 AI 软件',
        weight: 9,
        basePrice: 57.98,
        baseChangePct: -3.01,
        turnoverScore: 23.3,
        turnoverLabel: '$23.3亿',
        baseRsi: 36.4,
        baseMaDev: -4.43,
      },
      {
        id: 'tradingview:NASDAQ:AAPL',
        symbol: 'AAPL',
        name: 'Apple Inc.',
        shortName: 'AAPL',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '终端与电商消费',
        weight: 33,
        basePrice: 345.87,
        baseChangePct: -0.28,
        turnoverScore: 119.0,
        turnoverLabel: '$119亿',
        baseRsi: 46.9,
        baseMaDev: -1.51,
      },
      {
        id: 'tradingview:NASDAQ:AMZN',
        symbol: 'AMZN',
        name: 'Amazon.com Inc.',
        shortName: 'AMZN',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '终端与电商消费',
        weight: 21,
        basePrice: 254.52,
        baseChangePct: -1.65,
        turnoverScore: 96.1,
        turnoverLabel: '$96.1亿',
        baseRsi: 48.0,
        baseMaDev: -1.88,
      },
      {
        id: 'tradingview:NASDAQ:TSLA',
        symbol: 'TSLA',
        name: 'Tesla Inc.',
        shortName: 'TSLA',
        source: 'tradingview',
        exchange: 'NASDAQ',
        instrumentType: InstrumentType.Unknown,
        sector: '终端与电商消费',
        weight: 12,
        basePrice: 410.65,
        baseChangePct: -3.32,
        turnoverScore: 128.8,
        turnoverLabel: '$129亿',
        baseRsi: 56.6,
        baseMaDev: 5.2,
      },
      {
        id: 'tradingview:NYSE:LLY',
        symbol: 'LLY',
        name: 'Eli Lilly & Co.',
        shortName: 'LLY',
        source: 'tradingview',
        exchange: 'NYSE',
        instrumentType: InstrumentType.Unknown,
        sector: '金融与医疗巨头',
        weight: 10,
        basePrice: 1424.07,
        baseChangePct: 2.38,
        turnoverScore: 42.4,
        turnoverLabel: '$42.4亿',
        baseRsi: 59.6,
        baseMaDev: 1.76,
      },
      {
        id: 'tradingview:NYSE:JPM',
        symbol: 'JPM',
        name: 'JPMorgan Chase',
        shortName: 'JPM',
        source: 'tradingview',
        exchange: 'NYSE',
        instrumentType: InstrumentType.Unknown,
        sector: '金融与医疗巨头',
        weight: 9,
        basePrice: 317.85,
        baseChangePct: -0.95,
        turnoverScore: 20.4,
        turnoverLabel: '$20.4亿',
        baseRsi: 39.6,
        baseMaDev: -3.06,
      },
      {
        id: 'tradingview:NYSE:V',
        symbol: 'V',
        name: 'Visa Inc.',
        shortName: 'V',
        source: 'tradingview',
        exchange: 'NYSE',
        instrumentType: InstrumentType.Unknown,
        sector: '金融与医疗巨头',
        weight: 8,
        basePrice: 430.97,
        baseChangePct: 0.15,
        turnoverScore: 21.1,
        turnoverLabel: '$21.1亿',
        baseRsi: 60.5,
        baseMaDev: 2.24,
      },
    ],
  }

  const props = defineProps<{
    runtime: MarketRuntime | null
    activeSymbol?: string
    pendingSymbol?: string | null
    activePeriod?: string
    activeAdjust?: string
  }>()

  const emit = defineEmits<{
    close: []
    'select-symbol': [item: SearchableSymbol]
  }>()

  const drawerHeight = ref(264)
  const activePool = ref<PoolId>('cn')
  const activeView = ref<'table' | 'heatmap'>('table')
  const activeFactor = ref<FactorPresetId>('all')
  const keyword = ref('')
  const sortKey = ref<SortKey>('changePct')
  const sortAsc = ref(false)
  const hydrating = ref(false)

  const heatmapHostRef = shallowRef<HTMLDivElement | null>(null)
  const stageSize = reactive({ width: 1280, height: 256 })
  let resizeObserver: ResizeObserver | null = null

  interface LiveSnapshot {
    price: number
    changePct: number
    turnoverScore?: number
    turnoverLabel?: string
    rsi14: number
    ma20DevPct: number
    relVol: number
    sparkline: number[]
  }

  const liveOverrides = reactive<Record<string, LiveSnapshot>>({})
  const hydratedAt: Partial<Record<PoolId, number>> = {}
  const pointerInBody = ref(false)
  const lockedOrderIds = shallowRef<ReadonlyArray<string> | null>(null)
  let hydrateAbort: AbortController | null = null
  let hoverTimer: ReturnType<typeof setTimeout> | null = null
  const prefetchedKeys = new Set<string>()
  const HYDRATE_TTL_MS = 30_000
  const PREFETCH_BAR_LIMIT = 500

  function measureStage(): void {
    const el = heatmapHostRef.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width > 40 && rect.height > 40) {
      stageSize.width = Math.round(rect.width)
      stageSize.height = Math.round(rect.height)
    }
  }

  watch(heatmapHostRef, (el) => {
    resizeObserver?.disconnect()
    resizeObserver = null
    if (!el || typeof ResizeObserver === 'undefined') return
    measureStage()
    resizeObserver = new ResizeObserver(() => {
      measureStage()
    })
    resizeObserver.observe(el)
  })

  function switchView(next: 'table' | 'heatmap'): void {
    activeView.value = next
    if (next === 'heatmap' && drawerHeight.value < 296) {
      drawerHeight.value = 296
    }
    void nextTick(() => {
      measureStage()
    })
  }

  function toLogoInput(row: SeedInstrument): SymbolLogoInput {
    return {
      symbol: row.symbol,
      name: row.name,
      exchange: row.exchange,
      source: row.source,
      instrumentType: row.instrumentType,
      logoUrl: resolveKnownBrandLogoUrl(row.symbol),
    }
  }

  function buildSparkline(price: number, changePct: number, weight: number): number[] {
    const pts: number[] = []
    const drift = changePct / 20
    for (let i = 0; i < 20; i++) {
      const wave = Math.sin(i * 0.7 + weight) * 0.8
      pts.push(price * (1 + ((i - 19) * drift + wave) / 100))
    }
    pts[19] = price
    return pts
  }

  function formatTurnover(
    pool: PoolId,
    valueTraded: number,
  ): {
    score: number
    label: string
  } | null {
    if (!Number.isFinite(valueTraded) || valueTraded <= 0) return null
    const yi = valueTraded / 1e8
    const prefix = pool === 'cn' ? '' : '$'
    const formatted = yi >= 100 ? `${Math.round(yi)}` : yi >= 10 ? yi.toFixed(1) : yi.toFixed(2)
    return { score: yi, label: `${prefix}${formatted}亿` }
  }

  function scannerConfigForPool(pool: PoolId): {
    market: 'china' | 'crypto' | 'america'
    tickerOf: (seed: SeedInstrument) => string
  } {
    if (pool === 'cn') {
      return {
        market: 'china',
        tickerOf: (seed) => `${seed.exchange === 'SH' ? 'SSE' : 'SZSE'}:${seed.symbol}`,
      }
    }
    if (pool === 'crypto') {
      return {
        market: 'crypto',
        tickerOf: (seed) => `BINANCE:${seed.symbol}`,
      }
    }
    return {
      market: 'america',
      tickerOf: (seed) => `${seed.exchange}:${seed.symbol}`,
    }
  }

  function computeRating(
    rsi: number,
    maDev: number,
    chg: number,
  ): {
    label: string
    tone: 'bull' | 'neutral' | 'bear'
  } {
    const score =
      (chg >= 1.5 ? 1 : chg <= -1.2 ? -1 : 0) +
      (maDev > 1.5 ? 1 : maDev < -1.5 ? -1 : 0) +
      (rsi > 56 ? 1 : rsi < 42 ? -1 : 0)
    if (score >= 2) return { label: '强多', tone: 'bull' }
    if (score === 1) return { label: '偏多', tone: 'bull' }
    if (score <= -2) return { label: '偏空', tone: 'bear' }
    return { label: '中性', tone: 'neutral' }
  }

  /**
   * 单次 CORS-simple 批量扫描水合整个资产池，不占用图表 K 线连接器并发槽位，
   * 并一次性原子提交快照，避免逐行回包导致列表反复跳动。
   */
  async function hydratePool(pool: PoolId, force = false): Promise<void> {
    if (typeof fetch === 'undefined') return
    const now = Date.now()
    if (!force && hydratedAt[pool] && now - hydratedAt[pool] < HYDRATE_TTL_MS) return
    hydrateAbort?.abort()
    const controller = new AbortController()
    hydrateAbort = controller
    hydrating.value = true
    const seeds = POOL_SEEDS[pool]
    const { market, tickerOf } = scannerConfigForPool(pool)
    const byTicker = new Map<string, SeedInstrument>()
    const tickers: string[] = []
    for (const seed of seeds) {
      const ticker = tickerOf(seed)
      byTicker.set(ticker, seed)
      tickers.push(ticker)
    }
    try {
      const response = await fetch(`https://scanner.tradingview.com/${market}/scan`, {
        method: 'POST',
        credentials: 'omit',
        body: JSON.stringify({
          symbols: { tickers, query: { types: [] } },
          columns: ['close', 'change', 'Value.Traded', 'RSI', 'SMA20', 'relative_volume_10d_calc'],
        }),
        signal: controller.signal,
      })
      if (!response.ok || controller.signal.aborted) return
      const payload = (await response.json()) as {
        data?: ReadonlyArray<{ s?: string; d?: ReadonlyArray<number | null> }>
      }
      if (controller.signal.aborted || !Array.isArray(payload.data)) return
      const batchUpdates: Record<string, LiveSnapshot> = {}
      for (const item of payload.data) {
        const seed = item.s ? byTicker.get(item.s) : undefined
        const cols = item.d
        if (!seed || !Array.isArray(cols)) continue
        const price = cols[0]
        if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) continue
        const changePct =
          typeof cols[1] === 'number' && Number.isFinite(cols[1]) ? cols[1] : seed.baseChangePct
        const traded =
          typeof cols[2] === 'number' && Number.isFinite(cols[2])
            ? formatTurnover(pool, cols[2])
            : null
        const rsi14 =
          typeof cols[3] === 'number' && Number.isFinite(cols[3]) ? cols[3] : seed.baseRsi
        const sma20 =
          typeof cols[4] === 'number' && Number.isFinite(cols[4]) && cols[4] > 0 ? cols[4] : 0
        const ma20DevPct = sma20 > 0 ? ((price - sma20) / sma20) * 100 : seed.baseMaDev
        const relVol =
          typeof cols[5] === 'number' && Number.isFinite(cols[5]) && cols[5] > 0
            ? cols[5]
            : Math.abs(changePct) >= 2
              ? 1.45
              : 1.05
        batchUpdates[seed.id] = {
          price,
          changePct,
          ...(traded ? { turnoverScore: traded.score, turnoverLabel: traded.label } : {}),
          rsi14,
          ma20DevPct,
          relVol,
          sparkline: buildSparkline(price, changePct, seed.weight),
        }
      }
      if (Object.keys(batchUpdates).length > 0) {
        if (pointerInBody.value && !force && lockedOrderIds.value === null) {
          lockedOrderIds.value = filteredRows.value.map((r) => r.id)
        }
        Object.assign(liveOverrides, batchUpdates)
        hydratedAt[pool] = Date.now()
      }
    } catch {
      // 离线或受限网络下静默回退内置基准快照，不阻塞切票主链路。
    } finally {
      if (hydrateAbort === controller) {
        hydrateAbort = null
        hydrating.value = false
      }
    }
  }

  watch(
    activePool,
    (pool) => {
      lockedOrderIds.value = null
      void hydratePool(pool)
    },
    { immediate: true },
  )

  watch([activeFactor, keyword, sortKey, sortAsc], () => {
    lockedOrderIds.value = null
  })

  function onBodyPointerEnter(): void {
    pointerInBody.value = true
  }

  function onBodyPointerLeave(): void {
    pointerInBody.value = false
    lockedOrderIds.value = null
    if (hoverTimer !== null) {
      clearTimeout(hoverTimer)
      hoverTimer = null
    }
  }

  const poolRows = computed<ReadonlyArray<ScreenerRow>>(() =>
    POOL_SEEDS[activePool.value].map((seed) => {
      const live = liveOverrides[seed.id]
      const price = live?.price ?? seed.basePrice
      const changePct = live?.changePct ?? seed.baseChangePct
      const turnoverScore = live?.turnoverScore ?? seed.turnoverScore
      const turnoverLabel = live?.turnoverLabel ?? seed.turnoverLabel
      const rsi14 = live?.rsi14 ?? seed.baseRsi
      const ma20DevPct = live?.ma20DevPct ?? seed.baseMaDev
      const relVol = live?.relVol ?? (Math.abs(changePct) >= 2 ? 1.45 : 1.05)
      const sparkline =
        live?.sparkline ?? buildSparkline(seed.basePrice, seed.baseChangePct, seed.weight)
      const rating = computeRating(rsi14, ma20DevPct, changePct)
      return {
        ...seed,
        price,
        changePct,
        turnoverScore,
        turnoverLabel,
        rsi14,
        ma20DevPct,
        relVol,
        sparkline,
        ratingLabel: rating.label,
        ratingTone: rating.tone,
      }
    }),
  )

  const filteredRows = computed<ReadonlyArray<ScreenerRow>>(() => {
    const q = keyword.value.trim().toLowerCase()
    const preset = activeFactor.value
    const list = poolRows.value.filter((row) => {
      if (q && !`${row.symbol} ${row.name} ${row.sector}`.toLowerCase().includes(q)) return false
      if (preset === 'breakout') return row.relVol >= 1.25 && row.changePct > 0.5
      if (preset === 'oversold') return row.rsi14 <= 40
      if (preset === 'bullish') return row.ma20DevPct > 1.2 && row.rsi14 >= 52
      if (preset === 'leaders') return row.changePct >= 1.8
      return true
    })
    const locked = lockedOrderIds.value
    if (locked && locked.length > 0) {
      const orderMap = new Map(locked.map((id, idx) => [id, idx]))
      return list.slice().sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999))
    }
    const key = sortKey.value
    const dir = sortAsc.value ? 1 : -1
    return list.slice().sort((a, b) => (a[key] - b[key]) * dir)
  })

  function classifyLod(w: number, h: number): CellLod {
    if (w >= 118 && h >= 92) return 'xl'
    if (w >= 72 && h >= 58) return 'lg'
    if (w >= 46 && h >= 34) return 'md'
    if (w >= 28 && h >= 18) return 'sm'
    return 'dot'
  }

  const treemapLayout = computed(() => {
    const q = keyword.value.trim().toLowerCase()
    const visible = q
      ? poolRows.value.filter((row) =>
          `${row.symbol} ${row.name} ${row.sector}`.toLowerCase().includes(q),
        )
      : poolRows.value

    if (visible.length === 0) {
      return { sectors: [], leaves: [] }
    }

    const sectorMap = new Map<string, ScreenerRow[]>()
    for (const row of visible) {
      const bucket = sectorMap.get(row.sector)
      if (bucket) bucket.push(row)
      else sectorMap.set(row.sector, [row])
    }

    const treeData: TreemapTreeDatum = {
      kind: 'root',
      name: 'market',
      children: [...sectorMap.entries()].map(([sector, items]) => {
        const totalW = items.reduce((s, r) => s + r.weight, 0)
        const avgChg =
          totalW > 0 ? items.reduce((s, r) => s + r.changePct * r.weight, 0) / totalW : 0
        return {
          kind: 'sector',
          name: sector,
          avgChangePct: avgChg,
          children: items.map((row) => ({
            kind: 'leaf',
            name: row.shortName,
            row,
          })),
        }
      }),
    }

    const root = hierarchy<TreemapTreeDatum>(treeData)
      .sum((d) => (d.kind === 'leaf' && d.row ? Math.max(1, d.row.weight) : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))

    const layout = treemap<TreemapTreeDatum>()
      .size([Math.max(320, stageSize.width), Math.max(160, stageSize.height)])
      .tile(treemapSquarify.ratio(1.16))
      .paddingOuter(3)
      .paddingTop((node) => (node.depth === 1 ? 19 : 0))
      .paddingInner((node) => (node.depth === 0 ? 4 : 2))
      .round(true)

    const computedRoot = layout(root)

    const sectors = (computedRoot.children ?? []).map((secNode) => ({
      sector: secNode.data.name,
      avgChangePct: secNode.data.avgChangePct ?? 0,
      x: secNode.x0,
      y: secNode.y0,
      w: Math.max(0, secNode.x1 - secNode.x0),
    }))

    const leaves = computedRoot.leaves().flatMap((leafNode) => {
      const row = leafNode.data.row
      if (!row) return []
      const w = Math.max(0, leafNode.x1 - leafNode.x0)
      const h = Math.max(0, leafNode.y1 - leafNode.y0)
      if (w < 8 || h < 8) return []
      const lod = classifyLod(w, h)
      return [
        {
          row,
          x: leafNode.x0,
          y: leafNode.y0,
          w,
          h,
          lod,
          displayTitle:
            activePool.value === 'cn'
              ? row.shortName
              : lod === 'xl' && row.name.length <= 14
                ? row.shortName
                : row.shortName,
        },
      ]
    })

    return { sectors, leaves }
  })

  function toggleSort(key: SortKey): void {
    if (sortKey.value === key) {
      sortAsc.value = !sortAsc.value
      return
    }
    sortKey.value = key
    sortAsc.value = false
  }

  function capabilitiesForSeed(seed: SeedInstrument): InstrumentCapabilities {
    if (seed.source === 'gotdx') {
      return {
        bars: {
          periods: [
            KLinePeriod.Min1,
            KLinePeriod.Min5,
            KLinePeriod.Min15,
            KLinePeriod.Min30,
            KLinePeriod.Min60,
            KLinePeriod.Daily,
            KLinePeriod.Weekly,
            KLinePeriod.Monthly,
            KLinePeriod.Quarterly,
            KLinePeriod.Yearly,
          ],
          adjustments: [KLineAdjustment.Qfq, KLineAdjustment.Hfq, KLineAdjustment.None],
          maxBarsPerRequest: 798,
        },
        timeShare: true,
        timeShareRange: { maxTradingDays: 20 },
        liveBars: true,
      }
    }
    if (seed.source === 'binance') {
      return {
        bars: {
          periods: [
            KLinePeriod.Min1,
            KLinePeriod.Min5,
            KLinePeriod.Min15,
            KLinePeriod.Min30,
            KLinePeriod.Min60,
            KLinePeriod.Hour4,
            KLinePeriod.Daily,
            KLinePeriod.Weekly,
            KLinePeriod.Monthly,
          ],
          adjustments: [KLineAdjustment.None],
        },
        liveBars: true,
      }
    }
    return {
      bars: {
        periods: [
          KLinePeriod.Min1,
          KLinePeriod.Min5,
          KLinePeriod.Min15,
          KLinePeriod.Min30,
          KLinePeriod.Min60,
          KLinePeriod.Daily,
          KLinePeriod.Weekly,
          KLinePeriod.Monthly,
        ],
        adjustments: [KLineAdjustment.Qfq, KLineAdjustment.None],
      },
      liveBars: true,
    }
  }

  function toInstrumentDescriptor(seed: SeedInstrument): SearchableSymbol {
    const logoUrl = resolveKnownBrandLogoUrl(seed.symbol)
    if (seed.source === 'gotdx') {
      return {
        id: seed.id,
        symbol: seed.symbol,
        name: seed.name,
        source: 'gotdx',
        exchange: seed.exchange,
        instrumentType: InstrumentType.Stock,
        sessionId: 'CN',
        currency: 'CNY',
        providerRef: { kind: 'stock', market: seed.exchange === 'SH' ? 1 : 0 },
        ...(logoUrl ? { logoUrl } : {}),
        capabilities: capabilitiesForSeed(seed),
      }
    }
    if (seed.source === 'binance') {
      return {
        id: seed.id,
        symbol: seed.symbol,
        name: seed.name,
        source: 'binance',
        exchange: 'BINANCE',
        instrumentType: InstrumentType.Crypto,
        sessionId: 'BINANCE_SPOT',
        currency: 'USDT',
        providerRef: { market: 'spot', symbol: seed.symbol },
        ...(logoUrl ? { logoUrl } : {}),
        capabilities: capabilitiesForSeed(seed),
      }
    }
    return {
      id: seed.id,
      symbol: seed.symbol,
      name: seed.name,
      source: 'tradingview',
      exchange: seed.exchange,
      instrumentType: InstrumentType.Unknown,
      sessionId: 'US',
      currency: 'USD',
      providerRef: { exchange: seed.exchange, symbol: seed.symbol },
      ...(logoUrl ? { logoUrl } : {}),
      capabilities: capabilitiesForSeed(seed),
    }
  }

  function schedulePrefetch(seed: SeedInstrument): void {
    if (props.activeSymbol === seed.symbol) return
    if (hoverTimer !== null) clearTimeout(hoverTimer)
    hoverTimer = setTimeout(() => {
      hoverTimer = null
      const dataSvc = props.runtime?.data
      if (!dataSvc) return
      const descriptor = toInstrumentDescriptor(seed)
      const supportedPeriods = descriptor.capabilities.bars?.periods ?? []
      const rawPeriod = props.activePeriod
      const effectivePeriod =
        rawPeriod && isKLinePeriod(rawPeriod) && supportedPeriods.includes(rawPeriod)
          ? rawPeriod
          : supportedPeriods.includes(KLinePeriod.Daily)
            ? KLinePeriod.Daily
            : supportedPeriods[0]
      if (!effectivePeriod) return
      const supportedAdjusts = descriptor.capabilities.bars?.adjustments ?? [KLineAdjustment.None]
      const rawAdjust = props.activeAdjust
      const effectiveAdjust =
        rawAdjust && isKLineAdjustment(rawAdjust) && supportedAdjusts.includes(rawAdjust)
          ? rawAdjust
          : (supportedAdjusts[0] ?? KLineAdjustment.None)
      const key = `${descriptor.id}:${effectivePeriod}:${effectiveAdjust}`
      if (prefetchedKeys.has(key)) return
      prefetchedKeys.add(key)
      void dataSvc
        .queryBars({
          source: descriptor.source,
          instrument: descriptor,
          symbol: descriptor.symbol,
          exchange: descriptor.exchange,
          instrumentType: descriptor.instrumentType,
          period: effectivePeriod,
          adjustment: effectiveAdjust,
          barAggregation: 'original',
          limit: PREFETCH_BAR_LIMIT,
        })
        .catch(() => {
          prefetchedKeys.delete(key)
        })
    }, 75)
  }

  function selectRow(row: ScreenerRow): void {
    if (hoverTimer !== null) {
      clearTimeout(hoverTimer)
      hoverTimer = null
    }
    hydrateAbort?.abort()
    emit('select-symbol', toInstrumentDescriptor(row))
  }

  function sparkPoints(values: ReadonlyArray<number>): string {
    if (values.length === 0) return ''
    let min = Infinity
    let max = -Infinity
    for (const v of values) {
      if (v < min) min = v
      if (v > max) max = v
    }
    const span = max - min || 1
    return values
      .map((v, idx) => {
        const x = (idx / Math.max(1, values.length - 1)) * 78 + 1
        const y = 20 - ((v - min) / span) * 18
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')
  }

  function formatPrice(v: number): string {
    if (!Number.isFinite(v)) return '—'
    if (v >= 1000) return v.toFixed(1)
    if (v >= 1) return v.toFixed(2)
    return v.toPrecision(4)
  }

  function toneClass(v: number): string {
    if (v > 0) return 'is-up'
    if (v < 0) return 'is-down'
    return ''
  }

  function heatmapBandClass(chg: number): string {
    if (chg >= 2.8) return 'is-up-3'
    if (chg >= 1.4) return 'is-up-2'
    if (chg >= 0.2) return 'is-up-1'
    if (chg <= -2.8) return 'is-down-3'
    if (chg <= -1.4) return 'is-down-2'
    if (chg <= -0.2) return 'is-down-1'
    return 'is-flat'
  }

  let startY = 0
  let startH = 264

  function onPointerMove(e: PointerEvent): void {
    const delta = startY - e.clientY
    drawerHeight.value = Math.max(196, Math.min(480, startH + delta))
  }

  function stopResize(): void {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', stopResize)
  }

  function startResize(e: PointerEvent): void {
    startY = e.clientY
    startH = drawerHeight.value
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', stopResize)
  }

  onBeforeUnmount(() => {
    stopResize()
    if (hoverTimer !== null) {
      clearTimeout(hoverTimer)
      hoverTimer = null
    }
    hydrateAbort?.abort()
    hydrateAbort = null
    resizeObserver?.disconnect()
    resizeObserver = null
  })
</script>

<style scoped>
  .market-screener {
    position: relative;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    margin-top: var(--klc-space-4, 4px);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md, 8px);
    background: var(--klc-color-ui-background);
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    overflow: hidden;
    box-sizing: border-box;
  }

  .market-screener__resize {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: var(--klc-space-6, 6px);
    z-index: var(--klc-z-index-sticky);
    cursor: ns-resize;
  }

  .market-screener__bar {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    height: 36px;
    padding: 0 var(--klc-space-8, 8px) 0 var(--klc-space-10, 10px);
    border-bottom: 1px solid var(--klc-color-border-light);
    background: var(--klc-color-ui-surround-background);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .market-screener__bar::-webkit-scrollbar {
    display: none;
  }

  .market-screener__pools,
  .market-screener__filters {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-4, 4px);
  }

  .screener-pool-tab {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    height: 26px;
    padding: 0 var(--klc-space-8, 8px);
    border: 1px solid transparent;
    border-radius: var(--klc-radius-sm, 4px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    font: inherit;
    cursor: pointer;
    white-space: nowrap;
  }

  .screener-pool-tab:hover {
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-hover);
  }

  .screener-pool-tab.is-active {
    color: var(--klc-color-ui-text);
    border-color: var(--klc-color-border-light);
    background: var(--klc-color-ui-background);
  }

  .screener-pool-tab__badge {
    width: 14px;
    height: 14px;
    border-radius: var(--klc-radius-full, 9999px);
    object-fit: cover;
    flex: 0 0 auto;
  }

  .screener-view-toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    padding: var(--klc-space-2, 2px);
    border: 1px solid var(--klc-color-border-light);
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-background);
    flex: 0 0 auto;
  }

  .screener-view-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-xs, 2px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
  }

  .screener-view-btn:hover {
    color: var(--klc-color-ui-text);
  }

  .screener-view-btn.is-active {
    color: var(--klc-color-ui-accent);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 14%, transparent);
  }

  .screener-factor-chip {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    height: 24px;
    padding: 0 var(--klc-space-8, 8px);
    border: 1px solid transparent;
    border-radius: var(--klc-radius-sm, 4px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    font: inherit;
    font-size: var(--klc-text-label-12-font-size, 11px);
    cursor: pointer;
    white-space: nowrap;
  }

  .screener-factor-chip:hover {
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-hover);
  }

  .screener-factor-chip.is-active {
    color: var(--klc-color-ui-accent);
    border-color: color-mix(in srgb, var(--klc-color-ui-accent) 36%, transparent);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 10%, transparent);
  }

  .screener-factor-chip__icon {
    width: 13px;
    height: 13px;
    flex: 0 0 auto;
  }

  /* ── TradingView 七阶涨跌色阶图例条 ── */
  .treemap-legend {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    padding: 0 var(--klc-space-4, 4px);
    flex: 0 0 auto;
  }

  .treemap-legend__label {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    font-variant-numeric: tabular-nums;
    padding: 0 var(--klc-space-2, 2px);
  }

  .treemap-legend__swatch {
    width: 14px;
    height: 10px;
    border-radius: var(--klc-radius-xs, 2px);
  }

  .market-screener__actions {
    margin-left: auto;
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-6, 6px);
  }

  .market-screener__search {
    width: 148px;
  }

  .market-screener__body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .screener-table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }

  .screener-table th,
  .screener-table td {
    padding: var(--klc-space-6, 6px) var(--klc-space-12, 12px);
    border-bottom: 1px solid var(--klc-color-border-light);
    text-align: left;
    white-space: nowrap;
  }

  .screener-table th {
    position: sticky;
    top: 0;
    z-index: var(--klc-z-index-sticky);
    background: var(--klc-color-ui-background);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .screener-table .is-num {
    text-align: right;
  }

  .screener-table .is-spark {
    width: 96px;
  }

  .screener-sort {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .screener-row {
    cursor: pointer;
  }

  .screener-row:hover,
  .screener-row:focus-visible {
    background: var(--klc-color-ui-hover);
    outline: none;
  }

  .screener-row.is-selected {
    background: color-mix(in srgb, var(--klc-color-ui-accent) 10%, transparent);
  }

  .screener-row.is-switching {
    background: color-mix(in srgb, var(--klc-color-ui-accent) 14%, transparent);
  }

  .screener-ident {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
  }

  .screener-ident__name {
    color: var(--klc-color-ui-text);
  }

  .screener-ident__sub {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .screener-ident__sub.is-code {
    font-family: var(--klc-font-family-mono);
  }

  .screener-ident__spinner {
    width: 12px;
    height: 12px;
    color: var(--klc-color-ui-accent);
    animation: screener-spin 720ms linear infinite;
  }

  @keyframes screener-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .screener-sector-cell {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .screener-spark {
    display: block;
    width: 80px;
    height: 20px;
  }

  .screener-rating {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    padding: 0 var(--klc-space-6, 6px);
    border-radius: var(--klc-radius-sm, 4px);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 18px;
  }

  .screener-rating__icon {
    width: 12px;
    height: 12px;
  }

  .screener-rating.is-bull {
    background: color-mix(in srgb, var(--klc-color-performance-positive, var(--klc-color-ui-accent)) 14%, transparent);
    color: var(--klc-color-performance-positive, var(--klc-color-ui-accent));
  }

  .screener-rating.is-neutral {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-muted);
  }

  .screener-rating.is-bear {
    background: color-mix(in srgb, var(--klc-color-performance-negative, var(--klc-color-ui-danger-text)) 14%, transparent);
    color: var(--klc-color-performance-negative, var(--klc-color-ui-danger-text));
  }

  .is-up {
    color: var(--klc-color-performance-positive, var(--klc-color-ui-accent));
  }

  .is-down {
    color: var(--klc-color-performance-negative, var(--klc-color-ui-danger-text));
  }

  .market-screener__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: var(--klc-color-ui-muted);
    padding: var(--klc-space-16, 16px);
  }

  /* ── d3-hierarchy 二维正交矩形树图舞台 ── */
  .treemap-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    background: var(--klc-color-chart-background, var(--klc-color-ui-background));
    overflow: hidden;
    user-select: none;
  }

  .treemap-sector-head {
    position: absolute;
    top: 0;
    left: 0;
    height: 18px;
    display: flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    padding: 0 var(--klc-space-4, 4px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 18px;
    pointer-events: none;
    overflow: hidden;
    white-space: nowrap;
    box-sizing: border-box;
  }

  .treemap-sector-head__name {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .treemap-sector-head__chg {
    font-variant-numeric: tabular-nums;
  }

  .treemap-cell {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--klc-space-2, 2px);
    padding: var(--klc-space-4, 4px);
    border: 0;
    border-radius: var(--klc-radius-xs, 2px);
    color: var(--klc-color-crosshair-label-text, var(--klc-color-ui-text));
    font: inherit;
    text-align: center;
    cursor: pointer;
    overflow: hidden;
    box-sizing: border-box;
    font-variant-numeric: tabular-nums;
  }

  .treemap-cell:hover,
  .treemap-cell:focus-visible,
  .treemap-cell.is-selected,
  .treemap-cell.is-switching {
    box-shadow: inset 0 0 0 1.5px var(--klc-color-crosshair-label-text, var(--klc-color-ui-text));
    outline: none;
    z-index: var(--klc-z-index-sticky);
  }

  .treemap-cell__avatar {
    margin-bottom: var(--klc-space-2, 2px);
  }

  .treemap-cell__label {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 15px;
  }

  .treemap-cell__chg {
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 14px;
    opacity: 0.95;
  }

  .treemap-cell__sub {
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 13px;
    opacity: 0.76;
  }

  /* TradingView 七阶连续涨跌热力色阶（兼容图例方块与矩形色块） */
  .is-up-3 {
    background: color-mix(in srgb, var(--klc-color-candle-up-body) 88%, var(--klc-color-chart-background));
  }

  .is-up-2 {
    background: color-mix(in srgb, var(--klc-color-candle-up-body) 64%, var(--klc-color-chart-background));
  }

  .is-up-1 {
    background: color-mix(in srgb, var(--klc-color-candle-up-body) 40%, var(--klc-color-chart-background));
  }

  .is-flat {
    background: var(--klc-color-ui-hover);
  }

  .is-down-1 {
    background: color-mix(in srgb, var(--klc-color-candle-down-body) 40%, var(--klc-color-chart-background));
  }

  .is-down-2 {
    background: color-mix(in srgb, var(--klc-color-candle-down-body) 64%, var(--klc-color-chart-background));
  }

  .is-down-3 {
    background: color-mix(in srgb, var(--klc-color-candle-down-body) 88%, var(--klc-color-chart-background));
  }
</style>
