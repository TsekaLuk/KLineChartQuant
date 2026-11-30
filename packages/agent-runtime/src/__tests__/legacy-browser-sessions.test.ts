/** 验证新版宿主能够读取旧会话，并把新会话写到独立的回滚安全副本。 */
import 'fake-indexeddb/auto'
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import { JsonlStorage } from '@earendil-works/pi-durable/storage/jsonl'
import { expect, it } from 'vitest'
import { createBrowserRuntimeSessions } from '../browser/impl/sessions.js'
import { openDurableExecution } from '../sessions/durable-execution.js'
import { AgentSessionService } from '../sessions/session-service.js'
import { IndexedDbFileSystem } from '../sessions/indexeddb-filesystem.js'

it('restores old history and never writes back to the rollback database', async () => {
  const legacy = 'legacy-agent-sessions'
  const current = 'current-agent-sessions'
  const storageFiles = await IndexedDbFileSystem.open(legacy)
  const storage = await JsonlStorage.open('/sessions', storageFiles, BACKGROUND_CONTEXT)
  const execution = await openDurableExecution(storage)
  const original = new AgentSessionService({ execution })
  const old = await original.create('Initial')
  await original.rename(old.id, 'Prior chart notes')
  await execution.harness.close(BACKGROUND_CONTEXT)
  await storage.close(BACKGROUND_CONTEXT)
  await storageFiles.cleanup()

  const upgraded = await createBrowserRuntimeSessions({
    databaseName: current,
    legacyDatabaseName: legacy,
  })
  expect(await upgraded.sessions.list()).toMatchObject([{ id: old.id, title: 'Prior chart notes' }])
  const added = await upgraded.sessions.create('New notes')
  await upgraded.close()

  const rollback = await createBrowserRuntimeSessions({
    databaseName: 'rollback-view',
    legacyDatabaseName: legacy,
  })
  expect(await rollback.sessions.list()).toMatchObject([{ id: old.id, title: 'Prior chart notes' }])
  await rollback.close()

  const again = await createBrowserRuntimeSessions({ databaseName: current, legacyDatabaseName: legacy })
  expect((await again.sessions.list()).map((session) => session.id)).toContain(added.id)
  await again.close()
})
