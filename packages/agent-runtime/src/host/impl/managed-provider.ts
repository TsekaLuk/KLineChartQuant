/** 将受管模型注入运行时，用户文档仅保留自有配置与选择。 */
import { AGENT_RUNTIME_ERROR_CODES, AgentRuntimeError } from '../../contracts/errors.js'
import type { ProviderModelView } from '../../contracts/provider.js'
import type {
  AgentProvider,
  AgentProviderConnection,
  AgentSettings,
  AgentSettingsDocument,
} from '../settings.js'

export interface ManagedProviderOptions {
  readonly id: string
  readonly name: string
  readonly apiKey: string
  readonly connection: AgentProviderConnection
  readonly model: ProviderModelView
}

/** 始终从宿主读取受管连接，不允许来自浏览器存储的覆盖。 */
export function withManagedProvider(
  settings: AgentSettings,
  options: ManagedProviderOptions,
): AgentSettings {
  const managed: AgentProvider = {
    id: options.id,
    name: options.name,
    apiKey: options.apiKey,
    readOnly: true,
    connectionRevision: 0,
    connection: structuredClone(options.connection),
    models: [structuredClone(options.model)],
    disabledModelIds: [],
  }
  /** 未选择自有模型时默认使用受管模型。 */
  function project(document: AgentSettingsDocument): AgentSettingsDocument {
    return {
      ...document,
      providers: [
        structuredClone(managed),
        ...document.providers.filter((p) => p.id !== managed.id),
      ],
      selectedModel: document.selectedModel ?? {
        providerId: managed.id,
        modelId: options.model.id,
      },
    }
  }
  return {
    read: async () => project(await settings.read()),
    async update(change) {
      const saved = await settings.update((draft) => {
        const updated = project(draft)
        change(updated)
        const entry = updated.providers.find((p) => p.id === managed.id)
        if (JSON.stringify(entry) !== JSON.stringify(managed)) {
          throw new AgentRuntimeError(
            AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
            'The managed Provider is read-only.',
          )
        }
        updated.providers = updated.providers.filter((p) => p.id !== managed.id)
        delete draft.selectedModel
        if (updated.selectedModel?.providerId === managed.id) delete updated.selectedModel
        if (updated.titleModel.kind === 'fixed' && updated.titleModel.providerId === managed.id) {
          updated.titleModel = { kind: 'session' }
        }
        Object.assign(draft, updated)
      })
      return project(saved)
    },
  }
}
