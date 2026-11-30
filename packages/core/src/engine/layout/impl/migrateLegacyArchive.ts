/** 读取 v2/v3 Nebutra 归档并转换布局文档，旧数据库和旧记录均不升级。 */
import { INSTRUMENT_TYPES, InstrumentType } from '@/data/provider/types.js'
import { PRICE_AXIS_RANGE_MODE } from '@/foundation/config/priceAxisRangeMode.js'
import { scopedPersistenceName } from '@/foundation/persistence/persistence-scope.js'
import { PRICE_SERIES_AXIS_ID } from '../../renderers/rendererIds.js'
import { LAYOUT_DOCUMENT_VERSION } from '../types.js'
import { LEGACY_LAYOUT_DATABASE_NAME } from './layoutDatabase.js'

/** 过滤非文档结构。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** 品种路由由新的 InstrumentDescriptor 唯一持有，保留源 ID 和 providerRef。 */
function migrateSymbol(value: unknown): unknown {
  if (!isRecord(value) || !isRecord(value.instrument)) return null
  const { instrument } = value
  const source = instrument.source ?? instrument.sourceId
  if (typeof source !== 'string' || typeof instrument.id !== 'string') return null
  const asset = instrument.instrumentType ?? instrument.assetClass
  const instrumentType = INSTRUMENT_TYPES.find((item) => item === asset) ?? InstrumentType.Unknown
  return { ...value, instrument: { ...instrument, source, instrumentType } }
}

/** 旧高度权重独立存放；先规范为 pane 配置，再交给上游恢复。 */
function migrateWorkspace(value: unknown): unknown {
  if (!isRecord(value) || !Array.isArray(value.paneSpecs)) return value
  const { paneRatios, ...workspace } = value
  return {
    ...workspace,
    paneSpecs: value.paneSpecs.map((pane: unknown) => {
      if (!isRecord(pane) || typeof pane.id !== 'string' || !isRecord(paneRatios)) return pane
      const ratio = paneRatios[pane.id]
      return typeof ratio === 'number' && Number.isFinite(ratio) && ratio >= 0
        ? { ...pane, ratio }
        : pane
    }),
  }
}

/** 从按 Pane 记录的手动模式收敛到新的价格轴，视口像素坐标由新版重新定位。 */
function migrateDocument(value: unknown): unknown {
  if (!isRecord(value) || (value.version !== 2 && value.version !== 3)) return null
  if (!isRecord(value.workspaces)) return null
  const { viewport: _viewport, panePriceAxisModes, panePriceAxisRanges, ...document } = value
  const modes = isRecord(panePriceAxisModes) ? panePriceAxisModes : {}
  const ranges = isRecord(panePriceAxisRanges) ? panePriceAxisRanges : {}
  return {
    ...document,
    version: LAYOUT_DOCUMENT_VERSION,
    currentSymbol: migrateSymbol(value.currentSymbol),
    workspaces: Object.fromEntries(
      Object.entries(value.workspaces).map(([id, workspace]) => [id, migrateWorkspace(workspace)]),
    ),
    panePriceAxisModes: Object.fromEntries(Object.entries(modes).map(([id, mode]) => [
      id === 'main' ? PRICE_SERIES_AXIS_ID : id,
      mode === 'hand' ? PRICE_AXIS_RANGE_MODE.Manual : PRICE_AXIS_RANGE_MODE.All,
    ])),
    panePriceAxisRanges: Object.fromEntries(Object.entries(ranges).map(([id, range]) => [
      id === 'main' ? PRICE_SERIES_AXIS_ID : id,
      range,
    ])),
  }
}

/** 在已有库的 readonly 事务中读取旧版本，未创建时中止默认升级。 */
export async function readMigratedLegacyArchive(): Promise<unknown> {
  if (typeof indexedDB === 'undefined') return null
  const name = scopedPersistenceName(LEGACY_LAYOUT_DATABASE_NAME)
  const database = await new Promise<IDBDatabase | null>((resolve, reject) => {
    const request = indexedDB.open(name)
    request.onupgradeneeded = () => request.transaction?.abort()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      request.error?.name === 'AbortError' ? resolve(null) : reject(request.error)
  })
  if (!database) return null
  try {
    if (!database.objectStoreNames.contains('layouts')) return null
    const store = database.transaction('layouts', 'readonly').objectStore('layouts')
    const candidates = await Promise.all(['documents-v3', 'documents'].map(
      (key) => new Promise<unknown>((resolve, reject) => {
        const request = store.get(key)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      }),
    ))
    for (const archive of candidates) {
      if (!isRecord(archive) || !isRecord(archive.documents)) continue
      const documents = Object.fromEntries(Object.entries(archive.documents).map(
        ([id, document]) => [id, migrateDocument(document)],
      ))
      if (Object.values(documents).some((document) => document !== null)) {
        return { ...archive, documents }
      }
    }
    return null
  } finally {
    database.close()
  }
}
