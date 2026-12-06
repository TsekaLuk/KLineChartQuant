/** 验证创建期锚点物化：输入锚点补齐为全部持久化锚点。 */
import { describe, expect, it } from 'vitest'
import type { PersistedDrawingAnchor } from '../../types'
import { getDrawingAnchorCount, materializeDrawingAnchors } from '../impl/materializeAnchors'

/** 按时间戳与价格构造输入锚点，只声明用例关心的字段。 */
function anchor(id: string, time: number, price: number): PersistedDrawingAnchor {
  return { id, type: 'point', time, price }
}

/** 生成递增的派生锚点 id。 */
function createIdFactory(): () => string {
  let next = 0
  return () => `derived-${next++}`
}

describe('materializeDrawingAnchors', () => {
  it('puts the parallel-channel second line on the first two bar times', () => {
    const anchors = materializeDrawingAnchors(
      'parallel-channel',
      [anchor('a', 500, 10), anchor('b', 1_000, 20), anchor('c', 1_500, 30)],
      createIdFactory(),
    )

    // 第三个输入点只提供价格：3 与次点同 X 且直接取该价格，2 与首点同 X 且按首两点增量反向回推。
    expect(anchors).toHaveLength(4)
    expect(anchors[2]).toMatchObject({ time: 500, price: 20 })
    expect(anchors[3]).toMatchObject({ time: 1_000, price: 30 })
  })

  it('派生锚点复制来源的绝对时间', () => {
    const anchors = materializeDrawingAnchors(
      'flat-line',
      [anchor('a', 2_500, 10), anchor('b', 2_000, 20), anchor('c', 1_500, 30)],
      createIdFactory(),
    )

    expect(anchors[2]).toMatchObject({ time: 2_500, price: 30 })
    expect(anchors[3]).toMatchObject({ time: 2_000, price: 30 })
  })

  it('derives both flat-line endpoints on the first two bar times', () => {
    const anchors = materializeDrawingAnchors(
      'flat-line',
      [anchor('a', 500, 10), anchor('b', 1_000, 20), anchor('c', 1_500, 30)],
      createIdFactory(),
    )

    expect(anchors).toHaveLength(4)
    expect(anchors[2]).toMatchObject({ time: 500, price: 30 })
    expect(anchors[3]).toMatchObject({ time: 1_000, price: 30 })
  })

  it('derives the mirrored disjoint-channel line on the first two bar times', () => {
    const anchors = materializeDrawingAnchors(
      'disjoint-channel',
      [anchor('a', 500, 100), anchor('b', 1_000, 140), anchor('c', 1_500, 20)],
      createIdFactory(),
    )

    // 第三个输入点只提供价格：2 与次点同 X，3 与首点同 X 且价格按首两点增量取反。
    expect(anchors).toHaveLength(4)
    expect(anchors[2]).toMatchObject({ time: 1_000, price: 20 })
    expect(anchors[3]).toMatchObject({ time: 500, price: 60 })
  })

  it('derives the four clockwise corners of a rectangle from its diagonal', () => {
    const anchors = materializeDrawingAnchors(
      'rectangle',
      [anchor('a', 2_000, 40), anchor('b', 500, 140)],
      createIdFactory(),
    )

    // 输入顺序与对角方向都不影响结果：左上、右上、右下、左下按时间与价格排序生成。
    expect(anchors).toHaveLength(4)
    expect(anchors[0]).toMatchObject({ time: 500, price: 140 })
    expect(anchors[1]).toMatchObject({ time: 2_000, price: 140 })
    expect(anchors[2]).toMatchObject({ time: 2_000, price: 40 })
    expect(anchors[3]).toMatchObject({ time: 500, price: 40 })
  })

  it('leaves drawings whose anchor count already matches untouched', () => {
    const anchors = [anchor('a', 500, 10), anchor('b', 1_000, 20)]
    expect(materializeDrawingAnchors('trend-line', anchors, createIdFactory())).toEqual(anchors)
  })

  it('reports four persisted anchors for the composite channels and rectangle', () => {
    expect(getDrawingAnchorCount('parallel-channel')).toBe(4)
    expect(getDrawingAnchorCount('disjoint-channel')).toBe(4)
    expect(getDrawingAnchorCount('flat-line')).toBe(4)
    expect(getDrawingAnchorCount('rectangle')).toBe(4)
    expect(getDrawingAnchorCount('trend-line')).toBe(2)
  })

  it('materializes long-position and short-position into entry, target, and stop anchors', () => {
    const longAnchors = materializeDrawingAnchors(
      'long-position',
      [anchor('a', 1_000, 100), anchor('b', 2_000, 120)],
      createIdFactory(),
    )
    expect(getDrawingAnchorCount('long-position')).toBe(3)
    expect(longAnchors).toHaveLength(3)
    expect(longAnchors[0]).toMatchObject({ time: 1_000, price: 100 })
    expect(longAnchors[1]).toMatchObject({ time: 2_000, price: 120 })
    expect(longAnchors[2]?.time).toBe(2_000)
    expect(longAnchors[2]?.price).toBeLessThan(100)

    const shortAnchors = materializeDrawingAnchors(
      'short-position',
      [anchor('a', 1_000, 100), anchor('b', 2_000, 80)],
      createIdFactory(),
    )
    expect(getDrawingAnchorCount('short-position')).toBe(3)
    expect(shortAnchors).toHaveLength(3)
    expect(shortAnchors[0]).toMatchObject({ time: 1_000, price: 100 })
    expect(shortAnchors[1]).toMatchObject({ time: 2_000, price: 80 })
    expect(shortAnchors[2]?.time).toBe(2_000)
    expect(shortAnchors[2]?.price).toBeGreaterThan(100)
  })
})
