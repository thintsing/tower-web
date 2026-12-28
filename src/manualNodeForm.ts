// 自有节点手动表单：把逐协议字段转换回 ProxyNode。
// 只负责表单数据与校验；不依赖 React，便于自检和后续复用。
import { isValidTrustTunnelAuthKey, PROXY_KIND_TITLES, type ProxyKind, type ProxyNode, type ShadowTLSOptions } from './models/types'
import { snellModeValue } from './parser/util'
import { newID } from './util/browser'

export interface ManualNodeDraft {
  kind: ProxyKind
  name: string
  server: string
  port: string
  /** VMess / VLESS / TUIC 的 UUID，其它协议的密码或 PSK。 */
  secret: string
  /** TUIC 的密码；TrustTunnel / SSH / SOCKS / HTTP 也复用。 */
  password: string
  username: string
  cipher: string
  transport: string
  tls: boolean
  sni: string
  hostHeader: string
  path: string
  alpn: string
  fingerprint: string
  certificateFingerprint: string
  flow: string
  vlessEncryption: string
  realityPublicKey: string
  realityShortID: string
  /** REALITY 服务器要求 X25519MLKEM768；仅 mihomo 目标写出。 */
  realityMLKEM: boolean
  /**
   * 表单没有 ShadowTLS 输入项；编辑 SS / Snell 包装节点时原样保留，
   * 否则一次保存就会丢掉包装层和 UDP / fingerprint。
   */
  shadowTLS?: ShadowTLSOptions
  shadowTLSUDPRelay?: boolean
  shadowTLSFingerprint?: string
  skipCertificateVerification: boolean
  alterID: string
  protocolName: string
  protocolParam: string
  obfs: string
  obfsParam: string
  version: string
  /** Snell v6 模式；空值表示 default。 */
  snellMode: string
  congestionControl: string
  udpRelayMode: string
  portHopping: string
  upMbps: string
  downMbps: string
  wireGuardPrivateKey: string
  wireGuardPublicKey: string
  wireGuardPreSharedKey: string
  wireGuardIPv4: string
  wireGuardIPv6: string
  wireGuardAllowedIPs: string
  wireGuardReserved: string
  wireGuardMTU: string
  wireGuardPersistentKeepalive: string
  wireGuardDNS: string
  /** AmneziaWG 握手混淆参数；留空表示普通 WireGuard。 */
  amneziaJC: string
  amneziaJMin: string
  amneziaJMax: string
  amneziaS1: string
  amneziaS2: string
  amneziaS3: string
  amneziaH1: string
  amneziaH2: string
  amneziaH3: string
  amneziaH4: string
  quic: boolean
  trustTunnelAuthKey: string
  /** mieru 传输协议：TCP 或 UDP；Loon / QuanX 只支持 TCP。 */
  mieruTransport: 'TCP' | 'UDP'
  udpRelayEnabled: boolean
  idleSessionCheckInterval: string
  idleSessionTimeout: string
  minIdleSession: string
  sshHostKeys: string
  /** MASQUE 的两套方言：mihomo 密钥 CONNECT-IP / sing-box basic CONNECT-IP。 */
  masqueMode: 'keyConnectIP' | 'basicConnectIP'
  masquePrivateKey: string
  masquePublicKey: string
  masqueIPv4: string
  masqueIPv6: string
  masqueNetwork: string
  masqueHTTPVersion: string
  masqueDisableVersionFallback: boolean
  masqueMTU: string
  masqueDNS: string
  masqueRemoteDNSResolve: boolean
  masqueHeaders: string
  masqueCertificate: string
}

export const MANUAL_FORM_KINDS: ProxyKind[] = [
  'ss', 'vmess', 'vless', 'trojan', 'hysteria2', 'tuic', 'anytls',
  'ssr', 'hysteria', 'snell', 'socks5', 'http', 'wireguard', 'ssh', 'trusttunnel', 'masque', 'mieru',
]

const TLS_REQUIRED: ProxyKind[] = ['trojan', 'hysteria', 'hysteria2', 'tuic', 'anytls', 'trusttunnel']

