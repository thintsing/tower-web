// Node-only Base64 subscription output (Shadowrocket / V2Box / Anywhere):
// re-emit each node as a share URI, join with newlines, base64 the whole.
import type { ClientTarget, ProxyNode } from '../models/types'
import { exportableTransportHost } from '../models/types'
import { encodeBase64String } from '../parser/util'
import type { OutputOptions } from './groups'
import { nodeSupportedForTarget } from './nodeCapabilities'

const enc = encodeURIComponent

const V2BOX_KINDS = new Set(['ss', 'vmess', 'vless', 'trojan', 'wireguard', 'hysteria2', 'socks5', 'http'])
const ANYWHERE_KINDS = new Set(['ss', 'vless', 'trojan', 'anytls', 'hysteria2', 'socks5'])
const ANYWHERE_CIPHERS = new Set([
  'aes-128-gcm', 'aes-256-gcm', 'chacha20-ietf-poly1305', 'chacha20-poly1305',
  '2022-blake3-aes-128-gcm', '2022-blake3-aes-256-gcm',
  '2022-blake3-chacha20-poly1305', 'none',
])
const ANYWHERE_FINGERPRINTS = new Map<string, string | undefined>([
  ['chrome', 'chrome_133'],
  ['firefox', 'firefox_148'],
  ['safari', 'safari_26'],
  ['ios', 'chrome_120'],
  ['edge', 'edge_106'],
  ['random', undefined],
  ['randomized', undefined],
])
const ANYWHERE_NATIVE_FINGERPRINTS = new Set([
  'chrome_133', 'chrome_120', 'chrome_106', 'firefox_148', 'firefox_120',
  'safari_26', 'edge_106', 'non_browser',
])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function anywhereUnsupported(node: ProxyNode): boolean {
  if (!ANYWHERE_KINDS.has(node.kind)) return true
  if (node.kind === 'vless' && !UUID_RE.test(node.uuid ?? '')) return true
  if (node.skipCertificateVerification || node.certificateFingerprint) return true
  if (node.udpRelayEnabled === false) return true
  if (node.fingerprint) {
    const fingerprint = node.fingerprint.toLowerCase()
    if (!ANYWHERE_FINGERPRINTS.has(fingerprint) && !ANYWHERE_NATIVE_FINGERPRINTS.has(fingerprint)) {
      return true
    }
  }
  if ((node.portHopping ?? '').trim() || (node.plugin ?? '').trim()) return true
  const transport = (node.transport ?? 'tcp').toLowerCase()
  if ((node.realityPublicKey && node.kind !== 'vless')
    || (node.kind !== 'vless' && !['', 'tcp'].includes(transport))) {
    return true
  }
  if (node.kind === 'ss') {
    if (node.tls || (node.obfs ?? 'none').toLowerCase() !== 'none') return true
    if (!node.password || !ANYWHERE_CIPHERS.has((node.cipher ?? '').toLowerCase())) return true
  }
  if (node.kind === 'socks5' && node.tls) return true
  if (node.kind === 'hysteria2') {
    if ((node.alpn ?? '').trim()) return true
    if (![undefined, '', 'none', 'salamander', 'gecko'].includes(node.obfs?.toLowerCase())) return true
  }
  return false
}

/** Anywhere 的 URI 方言：查询参数别名与 TLS 指纹映射，均已对照上游实现。 */
function anywhereLink(uri: string, node: ProxyNode): string | undefined {
  if (node.kind === 'ss') return uri
  let url: URL
  try {
    url = new URL(uri)
  } catch {
    return undefined
  }
  const aliases: Record<string, string> = {
    'idle-session-check-interval': 'ici',
    'idle-session-timeout': 'it',
    'min-idle-session': 'mis',
  }
  const next = new URLSearchParams()
  for (const [key, value] of url.searchParams) {
    if (node.kind === 'vless' && node.transport === 'grpc' && key === 'host') {
      next.append('authority', value)
      continue
    }
    if (node.kind === 'anytls' && aliases[key]) {
      next.append(aliases[key], value)
      continue
    }
    if (key === 'fp') {
      const fingerprint = value.toLowerCase()
      if (ANYWHERE_FINGERPRINTS.has(fingerprint)) {
        const mapped = ANYWHERE_FINGERPRINTS.get(fingerprint)
        if (mapped) next.append('fp', mapped)
        continue
      }
    }
    next.append(key, value)
  }
  if (node.kind === 'vless' && node.flow && !next.has('flow')) next.append('flow', node.flow)
  if (node.kind === 'hysteria2') {
    if (node.upMbps !== undefined) next.append('upmbps', String(node.upMbps))
    if (node.downMbps !== undefined) next.append('downmbps', String(node.downMbps))
  }
  url.search = node.kind === 'socks5' ? '' : next.toString()
  return url.href
}

