// localStorage 包装：配额满时不能让异常从状态更新里抛出。
// zustand 的 persist 默认直接用 localStorage，setItem 抛 QuotaExceededError
// 时会从每个 set() 调用里冒出来，导致刷新订阅/切换开关直接失败。
import * as LZStringModule from 'lz-string'
import { formatBytes } from '../workspaceSize'

// lz-string 仍是 UMD/CJS 包：Node ESM 下拿不到命名导出，统一从 default 取。
const LZString = (LZStringModule as unknown as { default?: typeof LZStringModule }).default ?? LZStringModule

export interface KeyValueStorage {
  getItem(name: string): string | null
  setItem(name: string, value: string): void
  removeItem(name: string): void
}

export const STORAGE_FULL_EVENT = 'tower:storage-full'

let full = false
/** 每次容量失败都自增；界面据此判断「这是新一次失败」，而不是永久忽略。 */
let failureSerial = 0
const listeners = new Set<(value: boolean) => void>()

export function isStorageFull(): boolean {
  return full
}

export function getStorageFullSerial(): number {
  return failureSerial
}

export function onStorageFullChange(listener: (value: boolean) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function markFull(value: boolean) {
  const changed = full !== value
  full = value
  if (value) failureSerial += 1
  // 容量错误可能连续发生：即使 full 已经是 true，也要再通知一次，
  // 否则用户点掉提示后，后续失败会全程无声。
  if (!changed && !value) return
  for (const listener of listeners) listener(value)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORAGE_FULL_EVENT, { detail: { full: value, serial: failureSerial } }))
  }
}

/**
 * @param resolve 返回底层存储；不可用时返回 null（例如隐私模式或 SSR）。
 * @param isQuotaError 只把容量错误标成「存储已满」；其他异常仍然是写入失败。
 */
export function createSafeStorage(
  resolve: () => KeyValueStorage | null,
  isQuotaError: (error: unknown) => boolean = defaultIsQuotaError,
): KeyValueStorage {
  const withStore = <T>(run: (store: KeyValueStorage) => T, fallback: T): T => {
    const store = resolve()
    if (!store) return fallback
    try {
      return run(store)
    } catch (error) {
      if (isQuotaError(error)) markFull(true)
      return fallback
    }
  }

  return {
    getItem: (name) => withStore((store) => store.getItem(name), null),
    setItem: (name, value) => {
      const store = resolve()
      if (!store) return
      try {
        store.setItem(name, value)
        markFull(false)
      } catch (error) {
        if (isQuotaError(error)) markFull(true)
      }
    },
    removeItem: (name) => withStore((store) => store.removeItem(name), undefined),
  }
}

function defaultIsQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const name = (error as { name?: unknown }).name
  const code = (error as { code?: unknown }).code
  return name === 'QuotaExceededError'
    || name === 'NS_ERROR_DOM_QUOTA_REACHED'
    || code === 22
    || code === 1014
}

/** 压缩后字符串的前缀；旧版未压缩的 JSON 仍然按原文读取。 */
export const COMPRESSED_STORAGE_PREFIX = 'tower-lz:'
/** 小值压缩收益有限，阈值以下直接原样写入。 */
const COMPRESS_MIN_LENGTH = 16 * 1024

/**
 * 工作区持久化专用存储：大 JSON 先压缩，内容未变的重复 set() 直接跳过。
 * 测速等高频更新不改变持久化字段，跳过后不会再反复写几 MB 的 localStorage。
 */
export function createPersistStorage(
  resolve: () => KeyValueStorage | null,
  isQuotaError: (error: unknown) => boolean = defaultIsQuotaError,
): KeyValueStorage {
  const safe = createSafeStorage(resolve, isQuotaError)
  let lastKey = ''
  let lastRaw = ''
  const resetMemo = () => {
    lastKey = ''
    lastRaw = ''
  }
  return {
    getItem(name) {
      const raw = safe.getItem(name)
      if (raw == null) return null
      if (!raw.startsWith(COMPRESSED_STORAGE_PREFIX)) return raw
      try {
        return LZString.decompressFromUTF16(raw.slice(COMPRESSED_STORAGE_PREFIX.length))
      } catch {
        return null
      }
    },
    setItem(name, value) {
      if (name === lastKey && value === lastRaw) return
      let encoded = value
      if (value.length >= COMPRESS_MIN_LENGTH) {
        try {
          const compressed = LZString.compressToUTF16(value)
          if (compressed.length < value.length) encoded = COMPRESSED_STORAGE_PREFIX + compressed
        } catch {
          // 压缩失败时退回原文，至少保证数据能写进去。
          encoded = value
        }
      }
      safe.setItem(name, encoded)
      if (isStorageFull()) {
        // 旧值与新值同时占额度时可能超限；先删旧键再写一次压缩后的内容。
        safe.removeItem(name)
        safe.setItem(name, encoded)
      }
      if (!isStorageFull()) {
        lastKey = name
        lastRaw = value
      }
    },
    removeItem(name) {
      safe.removeItem(name)
      if (name === lastKey) resetMemo()
    },
  }
}

/**
 * 旧版本可能把大 JSON 原样写在 localStorage 里；启动时据此主动重写一次压缩格式，
 * 让已经接近配额的浏览器立刻释放空间。
 */
export function storageNeedsCompaction(
  name: string,
  storage: Pick<KeyValueStorage, 'getItem'> | null = browserStorage(),
): boolean {
  if (!storage) return false
  try {
    const raw = storage.getItem(name)
    return !!raw && raw.length >= COMPRESS_MIN_LENGTH && !raw.startsWith(COMPRESSED_STORAGE_PREFIX)
  } catch {
    return false
  }
}

