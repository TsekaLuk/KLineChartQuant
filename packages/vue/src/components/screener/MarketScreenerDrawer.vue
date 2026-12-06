<!--
  跨市场标的筛选器与板块市值热力图抽屉（#431）：
  - 资产池入口集成官方地区/资产 SVG CDN 徽标（CN / BTC / US），视图切换采用纯图标分段器；
  - 每一行筛选标的与每一块热力图磁贴均渲染官方矢量品牌圆标（SymbolAvatar），去除冗余胶囊堆叠；
  - 在线时从当前 MarketRuntime 增量拉取真实 K 线重算 RSI(14)、MA20 偏离与 20 柱迷你走势。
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
            @click="activeView = 'table'"
          >
            <IconTablerListDetails aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip content="板块市值热力图" placement="top">
          <button
            type="button"
            class="screener-view-btn"
            :class="{ 'is-active': activeView === 'heatmap' }"
            role="tab"
            aria-label="板块市值热图"
            :aria-selected="activeView === 'heatmap'"
            @click="activeView = 'heatmap'"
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
            @click="hydratePool(activePool)"
          >
            <IconTablerRefresh aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
        <BaseIconButton label="收起筛选器" @click="emit('close')">
          <IconTablerX aria-hidden="true" />
        </BaseIconButton>
      </div>
    </header>

    <div v-if="activeView === 'table'" class="market-screener__body">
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
            tabindex="0"
            role="button"
            :aria-label="`切换图表至 ${row.name} (${row.symbol})`"
            @click="selectRow(row)"
            @keydown.enter.prevent="selectRow(row)"
          >
            <td>
              <div class="screener-ident">
                <SymbolAvatar :symbol="toLogoInput(row)" size="sm" />
                <span class="screener-ident__name">{{ row.shortName }}</span>
                <span class="screener-ident__code">{{ row.symbol }}</span>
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

    <div v-else class="market-screener__heatmap">
      <section
        v-for="group in sectorGroups"
        :key="group.sector"
        class="heatmap-sector"
        :style="{ flexGrow: group.totalWeight }"
      >
        <header class="heatmap-sector__title">
          <span>{{ group.sector }}</span>
          <span class="heatmap-sector__avg" :class="toneClass(group.avgChangePct)">
            {{ group.avgChangePct >= 0 ? '+' : '' }}{{ group.avgChangePct.toFixed(2) }}%
          </span>
        </header>
        <div class="heatmap-sector__tiles">
          <button
            v-for="tile in group.items"
            :key="tile.id"
            type="button"
            class="heatmap-tile"
            :class="heatmapTileClass(tile.changePct)"
            :style="{ flexGrow: Math.max(1, Math.round(tile.weight)) }"
            :aria-label="`${tile.shortName} (${tile.symbol}) ${tile.changePct >= 0 ? '+' : ''}${tile.changePct.toFixed(2)}%`"
            @click="selectRow(tile)"
          >
            <div class="heatmap-tile__head">
              <SymbolAvatar :symbol="toLogoInput(tile)" size="xs" />
              <span class="heatmap-tile__symbol">{{ tile.shortName }}</span>
            </div>
            <div class="heatmap-tile__foot">
              <span class="heatmap-tile__chg">
                {{ tile.changePct >= 0 ? '+' : '' }}{{ tile.changePct.toFixed(2) }}%
              </span>
              <span class="heatmap-tile__code">{{ tile.symbol }}</span>
            </div>
          </button>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
  import type { MarketRuntime } from '@363045841yyt/klinechart-core'
  import {
    InstrumentType,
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
  import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
  import IconTablerArrowDownRight from '~icons/tabler/arrow-down-right'
  import IconTablerArrowUpRight from '~icons/tabler/arrow-up-right'
  import IconTablerBolt from '~icons/tabler/bolt'
  import IconTablerChartTreemap from '~icons/tabler/chart-treemap'
  import IconTablerFlame from '~icons/tabler/flame'
  import IconTablerListDetails from '~icons/tabler/list-details'
  import IconTablerMinus from '~icons/tabler/minus'
  import IconTablerRefresh from '~icons/tabler/refresh'
  import IconTablerTrendingDown from '~icons/tabler/trending-down'
  import IconTablerTrendingUp from '~icons/tabler/trending-up'
  import IconTablerX from '~icons/tabler/x'

  type PoolId = 'cn' | 'crypto' | 'us'
  type FactorPresetId = 'all' | 'breakout' | 'oversold' | 'bullish' | 'leaders'
  type SortKey = 'price' | 'changePct' | 'turnoverScore' | 'rsi14' | 'ma20DevPct'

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

  const ASSET_POOLS: ReadonlyArray<{
    id: PoolId
    label: string
    ariaLabel: string
    badgeUrl: string
  }> = [
    { id: 'cn', label: '沪深', ariaLabel: '沪深核心 (A 股)', badgeUrl: MARKET_BADGE_SVG_URLS.cn },
    { id: 'crypto', label: '加密', ariaLabel: '加密主流 (Crypto)', badgeUrl: MARKET_BADGE_SVG_URLS.crypto },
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
      { id: 'gotdx:stock:1:600519', symbol: '600519', name: '贵州茅台', shortName: '贵州茅台', source: 'gotdx', exchange: 'SH', instrumentType: InstrumentType.Stock, sector: '白酒消费', weight: 19, basePrice: 1513.0, baseChangePct: 1.89, turnoverScore: 86.4, turnoverLabel: '86.4亿', baseRsi: 61.4, baseMaDev: 3.42 },
      { id: 'gotdx:stock:0:000858', symbol: '000858', name: '五粮液', shortName: '五粮液', source: 'gotdx', exchange: 'SZ', instrumentType: InstrumentType.Stock, sector: '白酒消费', weight: 9, basePrice: 146.8, baseChangePct: 1.35, turnoverScore: 41.2, turnoverLabel: '41.2亿', baseRsi: 56.2, baseMaDev: 2.15 },
      { id: 'gotdx:stock:0:300750', symbol: '300750', name: '宁德时代', shortName: '宁德时代', source: 'gotdx', exchange: 'SZ', instrumentType: InstrumentType.Stock, sector: '新能源链', weight: 16, basePrice: 268.5, baseChangePct: 2.74, turnoverScore: 112.5, turnoverLabel: '112.5亿', baseRsi: 66.8, baseMaDev: 5.18 },
      { id: 'gotdx:stock:0:002594', symbol: '002594', name: '比亚迪', shortName: '比亚迪', source: 'gotdx', exchange: 'SZ', instrumentType: InstrumentType.Stock, sector: '新能源链', weight: 13, basePrice: 294.2, baseChangePct: 1.62, turnoverScore: 74.8, turnoverLabel: '74.8亿', baseRsi: 58.9, baseMaDev: 2.86 },
      { id: 'gotdx:stock:1:601012', symbol: '601012', name: '隆基绿能', shortName: '隆基绿能', source: 'gotdx', exchange: 'SH', instrumentType: InstrumentType.Stock, sector: '新能源链', weight: 6, basePrice: 18.42, baseChangePct: -1.48, turnoverScore: 28.6, turnoverLabel: '28.6亿', baseRsi: 34.6, baseMaDev: -3.95 },
      { id: 'gotdx:stock:1:688981', symbol: '688981', name: '中芯国际', shortName: '中芯国际', source: 'gotdx', exchange: 'SH', instrumentType: InstrumentType.Stock, sector: '半导体算力', weight: 12, basePrice: 96.4, baseChangePct: 3.85, turnoverScore: 138.2, turnoverLabel: '138.2亿', baseRsi: 69.2, baseMaDev: 6.74 },
      { id: 'gotdx:stock:0:002371', symbol: '002371', name: '北方华创', shortName: '北方华创', source: 'gotdx', exchange: 'SZ', instrumentType: InstrumentType.Stock, sector: '半导体算力', weight: 8, basePrice: 412.0, baseChangePct: 2.31, turnoverScore: 53.9, turnoverLabel: '53.9亿', baseRsi: 62.5, baseMaDev: 4.12 },
      { id: 'gotdx:stock:1:688256', symbol: '688256', name: '寒武纪', shortName: '寒武纪', source: 'gotdx', exchange: 'SH', instrumentType: InstrumentType.Stock, sector: '半导体算力', weight: 9, basePrice: 628.0, baseChangePct: -0.92, turnoverScore: 67.1, turnoverLabel: '67.1亿', baseRsi: 47.8, baseMaDev: -0.85 },
      { id: 'gotdx:stock:1:600036', symbol: '600036', name: '招商银行', shortName: '招商银行', source: 'gotdx', exchange: 'SH', instrumentType: InstrumentType.Stock, sector: '大金融', weight: 12, basePrice: 39.65, baseChangePct: 0.76, turnoverScore: 49.3, turnoverLabel: '49.3亿', baseRsi: 53.4, baseMaDev: 1.28 },
      { id: 'gotdx:stock:1:601318', symbol: '601318', name: '中国平安', shortName: '中国平安', source: 'gotdx', exchange: 'SH', instrumentType: InstrumentType.Stock, sector: '大金融', weight: 11, basePrice: 54.18, baseChangePct: -0.64, turnoverScore: 58.7, turnoverLabel: '58.7亿', baseRsi: 37.9, baseMaDev: -1.62 },
    ],
    crypto: [
      { id: 'binance:crypto:SPOT:BTCUSDT', symbol: 'BTCUSDT', name: 'Bitcoin / USDT', shortName: 'Bitcoin', source: 'binance', exchange: 'BINANCE', instrumentType: InstrumentType.Crypto, sector: '核心价值存储', weight: 24, basePrice: 98420.0, baseChangePct: 2.46, turnoverScore: 342.0, turnoverLabel: '$34.2亿', baseRsi: 64.5, baseMaDev: 4.62 },
      { id: 'binance:crypto:SPOT:ETHUSDT', symbol: 'ETHUSDT', name: 'Ethereum / USDT', shortName: 'Ethereum', source: 'binance', exchange: 'BINANCE', instrumentType: InstrumentType.Crypto, sector: '智能合约公链', weight: 16, basePrice: 3685.0, baseChangePct: 3.18, turnoverScore: 198.4, turnoverLabel: '$19.8亿', baseRsi: 67.1, baseMaDev: 5.45 },
      { id: 'binance:crypto:SPOT:SOLUSDT', symbol: 'SOLUSDT', name: 'Solana / USDT', shortName: 'Solana', source: 'binance', exchange: 'BINANCE', instrumentType: InstrumentType.Crypto, sector: '智能合约公链', weight: 12, basePrice: 236.4, baseChangePct: 4.52, turnoverScore: 146.2, turnoverLabel: '$14.6亿', baseRsi: 71.3, baseMaDev: 7.85 },
      { id: 'binance:crypto:SPOT:BNBUSDT', symbol: 'BNBUSDT', name: 'BNB / USDT', shortName: 'BNB', source: 'binance', exchange: 'BINANCE', instrumentType: InstrumentType.Crypto, sector: '智能合约公链', weight: 9, basePrice: 658.2, baseChangePct: 0.94, turnoverScore: 52.8, turnoverLabel: '$5.28亿', baseRsi: 55.2, baseMaDev: 1.92 },
      { id: 'binance:crypto:SPOT:SUIUSDT', symbol: 'SUIUSDT', name: 'Sui / USDT', shortName: 'Sui', source: 'binance', exchange: 'BINANCE', instrumentType: InstrumentType.Crypto, sector: '高性能新公链', weight: 6, basePrice: 3.84, baseChangePct: 5.64, turnoverScore: 68.5, turnoverLabel: '$6.85亿', baseRsi: 73.6, baseMaDev: 9.12 },
      { id: 'binance:crypto:SPOT:AVAXUSDT', symbol: 'AVAXUSDT', name: 'Avalanche / USDT', shortName: 'Avalanche', source: 'binance', exchange: 'BINANCE', instrumentType: InstrumentType.Crypto, sector: '高性能新公链', weight: 5, basePrice: 42.6, baseChangePct: -1.85, turnoverScore: 31.4, turnoverLabel: '$3.14亿', baseRsi: 36.8, baseMaDev: -2.94 },
      { id: 'binance:crypto:SPOT:AAVEUSDT', symbol: 'AAVEUSDT', name: 'Aave / USDT', shortName: 'Aave', source: 'binance', exchange: 'BINANCE', instrumentType: InstrumentType.Crypto, sector: 'DeFi 龙头', weight: 5, basePrice: 284.5, baseChangePct: 2.92, turnoverScore: 26.9, turnoverLabel: '$2.69亿', baseRsi: 63.2, baseMaDev: 4.38 },
      { id: 'binance:crypto:SPOT:UNIUSDT', symbol: 'UNIUSDT', name: 'Uniswap / USDT', shortName: 'Uniswap', source: 'binance', exchange: 'BINANCE', instrumentType: InstrumentType.Crypto, sector: 'DeFi 龙头', weight: 5, basePrice: 13.42, baseChangePct: -2.14, turnoverScore: 22.1, turnoverLabel: '$2.21亿', baseRsi: 33.9, baseMaDev: -3.76 },
    ],
    us: [
      { id: 'tradingview:stock:NASDAQ:NVDA', symbol: 'NVDA', name: 'NVIDIA Corp.', shortName: 'NVIDIA', source: 'tradingview', exchange: 'NASDAQ', instrumentType: InstrumentType.Stock, sector: 'AI 算力芯片', weight: 22, basePrice: 142.8, baseChangePct: 3.12, turnoverScore: 386.0, turnoverLabel: '$386亿', baseRsi: 65.8, baseMaDev: 5.24 },
      { id: 'tradingview:stock:NASDAQ:AMD', symbol: 'AMD', name: 'Adv. Micro Devices', shortName: 'AMD', source: 'tradingview', exchange: 'NASDAQ', instrumentType: InstrumentType.Stock, sector: 'AI 算力芯片', weight: 8, basePrice: 138.4, baseChangePct: -1.74, turnoverScore: 92.4, turnoverLabel: '$92.4亿', baseRsi: 35.4, baseMaDev: -3.48 },
      { id: 'tradingview:stock:NASDAQ:AVGO', symbol: 'AVGO', name: 'Broadcom Inc.', shortName: 'Broadcom', source: 'tradingview', exchange: 'NASDAQ', instrumentType: InstrumentType.Stock, sector: 'AI 算力芯片', weight: 11, basePrice: 179.6, baseChangePct: 2.08, turnoverScore: 76.5, turnoverLabel: '$76.5亿', baseRsi: 60.4, baseMaDev: 3.65 },
      { id: 'tradingview:stock:NASDAQ:MSFT', symbol: 'MSFT', name: 'Microsoft Corp.', shortName: 'Microsoft', source: 'tradingview', exchange: 'NASDAQ', instrumentType: InstrumentType.Stock, sector: '云与大模型', weight: 19, basePrice: 438.5, baseChangePct: 1.18, turnoverScore: 164.2, turnoverLabel: '$164亿', baseRsi: 57.6, baseMaDev: 2.14 },
      { id: 'tradingview:stock:NASDAQ:GOOGL', symbol: 'GOOGL', name: 'Alphabet Inc.', shortName: 'Alphabet', source: 'tradingview', exchange: 'NASDAQ', instrumentType: InstrumentType.Stock, sector: '云与大模型', weight: 14, basePrice: 182.9, baseChangePct: 1.94, turnoverScore: 118.0, turnoverLabel: '$118亿', baseRsi: 62.1, baseMaDev: 3.92 },
      { id: 'tradingview:stock:NASDAQ:META', symbol: 'META', name: 'Meta Platforms', shortName: 'Meta', source: 'tradingview', exchange: 'NASDAQ', instrumentType: InstrumentType.Stock, sector: '云与大模型', weight: 12, basePrice: 612.4, baseChangePct: 2.45, turnoverScore: 129.5, turnoverLabel: '$129亿', baseRsi: 64.9, baseMaDev: 4.86 },
      { id: 'tradingview:stock:NASDAQ:AAPL', symbol: 'AAPL', name: 'Apple Inc.', shortName: 'Apple', source: 'tradingview', exchange: 'NASDAQ', instrumentType: InstrumentType.Stock, sector: '智能终端生态', weight: 20, basePrice: 241.2, baseChangePct: 0.64, turnoverScore: 142.8, turnoverLabel: '$142亿', baseRsi: 54.2, baseMaDev: 1.48 },
      { id: 'tradingview:stock:NASDAQ:TSLA', symbol: 'TSLA', name: 'Tesla Inc.', shortName: 'Tesla', source: 'tradingview', exchange: 'NASDAQ', instrumentType: InstrumentType.Stock, sector: '智能终端生态', weight: 11, basePrice: 356.0, baseChangePct: -1.26, turnoverScore: 248.0, turnoverLabel: '$248亿', baseRsi: 38.6, baseMaDev: -1.94 },
    ],
  }

  const props = defineProps<{
    runtime: MarketRuntime | null
  }>()

  const emit = defineEmits<{
    close: []
    'select-symbol': [item: SearchableSymbol]
  }>()

  const drawerHeight = ref(252)
  const activePool = ref<PoolId>('cn')
  const activeView = ref<'table' | 'heatmap'>('table')
  const activeFactor = ref<FactorPresetId>('all')
  const keyword = ref('')
  const sortKey = ref<SortKey>('changePct')
  const sortAsc = ref(false)
  const hydrating = ref(false)

  const liveOverrides = reactive<
    Record<
      string,
      {
        price: number
        changePct: number
        rsi14: number
        ma20DevPct: number
        relVol: number
        sparkline: number[]
      }
    >
  >({})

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

  function buildSeedSparkline(seed: SeedInstrument): number[] {
    const pts: number[] = []
    const drift = seed.baseChangePct / 20
    for (let i = 0; i < 20; i++) {
      const wave = Math.sin(i * 0.7 + seed.weight) * 0.8
      pts.push(seed.basePrice * (1 + ((i - 19) * drift + wave) / 100))
    }
    pts[19] = seed.basePrice
    return pts
  }

  function computeRsi14(closes: readonly number[]): number {
    if (closes.length < 3) return 50
    const period = Math.min(14, closes.length - 1)
    let gain = 0
    let loss = 0
    for (let i = closes.length - period; i < closes.length; i++) {
      const diff = closes[i]! - closes[i - 1]!
      if (diff >= 0) gain += diff
      else loss -= diff
    }
    if (loss === 0) return 75
    const rs = gain / loss
    return 100 - 100 / (1 + rs)
  }

  function computeRating(rsi: number, maDev: number, chg: number): {
    label: string
    tone: 'bull' | 'neutral' | 'bear'
  } {
    const score = (chg >= 1.5 ? 1 : chg <= -1.2 ? -1 : 0) + (maDev > 1.5 ? 1 : maDev < -1.5 ? -1 : 0) + (rsi > 56 ? 1 : rsi < 42 ? -1 : 0)
    if (score >= 2) return { label: '强多', tone: 'bull' }
    if (score === 1) return { label: '偏多', tone: 'bull' }
    if (score <= -2) return { label: '偏空', tone: 'bear' }
    return { label: '中性', tone: 'neutral' }
  }

  async function hydratePool(pool: PoolId): Promise<void> {
    const dataSvc = props.runtime?.data
    if (!dataSvc || hydrating.value) return
    hydrating.value = true
    const seeds = POOL_SEEDS[pool]
    try {
      await Promise.allSettled(
        seeds.slice(0, 6).map(async (seed) => {
          const res = await dataSvc.queryBarsWindow({
            symbol: seed.symbol,
            source: seed.source,
            exchange: seed.exchange,
            instrumentType: seed.instrumentType,
            period: KLinePeriod.Daily,
            adjustment: pool === 'cn' ? KLineAdjustment.Qfq : KLineAdjustment.None,
            barAggregation: 'original',
            limit: 24,
          })
          const bars = res.series.data
          if (bars.length < 5) return
          const closes = bars.map((b) => b.close)
          const last = bars.at(-1)!
          const prev = bars.at(-2)!
          const price = last.close
          const changePct = prev.close > 0 ? ((price - prev.close) / prev.close) * 100 : 0
          const maSlice = closes.slice(-20)
          const ma20 = maSlice.reduce((acc, v) => acc + v, 0) / maSlice.length
          const ma20DevPct = ma20 > 0 ? ((price - ma20) / ma20) * 100 : 0
          const vols = bars.map((b) => b.volume ?? 0).filter((v) => v > 0)
          const avgVol = vols.length > 1 ? vols.slice(0, -1).reduce((a, b) => a + b, 0) / (vols.length - 1) : 1
          const relVol = avgVol > 0 && last.volume ? last.volume / avgVol : 1
          liveOverrides[seed.id] = {
            price,
            changePct,
            rsi14: computeRsi14(closes),
            ma20DevPct,
            relVol,
            sparkline: closes.slice(-20),
          }
        }),
      )
    } finally {
      hydrating.value = false
    }
  }

  watch(
    activePool,
    (pool) => {
      void hydratePool(pool)
    },
    { immediate: true },
  )

  const poolRows = computed<ReadonlyArray<ScreenerRow>>(() =>
    POOL_SEEDS[activePool.value].map((seed) => {
      const live = liveOverrides[seed.id]
      const price = live?.price ?? seed.basePrice
      const changePct = live?.changePct ?? seed.baseChangePct
      const rsi14 = live?.rsi14 ?? seed.baseRsi
      const ma20DevPct = live?.ma20DevPct ?? seed.baseMaDev
      const relVol = live?.relVol ?? (Math.abs(changePct) >= 2 ? 1.45 : 1.05)
      const sparkline = live?.sparkline ?? buildSeedSparkline(seed)
      const rating = computeRating(rsi14, ma20DevPct, changePct)
      return {
        ...seed,
        price,
        changePct,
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
    const key = sortKey.value
    const dir = sortAsc.value ? 1 : -1
    return list.slice().sort((a, b) => (a[key] - b[key]) * dir)
  })

  const sectorGroups = computed(() => {
    const map = new Map<string, ScreenerRow[]>()
    for (const row of poolRows.value) {
      const existing = map.get(row.sector)
      if (existing) existing.push(row)
      else map.set(row.sector, [row])
    }
    return [...map.entries()].map(([sector, items]) => {
      const totalWeight = items.reduce((sum, item) => sum + item.weight, 0)
      const weightedChg =
        totalWeight > 0
          ? items.reduce((sum, item) => sum + item.changePct * item.weight, 0) / totalWeight
          : 0
      return {
        sector,
        items,
        totalWeight,
        avgChangePct: weightedChg,
      }
    })
  })

  function toggleSort(key: SortKey): void {
    if (sortKey.value === key) {
      sortAsc.value = !sortAsc.value
      return
    }
    sortKey.value = key
    sortAsc.value = false
  }

  function selectRow(row: ScreenerRow): void {
    emit('select-symbol', {
      id: row.id,
      symbol: row.symbol,
      name: row.name,
      source: row.source,
      exchange: row.exchange,
      instrumentType: row.instrumentType,
      logoUrl: resolveKnownBrandLogoUrl(row.symbol),
      capabilities: {
        bars: {
          periods: [
            KLinePeriod.Min5,
            KLinePeriod.Min15,
            KLinePeriod.Min60,
            KLinePeriod.Hour4,
            KLinePeriod.Daily,
            KLinePeriod.Weekly,
            KLinePeriod.Monthly,
          ],
          adjustments:
            row.source === 'gotdx'
              ? [KLineAdjustment.Qfq, KLineAdjustment.Hfq, KLineAdjustment.None]
              : [KLineAdjustment.None],
        },
      },
    })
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

  function heatmapTileClass(chg: number): string {
    if (chg >= 2.2) return 'is-strong-up'
    if (chg > 0) return 'is-mild-up'
    if (chg <= -1.5) return 'is-strong-down'
    return 'is-mild-down'
  }

  let startY = 0
  let startH = 252

  function onPointerMove(e: PointerEvent): void {
    const delta = startY - e.clientY
    drawerHeight.value = Math.max(180, Math.min(440, startH + delta))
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

  .screener-ident {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
  }

  .screener-ident__name {
    color: var(--klc-color-ui-text);
  }

  .screener-ident__code {
    color: var(--klc-color-ui-muted);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-label-12-font-size, 11px);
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

  .market-screener__heatmap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--klc-space-6, 6px);
    padding: var(--klc-space-8, 8px);
    overflow: auto;
  }

  .heatmap-sector {
    flex: 1 1 220px;
    min-width: 196px;
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-4, 4px);
    padding: var(--klc-space-6, 6px);
    border: 1px solid var(--klc-color-border-light);
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-surround-background);
  }

  .heatmap-sector__title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    font-variant-numeric: tabular-nums;
  }

  .heatmap-sector__avg {
    font-variant-numeric: tabular-nums;
  }

  .heatmap-sector__tiles {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    gap: var(--klc-space-4, 4px);
    min-height: 112px;
  }

  .heatmap-tile {
    flex: 1 1 88px;
    min-width: 84px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: stretch;
    gap: var(--klc-space-6, 6px);
    padding: var(--klc-space-8, 8px);
    border: 1px solid var(--klc-color-border-light);
    border-radius: var(--klc-radius-sm, 4px);
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    font-variant-numeric: tabular-nums;
  }

  .heatmap-tile__head {
    display: flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    min-width: 0;
  }

  .heatmap-tile__symbol {
    font-size: var(--klc-text-12-font-size, 12px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .heatmap-tile__foot {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--klc-space-4, 4px);
  }

  .heatmap-tile__chg {
    font-size: var(--klc-text-13-font-size, 13px);
  }

  .heatmap-tile__code {
    color: var(--klc-color-ui-muted);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-label-12-font-size, 11px);
    opacity: 0.82;
  }

  .heatmap-tile.is-strong-up {
    border-color: color-mix(in srgb, var(--klc-color-candle-up-body, var(--klc-color-ui-accent)) 48%, var(--klc-color-border-light));
    background: color-mix(in srgb, var(--klc-color-candle-up-body, var(--klc-color-ui-accent)) 28%, var(--klc-color-ui-background));
  }

  .heatmap-tile.is-mild-up {
    border-color: color-mix(in srgb, var(--klc-color-candle-up-body, var(--klc-color-ui-accent)) 32%, var(--klc-color-border-light));
    background: color-mix(in srgb, var(--klc-color-candle-up-body, var(--klc-color-ui-accent)) 15%, var(--klc-color-ui-background));
  }

  .heatmap-tile.is-strong-down {
    border-color: color-mix(in srgb, var(--klc-color-candle-down-body, var(--klc-color-ui-danger-text)) 48%, var(--klc-color-border-light));
    background: color-mix(in srgb, var(--klc-color-candle-down-body, var(--klc-color-ui-danger-text)) 28%, var(--klc-color-ui-background));
  }

  .heatmap-tile.is-mild-down {
    border-color: color-mix(in srgb, var(--klc-color-candle-down-body, var(--klc-color-ui-danger-text)) 32%, var(--klc-color-border-light));
    background: color-mix(in srgb, var(--klc-color-candle-down-body, var(--klc-color-ui-danger-text)) 15%, var(--klc-color-ui-background));
  }
</style>