const DEFAULTS: Partial<Record<ProxyKind, Partial<ManualNodeDraft>>> = {
  ss: { cipher: 'aes-256-gcm', udpRelayEnabled: true },
  ssr: { cipher: 'aes-256-cfb', protocolName: 'origin', obfs: 'plain' },
  vmess: { cipher: 'auto', alterID: '0', transport: 'tcp' },
  vless: { transport: 'tcp', tls: true, fingerprint: 'chrome' },
  trojan: { tls: true, transport: 'tcp' },
  hysteria: { tls: true, upMbps: '50', downMbps: '100', protocolName: 'udp' },
  hysteria2: { tls: true },
  tuic: { tls: true, udpRelayEnabled: true },
  anytls: { tls: true, idleSessionCheckInterval: '30', idleSessionTimeout: '30', minIdleSession: '0' },
  snell: { version: '4' },
  wireguard: {
    wireGuardAllowedIPs: '0.0.0.0/0,::/0',
    wireGuardMTU: '1280',
    wireGuardPersistentKeepalive: '25',
  },
  ssh: { port: '22' },
  trusttunnel: { tls: true, quic: true },
  masque: { masqueMode: 'basicConnectIP', masqueHTTPVersion: '3', masqueMTU: '1280' },
  mieru: { mieruTransport: 'TCP' },
}

export function emptyManualDraft(kind: ProxyKind = 'ss'): ManualNodeDraft {
  return {
    kind,
    name: '',
    server: '',
    port: kind === 'ssh' ? '22' : '',
    secret: '',
    password: '',
    username: '',
    cipher: '',
    transport: '',
    tls: false,
    sni: '',
    hostHeader: '',
    path: '',
    alpn: '',
    fingerprint: '',
    certificateFingerprint: '',
    flow: '',
    vlessEncryption: '',
    realityPublicKey: '',
    realityShortID: '',
    realityMLKEM: false,
    skipCertificateVerification: false,
    alterID: '',
    protocolName: '',
    protocolParam: '',
    obfs: '',
    obfsParam: '',
    version: '',
    snellMode: '',
    congestionControl: '',
    udpRelayMode: '',
    portHopping: '',
    upMbps: '',
    downMbps: '',
    wireGuardPrivateKey: '',
    wireGuardPublicKey: '',
    wireGuardPreSharedKey: '',
    wireGuardIPv4: '',
    wireGuardIPv6: '',
    wireGuardAllowedIPs: '',
    wireGuardReserved: '',
    wireGuardMTU: '',
    wireGuardPersistentKeepalive: '',
    wireGuardDNS: '',
    amneziaJC: '',
    amneziaJMin: '',
    amneziaJMax: '',
    amneziaS1: '',
    amneziaS2: '',
    amneziaS3: '',
    amneziaH1: '',
    amneziaH2: '',
    amneziaH3: '',
    amneziaH4: '',
    quic: false,
    trustTunnelAuthKey: '',
    mieruTransport: 'TCP',
    udpRelayEnabled: false,
    idleSessionCheckInterval: '',
    idleSessionTimeout: '',
    minIdleSession: '',
    sshHostKeys: '',
    masqueMode: 'basicConnectIP',
    masquePrivateKey: '',
    masquePublicKey: '',
    masqueIPv4: '',
    masqueIPv6: '',
    masqueNetwork: '',
    masqueHTTPVersion: '3',
    masqueDisableVersionFallback: false,
    masqueMTU: '',
    masqueDNS: '',
    masqueRemoteDNSResolve: false,
    masqueHeaders: '',
    masqueCertificate: '',
    ...DEFAULTS[kind],
  }
}

/** 切换协议时保留名称 / 服务器 / 端口，重置协议专属字段。 */
export function applyManualKind(draft: ManualNodeDraft, kind: ProxyKind): ManualNodeDraft {
  return {
    ...emptyManualDraft(kind),
    name: draft.name,
    server: draft.server,
    port: draft.port || (kind === 'ssh' ? '22' : ''),
  }
}

