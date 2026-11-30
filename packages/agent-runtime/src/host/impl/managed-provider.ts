/**
 * 宿主管理的 Provider 参与同一个设置投影；用户文档只存可编辑的配置。
 */
import { AgentRuntimeError } from '../../contracts/errors.js'
import type {
  AgentProviderConnection,
  AgentProviderModel,
  AgentProviderProfile,
  AgentSettings,
  AgentSettingsDocument,
} from '../settings.js'

export interface ManagedProviderOptions {
  readonly id: string
  readonly name: string
  readonly apiKey: string
  readonly connection: AgentProviderConnection
  readonly model: AgentProviderModel
}

/** 注入只读配置；只有激活状态可与用户配置相互切换。 */
export function withManagedProvider(
  settings: AgentSettings,
  options: ManagedProviderOptions,
): AgentSettings {
  const managed: AgentProviderProfile = {
    id: options.id,
    name: options.name,
    apiKey: options.apiKey,
    active: false,
    readOnly: true,
    connectionRevision: 0,
    connection: structuredClone(options.connection),
    models: [structuredClone(options.model)],
    selectedModelId: options.model.id,
  }

  /** 没有显式激活的用户配置时，默认使用受管配置。 */
  function project(document: AgentSettingsDocument): AgentSettingsDocument {
    const profiles = document.profiles.filter((profile) => profile.id !== managed.id)
    return {
      ...document,
      profiles: [
        { ...structuredClone(managed), active: !profiles.some((profile) => profile.active) },
        ...profiles,
      ],
    }
  }

  return {
    read: async () => project(await settings.read()),
    async update(change) {
      const saved = await settings.update((draft) => {
        const updated = project(draft)
        change(updated)
        const entry = updated.profiles.find((profile) => profile.id === managed.id)
        if (!entry || JSON.stringify({ ...entry, active: false }) !== JSON.stringify(managed)) {
          throw new AgentRuntimeError('INVALID_PAYLOAD', 'The managed Provider is read-only.')
        }
        Object.assign(draft, updated, {
          profiles: updated.profiles.filter((profile) => profile.id !== managed.id),
        })
      })
      return project(saved)
    },
    importLegacy: (raw) => settings.importLegacy(raw),
  }
}
