/**
 * 浏览器宿主启动：装配设置存储与会话存储，然后按运行环境在 SharedWorker 或 DedicatedWorker 中接收页面连接。
 *
 * SharedWorker 保留多标签共享；WebView 等没有 SharedWorker 的环境回退到当前页面的 DedicatedWorker。
 */

import { AgentHost } from '../../host/impl/agent-host.js'
import { AgentSettingsStore } from '../../host/impl/agent-settings.js'
import {
  type ManagedProviderOptions,
  withManagedProvider,
} from '../../host/impl/managed-provider.js'
import { logProviderDiagnostic } from '../../provider-openai-compatible/diagnostics.js'
import type { ProviderDiagnostic } from '../../provider-openai-compatible/types.js'
import { startAgentHostInDedicatedWorker, startAgentHostInSharedWorker } from './host-worker.js'
import { createIndexedDbSettingsStorage } from './indexeddb-settings-storage.js'
import { createBrowserRuntimeSessions } from './sessions.js'

/** 浏览器宿主的配置选项。 */
export interface BrowserAgentHostOptions {
  /** 设置文档的数据库名，可替换用于隔离。 */
  readonly settingsDatabaseName?: string
  /** 会话数据库名，可替换用于隔离。 */
  readonly sessionDatabaseName?: string
  readonly legacySessionDatabaseName?: string
  readonly legacySettingsDatabaseName?: string
  readonly managedProvider?: ManagedProviderOptions
  /** 可替换的 fetch，测试与诊断用。 */
  readonly fetch?: typeof globalThis.fetch
  /** 接收 Provider 诊断；默认输出到 worker 控制台。 */
  readonly diagnostics?: (diagnostic: ProviderDiagnostic) => void
}

/** SharedWorker 全局作用域暴露 connect 事件，据此区分两种 Worker 环境。 */
function isSharedWorkerScope(value: unknown): boolean {
  return typeof value === 'object' && value !== null && 'onconnect' in value
}

/**
 * 启动浏览器 Agent 宿主。
 * @returns 宿主实例，通常由 Worker 长期持有到进程结束。
 */
export function startBrowserAgentHost(options: BrowserAgentHostOptions = {}): AgentHost {
  const storage = createIndexedDbSettingsStorage(options.settingsDatabaseName)
  const legacy = options.legacySettingsDatabaseName
    ? createIndexedDbSettingsStorage(options.legacySettingsDatabaseName)
    : null
  const settings = new AgentSettingsStore({
    read: async () => {
      const document = await storage.read()
      return document === null && legacy ? legacy.read() : document
    },
    write: (document) => storage.write(document),
  })
  const hostOptions = {
    settings: options.managedProvider
      ? withManagedProvider(settings, options.managedProvider)
      : settings,
    createSessions: () =>
      createBrowserRuntimeSessions({
        ...(options.sessionDatabaseName ? { databaseName: options.sessionDatabaseName } : {}),
        ...(options.legacySessionDatabaseName
          ? { legacyDatabaseName: options.legacySessionDatabaseName }
          : {}),
      }),
    providerRuntime: 'browser' as const,
    diagnostics: options.diagnostics ?? logProviderDiagnostic,
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  }
  return isSharedWorkerScope(globalThis)
    ? startAgentHostInSharedWorker(hostOptions)
    : startAgentHostInDedicatedWorker(hostOptions)
}
