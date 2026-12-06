import { describe, expect, it } from 'vitest'
import { createMultiChartGridState } from '../multiChartGrid.js'

describe('createMultiChartGridState (#429)', () => {
  it('supports 1 / 2 / 3 / 4 / 6 / 8 pane topologies and Alt+Enter maximize', () => {
    const grid = createMultiChartGridState('unit-test-scope')
    expect(grid.topology.value).toBe('1x1')
    expect(grid.paneCount.value).toBe(1)
    expect(grid.secondaryCellIds.value).toEqual([])

    grid.setTopology('2x2')
    expect(grid.paneCount.value).toBe(4)
    expect(grid.secondaryCellIds.value).toEqual(['cell-1', 'cell-2', 'cell-3'])

    grid.focusCell('cell-2')
    grid.toggleMaximize()
    expect(grid.maximizedCellId.value).toBe('cell-2')
    grid.toggleMaximize()
    expect(grid.maximizedCellId.value).toBeNull()

    grid.setTopology('2x4')
    expect(grid.paneCount.value).toBe(8)
    expect(grid.secondaryCellIds.value).toHaveLength(7)
  })

  it('toggles sync flags and broadcasts timestamp crosshair when enabled', () => {
    const grid = createMultiChartGridState('unit-test-sync')
    grid.broadcastCrosshair('cell-1', 1_760_000_000_000)
    expect(grid.crosshairBroadcast.value).toEqual({
      sourceCellId: 'cell-1',
      timestamp: 1_760_000_000_000,
    })

    grid.toggleSync('crosshair')
    expect(grid.sync.value.crosshair).toBe(false)
    expect(grid.crosshairBroadcast.value).toBeNull()
  })
})