export function manualDraftFromNode(node: ProxyNode): ManualNodeDraft {
  const secret = node.kind === 'vmess' || node.kind === 'vless' || node.kind === 'tuic'
    ? node.uuid ?? ''
    : node.password ?? ''
  return {
    ...emptyManualDraft(node.kind),
    name: node.name,
    server: node.server,
    port: String(node.port),
    secret,
    password: node.password ?? '',
    username: node.username ?? '',
    cipher: node.cipher ?? '',
    transport: node.transport ?? '',
    tls: node.tls,
    sni: node.sni ?? '',
    hostHeader: node.hostHeader ?? '',
    path: node.path ?? '',
    alpn: node.alpn ?? '',
    fingerprint: node.fingerprint ?? '',
    certificateFingerprint: node.certificateFingerprint ?? '',
    flow: node.flow ?? '',
    vlessEncryption: node.vlessEncryption ?? '',
    realityPublicKey: node.realityPublicKey ?? '',
    realityShortID: node.realityShortID ?? '',
    realityMLKEM: node.realitySupportsX25519MLKEM768 === true,
    shadowTLS: node.shadowTLS,
    shadowTLSUDPRelay: node.shadowTLS ? node.udpRelayEnabled : undefined,
    shadowTLSFingerprint: node.shadowTLS ? node.fingerprint : undefined,
    skipCertificateVerification: node.skipCertificateVerification,
    alterID: node.alterID !== undefined ? String(node.alterID) : '',
    protocolName: node.protocolName ?? '',
    protocolParam: node.protocolParam ?? '',
    obfs: node.obfs ?? '',
    obfsParam: node.obfsParam ?? '',
    version: node.version !== undefined ? String(node.version) : '',
    snellMode: node.snellMode ?? '',
    congestionControl: node.congestionControl ?? '',
    udpRelayMode: node.udpRelayMode ?? '',
    portHopping: node.portHopping ?? '',
    upMbps: node.upMbps !== undefined ? String(node.upMbps) : '',
    downMbps: node.downMbps !== undefined ? String(node.downMbps) : '',
    wireGuardPrivateKey: node.wireGuardPrivateKey ?? '',
    wireGuardPublicKey: node.wireGuardPublicKey ?? '',
    wireGuardPreSharedKey: node.wireGuardPreSharedKey ?? '',
    wireGuardIPv4: node.wireGuardIPv4 ?? '',
    wireGuardIPv6: node.wireGuardIPv6 ?? '',
    wireGuardAllowedIPs: node.wireGuardAllowedIPs ?? '',
    wireGuardReserved: node.wireGuardReserved ?? '',
    wireGuardMTU: node.wireGuardMTU !== undefined ? String(node.wireGuardMTU) : '',
    wireGuardPersistentKeepalive: node.wireGuardPersistentKeepalive !== undefined
      ? String(node.wireGuardPersistentKeepalive)
      : '',
    wireGuardDNS: node.wireGuardDNS ?? '',
    amneziaJC: node.wireGuardAmnezia?.jc !== undefined ? String(node.wireGuardAmnezia.jc) : '',
    amneziaJMin: node.wireGuardAmnezia?.jmin !== undefined ? String(node.wireGuardAmnezia.jmin) : '',
    amneziaJMax: node.wireGuardAmnezia?.jmax !== undefined ? String(node.wireGuardAmnezia.jmax) : '',
    amneziaS1: node.wireGuardAmnezia?.s1 !== undefined ? String(node.wireGuardAmnezia.s1) : '',
    amneziaS2: node.wireGuardAmnezia?.s2 !== undefined ? String(node.wireGuardAmnezia.s2) : '',
    amneziaS3: node.wireGuardAmnezia?.s3 !== undefined ? String(node.wireGuardAmnezia.s3) : '',
    amneziaH1: node.wireGuardAmnezia?.h1 !== undefined ? String(node.wireGuardAmnezia.h1) : '',
    amneziaH2: node.wireGuardAmnezia?.h2 !== undefined ? String(node.wireGuardAmnezia.h2) : '',
    amneziaH3: node.wireGuardAmnezia?.h3 !== undefined ? String(node.wireGuardAmnezia.h3) : '',
    amneziaH4: node.wireGuardAmnezia?.h4 !== undefined ? String(node.wireGuardAmnezia.h4) : '',
    quic: node.trustTunnel?.quic ?? false,
    trustTunnelAuthKey: node.trustTunnel?.clientRandomAuthKey ?? '',
    mieruTransport: node.mieru?.transport ?? 'TCP',
    udpRelayEnabled: node.udpRelayEnabled ?? false,
    idleSessionCheckInterval: node.idleSessionCheckInterval !== undefined
      ? String(node.idleSessionCheckInterval)
      : '',
    idleSessionTimeout: node.idleSessionTimeout !== undefined ? String(node.idleSessionTimeout) : '',
    minIdleSession: node.minIdleSession !== undefined ? String(node.minIdleSession) : '',
    sshHostKeys: (node.ssh?.hostKeys ?? []).join('\n'),
    masqueMode: node.masque?.mode ?? 'basicConnectIP',
    masquePrivateKey: node.masque?.privateKey ?? '',
    masquePublicKey: node.masque?.publicKey ?? '',
    masqueIPv4: node.masque?.ipv4 ?? '',
    masqueIPv6: node.masque?.ipv6 ?? '',
    masqueNetwork: node.masque?.network ?? '',
    masqueHTTPVersion: node.masque?.httpVersion !== undefined ? String(node.masque.httpVersion) : '3',
    masqueDisableVersionFallback: node.masque?.disableVersionFallback ?? false,
    masqueMTU: node.masque?.mtu !== undefined ? String(node.masque.mtu) : '1280',
    masqueDNS: (node.masque?.dns ?? []).join(', '),
    masqueRemoteDNSResolve: node.masque?.remoteDNSResolve ?? false,
    masqueHeaders: node.masque?.headers ? JSON.stringify(node.masque.headers) : '',
    masqueCertificate: (node.masque?.certificate ?? []).join('\n'),
  }
}

