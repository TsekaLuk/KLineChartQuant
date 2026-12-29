/** 工作区外观偏好：持久化用户选择，并作为子树唯一明暗模式所有者。 */
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_THEME_MODE,
  readAppearanceMode,
  type ThemeMode,
} from '@363045841yyt/klinechart-core/config'
import { scopedPersistenceName } from '@363045841yyt/klinechart-core/persistence-scope'
import { provideThemeMode, type ThemeModeContext } from '@vue-src/composables/theme/useThemeMode.js'
import { onScopeDispose, shallowReadonly, shallowRef } from 'vue'

/**
 * 工作区组合根持有外观偏好，并把同一读写上下文提供给标签栏、工作台与设置页。
 *
 * @returns 供宿主继续使用或测试读取的明暗模式上下文
 */
export function provideWorkspaceAppearance(
  initial: ThemeMode = DEFAULT_THEME_MODE,
): ThemeModeContext {
  const key = scopedPersistenceName(APPEARANCE_STORAGE_KEY)
  const mode = shallowRef<ThemeMode>(readAppearanceMode(localStorage.getItem(key), initial))

  /** 先保存再发布；刷新后与当前选择一致。 */
  function setMode(value: ThemeMode): void {
    localStorage.setItem(key, value)
    mode.value = value
  }

  /** 其它同源窗口更新设置或清空存储时同步当前偏好。 */
  function onStorage(event: StorageEvent): void {
    if (event.key === key || event.key === null)
      mode.value = readAppearanceMode(event.newValue, initial)
  }
  window.addEventListener('storage', onStorage)
  onScopeDispose(() => window.removeEventListener('storage', onStorage))
  return provideThemeMode({ mode: shallowReadonly(mode), setMode })
}
