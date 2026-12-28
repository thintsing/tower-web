// Target-specific node capabilities ported from the iOS app's
// ConfigurationGenerator.swift. These checks keep Tower from emitting a
// configuration that a client accepts but can never connect with.
import type { ClientTarget, ProxyKind, ProxyNode } from '../models/types'
import { splitVLESSEncryption, surgeAcceptsTrustTunnelAuthKey, surgeAcceptsVLESS, surgeAcceptsVLESSEncryption, type SurgeTier } from './surgeCapabilities'

const MIHOMO_TARGETS = new Set<ClientTarget>([
  'clash-verge', 'clashmac', 'flclash', 'mihomo-party', 'clash-mi', 'clash-apple',
])

const SHADOWROCKET_TARGETS = new Set<ClientTarget>(['shadowrocket', 'karing'])

const V2RAY_PLUGIN_TARGETS = new Set<ClientTarget>([
  'clash', 'clash-verge', 'clashmac', 'flclash', 'mihomo-party', 'clash-mi',
  'clash-apple', 'karing', 'shadowrocket', 'quanx', 'hiddify', 'sing-box',
])

const MIHOMO_LEGACY = [
  'rc4', 'rc4-md5', 'aes-128-cfb', 'aes-192-cfb', 'aes-256-cfb',
  'aes-128-ctr', 'aes-192-ctr', 'aes-256-ctr', 'salsa20', 'chacha20', 'chacha20-ietf',
]
const LOON_EXTRA_LEGACY = [
  'bf-cfb', 'camellia-128-cfb', 'camellia-192-cfb', 'camellia-256-cfb',
  'cast5-cfb', 'des-cfb', 'idea-cfb', 'rc2-cfb', 'seed-cfb',
]
const AEAD = [
  'aes-128-gcm', 'aes-192-gcm', 'aes-256-gcm',
  'chacha20-ietf-poly1305', 'xchacha20-ietf-poly1305',
]
const AES_2022 = ['2022-blake3-aes-128-gcm', '2022-blake3-aes-256-gcm']

const SHADOWSOCKS_CIPHERS: Partial<Record<ClientTarget, Set<string>>> = {
  surge: new Set([...MIHOMO_LEGACY, ...AEAD, ...AES_2022, 'none']),
  'surge-mac': new Set([...MIHOMO_LEGACY, ...AEAD, ...AES_2022, 'none']),
  loon: new Set([...MIHOMO_LEGACY, ...LOON_EXTRA_LEGACY, ...AEAD, ...AES_2022]),
  quanx: new Set([
    ...MIHOMO_LEGACY, ...AEAD, ...AES_2022,
    'none', 'rc4-md5-6', 'bf-cfb', 'cast5-cfb', 'des-cfb', 'rc2-cfb',
  ]),
  egern: new Set([
    ...MIHOMO_LEGACY, ...LOON_EXTRA_LEGACY, ...AES_2022,
    '2022-blake3-chacha20-poly1305', 'aes-128-gcm', 'aes-256-gcm',
    'chacha20-ietf-poly1305', 'chacha20-poly1305', 'none', 'table',
  ]),
  clash: new Set([
    ...AEAD, ...AES_2022, 'rc4-md5', 'chacha20-ietf', 'xchacha20',
    'aes-128-cfb', 'aes-192-cfb', 'aes-256-cfb',
    'aes-128-ctr', 'aes-192-ctr', 'aes-256-ctr',
  ]),
}

export function mihomoTarget(target: ClientTarget | undefined): boolean {
  return !!target && MIHOMO_TARGETS.has(target)
}

function normalizedCipher(node: ProxyNode): string {
  return (node.cipher ?? '').trim().toLowerCase()
}

/** Empty cipher is written as aes-256-gcm, which every target supports. */
export function shadowsocksCipherSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (node.kind !== 'ss' || !target) return true
  const allowed = SHADOWSOCKS_CIPHERS[target]
  if (!allowed) return true
  const cipher = normalizedCipher(node)
  return !cipher || allowed.has(cipher)
}

