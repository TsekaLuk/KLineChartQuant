/** 验证新版宿主能够读取旧会话，并把新会话写到独立的回滚安全副本。 */
import 'fake-indexeddb/auto'
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import { JsonlStorage } from '@earendil-works/pi-durable/storage/jsonl'
import { expect, it } from 'vitest'
import { createBrowserRuntimeSessions } from '../browser/impl/sessions.js'
import { AgentSettingsStore, parseAgentSettingsDocument } from '../host/impl/agent-settings.js'
import { withManagedProvider } from '../host/impl/managed-provider.js'
import { openDurableExecution } from '../sessions/durable-execution.js'
import { IndexedDbFileSystem } from '../sessions/indexeddb-filesystem.js'
import { AgentSessionService } from '../sessions/session-service.js'
import { providerSettingsDocument } from '../testing/host-client.js'

it('restores old history and never writes back to the rollback database', async () => {
  const legacy = 'legacy-agent-sessions'
  const current = 'current-agent-sessions'
  const storageFiles = await IndexedDbFileSystem.open(legacy)
  const storage = await JsonlStorage.open('/sessions', storageFiles, BACKGROUND_CONTEXT)
  const execution = await openDurableExecution(storage)
  const original = new AgentSessionService({ execution })
  const old = await original.create()
  await original.rename(old.id, 'Prior chart notes')
  await execution.harness.close(BACKGROUND_CONTEXT)
  await storage.close(BACKGROUND_CONTEXT)
  await storageFiles.cleanup()

  const upgraded = await createBrowserRuntimeSessions({
    databaseName: current,
    legacyDatabaseName: legacy,
  })
  expect(await upgraded.sessions.list()).toMatchObject([{ id: old.id, title: 'Prior chart notes' }])
  const added = await upgraded.sessions.create()
  await upgraded.close()

  const rollback = await createBrowserRuntimeSessions({
    databaseName: 'rollback-view',
    legacyDatabaseName: legacy,
  })
  expect(await rollback.sessions.list()).toMatchObject([{ id: old.id, title: 'Prior chart notes' }])
  await rollback.close()

  const again = await createBrowserRuntimeSessions({
    databaseName: current,
    legacyDatabaseName: legacy,
  })
  expect((await again.sessions.list()).map((session) => session.id)).toContain(added.id)
  await again.close()
})

it('旧版本模型选择、用户连接可恢复，受管连接只在内存中存在', async () => {
  const current = parseAgentSettingsDocument(
    providerSettingsDocument({ models: [{ id: 'user', name: 'User' }] }),
  )
  const [provider] = current.providers
  if (!provider?.connection) throw new Error('缺少测试连接')
  let stored: unknown = {
    version: 3,
    revision: 5,
    disabledTools: [],
    profiles: [{ ...provider, active: true, selectedModelId: 'user' }],
  }
  const settings = withManagedProvider(
    new AgentSettingsStore({
      read: async () => stored,
      write: async (value) => {
        stored = value
      },
    }),
    {
      id: 'managed',
      name: 'Managed',
      apiKey: 'runtime-only',
      connection: provider.connection,
      model: { id: 'host', name: 'Host', maxOutputTokens: 8192, reasoningEfforts: [] },
    },
  )
  const document = await settings.read()
  expect(document.selectedModel).toMatchObject({ providerId: provider.id, modelId: 'user' })
  await expect(
    settings.update((draft) => {
      draft.providers.shift()
    }),
  ).rejects.toThrow('read-only')
  const saved = await settings.update((draft) => {
    draft.selectedModel = { providerId: 'managed', modelId: 'host' }
  })
  expect(saved.selectedModel?.providerId).toBe('managed')
  expect(JSON.stringify(stored)).not.toContain('runtime-only')
  expect(parseAgentSettingsDocument(stored).providers).toEqual(current.providers)
})
