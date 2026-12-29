/** 逐笔与盘口的交易所原生数据，价格和数量在连接边界完成解析。 */
import type { InstrumentDescriptor } from '../provider/types.js'
import type { EventStream } from '../stream/types.js'

export type BookLevel = readonly [number, number]
export interface TradeTick {
  id: string
  timestamp: number
  price: number
  size: number
  side: 'buy' | 'sell'
}
export interface OrderFlowSource {
  subscribe(
    instrument: InstrumentDescriptor,
    handlers: {
      book(bids: readonly BookLevel[], asks: readonly BookLevel[]): void
      trades(ticks: readonly TradeTick[]): void
    },
  ): EventStream
}