/** Stash v1–3、mihomo v1–5（Clash App v1–6）、sing-box 4/5，且 v6 不带 obfs。 */
export function snellVersionSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (node.kind !== 'snell') return true
  // Pharos Pro 没有宣布 Snell 支持，写入会得到无法加载的配置。
  if (target === 'pharos') return false
  const version = node.version ?? (target === 'clash' ? 1 : 4)
  const obfs = (node.obfs ?? '').trim().toLowerCase()
  // Snell v6 不支持 obfs（Surge 手册），带混淆的 v6 节点导出后连不上。
  if (version >= 6 && obfs && obfs !== 'none') return false
  if (target === 'clash') return version >= 1 && version <= 3
  if (target && MIHOMO_TARGETS.has(target)) {
    // v6 需要 mihomo 1.19.34：Clash App 1.0.18+、FlClash 0.9.4+、
    // Clash Party 2.0.5+ 已经带上，其余内核遇到 version: 6 会整份配置加载失败。
    const newest = ['clash-apple', 'flclash', 'mihomo-party'].includes(target) ? 6 : 5
    if (version < 1 || version > newest) return false
    if (version === 6) {
      // clash.md：v6 没有 HTTP/TLS obfs，PSK 必须是 12–255 字节；
      // mihomo 1.19.34 对两者都会让整份配置校验失败。
      const pskBytes = new TextEncoder().encode(node.password ?? '').length
      return pskBytes >= 12 && pskBytes <= 255
    }
    return true
  }
  if (target === 'sing-box') {
    if (![4, 5].includes(version)) return false
    return !obfs || obfs === 'none' || obfs === 'http'
  }
  if (target === 'loon') {
    // Loon 3.5.4 (build 1017) 只接受显式的 v4 / v5，obfs 只有 none / http。
    if (node.version !== 4 && node.version !== 5) return false
    if (obfs && obfs !== 'none' && obfs !== 'http') return false
    if (node.obfsParam && /[\s,"'\\#;]/.test(node.obfsParam)) return false
    return true
  }
  if (target === 'egern') {
    // Egern 2.22 新增 Snell v6；拒绝 v4/v5 + TLS obfs（服务端本来就只支持 HTTP）。
    if (version < 1 || version > 6) return false
    if ([4, 5].includes(version) && obfs === 'tls') return false
    return true
  }
  return true
}

const EGERN_SSR_METHODS = new Set([
  'none', 'dummy', 'rc4-md5', 'aes-128-cfb', 'aes-192-cfb', 'aes-256-cfb',
  'aes-128-ctr', 'aes-192-ctr', 'aes-256-ctr', 'chacha20', 'chacha20-ietf', 'xchacha20',
])
const EGERN_SSR_PROTOCOLS = new Set([
  'origin', 'auth_sha1_v4', 'auth_aes128_md5', 'auth_aes128_sha1', 'auth_chain_a', 'auth_chain_b',
])
const EGERN_SSR_OBFS = new Set([
  'plain', 'http_simple', 'http_post', 'random_head',
  'tls1.2_ticket_auth', 'tls1.2_ticket_fastauth',
])

/** Egern 2.21 的 SSR 加密方式白名单；空值按 none，其余非流加密别名拒绝。 */
export function egernSSRMethod(node: ProxyNode): string | undefined {
  const cipher = normalizedCipher(node)
  if (!cipher) return undefined
  const method = cipher === 'plain' ? 'none' : cipher
  return EGERN_SSR_METHODS.has(method) ? method : undefined
}

/** Egern 2.21 的 SSR 只支持流加密和这批 protocol / obfs 插件。 */
export function egernAcceptsShadowsocksR(node: ProxyNode): boolean {
  if (node.kind !== 'ssr' || !egernSSRMethod(node)) return false
  const allowed = (value: string | undefined, set: Set<string>) => {
    const normalized = (value ?? '').trim().toLowerCase()
    return !normalized || set.has(normalized)
  }
  return allowed(node.protocolName, EGERN_SSR_PROTOCOLS)
    && allowed(node.obfs, EGERN_SSR_OBFS)
}

/** Xray VLESS encryption is only verified on mihomo-family targets, Surge betas, Loon 3.5.4 and Egern 2.22. */
export function vlessEncryptionSupported(
  node: ProxyNode,
  target?: ClientTarget,
  surgeTier?: SurgeTier,
): boolean {
  if (node.kind !== 'vless' || !node.vlessEncryption) return true
  if (target === 'surge' || target === 'surge-mac') {
    return !!surgeTier && surgeTier >= 2 && surgeAcceptsVLESSEncryption(node.vlessEncryption)
  }
  if (target === 'loon') return !!splitVLESSEncryption(node.vlessEncryption)
  // Egern 2.22 与 Shadowrocket 2.2.81+ 读取同一份 Xray client 字符串。
  if (target === 'egern' || target === 'shadowrocket') return surgeAcceptsVLESSEncryption(node.vlessEncryption)
  return !target || MIHOMO_TARGETS.has(target)
}

const SURFBOARD_KINDS = new Set<ProxyKind>([
  'ss', 'vmess', 'vless', 'trojan', 'hysteria2', 'tuic',
  'wireguard', 'anytls', 'snell', 'socks5', 'http',
])

/** Surfboard 手册列出的 Shadowsocks 加密方式；空值按 aes-256-gcm 处理。 */
const SURFBOARD_CIPHERS = new Set([
  'none',
  '2022-blake3-aes-128-gcm', '2022-blake3-aes-256-gcm',
  'aes-128-gcm', 'aes-192-gcm', 'aes-256-gcm',
  'chacha20-ietf-poly1305', 'xchacha20-ietf-poly1305',
  'rc4', 'rc4-md5', 'aes-128-cfb', 'aes-192-cfb', 'aes-256-cfb',
  'aes-128-ctr', 'aes-192-ctr', 'aes-256-ctr', 'bf-cfb',
  'camellia-128-cfb', 'camellia-192-cfb', 'camellia-256-cfb',
  'salsa20', 'chacha20', 'chacha20-ietf',
])

/**
 * Surfboard 读 Surge 配置，但手册覆盖的代理比 Surge 少：SSH / TrustTunnel /
 * MASQUE 未知类型会让整份配置导入失败，VMess / Trojan 只支持 WebSocket，
 * SS 不写 ShadowTLS，Snell 支持 1–6（v6 要求 PSK 12–255 字节），WireGuard
 * 必须带 dns-server / mtu 且没有保留字节。未知节点跳过并计数，而不是交给
 * Surfboard 猜。
 */
export function surfboardNodeSupported(node: ProxyNode): boolean {
  if (!SURFBOARD_KINDS.has(node.kind)) return false
  switch (node.kind) {
    case 'vmess':
    case 'trojan':
      return (node.transport ?? '').toLowerCase() !== 'httpupgrade'
    case 'ss': {
      if (node.shadowTLS || node.plugin === 'shadow-tls') return false
      const cipher = normalizedCipher(node)
      return !cipher || SURFBOARD_CIPHERS.has(cipher)
    }
    case 'snell': {
      if (node.shadowTLS || node.plugin === 'shadow-tls') return false
      const version = node.version ?? 1
      if (version < 1 || version > 6) return false
      // Surfboard 没声明 v6 的 mode 字段；非默认模式跳过而不是写未知键。
      if (version === 6 && node.snellMode) return false
      if (version !== 6) return true
      const pskBytes = new TextEncoder().encode(node.password ?? '').length
      return pskBytes >= 12 && pskBytes <= 255
    }
    case 'wireguard': {
      const reserved = (node.wireGuardReserved ?? '').replace(/[[\]\s"']/g, '')
      return !reserved && !!(node.wireGuardDNS ?? '').trim() && node.wireGuardMTU !== undefined
    }
    default:
      return true
  }
}

/** AmneziaWG 握手参数由 mihomo 1.19.19+ 内核表达；Stash / sing-box / Surge 跳过。 */
export function amneziaWGSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (!node.wireGuardAmnezia) return true
  return mihomoTarget(target)
}

/**
 * mieru：Loon 3.5.4 只支持 TCP 传输；Quantumult X 的 sample.conf 只支持
 * 纯 TCP，且没有 traffic-pattern 字段，CSV 字段里也不能出现分隔符。
 */
export function mieruSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (node.kind !== 'mieru') return true
  const transport = node.mieru?.transport ?? 'TCP'
  if (target === 'loon') return transport === 'TCP'
  if (target === 'quanx') {
    const username = node.username ?? ''
    const password = node.password ?? ''
    return transport === 'TCP'
      && node.mieru?.trafficPattern == null
      && !LOON_DELIMITERS.test(username)
      && !LOON_DELIMITERS.test(password)
  }
  return true
}

function hasShadowTLS(node: ProxyNode): boolean {
  return !!node.shadowTLS || node.plugin === 'shadow-tls'
}

/** Ordinary SS-over-TLS is only expressible by Shadowrocket/Karing/QuanX. */
export function nativeShadowsocksTLSSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (node.kind !== 'ss' || !node.tls) return true
  if (node.plugin || node.obfs) return true
  return !!target && (SHADOWROCKET_TARGETS.has(target) || target === 'quanx')
}