function required(value: string, label: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new Error(`请填写${label}`)
  return trimmed
}

function optional(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed || undefined
}

function numberOrUndefined(value: string, label: string, min = 0, max = Number.MAX_SAFE_INTEGER): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${label}必须是 ${min} 到 ${max} 之间的整数`)
  }
  return parsed
}

function hostKeyList(value: string): string[] {
  return value.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean)
}

export function buildManualNode(draft: ManualNodeDraft, existing?: ProxyNode): ProxyNode {
  const kind = draft.kind
  const server = required(draft.server, '服务器地址').trim()
  if (server.includes('://') || /[\s,/\\@?#=]/.test(server)) {
    throw new Error('服务器只填写主机名或 IP，不要带协议、端口、路径或空格')
  }
  const port = numberOrUndefined(draft.port, '端口', 1, 65535)
  if (!port) throw new Error('端口必须是 1 到 65535 之间的数字')
  const name = draft.name.trim() || `${PROXY_KIND_TITLES[kind]} · ${server}`

  const secret = draft.secret.trim()
  const password = draft.password.trim()
  const username = draft.username.trim()
  const cipher = draft.cipher.trim()
  const transport = optional(draft.transport)
  const tls = TLS_REQUIRED.includes(kind) || draft.tls
  const sni = optional(draft.sni)
  const hostHeader = optional(draft.hostHeader)
  const path = optional(draft.path)
  const alpn = optional(draft.alpn)
  const fingerprint = optional(draft.fingerprint)
  const flow = optional(draft.flow)
  const realityPublicKey = optional(draft.realityPublicKey)
  const realityShortID = optional(draft.realityShortID)
  const trustTunnelAuthKey = kind === 'trusttunnel' ? optional(draft.trustTunnelAuthKey) : undefined

  if (kind === 'ss' || kind === 'ssr') {
    required(cipher, '加密方式')
    required(secret, '密码')
  }
  if (kind === 'ssr') {
    required(draft.protocolName, 'SSR 协议')
    required(draft.obfs, 'SSR 混淆')
  }
  if (kind === 'vmess' || kind === 'vless') required(secret, 'UUID')
  if (kind === 'trojan' || kind === 'hysteria' || kind === 'hysteria2' || kind === 'anytls') {
    required(secret, '密码')
  }
  if (kind === 'tuic') {
    required(secret, 'UUID')
    required(password, '密码')
  }
  if (kind === 'snell') required(secret, 'PSK')
  if (kind === 'trusttunnel') {
    required(username, '用户名')
    required(password, '密码')
    if (trustTunnelAuthKey && !isValidTrustTunnelAuthKey(trustTunnelAuthKey)) {
      throw new Error('客户端随机数认证密钥必须是偶数位十六进制字符')
    }
  }
  if (kind === 'ssh') {
    required(username, '用户名')
    required(password, '密码')
  }
  if (kind === 'mieru') {
    required(username, '用户名')
    required(secret, '密码')
  }
  if (kind === 'wireguard') {
    required(draft.wireGuardPrivateKey, 'WireGuard 私钥')
    required(draft.wireGuardPublicKey, 'WireGuard 公钥')
    required(draft.wireGuardAllowedIPs, '允许的网段')
    if (!draft.wireGuardIPv4.trim() && !draft.wireGuardIPv6.trim()) {
      throw new Error('WireGuard 至少需要填写一个本机 IPv4 / IPv6 地址')
    }
  }

  let masque: ProxyNode['masque']
  if (kind === 'masque') {
    if (draft.masqueMode === 'keyConnectIP') {
      if (!draft.masquePrivateKey.trim() || !draft.masquePublicKey.trim()) {
        throw new Error('MASQUE 密钥模式必须填写客户端私钥和服务器公钥')
      }
      if (!draft.masqueIPv4.trim() && !draft.masqueIPv6.trim()) {
        throw new Error('MASQUE 密钥模式至少需要填写一个本机 IPv4 / IPv6 地址')
      }
      if (username || password || alpn || draft.certificateFingerprint.trim()
        || draft.skipCertificateVerification) {
        throw new Error('MASQUE 密钥模式不能带用户名、密码、ALPN、证书指纹或跳过证书校验')
      }
      masque = {
        mode: 'keyConnectIP',
        privateKey: draft.masquePrivateKey.trim(),
        publicKey: draft.masquePublicKey.trim(),
        ipv4: optional(draft.masqueIPv4),
        ipv6: optional(draft.masqueIPv6),
        network: optional(draft.masqueNetwork),
        mtu: numberOrUndefined(draft.masqueMTU, 'MASQUE MTU', 1280, 1500),
        remoteDNSResolve: draft.masqueRemoteDNSResolve || undefined,
      }
    } else {
      const httpVersion = numberOrUndefined(draft.masqueHTTPVersion || '3', 'MASQUE HTTP 版本', 1, 3)
      if (httpVersion !== 3 && !tls) {
        throw new Error('MASQUE HTTP/1.1 与 HTTP/2 需要启用 TLS')
      }
      if (username.includes(':')) throw new Error('MASQUE 用户名不能包含冒号')
      let headers: Record<string, string> | undefined
      if (draft.masqueHeaders.trim()) {
        try {
          const parsed = JSON.parse(draft.masqueHeaders)
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
            || Object.values(parsed).some((value) => typeof value !== 'string')) {
            throw new Error('格式不正确')
          }
          headers = parsed as Record<string, string>
        } catch {
          throw new Error('MASQUE 请求头必须是 JSON 对象，例如 {"User-Agent":"tower"}')
        }
      }
      masque = {
        mode: 'basicConnectIP',
        httpVersion,
        disableVersionFallback: draft.masqueDisableVersionFallback || undefined,
        headers,
        mtu: numberOrUndefined(draft.masqueMTU, 'MASQUE MTU', 1280, 1500),
        dns: draft.masqueDNS.split(',').map((item) => item.trim()).filter(Boolean),
        remoteDNSResolve: draft.masqueRemoteDNSResolve || undefined,
        certificate: draft.masqueCertificate.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean),
      }
    }
  }

  let upMbps: number | undefined
  let downMbps: number | undefined
  if (kind === 'hysteria') {
    upMbps = numberOrUndefined(draft.upMbps, '上行带宽', 1)
    downMbps = numberOrUndefined(draft.downMbps, '下行带宽', 1)
    if (!upMbps || !downMbps) throw new Error('Hysteria 必须填写大于 0 的上行和下行带宽')
  }

  let alterID: number | undefined
  if (kind === 'vmess' && draft.alterID.trim()) {
    alterID = numberOrUndefined(draft.alterID, 'Alter ID', 0, 65535)
  }
  let version: number | undefined
  if (kind === 'snell' && draft.version.trim()) {
    version = numberOrUndefined(draft.version, 'Snell 版本', 1, 6)
  }
  let snellMode: ProxyNode['snellMode']
  if (kind === 'snell' && draft.snellMode.trim()) {
    const mode = snellModeValue(draft.snellMode)
    if (!mode) throw new Error('Snell 模式只能是 default / unshaped / unsafe-raw')
    if (mode !== 'default') {
      if (version !== 6) throw new Error('Snell 非默认模式仅适用于 v6')
      snellMode = mode
    }
  }
  const idleSessionCheckInterval = kind === 'anytls'
    ? numberOrUndefined(draft.idleSessionCheckInterval, 'AnyTLS 会话检查间隔', 0)
    : undefined
  const idleSessionTimeout = kind === 'anytls'
    ? numberOrUndefined(draft.idleSessionTimeout, 'AnyTLS 会话超时', 0)
    : undefined
  const minIdleSession = kind === 'anytls'
    ? numberOrUndefined(draft.minIdleSession, 'AnyTLS 最小空闲会话', 0)
    : undefined
  const mtu = kind === 'wireguard' ? numberOrUndefined(draft.wireGuardMTU, 'WireGuard MTU', 1) : undefined
  const keepalive = kind === 'wireguard'
    ? numberOrUndefined(draft.wireGuardPersistentKeepalive, 'WireGuard keepalive', 0)
    : undefined
  let wireGuardAmnezia: ProxyNode['wireGuardAmnezia']
  if (kind === 'wireguard') {
    const amnezia = {
      jc: numberOrUndefined(draft.amneziaJC, 'AmneziaWG jc', 1, 128),
      jmin: numberOrUndefined(draft.amneziaJMin, 'AmneziaWG jmin', 0, 4294967295),
      jmax: numberOrUndefined(draft.amneziaJMax, 'AmneziaWG jmax', 0, 4294967295),
      s1: numberOrUndefined(draft.amneziaS1, 'AmneziaWG s1', 0, 4294967295),
      s2: numberOrUndefined(draft.amneziaS2, 'AmneziaWG s2', 0, 4294967295),
      s3: numberOrUndefined(draft.amneziaS3, 'AmneziaWG s3', 0, 4294967295),
      h1: numberOrUndefined(draft.amneziaH1, 'AmneziaWG h1', 0, 4294967295),
      h2: numberOrUndefined(draft.amneziaH2, 'AmneziaWG h2', 0, 4294967295),
      h3: numberOrUndefined(draft.amneziaH3, 'AmneziaWG h3', 0, 4294967295),
      h4: numberOrUndefined(draft.amneziaH4, 'AmneziaWG h4', 0, 4294967295),
    }
    if (Object.values(amnezia).some((value) => value !== undefined)) {
      if (amnezia.jmin !== undefined && amnezia.jmax !== undefined && amnezia.jmin > amnezia.jmax) {
        throw new Error('AmneziaWG jmin 不能大于 jmax')
      }
      wireGuardAmnezia = Object.fromEntries(
        Object.entries(amnezia).filter(([, value]) => value !== undefined),
      ) as ProxyNode['wireGuardAmnezia']
    }
  }

  const node: ProxyNode = {
    id: existing?.id ?? newID(),
    sourceID: undefined,
    kind,
    name,
    server,
    port,
    cipher: kind === 'ss' || kind === 'ssr'
      ? cipher
      : kind === 'vmess' ? (cipher || 'auto') : undefined,
    password: kind === 'mieru'
      ? (secret || password || undefined)
      : kind === 'tuic' || ['trusttunnel', 'ssh', 'socks5', 'http', 'masque'].includes(kind)
        ? (password || secret || undefined)
        : ['ss', 'ssr', 'trojan', 'hysteria', 'hysteria2', 'anytls', 'snell'].includes(kind)
          ? (secret || undefined)
          : undefined,
    uuid: kind === 'vmess' || kind === 'vless' || kind === 'tuic' ? secret : undefined,
    username: ['trusttunnel', 'ssh', 'socks5', 'http', 'masque', 'mieru'].includes(kind) ? username || undefined : undefined,
    transport: ['vmess', 'vless', 'trojan'].includes(kind) ? transport : undefined,
    transportMode: transport === 'xhttp' ? 'packet-up' : undefined,
    tls,
    sni,
    hostHeader,
    path,
    alpn,
    realityPublicKey: kind === 'vless' ? realityPublicKey : undefined,
    realityShortID: kind === 'vless' ? realityShortID : undefined,
    realitySupportsX25519MLKEM768: kind === 'vless' && draft.realityMLKEM ? true : undefined,
    fingerprint: kind === 'vless' || kind === 'vmess' ? fingerprint : undefined,
    certificateFingerprint: optional(draft.certificateFingerprint),
    flow: kind === 'vless' ? flow : undefined,
    vlessEncryption: kind === 'vless' ? optional(draft.vlessEncryption) : undefined,
    skipCertificateVerification: draft.skipCertificateVerification,
    alterID,
    protocolName: kind === 'ssr' || kind === 'hysteria' ? optional(draft.protocolName) : undefined,
    protocolParam: kind === 'ssr' ? optional(draft.protocolParam) : undefined,
    obfs: ['ss', 'ssr', 'hysteria', 'hysteria2', 'snell'].includes(kind) ? optional(draft.obfs) : undefined,
    obfsParam: ['ss', 'ssr', 'hysteria2', 'snell'].includes(kind) ? optional(draft.obfsParam) : undefined,
    version,
    snellMode,
    congestionControl: kind === 'tuic' ? optional(draft.congestionControl) : undefined,
    udpRelayMode: kind === 'tuic' ? optional(draft.udpRelayMode) : undefined,
    udpRelayEnabled: ['ss', 'trusttunnel'].includes(kind) || kind === 'tuic' ? draft.udpRelayEnabled : undefined,
    portHopping: kind === 'hysteria2' ? optional(draft.portHopping) : undefined,
    upMbps,
    downMbps,
    wireGuardPrivateKey: kind === 'wireguard' ? optional(draft.wireGuardPrivateKey) : undefined,
    wireGuardPublicKey: kind === 'wireguard' ? optional(draft.wireGuardPublicKey) : undefined,
    wireGuardPreSharedKey: kind === 'wireguard' ? optional(draft.wireGuardPreSharedKey) : undefined,
    wireGuardIPv4: kind === 'wireguard' ? optional(draft.wireGuardIPv4) : undefined,
    wireGuardIPv6: kind === 'wireguard' ? optional(draft.wireGuardIPv6) : undefined,
    wireGuardAllowedIPs: kind === 'wireguard' ? optional(draft.wireGuardAllowedIPs) : undefined,
    wireGuardReserved: kind === 'wireguard' ? optional(draft.wireGuardReserved) : undefined,
    wireGuardMTU: mtu,
    wireGuardPersistentKeepalive: keepalive,
    wireGuardDNS: kind === 'wireguard' ? optional(draft.wireGuardDNS) : undefined,
    wireGuardAmnezia,
    idleSessionCheckInterval,
    idleSessionTimeout,
    minIdleSession,
    trustTunnel: kind === 'trusttunnel'
      ? {
        quic: draft.quic,
        ...(trustTunnelAuthKey ? { clientRandomAuthKey: trustTunnelAuthKey } : {}),
      }
      : undefined,
    ssh: kind === 'ssh' ? { hostKeys: hostKeyList(draft.sshHostKeys) } : undefined,
    masque,
    mieru: kind === 'mieru'
      ? { transport: draft.mieruTransport === 'UDP' ? 'UDP' : 'TCP' }
      : undefined,
    // 从 Clash 导入的节点编辑后仍保持 Clash 语义（缺 Host 时不按分享链接补 SNI）。
    rawURI: existing?.kind === kind && existing.rawURI?.toLowerCase().startsWith('clash://local/')
      ? existing.rawURI
      : '',
    isManual: true,
    isEnabled: existing?.isEnabled !== false,
    countryOverride: existing?.countryOverride,
    detectedCountry: existing?.detectedCountry,
  }
  if (draft.shadowTLS && (kind === 'ss' || kind === 'snell')) {
    node.plugin = 'shadow-tls'
    node.shadowTLS = draft.shadowTLS
    node.udpRelayEnabled = draft.shadowTLSUDPRelay
    node.fingerprint = draft.shadowTLSFingerprint
  }
  return node
}
