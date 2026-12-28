// Shared parsing helpers ported from Tower iOS SubscriptionParser.swift.
import type { MieruOptions } from '../models/types'

/** URL-safe-tolerant base64 → utf8 string, or undefined. */
export function decodeBase64String(value: string): string | undefined {
  let normalized = value.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '')
  const remainder = normalized.length % 4
  if (remainder !== 0) normalized += '='.repeat(4 - remainder)
  try {
    const binary = atob(normalized)
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return undefined
  }
}

/** utf8 → standard base64. */
export function encodeBase64String(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

/** `a=b&c=d` → dictionary. Values are NOT percent-decoded (caller decides). */
export function queryDictionary(query: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const item of query.split('&')) {
    const eq = item.indexOf('=')
    if (eq < 0) continue
    out[item.slice(0, eq)] = item.slice(eq + 1)
  }
  return out
}

const MIERU_TRANSPORTS = new Set(['TCP', 'UDP'])
const MIERU_MULTIPLEXING = new Set([
  'MULTIPLEXING_OFF', 'MULTIPLEXING_LOW', 'MULTIPLEXING_MIDDLE', 'MULTIPLEXING_HIGH',
])
const MIERU_HANDSHAKES = new Set(['HANDSHAKE_STANDARD', 'HANDSHAKE_NO_WAIT'])
const MIERU_PATTERN = /^[A-Za-z0-9+/=_-]+$/