const LOON_DELIMITERS = /[\s,"'\\#;]/

export function hysteria2ObfsType(node: ProxyNode): { type: string; password: string } | undefined {
  if (node.kind !== 'hysteria2' || !node.obfs) return undefined
  return { type: node.obfs.toLowerCase(), password: node.obfsParam ?? '' }
}

/**
 * Surge/Loon/Shadowrocket only expose Salamander by name. Writing an unknown
 * obfuscator as Salamander would hand the password to the wrong protocol.
 */
export function hysteria2ObfsSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (node.kind !== 'hysteria2') return true
  const obfs = hysteria2ObfsType(node)
  if (!obfs) return true
  // QuanX 1.9.0 只认 salamander / gecko 两种混淆器，密码键名由类型决定；
  // Sub-Store 的 QuanX 生成器同样拒绝少于 4 字节的混淆密码。
  if (target === 'quanx') {
    if (!['salamander', 'gecko'].includes(obfs.type)) return false
    return new TextEncoder().encode(obfs.password).length >= 4
  }
  // Surge 的 Salamander 参数目前只在 Mac 版文档中出现；iOS 版写入未知参数
  // 会得到无法加载的策略，因此 iOS 目标宁可跳过该节点。
  if (target === 'surge') return false
  if (target && ['surge-mac', 'shadowrocket', 'loon'].includes(target)) {
    // Loon 3.5.4 新增 Gecko；Surge / Shadowrocket 仍只有 Salamander。
    const allowed = target === 'loon' ? ['salamander', 'gecko'] : ['salamander']
    if (!allowed.includes(obfs.type)) return false
    if (target === 'loon' && LOON_DELIMITERS.test(obfs.password)) return false
    if (target === 'surge-mac' && (obfs.password.includes(',') || /[\r\n]/.test(obfs.password))) return false
  }
  return true
}