/** Anywhere 的节点链接；不支持的目标返回 undefined。 */
export function anywhereShareLink(node: ProxyNode, displayName: string): string | undefined {
  if (anywhereUnsupported(node)) return undefined
  const uri = nodeURI(node, displayName, 'anywhere')
  return uri ? anywhereLink(uri, node) : undefined
}

function b64urlSafe(value: string): string {
  return encodeBase64String(value).replace(/=+$/, '')
}

function nodeURI(
  node: ProxyNode,
  displayName: string,
  target?: ClientTarget,
  forShare = false,
): string | undefined {
  if (target === 'v2box' && !V2BOX_KINDS.has(node.kind)) return undefined
  // V2Box 的 JSON 链接没有 REALITY 公钥字段，跳过而不是导出成普通 TLS。
  if (target === 'v2box' && node.kind === 'vmess' && node.realityPublicKey) return undefined
  if (target === 'anywhere' && anywhereUnsupported(node)) return undefined
  // Subscription URI lists cannot carry two ShadowTLS layers, SIP003 plugin TLS
  // or native SS-over-TLS. A one-node share link can still carry SIP003, so the
  // share path bypasses this gate and uses the plugin fields below.
  if (!forShare && !nodeSupportedForTarget(node, target)) return undefined
  const name = enc(displayName)
  const server = node.server.includes(':') ? `[${node.server}]` : node.server
  switch (node.kind) {
    case 'ss': {
      const auth = b64urlSafe(`${node.cipher ?? 'aes-256-gcm'}:${node.password ?? ''}`)
      let plugin = ''
      if (forShare && node.shadowTLS) {
        plugin = `?plugin=${enc(`shadow-tls;host=${node.shadowTLS.host};password=${node.shadowTLS.password};version=${node.shadowTLS.version}`)}`
      } else if (forShare && node.plugin === 'v2ray-plugin') {
        const parts = ['v2ray-plugin;mode=websocket']
        if (node.pluginMux !== undefined) parts.push(`mux=${node.pluginMux ? 1 : 0}`)
        if (node.tls) parts.push('tls')
        if (node.hostHeader) parts.push(`host=${node.hostHeader}`)
        if (node.path) parts.push(`path=${node.path}`)
        plugin = `?plugin=${enc(parts.join(';'))}`
      } else if (node.obfs) {
        const parts = [`obfs-local;obfs=${node.obfs}`]
        if (node.obfsParam) parts.push(`obfs-host=${node.obfsParam}`)
        plugin = `?plugin=${enc(parts.join(';'))}`
      }
      return `ss://${auth}@${server}:${node.port}${plugin}#${name}`
    }
    case 'ssr': {
      const main = `${node.server}:${node.port}:${node.protocolName ?? 'origin'}:${node.cipher ?? 'aes-256-cfb'}:${node.obfs ?? 'plain'}:${b64urlSafe(node.password ?? '')}`
      const query = [
        `remarks=${b64urlSafe(displayName)}`,
        node.protocolParam ? `protoparam=${b64urlSafe(node.protocolParam)}` : '',
        node.obfsParam ? `obfsparam=${b64urlSafe(node.obfsParam)}` : '',
      ].filter(Boolean).join('&')
      return `ssr://${b64urlSafe(`${main}/?${query}`)}`
    }
    case 'vmess': {
      const host = exportableTransportHost(node)
      if (node.realityPublicKey) {
        // v2rayN 的 JSON 没有 REALITY 公钥字段，带公钥时改用标准链接写法。
        const params = new URLSearchParams()
        if (node.transport === 'http') {
          params.set('type', 'tcp')
          params.set('headerType', 'http')
        } else if (node.transport && node.transport !== 'tcp') {
          params.set('type', node.transport)
        }
        if (node.transport === 'xhttp' && node.transportMode) params.set('mode', node.transportMode)
        params.set('encryption', node.cipher ?? 'auto')
        if (node.alterID) params.set('alterId', String(node.alterID))
        params.set('security', 'reality')
        params.set('pbk', node.realityPublicKey)
        if (node.realityShortID) params.set('sid', node.realityShortID)
        if (node.fingerprint) params.set('fp', node.fingerprint)
        if (node.sni) params.set('sni', node.sni)
        if (host) params.set('host', host)
        if (node.path) params.set('path', node.path)
        if (node.alpn) params.set('alpn', node.alpn)
        if (node.skipCertificateVerification) params.set('allowInsecure', '1')
        return `vmess://${node.uuid ?? ''}@${server}:${node.port}?${params}#${name}`
      }
      const json = {
        v: '2',
        ps: displayName,
        add: node.server,
        port: String(node.port),
        id: node.uuid ?? '',
        aid: String(node.alterID ?? 0),
        scy: node.cipher ?? 'auto',
        net: node.transport ?? 'tcp',
        type: 'none',
        host: host ?? '',
        path: node.path ?? '',
        tls: node.tls ? 'tls' : '',
        sni: node.sni ?? '',
        alpn: node.alpn ?? '',
      }
      return `vmess://${encodeBase64String(JSON.stringify(json))}`
    }
    case 'vless': {
      const params = new URLSearchParams()
      params.set('type', node.transport ?? 'tcp')
      params.set('security', node.realityPublicKey ? 'reality' : node.tls ? 'tls' : 'none')
      if (node.sni) params.set('sni', node.sni)
      const host = exportableTransportHost(node)
      if (host) params.set('host', host)
      if (node.path) params.set('path', node.path)
      if (node.flow) params.set('flow', node.flow)
      if (node.realityPublicKey) params.set('pbk', node.realityPublicKey)
      if (node.realityShortID) params.set('sid', node.realityShortID)
      if (node.fingerprint) params.set('fp', node.fingerprint)
      if (node.skipCertificateVerification) params.set('allowInsecure', '1')
      if (node.vlessEncryption) params.set('encryption', node.vlessEncryption)
      else params.set('encryption', 'none')
      return `vless://${node.uuid ?? ''}@${server}:${node.port}?${params}#${name}`
    }
    case 'trojan': {
      const params = new URLSearchParams()
      if (node.sni) params.set('sni', node.sni)
      if (node.transport && node.transport !== 'tcp') params.set('type', node.transport)
      const host = exportableTransportHost(node)
      if (host) params.set('host', host)
      if (node.path) params.set('path', node.path)
      if (node.realityPublicKey) {
        params.set('security', 'reality')
        params.set('pbk', node.realityPublicKey)
        if (node.realityShortID) params.set('sid', node.realityShortID)
        if (node.fingerprint) params.set('fp', node.fingerprint)
      }
      if (node.skipCertificateVerification) params.set('allowInsecure', '1')
      const query = params.toString()
      return `trojan://${enc(node.password ?? '')}@${server}:${node.port}${query ? `?${query}` : ''}#${name}`
    }
    case 'hysteria2': {
      const params = new URLSearchParams()
      if (node.sni) params.set('sni', node.sni)
      if (node.obfs) {
        params.set('obfs', node.obfs)
        if (node.obfsParam) params.set('obfs-password', node.obfsParam)
      }
      if (node.portHopping) params.set('mport', node.portHopping)
      if (node.skipCertificateVerification) params.set('insecure', '1')
      const query = params.toString()
      return `hy2://${enc(node.password ?? '')}@${server}:${node.port}${query ? `?${query}` : ''}#${name}`
    }
    case 'tuic': {
      const params = new URLSearchParams()
      if (node.sni) params.set('sni', node.sni)
      if (node.congestionControl) params.set('congestion_control', node.congestionControl)
      if (node.udpRelayMode) params.set('udp_relay_mode', node.udpRelayMode)
      if (node.skipCertificateVerification) params.set('allow_insecure', '1')
      const query = params.toString()
      return `tuic://${node.uuid ?? ''}:${enc(node.password ?? '')}@${server}:${node.port}${query ? `?${query}` : ''}#${name}`
    }
    case 'anytls': {
      const params = new URLSearchParams()
      if (node.sni) params.set('sni', node.sni)
      if (node.skipCertificateVerification) params.set('insecure', '1')
      if (node.idleSessionCheckInterval !== undefined) {
        params.set('idle-session-check-interval', String(node.idleSessionCheckInterval))
      }
      if (node.idleSessionTimeout !== undefined) {
        params.set('idle-session-timeout', String(node.idleSessionTimeout))
      }
      if (node.minIdleSession !== undefined) {
        params.set('min-idle-session', String(node.minIdleSession))
      }
      const query = params.toString()
      return `anytls://${enc(node.password ?? '')}@${server}:${node.port}${query ? `?${query}` : ''}#${name}`
    }
    case 'socks5': {
      const auth = node.username ? `${enc(node.username)}:${enc(node.password ?? '')}@` : ''
      return `socks5://${auth}${server}:${node.port}#${name}`
    }
    case 'http': {
      const auth = node.username ? `${enc(node.username)}:${enc(node.password ?? '')}@` : ''
      return `${node.tls ? 'https' : 'http'}://${auth}${server}:${node.port}#${name}`
    }
    case 'wireguard': {
      if (!node.wireGuardPrivateKey || !node.wireGuardPublicKey) return undefined
      const addresses = [node.wireGuardIPv4, node.wireGuardIPv6].filter(Boolean)
      if (!addresses.length) return undefined
      const params = new URLSearchParams()
      params.set('publickey', node.wireGuardPublicKey)
      params.set('address', addresses.join(','))
      params.set('allowedips', node.wireGuardAllowedIPs || '0.0.0.0/0,::/0')
      if (node.wireGuardReserved) params.set('reserved', node.wireGuardReserved)
      if (node.wireGuardPreSharedKey) params.set('presharedkey', node.wireGuardPreSharedKey)
      if (node.wireGuardMTU !== undefined) params.set('mtu', String(node.wireGuardMTU))
      if (node.wireGuardPersistentKeepalive !== undefined) {
        params.set('keepalive', String(node.wireGuardPersistentKeepalive))
      }
      if (node.wireGuardDNS) params.set('dns', node.wireGuardDNS)
      // AmneziaWG 的握手参数用同一个 URI 查询串表达，丢掉后节点会退化成普通 WireGuard。
      for (const key of ['jc', 'jmin', 'jmax', 's1', 's2', 's3', 'h1', 'h2', 'h3', 'h4'] as const) {
        const value = node.wireGuardAmnezia?.[key]
        if (value !== undefined) params.set(key, String(value))
      }
      return `wireguard://${enc(node.wireGuardPrivateKey)}@${server}:${node.port}?${params.toString()}#${name}`
    }
    case 'mieru': {
      if (!node.username || !node.password) return undefined
      const options = node.mieru ?? { transport: 'TCP' as const }
      const params = new URLSearchParams()
      params.set('profile', 'default')
      params.set('port', options.portRange ?? String(node.port))
      params.set('protocol', options.transport)
      if (options.multiplexing) params.set('multiplexing', options.multiplexing)
      if (options.handshakeMode) params.set('handshake-mode', options.handshakeMode)
      if (options.trafficPattern) params.set('traffic-pattern', options.trafficPattern)
      return `mierus://${enc(node.username)}:${enc(node.password)}@${server}?${params.toString()}#${name}`
    }
    default:
      // snell / hysteria1 / ssh … have no portable URI form here.
      return undefined
  }
}

/** 单个节点的标准分享 URI；不同于订阅列表，允许 SIP003 / ShadowTLS 插件。 */
export function canonicalNodeURI(node: ProxyNode, displayName = node.name): string | undefined {
  return nodeURI(node, displayName, undefined, true)
}

export function generateBase64Subscription(
  nodes: ProxyNode[],
  options: OutputOptions = {},
): { text: string; skipped: number } {
  const usable = nodes.filter((n) => !n.isSubscriptionMetadata)
  const uris: string[] = []
  let skipped = 0
  for (const node of usable) {
    let uri = nodeURI(node, options.nameForNode?.(node) ?? node.name, options.target)
    if (uri && options.target === 'anywhere') uri = anywhereLink(uri, node)
    if (uri) uris.push(uri)
    else skipped += 1
  }
  return { text: encodeBase64String(uris.join('\n')), skipped }
}