export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** 仅比较顶层字段引用：工作区字段都是不可变更新，引用没变就无需重新序列化。 */
function shallowSameState(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  if (Array.isArray(left) || Array.isArray(right)) return false
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  if (leftKeys.length !== rightKeys.length) return false
  const l = left as Record<string, unknown>
  const r = right as Record<string, unknown>
  for (const key of leftKeys) {
    if (!Object.prototype.hasOwnProperty.call(r, key)) return false
    if (!Object.is(l[key], r[key])) return false
  }
  return true
}

export interface JsonPersistStorage<S> {
  getItem(name: string): { state: S; version?: number } | null
  setItem(name: string, value: { state: S; version?: number }): void
  removeItem(name: string): void
}

/**
 * zustand persist 专用：在 JSON.stringify 之前先比较持久化字段的引用，
 * 测速结果、选中态等运行时状态变化不会触发几 MB 的序列化与压缩。
 */
export function createCompressedJSONStorage<S>(
  resolve: () => KeyValueStorage | null,
  isQuotaError: (error: unknown) => boolean = defaultIsQuotaError,
): JsonPersistStorage<S> {
  const base = createPersistStorage(resolve, isQuotaError)
  let lastState: S | undefined
  let lastVersion: number | undefined
  let hasLast = false
  return {
    getItem(name) {
      const raw = base.getItem(name)
      if (raw == null) return null
      try {
        return JSON.parse(raw) as { state: S; version?: number }
      } catch {
        return null
      }
    },
    setItem(name, value) {
      if (hasLast && value.version === lastVersion && shallowSameState(lastState, value.state)) return
      const raw = JSON.stringify(value)
      base.setItem(name, raw)
      if (!isStorageFull()) {
        lastState = value.state
        lastVersion = value.version
        hasLast = true
      }
    },
    removeItem(name) {
      base.removeItem(name)
      lastState = undefined
      lastVersion = undefined
      hasLast = false
    },
  }
}

type ClearableStorage = Pick<Storage, 'length' | 'key' | 'removeItem'>

export interface StorageUsage {
  totalBytes: number
  top: Array<{ key: string; bytes: number }>
}

type ReadableStorage = Pick<Storage, 'length' | 'key' | 'getItem'>

/** 估算 localStorage 占用；不可用时返回 null，不影响主提示。 */
export function measureStorage(storage?: ReadableStorage | null): StorageUsage | null {
  const store = storage ?? (typeof window === 'undefined' ? null : window.localStorage)
  if (!store) return null
  try {
    let totalBytes = 0
    const items: Array<{ key: string; bytes: number }> = []
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index)
      if (!key) continue
      const value = store.getItem(key) ?? ''
      // 用字符数近似字节数：中文 UTF-8 实际更大，但配额本身按 UTF-16 计，
      // 这里只给用户一个量级，不追求精确。
      const bytes = key.length + value.length
      totalBytes += bytes
      items.push({ key, bytes })
    }
    items.sort((left, right) => right.bytes - left.bytes)
    return { totalBytes, top: items.slice(0, 3) }
  } catch {
    return null
  }
}

export interface StorageFullContext {
  mode?: 'local' | 'server' | 'unknown'
  /** 当前工作区状态；只有 online 才代表改动已经在服务端。 */
  state?: string
}

/**
 * 存储满提示必须区分模式与同步状态：
 * local 模式、或服务器模式下尚未 online 时，改动都只在本机内存里；
 * 只有服务器模式且已 online，写不进去的才只是本机缓存。
 */
export function describeStorageFull(
  context: 'local' | 'server' | StorageFullContext,
  usage?: StorageUsage | null,
): string {
  const mode = typeof context === 'string' ? context : context.mode === 'server' ? 'server' : 'local'
  const synced = typeof context === 'string'
    ? mode === 'server'
    : mode === 'server' && context.state === 'online'
  const base = synced
    ? '浏览器本地缓存已满：改动仍会同步到服务器，刷新后可从服务器恢复；仅本机离线时可能显示旧缓存。可清理不需要的固化快照，或在服务器模式下清除本机缓存后重新载入。'
    : mode === 'server'
      ? '浏览器本地缓存已满：当前改动尚未同步到服务器，刷新页面可能丢失。请先恢复同步，或到「导出」页保存备份后再清理固化快照等占用较大的数据。'
      : '浏览器本地缓存已满：当前修改只保留在内存中，刷新后会丢失。请到「导出」页保存备份，再清理不需要的固化快照、规则集或订阅。'
  if (!usage || usage.totalBytes <= 0) return base
  const top = usage.top.length
    ? `占用最大：${usage.top.map((item) => `${item.key}约 ${formatBytes(item.bytes)}`).join('、')}。`
    : ''
  return `${base} 本机 localStorage 已用约 ${formatBytes(usage.totalBytes)}。${top}`
}

/**
 * 重置本机数据时只删除塔台自己的键。
 * `localStorage.clear()` 会把同源下其它应用（同一局域网域名下的工具页）的数据
 * 一起清空；塔台的键统一以 `tower` 开头，可以精确清理。
 * @returns 实际删除的键，供自检和提示使用。
 */
export function clearTowerStorage(storage?: ClearableStorage | null): string[] {
  const store = storage ?? (typeof window === 'undefined' ? null : window.localStorage)
  if (!store) return []
  const keys: string[] = []
  try {
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index)
      if (key && key.startsWith('tower')) keys.push(key)
    }
  } catch {
    return []
  }
  const removed: string[] = []
  for (const key of keys) {
    try {
      store.removeItem(key)
      removed.push(key)
    } catch {
      // 隐私模式或存储不可用时忽略单条失败。
    }
  }
  return removed
}