/** Official sing-box/Hiddify SOCKS has no TLS field; dropping TLS changes the protocol. */
export function socksTLSSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (node.kind !== 'socks5') return true
  if (!node.tls && !node.realityPublicKey) return true
  return target !== 'sing-box' && target !== 'hiddify'
}

/**
 * ShadowTLS is a two-layer protocol: outer SS password plus inner TLS
 * credentials. Every target below can carry it, but each has a different
 * version / pin / credential constraint.
 */
export function shadowTLSSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (!hasShadowTLS(node)) return true
  const options = node.shadowTLS
  if (node.plugin !== 'shadow-tls' || !options) return false
  if (options.version < 1 || options.version > 3) return false
  if (!options.host || /[\s,]/.test(options.host)) return false
  if (options.version !== 1 && !options.password) return false
  if (node.transport || node.tls) return false
  if (node.certificateFingerprint) return false
  if (node.kind === 'snell') {
    // Surge 用同名 shadow-tls-* 字段把 Snell 包进 ShadowTLS；
    // 其它客户端没有这种写法，必须跳过而不是导出成裸 Snell。
    if (target !== 'surge' && target !== 'surge-mac') return false
    const obfs = (node.obfs ?? '').trim().toLowerCase()
    return !obfs || obfs === 'none'
  }
  if (node.kind !== 'ss' || node.obfs) return false
  if (!target) return false
  if (MIHOMO_TARGETS.has(target)) return !options.skipCertificateVerification
  if (target === 'clash') return options.version >= 2 && !node.fingerprint
  if (target === 'surge' || target === 'surge-mac') {
    return options.version >= 2
      && !options.skipCertificateVerification
      && !node.fingerprint
      && normalizedCipher(node) !== '2022-blake3-chacha20-poly1305'
  }
  if (target === 'shadowrocket') {
    return options.version === 3
      && !options.skipCertificateVerification
      && !node.fingerprint
  }
  if (target === 'loon') {
    return options.version >= 2
      && !options.skipCertificateVerification
      && !node.fingerprint
      && !LOON_DELIMITERS.test(options.password)
      && !LOON_DELIMITERS.test(options.host)
  }
  if (target === 'egern') {
    return options.version === 3
      && !options.skipCertificateVerification
      && !node.fingerprint
  }
  if (target === 'sing-box' || target === 'hiddify') return node.udpRelayEnabled !== true
  return false
}

