/**
 * 布局库定义：数据库结构版本独立于 LayoutDocument 版本。
 *
 * 已发布库版本固定为 4，只能升不能降；文档字段变化改 `LAYOUT_DOCUMENT_VERSION`，
 * 不要动这里。
 */
import { ensureStore } from '@/foundation/persistence/migration/impl/database.js'
import type {
  DatabaseDefinition,
  StoreDefinition,
} from '@/foundation/persistence/migration/types.js'

export const LEGACY_LAYOUT_DATABASE_NAME = '@363045841yyt/klinechart-layouts'

const STORE: StoreDefinition = { name: 'layouts' }

export const layoutDatabase: DatabaseDefinition = {
  name: LEGACY_LAYOUT_DATABASE_NAME + '-v5',
  stores: [STORE],
  steps: [{ version: 4, execute: (database) => ensureStore(database, STORE) }],
}
