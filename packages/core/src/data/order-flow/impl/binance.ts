/** Binance v2 增量盘口与实时成交；重连后等新快照，避免拼接不连续的盘口。 */
import { V2_API_BASE } from '../../provider/protocol/types.js'
import type { EventStreamFactory } from '../../stream/types.js'
import type { BookLevel, OrderFlowSource, TradeTick } from '../types.js'

/** 仅处理有效的对象帧。 */
function decode(text: string): Record<string, unknown> | undefined {
  try {
    const frame: unknown = JSON.parse(text)
    if (frame && typeof frame === 'object' && 'type' in frame) return { ...frame }
  } catch {
    return undefined
  }
}

/** 逐档更新绝对量，零数量表示撤单。 */
function applyLevels(side: Map<number, number>, updates: unknown): void {
  if (!Array.isArray(updates)) return
  for (const entry of updates) {
    if (!Array.isArray(entry)) continue
    const price = Number(entry[0])
    const size = Number(entry[1])
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(size) || size < 0) continue
    if (size === 0) side.delete(price)
    else side.set(price, size)
  }
}

/** 从交易所成交事件中提取可展示的原始记录。 */
function tick(value: unknown): TradeTick[] {
  if (
    !value ||
    typeof value !== 'object' ||
    !('tradeId' in value) ||
    !('side' in value) ||
    !('price' in value) ||
    !('size' in value) ||
    !('timestamp' in value)
  )
    return []
  const { tradeId, side, timestamp } = value
  const price = Number(value.price)
  const size = Number(value.size)
  if (
    typeof tradeId !== 'string' ||
    (side !== 'buy' && side !== 'sell') ||
    typeof timestamp !== 'number' ||
    !Number.isFinite(price) ||
    !Number.isFinite(size)
  )
    return []
  return [{ id: tradeId, side, timestamp, price, size }]
}

/** 每次订阅读取当前连接与品种，关闭时同时释放两个流。 */
export function createBinanceOrderFlow(
  base: () => string,
  open: EventStreamFactory,
): OrderFlowSource {
  return {
    subscribe(instrument, handlers) {
      const market = instrument.providerRef?.market
      if (typeof market !== 'string') throw new Error('Missing Binance market')
      const query = new URLSearchParams({ market, symbol: instrument.symbol })
      const root = base() + V2_API_BASE + '/sources/binance/'
      const bids = new Map<number, number>()
      const asks = new Map<number, number>()
      let ready = false
      const reset = () => {
        bids.clear()
        asks.clear()
        ready = false
        handlers.book([], [])
      }
      const book = open(root + 'depth/stream?' + query, {
        onOpen: reset,
        onError: reset,
        onData(text) {
          const frame = decode(text)
          if (!frame) return
          if (frame.type === 'depthSnapshot') {
            reset()
            ready = true
          } else if (frame.type !== 'depthDelta' || !ready) return
          applyLevels(bids, frame.bids)
          applyLevels(asks, frame.asks)
          const top = (side: Map<number, number>, direction: number): BookLevel[] =>
            [...side.entries()].sort((a, b) => direction * (a[0] - b[0])).slice(0, 12)
          handlers.book(top(bids, -1), top(asks, 1))
        },
      })
      try {
        const trades = open(root + 'trades/stream?' + query, {
          onOpen() {},
          onError() {
            handlers.trades([])
          },
          onData(text) {
            const frame = decode(text)
            if (frame?.type === 'trades' && Array.isArray(frame.trades))
              handlers.trades(frame.trades.flatMap(tick))
          },
        })
        return {
          close() {
            book.close()
            trades.close()
          },
        }
      } catch (error) {
        book.close()
        throw error
      }
    },
  }
}