/** Only WebSocket mode is modelled; other plugins must be skipped, not flattened. */
export function v2rayPluginSupported(node: ProxyNode, target?: ClientTarget): boolean {
  if (node.plugin !== 'v2ray-plugin') return true
  if (!target || (node.transport ?? 'tcp').toLowerCase() !== 'ws') return false
  if (!V2RAY_PLUGIN_TARGETS.has(target)) return false
  if (target === 'quanx' && node.pluginMux !== false) return false
  return true
}

/**
 * 带 client-random-auth-key 的 TrustTunnel 只能由 Surge / Surge Mac 完整写出；
 * 其他客户端丢弃密钥后服务器会拒绝连接，因此跳过节点。Surge 正式版已支持该字段，
 * 不再依赖测试版档位。
 */
export function trustTunnelAuthKeySupported(
  node: ProxyNode,
  target?: ClientTarget,
): boolean {
  if (node.kind !== 'trusttunnel' || !node.trustTunnel?.clientRandomAuthKey) return true
  if (target !== 'surge' && target !== 'surge-mac') return false
  return surgeAcceptsTrustTunnelAuthKey(node)
}

/**
 * Common gate used by every text / sing-box writer. It covers the checks that
 * are independent of a client's transport/format implementation.
 */
export function nodeSupportedForTarget(
  node: ProxyNode,
  target?: ClientTarget,
  surgeTier?: SurgeTier,
): boolean {
  if (node.kind === 'vless' && (target === 'surge' || target === 'surge-mac')) {
    if (!surgeTier || !surgeAcceptsVLESS(node, surgeTier)) return false
  }
  return shadowsocksCipherSupported(node, target)
    && snellVersionSupported(node, target)
    && vlessEncryptionSupported(node, target, surgeTier)
    && nativeShadowsocksTLSSupported(node, target)
    && shadowTLSSupported(node, target)
    && v2rayPluginSupported(node, target)
    && hysteria2ObfsSupported(node, target)
    && socksTLSSupported(node, target)
    && amneziaWGSupported(node, target)
    && mieruSupported(node, target)
    // Loon 只有 VMess / VLESS / Trojan / AnyTLS 接受 Reality 字段；
    // SOCKS5 / HTTP 带上 public-key 导出后连不上，宁可跳过并计数。
    && !(target === 'loon' && !!node.realityPublicKey && (node.kind === 'socks5' || node.kind === 'http'))
    // Surge 只在 VLESS 上表达 REALITY；其他类型带上公钥会退化成普通 TLS。
    && !((target === 'surge' || target === 'surge-mac') && !!node.realityPublicKey && node.kind !== 'vless')
    // V2Box 的 VMess JSON 链接没有 REALITY 公钥字段。
    && !(target === 'v2box' && node.kind === 'vmess' && !!node.realityPublicKey)
    && trustTunnelAuthKeySupported(node, target)
    && (node.kind !== 'ssr' || target !== 'egern' || egernAcceptsShadowsocksR(node))
}