function cleanMieruField(value: string | undefined | null): string | undefined {
  const trimmed = (value ?? '').trim().replace(/^[\s'"]+|[\s'"]+$/g, '')
  return trimmed || undefined
}

/** mieru 端口范围的起始端口；范围非法时返回 undefined。 */
export function mieruPortRangeStart(range: string): number | undefined {
  const parts = range.split('-')
  if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) return undefined
  const low = Number(parts[0])
  const high = Number(parts[1])
  if (low < 1 || high > 65535 || low > high) return undefined
  return low
}

/** 归一化 mieru 的可选参数；出现超出词汇表的值时返回 undefined（整个节点拒绝）。 */
export function normalizeMieruOptions(input: {
  transport?: string | null
  portRange?: string | null
  multiplexing?: string | null
  handshakeMode?: string | null
  trafficPattern?: string | null
}): MieruOptions | undefined {
  const transport = cleanMieruField(input.transport)?.toUpperCase() ?? 'TCP'
  if (!MIERU_TRANSPORTS.has(transport)) return undefined
  let multiplexing = cleanMieruField(input.multiplexing)?.toUpperCase()
  if (multiplexing === 'MULTIPLEXING_DEFAULT') multiplexing = undefined
  if (multiplexing && !MIERU_MULTIPLEXING.has(multiplexing)) return undefined
  let handshakeMode = cleanMieruField(input.handshakeMode)?.toUpperCase()
  if (handshakeMode === 'HANDSHAKE_DEFAULT') handshakeMode = undefined
  if (handshakeMode && !MIERU_HANDSHAKES.has(handshakeMode)) return undefined
  const trafficPattern = cleanMieruField(input.trafficPattern)
  if (trafficPattern && !MIERU_PATTERN.test(trafficPattern)) return undefined
  const portRange = cleanMieruField(input.portRange)
  return {
    transport: transport as MieruOptions['transport'],
    ...(portRange ? { portRange } : {}),
    ...(multiplexing ? { multiplexing: multiplexing as MieruOptions['multiplexing'] } : {}),
    ...(handshakeMode ? { handshakeMode: handshakeMode as MieruOptions['handshakeMode'] } : {}),
    ...(trafficPattern ? { trafficPattern } : {}),
  }
}

const PORT_HOPPING_BOUND_RE = /^\d+$/

/**
 * Hysteria 2 / TUIC 的端口跳跃条目，只保留合法端口或范围（0–65535）。
 * 一个 `20000-70000` 会让 mihomo 1.19.36 和 sing-box 拒绝整份配置。
 */
export function portHoppingEntries(value: string | undefined | null): string[] {
  if (!value) return []
  const entries: string[] = []
  for (const raw of value.split(/[,，;]+/)) {
    const bounds = raw.replace(/:/g, '-').split('-').map((item) => item.trim())
    if (bounds.length < 1 || bounds.length > 2) continue
    if (bounds.some((bound) => !PORT_HOPPING_BOUND_RE.test(bound) || Number(bound) > 65535)) continue
    if (bounds.length === 2 && Number(bounds[0]) > Number(bounds[1])) continue
    entries.push(bounds.join('-'))
  }
  return entries
}

/** 校验并归一化成逗号分隔的 `a-b` 列表；没有合法条目时返回 undefined。 */
export function normalizedPortHopping(value: string | undefined | null): string | undefined {
  const entries = portHoppingEntries(value)
  return entries.length ? entries.join(',') : undefined
}

export function boolString(value: string | undefined | null): boolean {
  if (!value) return false
  return ['true', '1', 'yes', 'tls'].includes(value.toLowerCase())
}

/** Snell v6 `mode`：缺省即 default；未知值返回 undefined。 */
export function snellModeValue(
  value: string | undefined | null,
): 'default' | 'unshaped' | 'unsafe-raw' | undefined {
  const mode = (value ?? '').trim().toLowerCase()
  if (!mode) return 'default'
  return mode === 'default' || mode === 'unshaped' || mode === 'unsafe-raw' ? mode : undefined
}

/**
 * Share links encode the name form-style, so `+` is a space. Strictly a URI
 * fragment keeps `+` literal, but every airport writes it the other way.
 */
export function normalizedName(value: string | undefined | null, fallback: string): string {
  const spaced = (value ?? '').replace(/\+/g, ' ')
  const trimmed = spaced.trim()
  return trimmed === '' ? fallback : trimmed
}

/** Strips the brackets off an IPv6 literal. */
export function normalizedHost(value: string): string {
  const trimmed = value.trim()
  if (trimmed.startsWith('[') && trimmed.endsWith(']') && trimmed.length > 2) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

/** `host:port` with IPv6 bracket support. */
export function parseEndpoint(value: string): { host: string; port: number } | undefined {
  let host: string
  let portText: string
  if (value.startsWith('[')) {
    const close = value.indexOf(']')
    if (close < 0) return undefined
    host = value.slice(1, close)
    const rest = value.slice(close + 1)
    if (!rest.startsWith(':')) return undefined
    portText = rest.slice(1)
  } else {
    const colon = value.lastIndexOf(':')
    if (colon < 0) return undefined
    host = value.slice(0, colon)
    portText = value.slice(colon + 1)
  }
  const port = Number(portText)
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return undefined
  return { host: normalizedHost(host), port }
}

/** Comma-separated values → trimmed non-empty array. */
export function csvValues(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
}

/** Hysteria bandwidth field: bare number, "100 Mbps", "100M". */
export function mbps(value: string | undefined): number | undefined {
  if (!value) return undefined
  const m = value.trim().match(/^([\d.]+)\s*(mbps|m)?$/i)
  if (!m) return undefined
  const n = Number(m[1])
  return Number.isFinite(n) ? n : undefined
}

export function normalizedTransport(value: string | undefined | null): string | undefined {
  const v = value?.trim().toLowerCase()
  if (!v) return undefined
  switch (v) {
    case 'tcp':
    case 'none':
      return undefined
    case 'websocket':
    case 'ws':
      return 'ws'
    case 'http2':
      return 'h2'
    case 'http-upgrade':
    case 'httpupgrade':
      return 'httpupgrade'
    case 'splithttp':
      return 'xhttp'
    default:
      return v
  }
}

export function normalizedVMessTransport(value: string | undefined | null): string | undefined {
  const v = value?.trim().toLowerCase()
  if (!v) return undefined
  switch (v) {
    case 'websocket':
    case 'ws':
      return 'ws'
    case 'http2':
      return 'h2'
    case 'http-upgrade':
    case 'httpupgrade':
      return 'httpupgrade'
    case 'splithttp':
      return 'xhttp'
    case 'none':
      return undefined
    default:
      return v
  }
}

let idCounter = 0
export function nextNodeID(): string {
  return `n${Date.now().toString(36)}-${(idCounter++).toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`
}