/** 节点实际承载在哪种传输层上；用于选择更合适的测速方式。 */
export type NodeTransportLayer = 'tcp' | 'udp' | 'quic'
export type UdpForwardingSupport = 'supported' | 'unsupported' | 'unknown'

export interface NodeTransportCapability {
  transport: NodeTransportLayer
  udpForwarding: UdpForwardingSupport
  /**
   * 自动测速建议：TCP 承载用 TCP 握手；UDP / QUIC 承载只能用 ICMP 做近似。
   * 这不是 UDP RTT，UI 必须按“近似值”展示。
   */
  probeMethod: 'tcp' | 'icmp'
}

function protocolTransport(node: ProxyNode): NodeTransportLayer {
  const transport = (node.transport ?? '').toLowerCase()
  if (transport === 'quic') return 'quic'
  switch (node.kind) {
    case 'hysteria':
    case 'hysteria2':
    case 'tuic':
      return 'quic'
    case 'wireguard':
      return 'udp'
    case 'mieru':
      return node.mieru?.transport === 'UDP' ? 'udp' : 'tcp'
    case 'trusttunnel':
      return node.trustTunnel?.quic ? 'quic' : 'tcp'
    case 'masque':
      if (node.masque?.mode === 'basicConnectIP') {
        return node.masque.httpVersion === 1 || node.masque.httpVersion === 2 ? 'tcp' : 'quic'
      }
      return node.masque?.network && node.masque.network.toLowerCase() !== 'quic' ? 'tcp' : 'quic'
    default:
      return 'tcp'
  }
}

function protocolUdpForwarding(node: ProxyNode): UdpForwardingSupport {
  switch (node.kind) {
    case 'http':
    case 'ssh':
      return 'unsupported'
    case 'ssr':
    case 'trusttunnel':
      return 'unknown'
    case 'snell':
      return (node.version ?? 4) >= 3 ? 'supported' : 'unsupported'
    case 'ss':
      // SIP003 插件只承诺 TCP 转发；没有显式声明时不冒充支持 UDP。
      return node.plugin ? 'unknown' : 'supported'
    case 'vmess':
    case 'vless':
    case 'trojan':
    case 'anytls':
    case 'hysteria':
    case 'hysteria2':
    case 'tuic':
    case 'wireguard':
    case 'masque':
    case 'socks5':
      return 'supported'
    case 'mieru':
      return node.udpRelayEnabled === false ? 'unsupported' : 'supported'
    default:
      return 'unknown'
  }
}

export function nodeTransportCapability(node: ProxyNode): NodeTransportCapability {
  const transport = protocolTransport(node)
  const explicitUdp = node.udpRelayEnabled
  const udpForwarding = explicitUdp === true
    ? 'supported'
    : explicitUdp === false
      ? 'unsupported'
      : protocolUdpForwarding(node)
  return {
    transport,
    udpForwarding,
    probeMethod: transport === 'tcp' ? 'tcp' : 'icmp',
  }
}
