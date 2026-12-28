// Domain models ported from Tower iOS (Tower/Models/DomainModels.swift).
// Field semantics and comments are kept faithful to the original.

export type ProxyKind =
  | 'ss'
  | 'ssr'
  | 'vmess'
  | 'vless'
  | 'trojan'
  | 'hysteria'
  | 'hysteria2'
  | 'tuic'
  | 'masque'
  | 'wireguard'
  | 'anytls'
  | 'snell'
  | 'socks5'
  | 'http'
  | 'ssh'
  | 'trusttunnel'
  | 'mieru'
  | 'unknown'

export const PROXY_KIND_TITLES: Record<ProxyKind, string> = {
  ss: 'Shadowsocks',
  ssr: 'ShadowsocksR',
  vmess: 'VMess',
  vless: 'VLESS',
  trojan: 'Trojan',
  hysteria: 'Hysteria',
  hysteria2: 'Hysteria 2',
  tuic: 'TUIC',
  masque: 'MASQUE',
  wireguard: 'WireGuard',
  anytls: 'AnyTLS',
  snell: 'Snell',
  socks5: 'SOCKS5',
  http: 'HTTP',
  ssh: 'SSH',
  trusttunnel: 'TrustTunnel',
  mieru: 'mieru',
  unknown: '未知协议',
}

export interface ShadowTLSOptions {
  version: number
  host: string
  password: string
  skipCertificateVerification?: boolean
}

/** SSH 登录材料；Web 目前只导出密码登录，密钥登录保留在导入模型里。 */
export interface SSHOptions {
  privateKey?: string
  privateKeyPassphrase?: string
  hostKeys?: string[]
  hostKeyAlgorithms?: string[]
}

/** TrustTunnel 默认 HTTP/2 + TLS；`quic` 选择 HTTP/3。 */
export interface TrustTunnelOptions {
  quic: boolean
  /**
   * 服务器 `rules.toml` 中 `client_random_auth_key` 对应的十六进制密钥。
   * 客户端随机数与 SNI 一起派生；目前只有 Surge 测试版能写出该字段，
   * 其他客户端必须跳过节点而不是丢掉密钥。
   */
  clientRandomAuthKey?: string
}

/** 随机认证密钥：非空、偶数位、仅 ASCII 十六进制。 */
export function isValidTrustTunnelAuthKey(value: string | undefined | null): boolean {
  const key = (value ?? '').trim()
  return key.length > 0 && key.length % 2 === 0 && /^[0-9a-f]+$/i.test(key)
}

/** MASQUE 的两套不兼容方言：mihomo 的密钥 CONNECT-IP 与 sing-box 的 basic CONNECT-IP。 */
export interface MASQUEOptions {
  mode: 'keyConnectIP' | 'basicConnectIP'
  /** keyConnectIP（mihomo / Shadowrocket） */
  privateKey?: string
  publicKey?: string
  ipv4?: string
  ipv6?: string
  network?: string
  /** basicConnectIP（sing-box masque-client） */
  httpVersion?: number
  disableVersionFallback?: boolean
  headers?: Record<string, string>
  certificate?: string[]
  mtu?: number
  dns?: string[]
  remoteDNSResolve?: boolean
}

/** AmneziaWG 握手混淆参数；只有部分 mihomo 系客户端能表达。 */
export interface AmneziaWGOptions {
  jc?: number
  jmin?: number
  jmax?: number
  s1?: number
  s2?: number
  s3?: number
  h1?: number
  h2?: number
  h3?: number
  h4?: number
}

/** mieru 的客户端设置：mihomo、Stash、Loon 与 Quantumult X 的字段口径。 */
export interface MieruOptions {
  /** TCP 或 UDP 传输；Loon / QuanX 只支持 TCP。 */
  transport: 'TCP' | 'UDP'
  /** 端口范围 `2012-2022`；节点 `port` 取起始端口。 */
  portRange?: string
  multiplexing?: 'MULTIPLEXING_OFF' | 'MULTIPLEXING_LOW' | 'MULTIPLEXING_MIDDLE' | 'MULTIPLEXING_HIGH'
  handshakeMode?: 'HANDSHAKE_STANDARD' | 'HANDSHAKE_NO_WAIT'
  /** `mieru export traffic-pattern` 生成的 base64 字符串。 */
  trafficPattern?: string
}

export interface ProxyNode {
  id: string
  sourceID?: string
  kind: ProxyKind
  name: string
  server: string
  /**
   * Clash `hosts:` 表改写前的原始域名。机场轮换入口时 `server` 会指向新地址，
   * 保留它才能让刷新前后的节点身份（排除项）继续对上。
   */
  hostsSourceServer?: string
  port: number
  cipher?: string
  password?: string
  uuid?: string
  username?: string
  transport?: string // ws / grpc / h2 / xhttp / tcp ...
  transportMode?: string
  /** SIP003 plugin for Shadowsocks (obfs / v2ray-plugin). */
  plugin?: string
  pluginMux?: boolean
  shadowTLS?: ShadowTLSOptions
  ssh?: SSHOptions
  trustTunnel?: TrustTunnelOptions
  masque?: MASQUEOptions
  mieru?: MieruOptions
  tls: boolean
  sni?: string
  hostHeader?: string
  path?: string
  alpn?: string
  realityPublicKey?: string
  realityShortID?: string
  /**
   * mihomo REALITY `support-x25519mlkem768`；Xray 的 mlkem768x25519plus
   * 加密节点即使没有该字段，导出时也会自动补上。
   */
  realitySupportsX25519MLKEM768?: boolean
  certificateFingerprint?: string
  /** uTLS ClientHello fingerprint name (chrome, safari, ...). */
  fingerprint?: string
  flow?: string
  vlessEncryption?: string
  skipCertificateVerification: boolean
  alterID?: number
  /** SSR protocol / obfs family. */
  protocolName?: string
  protocolParam?: string
  obfs?: string
  obfsParam?: string
  idleSessionCheckInterval?: number
  idleSessionTimeout?: number
  minIdleSession?: number
  /** Snell protocol version. */
  version?: number
  /** Snell v6 `mode`; 缺省视为 default，只有非默认值才保存与写出。 */
  snellMode?: 'default' | 'unshaped' | 'unsafe-raw'
  /** TUIC QUIC tuning. */
  congestionControl?: string
  udpRelayMode?: string
  udpRelayEnabled?: boolean
  /** Alternate QUIC destination ports ("ports"/"mport"/"port-hopping"). */
  portHopping?: string
  /** Hysteria 1 bandwidth budget in Mbps. */
  upMbps?: number
  downMbps?: number
  wireGuardPrivateKey?: string
  wireGuardPublicKey?: string
  wireGuardPreSharedKey?: string
  wireGuardIPv4?: string
  wireGuardIPv6?: string
  wireGuardAllowedIPs?: string
  wireGuardReserved?: string
  wireGuardMTU?: number
  wireGuardPersistentKeepalive?: number
  wireGuardDNS?: string
  /** AmneziaWG 混淆参数；存在时只有支持的 mihomo 目标能导出。 */
  wireGuardAmnezia?: AmneziaWGOptions
  /** 原始分享链接；手动节点或仅从配置导入的节点可能没有。 */
  rawURI?: string
  /** Quota / expiry / announcement pseudo-nodes from the provider. */
  isSubscriptionMetadata?: boolean
  /** User-selected region override (ISO code). */
  countryOverride?: string
  /** Offline IP lookup result, used only when the node name gives no region. */
  detectedCountry?: string
  /** 用户手动添加的自有节点；不随订阅刷新，删除订阅也不会移除。 */
  isManual?: boolean
  /** 自有节点是否进入导出；未设置按启用处理，兼容旧数据。 */
  isEnabled?: boolean
}

/**
 * 有些分享链接生成器会把 REALITY 目标写成 `sni=http://example.com`。
 * Surge 会去掉协议头，mihomo 却会拼出 `https://http:%2F%2F…` 永远连不上，
 * TLS 客户端也会把协议头放进 ClientHello。只有 http(s) URL 取 host，
 * 其它值原样保留。
 */
export function normalizedSNI(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  if (!/^https?:\/\//i.test(trimmed)) return value
  try {
    const host = new URL(trimmed).hostname
    if (host) {
      return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host
    }
  } catch {
    // URL 解析失败时保留原值，不猜用户的意图。
  }
  return value
}

/** 规范化 SNI；用于旧快照 / 服务端工作区加载后的统一清洗。 */
export function withNormalizedSNI(node: ProxyNode): ProxyNode {
  const sni = normalizedSNI(node.sni)
  return sni === node.sni ? node : { ...node, sni }
}

function isIPAddress(value: string): boolean {
  const candidate = value.trim().replace(/^\[|\]$/g, '')
  const parts = candidate.split('.')
  if (parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) {
    return true
  }
  return candidate.includes(':') && /^[0-9a-f:.%]+$/i.test(candidate)
}

function isDNSHost(value: string): boolean {
  return value.length > 0
    && value.includes('.')
    && !value.startsWith('*.')
    && !/\s/.test(value)
    && !value.includes('/')
    && !value.includes(':')
    && !isIPAddress(value)
}

/**
 * 生成配置 / 分享链接时该写的 HTTP Host。
 *
 * 显式 `hostHeader` 永远优先。部分订阅只把 CDN 域名写在 SNI 里、省略 Host：
 * Xray / sing-box 会按 Host → SNI → 服务器地址回退，而 mihomo 的 VMess / VLESS
 * 会直接用服务器地址。服务器是 IP 时一律补 SNI；服务器是域名时只给分享链接
 * 来的节点补（Clash 订阅是按 mihomo 语义写的，不擅自改）。
 */
export function exportableTransportHost(node: ProxyNode): string | undefined {
  const explicit = node.hostHeader?.trim()
  if (explicit) return explicit
  if (node.kind !== 'vless' && node.kind !== 'vmess' && node.kind !== 'trojan') return undefined
  if (node.realityPublicKey || !node.tls) return undefined
  const transport = (node.transport ?? '').toLowerCase()
  if (transport !== 'ws' && transport !== 'httpupgrade') return undefined
  const server = node.server.trim()
  const rawURI = (node.rawURI ?? '').trim()
  const fromShareLink = /^(vless|vmess|trojan):\/\//i.test(rawURI)
    || (node.isManual === true && !rawURI.toLowerCase().startsWith('clash://local/'))
  if (!isIPAddress(server) && !fromShareLink) return undefined
  const sni = node.sni?.trim()
  if (!sni || !isDNSHost(sni)) return undefined
  if (sni.toLowerCase() === server.toLowerCase()) return undefined
  return sni
}

export interface SubscriptionUsage {
  upload?: number
  download?: number
  total?: number
  expire?: number // unix seconds
}

export interface SubscriptionSource {
  id: string
  name: string
  url: string
  updatedAt?: number
  usage?: SubscriptionUsage
  /** Unix 毫秒时间戳；0 表示长期有效，undefined 表示未知。 */
  expireAt?: number
  /** 套餐总量（字节）；0 或 undefined 表示未知。 */
  totalBytes?: number
  /** 机场明确表示不限量（total=0 且给出了已用流量）。 */
  unlimited?: boolean
  /** 已用流量（字节）；undefined 表示未知。 */
  usedBytes?: number
  /** Airport announcements parsed from metadata pseudo nodes. */
  notices?: string[]
  /** 订阅是否启用；旧快照没有这个字段时按启用处理。 */
  isEnabled?: boolean
  /** 仅对这个订阅生效的请求身份与加密解析地址。 */
  userAgent?: string
  dnsOverHTTPSURL?: string
  /** Node ids the user unchecked; carried over across refreshes. */
  excludedNodeKeys: string[]
}

export interface SubscriptionUsageFields {
  expireAt?: number
  /** 套餐总量（字节）。undefined 表示未知；0 不会出现在这里（0 走 unlimited）。 */
  totalBytes?: number
  usedBytes?: number
  /**
   * 机场明确表示不限量：`total=0` 且同时给出了 upload/download。
   * 单独一个 total=0 无法区分“不限量”和“没填”，仍按未知处理。
   */
  unlimited?: boolean
}

/**
 * 把响应头 / 正文解析出的 usage 转成订阅卡直接使用的字段。
 * 流量是三态的：未知（没有任何总量/已用信息）/ 不限量（total=0 且有已用）/
 * 有上限（total>0）。expire=0 表示长期有效。
 */
export function usageFieldsFrom(usage?: SubscriptionUsage): SubscriptionUsageFields {
  const fields: SubscriptionUsageFields = {}
  if (!usage) return fields
  const hasUsed = typeof usage.upload === 'number' || typeof usage.download === 'number'
  if (typeof usage.total === 'number' && usage.total > 0) {
    fields.totalBytes = Math.floor(usage.total)
  } else if (usage.total === 0 && hasUsed) {
    // 常见面板用 total=0 表示不限量；没有已用数据时保持未知，避免误报。
    fields.unlimited = true
  }
  if (hasUsed) {
    const used = (usage.upload ?? 0) + (usage.download ?? 0)
    if (Number.isFinite(used) && used >= 0) fields.usedBytes = Math.floor(used)
  }
  if (typeof usage.expire === 'number' && Number.isFinite(usage.expire) && usage.expire >= 0) {
    fields.expireAt = usage.expire === 0 ? 0 : Math.floor(usage.expire * 1000)
  }
  return fields
}

/**
 * 订阅健康度：正常 / 注意 / 紧急 / 已过期，数据不足时保持中性（unknown）。
 * 已过期单独成档，不混进「紧急」。
 */
export type SubscriptionHealthLevel = 'unknown' | 'normal' | 'attention' | 'urgent' | 'expired'

/** 到期预警：≤3 天紧急，≤7 天注意（含边界）。 */
export const EXPIRY_URGENT_DAYS = 3
export const EXPIRY_ATTENTION_DAYS = 7
/** 流量余量：≤10% 紧急，≤20% 注意（含边界）。 */
export const TRAFFIC_URGENT_RATIO = 0.1
export const TRAFFIC_ATTENTION_RATIO = 0.2

export interface SubscriptionUsageSummary extends SubscriptionUsageFields {
  remainingBytes?: number
  /** 剩余比例 0..1，仅在总量和已用都已知时存在。 */
  remainingRatio?: number
  /** 距到期天数；已过期为负数，长期有效 / 未知为 undefined。 */
  daysUntilExpiry?: number
  expired: boolean
  longTerm: boolean
  lowTraffic: boolean
  /** 订阅健康度；只有到期与流量都拿得到时才判「正常」，否则保持中性。 */
  health: SubscriptionHealthLevel
  /** 触发注意 / 紧急 / 已过期的具体原因，供 UI 展示与读屏器使用。 */
  healthReasons: string[]
}

/** 兼容旧快照：新字段缺失时回退到 usage 推导。 */
export function subscriptionUsageSummary(
  source: Pick<SubscriptionSource, 'usage' | 'expireAt' | 'totalBytes' | 'usedBytes' | 'unlimited'>,
  now = Date.now(),
): SubscriptionUsageSummary {
  const derived = usageFieldsFrom(source.usage)
  const totalBytes = typeof source.totalBytes === 'number' && source.totalBytes > 0
    ? source.totalBytes
    : typeof source.totalBytes === 'undefined'
      ? derived.totalBytes
      : undefined
  const usedBytes = typeof source.usedBytes === 'number' && source.usedBytes >= 0
    ? source.usedBytes
    : typeof source.usedBytes === 'undefined'
      ? derived.usedBytes
      : undefined
  const expireAt = typeof source.expireAt === 'number' && source.expireAt >= 0
    ? source.expireAt
    : typeof source.expireAt === 'undefined'
      ? derived.expireAt
      : undefined
  // 有 totalBytes 时以总量为准；旧快照可能没写 unlimited，从 usage 再推一次。
  const unlimited = totalBytes === undefined && (source.unlimited === true || derived.unlimited === true)
  const remainingBytes = totalBytes !== undefined && usedBytes !== undefined
    ? Math.max(0, totalBytes - usedBytes)
    : undefined
  const remainingRatio = totalBytes !== undefined && totalBytes > 0 && remainingBytes !== undefined
    ? remainingBytes / totalBytes
    : undefined
  const longTerm = expireAt === 0
  const expired = expireAt !== undefined && expireAt > 0 && expireAt <= now
  const rawDays = expireAt !== undefined && expireAt > 0
    ? Math.ceil((expireAt - now) / 86_400_000)
    : undefined
  // Math.ceil(-0.0001) 会得到 -0，统一成 0 避免比较/展示异常。
  const daysUntilExpiry = rawDays === 0 ? 0 : rawDays
  // 旧的 renewalAlerts 仍按「严格低于 10%」；健康度用另一套含边界的档位。
  const lowTraffic = remainingRatio !== undefined && remainingRatio < TRAFFIC_URGENT_RATIO
  // 到期与流量分别评估；两条都拿不到时才保持中性，避免拿不到数据就误报。
  const healthReasons: string[] = []
  let health: SubscriptionHealthLevel
  let urgent = false
  let attention = false
  if (expired) {
    healthReasons.push('订阅已过期')
    health = 'expired'
  } else {
    if (daysUntilExpiry !== undefined && !longTerm) {
      if (daysUntilExpiry <= EXPIRY_URGENT_DAYS) {
        urgent = true
        healthReasons.push(daysUntilExpiry <= 0 ? '今天到期' : `还有 ${daysUntilExpiry} 天到期`)
      } else if (daysUntilExpiry <= EXPIRY_ATTENTION_DAYS) {
        attention = true
        healthReasons.push(`还有 ${daysUntilExpiry} 天到期`)
      }
    }
    const remainingPercent = remainingRatio !== undefined
      ? Math.max(0, Math.round(remainingRatio * 100))
      : undefined
    if (remainingRatio !== undefined) {
      if (remainingRatio <= TRAFFIC_URGENT_RATIO) {
        urgent = true
        healthReasons.push(remainingPercent === 0 ? '流量已用尽' : `剩余流量 ${remainingPercent}%`)
      } else if (remainingRatio <= TRAFFIC_ATTENTION_RATIO) {
        attention = true
        healthReasons.push(`剩余流量 ${remainingPercent}%`)
      }
    }
    // 到期已知（含长期有效）且流量可评估，才算「正常」；任一维度未知都保持中性。
    const expiryKnown = expireAt !== undefined
    const trafficKnown = unlimited || remainingRatio !== undefined
    health = urgent ? 'urgent' : attention ? 'attention' : expiryKnown && trafficKnown ? 'normal' : 'unknown'
  }
  return {
    totalBytes,
    usedBytes,
    unlimited,
    expireAt,
    remainingBytes,
    remainingRatio,
    daysUntilExpiry,
    expired,
    longTerm,
    lowTraffic,
    health,
    healthReasons,
  }
}

/** 订阅请求的进阶选项（只作用于该订阅的抓取请求）。 */
export interface SubscriptionRequestOptions {
  userAgent?: string
  dnsOverHTTPSURL?: string
}

/** A node the user added by hand (no subscription). */
export interface LocalNode {
  node: ProxyNode
}

// ---------- Rules ----------

/** A single routing rule in a scheme, in matching order. */
export interface RoutingRule {
  /** DOMAIN / DOMAIN-SUFFIX / DOMAIN-KEYWORD / IP-CIDR / IP-CIDR6 / GEOIP / FINAL / RULE-SET / AND / OR / NOT ... */
  type: string
  value?: string
  noResolve?: boolean
  /** 原规则里的附加选项（extended-matching、pre-matching、dns-failed …）。 */
  options?: string[]
  /** 逻辑规则等无法结构化表示的原始行；生成时追加策略名后原样写回。 */
  raw?: string
  /** Name of the policy group this rule belongs to. */
  group: string
  /** 来源规则集名称，仅用于界面区分，不写入客户端配置。 */
  sourceName?: string
  /** 来源规则集 id，仅用于诊断定位与屏蔽，不写入客户端配置。 */
  sourceSetId?: string
  /** 这条 RULE-SET 原始资源使用的格式；导出其他客户端时据此决定能否直接引用。 */
  ruleSetFormat?: RuleSetFormat
  /** Clash MRS provider 的 behavior（domain / ipcidr）。 */
  ruleSetBehavior?: string
  /** Clash rule-provider 的键名；仅只存引用的方案使用，缺省按序号生成。 */
  ruleSetProviderKey?: string
  /** rule-provider 的更新间隔（秒）；缺省 86400。 */
  ruleSetInterval?: number
  /** sing-box 远程 SRS 配套的 domain-only SRS，只用于 DNS 投影。 */
  ruleSetDNSURL?: string
  /** 本地规则集写成客户端内联规则集时的元数据；只存在于导出准备结果。 */
  inlineSet?: InlineRuleSetMeta
}

export type InlineRuleSetBehavior = 'domain' | 'ipcidr' | 'classical'

export interface InlineRuleSetMeta {
  id: string
  name: string
  behavior: InlineRuleSetBehavior
  noResolve: boolean
}

/** 远程规则集资源的方言。 */
export type RuleSetFormat =
  | 'classical'
  | 'yaml'
  | 'mrs'
  | 'quanx'
  | 'egern'
  | 'singbox'
  | 'singbox-binary'

export type PolicyGroupType =
  | 'select'
  | 'url-test'
  | 'smart'
  | 'fallback'
  | 'load-balance'
  | 'conditional'
  | 'relay'
  | 'unsupported'

export interface PolicyGroup {
  name: string
  type: PolicyGroupType
  /** References to other group names, 'DIRECT', 'REJECT'. */
  options: string[]
  /** Regex filtering nodes into this group (ACL4SSR `.*` style). */
  nodeFilter?: string
  url?: string
  interval?: number
  tolerance?: number
  /** 负载均衡算法（random / hash / round-robin / consistent-hashing …）。 */
  algorithm?: string
  /** mihomo load-balance 的哈希 key（如 `in-user`），随方案导入导出原样保留。 */
  hashKey?: string
  /** 导入方案保留的客户端专属组参数（conditional rules、priorities 等）。 */
  parameters?: Record<string, string>
  /** 生成配置时由界面选择注入的首选成员（组名、DIRECT/REJECT 或节点名）。 */
  selected?: string
  /** 导出准备阶段写入的策略组图标 URL；只在支持图标的客户端出现。 */
  icon?: string
  /** Surge 策略组分类（iOS 5.23+ / Mac 6.10+），只影响策略组界面分组，不影响路由。 */
  category?: string
}

export type RuleSchemeDNSProtectionMode = 'follow-scheme' | 'standard' | 'strict'

/** 规则方案自带的 DNS 与网络设置；缺省时各生成器使用安全默认值。 */
export interface RuleSchemeNetworkSettings {
  /** 不填表示跟随客户端/平台默认。 */
  ipv6Enabled?: boolean
  /** 普通 DNS，只允许 IP 字面量；用于解析加密 DNS 和节点域名。 */
  dnsServers: string[]
  /** 国内加密 DNS，直连解析国内域名。 */
  encryptedDNSServers: string[]
  /** 远程加密 DNS，只经代理访问。 */
  remoteDNSServers: string[]
  /** 延迟测试地址；留空使用生成器默认值。 */
  proxyTestURLString?: string
  dnsProtectionMode: RuleSchemeDNSProtectionMode
  /**
   * Surge / Loon / Surfboard `skip-proxy` 主机列表。只写入手册
   * 记录该键的客户端；DNS 面板保存时原样保留。
   */
  skipProxyHosts?: string[]
  /**
   * Surge `tun-excluded-routes` / Loon `bypass-tun` 的 IPv4/IPv6 CIDR。
   * 域名条目会在导入时丢弃，因为 Surge 只接受 CIDR。
   */
  tunExcludedRoutes?: string[]
}

export type RuleSchemeSource = 'url' | 'paste' | 'file' | 'copy'
export type RuleSchemeFormat = 'ini' | 'clash' | 'surge' | 'egern' | 'singbox'
export type RuleSetSource = 'library' | 'local' | 'url'

export type RuleSetDiffKind = 'added' | 'removed' | 'modified'

/** 刷新前后的一条具体变化，供界面展示。 */
export interface RuleSetDiffSample {
  kind: RuleSetDiffKind
  /** 刷新后的规则值；删除项为刷新前的值。 */
  text: string
  /** 修改项刷新前的值。 */
  previous?: string
}

/** 刷新在线规则集后保留在规则集上的变化摘要。 */
export interface RuleSetRefreshDiff {
  added: number
  removed: number
  modified: number
  /** 变化规则的前若干条（截断到固定上限）。 */
  samples: RuleSetDiffSample[]
  /** 未列进 samples 的变化条数。 */
  hidden: number
  checkedAt: number
}

/**
 * provider 文件的条目类型：进程名（PROCESS-NAME）、域名（+.域 / 裸域）、IP 段（CIDR）。
 * 只用于命中解释与诊断，帮助跳过「输入形态与条目形态不可能匹配」的引用；
 * 导出时的 behavior / format / path 仍由 ruleSetBehavior 等字段决定，与此无关。
 */
export type ProviderEntryType = 'process' | 'domain' | 'ip'

/** 已加入方案的规则集快照；修改本地规则集不会回头改动已加入的方案。 */
export interface SchemeRuleSet {
  id: string
  name: string
  group: string
  rules: RoutingRule[]
  sourceKind: RuleSetSource
  /** 规则库文件、本地规则集 ID 或远程 URL，用于去重和替换。 */
  sourceRef?: string
  /** 可远程下载时的资源方言；用于判断各客户端能否直接引用。 */
  format?: RuleSetFormat
  /** Clash MRS provider 的 behavior（domain / ipcidr）。 */
  ruleSetBehavior?: string
  /**
   * 只保存远程 provider 引用、不在本机保存正文。
   * 这类规则集 `rules` 恒为空，导出 Clash 系时写成 rule-providers + RULE-SET。
   */
  providerOnly?: boolean
  /** provider 的键名与文件路径使用的名字（例如 reject）。 */
  providerName?: string
  /** provider 的条目类型；仅 providerOnly 方案使用，只参与解释，不参与导出。 */
  providerEntryType?: ProviderEntryType
  /** RULE-SET 行附加选项，例如 no-resolve。 */
  ruleSetOptions?: string[]
  /** provider 的更新间隔（秒）；缺省 86400。 */
  interval?: number
  /** 在线规则集最近一次抓取/解析时间。 */
  updatedAt?: number
  /** 最近一次刷新的变化摘要；刷新失败时保留旧值。 */
  lastDiff?: RuleSetRefreshDiff
  /**
   * 规则已经内联在 RuleScheme.rules 里（固化快照就是这种形态）。
   * 这类规则集只用于展示与逐条屏蔽，不再作为独立块插入，避免同一批规则出现两份。
   */
  inlined?: boolean
}

/**
 * 只读规则集的本地屏蔽表：规则集 id → 被屏蔽规则的 ruleSignature。
 * 与规则集快照分离保存，刷新规则集后仍然生效。
 */
export type RuleSetExclusionTable = Record<string, string[]>

/** 用户保存在本机的规则集，尚未指定策略组。 */
export interface LocalRuleSet {
  id: string
  name: string
  rules: Omit<RoutingRule, 'group'>[]
  updatedAt: number
  /** 在线规则集订阅地址；有值时加入方案会保留远程引用。 */
  sourceURL?: string
  /** 在线资源方言，刷新时随内容更新。 */
  format?: RuleSetFormat
  /** provider YAML 的 behavior；按规则内容推断，导出时不能退回 classical。 */
  ruleSetBehavior?: string
  /** 最近一次自动/手动刷新的错误，成功后清空。 */
  lastError?: string
  /** 最近一次刷新的变化摘要；刷新失败时保留旧值。 */
  lastDiff?: RuleSetRefreshDiff
  /** 暂停自动刷新；手动刷新和加入方案仍可用。 */
  paused?: boolean
  /** 上游规则集对应的策略组；旧快照可能没有，加载时按规则反推。 */
  group?: string
}

export interface RuleScheme {
  id: string
  name: string
  description: string
  groups: PolicyGroup[]
  /** Rules in matching order; each points at a group by name. */
  rules: RoutingRule[]
  /** 用户自己添加的规则，优先于方案自带规则。 */
  customRules?: RoutingRule[]
  /** 拖动策略组后调整的规则匹配顺序；缺省保持原规则顺序。 */
  matchingOrder?: string[]
  /**
   * 规则页逐条上移 / 下移后的顺序；键由 ruleOrderKey 生成（签名 + 策略组）。
   * 它是在 matchingOrder、自定义规则前置之后应用的最终覆盖；分组拖动会清空它。
   */
  ruleOrder?: string[]
  /** 从规则库 / 本地规则集加入的整组规则，排在自定义规则之后、方案规则之前。 */
  ruleSets?: SchemeRuleSet[]
  /** 自定义方案的导入来源，用于刷新；内置方案没有这个字段。 */
  sourceKind?: RuleSchemeSource
  sourceFormat?: RuleSchemeFormat
  sourceURL?: string
  /** Original imported text, used by the full-text scheme editor. */
  rawConfigurationText?: string
  /** DNS / IPv6 / 延迟测试等网络设置。 */
  networkSettings?: RuleSchemeNetworkSettings
  /** 导入 / 刷新时发现的策略组图问题，展示给用户修正。 */
  policyWarnings?: string[]
  updatedAt?: number
}

/** 上游文件快照：路径 + 同一 commit 下的 blob SHA；ETag 仅用于 trees API 失败时的备用检测。 */
export interface BuiltinSchemeFile {
  path: string
  blobSha: string
  etag?: string
}

/** 内置方案固化记录的上游标识：commit SHA 为主，逐文件 blob SHA 保证版本一致。 */
export interface BuiltinSchemeSource {
  iniURL: string
  commitSha: string
  files: BuiltinSchemeFile[]
  fetchedAt: number
  ruleCount: number
  ruleSetCount: number
}

/** 每个内置方案保留的快照数（原厂 + 当前 + 上一版 = 3 版历史）。 */
export const MAX_BUILTIN_SCHEME_SNAPSHOTS = 2

/** 固化正文：方案 + 列表快照 + 上游标识。 */
export interface BuiltinSchemeSnapshotContent {
  scheme: RuleScheme
  ruleSets: LocalRuleSet[]
  source: BuiltinSchemeSource
}

/**
 * 独立快照：正文连同自增 id、归属方案和固化时间一起存。
 * scheme 只保留 snapshotId 指针，解引用后才拿到这份正文。
 */
export interface BuiltinSchemeSnapshot extends BuiltinSchemeSnapshotContent {
  /** 全局单调递增，避免淘汰后 id 复用导致指针指向错版。 */
  id: number
  schemeID: string
  createdAt: number
}

/** 内置方案覆盖层：只存快照指针，正文在 schemeSnapshots 里。 */
export interface BuiltinSchemeOverrideRef {
  snapshotId: number
}

/** 0.3.3 及以前的单版内联结构，仅用于归一化迁移。 */
export type LegacyBuiltinSchemeOverride = BuiltinSchemeSnapshotContent

// ---------- Clients ----------

export type ClientTarget =
  | 'surge'
  | 'surge-mac'
  | 'clash' // Stash
  | 'clash-apple'
  | 'clash-verge'
  | 'clashmac'
  | 'flclash'
  | 'mihomo-party'
  | 'clash-mi'
  | 'karing'
  | 'pharos'
  | 'shadowrocket'
  | 'loon'
  | 'quanx'
  | 'hiddify'
  | 'egern'
  | 'v2box'
  | 'anywhere'
  | 'sing-box'

export interface ClientInfo {
  target: ClientTarget
  name: string
  subtitle: string
  /** 客户端图标文件名，放在 /client-icons/ 下 */
  icon: string
  /** 客户端品牌色（用于图标 tile 背景或 accent） */
  color: string
  /** 'full' config with rules, or node-only subscription. */
  contentMode: 'full' | 'nodes'
  format: 'yaml' | 'ini' | 'json' | 'base64'
  /** URL scheme for one-click import, if the client supports it.
   *  Returns undefined when that client cannot take the current content mode. */
  importScheme?: (url: string, name: string, mode?: ExportContentMode) => string | undefined
  /** Content modes that have a one-click handoff. Defaults to full config. */
  importModes?: ExportContentMode[]
}

const enc = encodeURIComponent

/** Whether a client can take the given content mode through a URL scheme. */
export function clientSupportsImport(client: ClientInfo, mode: ExportContentMode): boolean {
  return !!client.importScheme && (client.importModes ?? ['full']).includes(mode)
}

/** Karing silently skips a URL it already has, so make each import unique. */
function karingImportScheme(url: string, name: string): string {
  try {
    const parsed = new URL(url)
    parsed.searchParams.set('tower-import', String(Date.now()))
    const stamp = new Date().toISOString().slice(11, 19)
    return `karing://install-config?url=${enc(parsed.href)}&name=${enc(`${name} ${stamp}`)}`
  } catch {
    return `karing://install-config?url=${enc(url)}&name=${enc(name)}`
  }
}

/** QuanX imports a nodes-only list as a `server_remote` resource. */
function quanxNodeResource(url: string, name: string): string {
  const tag = name.replace(/,/g, ' ').trim() || 'tower'
  return JSON.stringify({ server_remote: [`${url}, tag=${tag}, as-policy=static`] })
}

/** 订阅载体：服务端 /api/sub/:token?format=… 按此分发。 */
export type SubFormat = 'yaml' | 'surge' | 'loon' | 'quanx' | 'json' | 'base64' | 'egern'

/** 导出内容模式：完整配置（节点+策略组+规则）或仅节点。 */
export type ExportContentMode = 'full' | 'nodes'

/** 测速方式：自动优先 ICMP、失败回退 TCP；或强制指定。 */
export type LatencyTestMode = 'automatic' | 'icmp' | 'tcp'
export type LatencyTestMethod = 'icmp' | 'tcp'

/** 全局节点名称筛选；关键词按行分隔，也可切换为正则。 */
export interface NodeNameFilterSettings {
  include: string
  exclude: string
  useRegex: boolean
  caseSensitive: boolean
}

/** 代理集合：把原始订阅地址写入支持它的客户端配置。 */
export interface RemoteSubscriptionEntry {
  id: string
  name: string
  url: string
  userAgent?: string
}

/**
 * 客户端 → 订阅载体。
 * 注意 Loon / QuanX 与 Surge 同属 ini 文件，但语法互不兼容，必须分开。
 */
export function subFormatFor(client: ClientInfo): SubFormat {
  switch (client.target) {
    case 'surge':
    case 'surge-mac':
      return 'surge'
    case 'loon':
      return 'loon'
    case 'quanx':
      return 'quanx'
    case 'sing-box':
    case 'hiddify':
      return 'json'
    case 'egern':
      return 'egern'
    case 'shadowrocket':
      // Shadowrocket accepts full Clash YAML, including policy groups and rules.
      return 'yaml'
    case 'v2box':
    case 'anywhere':
      return 'base64'
    default:
      return 'yaml'
  }
}

/** Tower Web 客户端导出目标，与 iOS Tower ClientTarget 对齐。
 *  图标从 iOS Assets.xcassets/Client*.imageset 搬到 public/client-icons/ */
export const CLIENTS: ClientInfo[] = [
  // —— Clash / mihomo 系 ——
  {
    target: 'clash-verge',
    name: 'Clash Verge',
    subtitle: 'Clash / mihomo YAML',
    icon: 'clash-verge.png', color: '#2F82F7',
    contentMode: 'full', format: 'yaml',
    // Clash Verge 2.5.8（Windows）在已有实例时只把 `clash://install-config`
    // 转交给运行中的进程；`clash-verge://` 会激活窗口但不会导入。客户端源码
    // 同时接受两种 scheme，这里用兼容性更好的 `clash://`。
    importScheme: (url) => `clash://install-config?url=${enc(url)}`,
  },
  {
    target: 'mihomo-party',
    name: 'Clash Party',
    subtitle: 'Clash / mihomo YAML',
    icon: 'mihomo-party.png', color: '#2F82F7',
    contentMode: 'full', format: 'yaml',
    importScheme: (url, name) => `mihomo://install-config?url=${enc(url)}&name=${enc(name)}`,
  },
  {
    target: 'flclash',
    name: 'FlClash',
    subtitle: 'Clash YAML',
    icon: 'flclash.png', color: '#2F82F7',
    contentMode: 'full', format: 'yaml',
    importScheme: (url) => `flclash://install-config?url=${enc(url)}`,
  },
  {
    target: 'clash-mi',
    name: 'Clash Mi',
    subtitle: 'Mihomo YAML',
    icon: 'clash-mi.jpg', color: '#224D7A',
    contentMode: 'full', format: 'yaml',
    importScheme: (url, name) => `clashmi://install-config?url=${enc(url)}&name=${enc(name)}`,
  },
  {
    target: 'clash-apple',
    name: 'Clash',
    subtitle: 'Clash YAML',
    icon: 'clash-apple.png', color: '#2F82F7',
    contentMode: 'full', format: 'yaml',
    importScheme: (url) => `clashmeta://install-config?url=${enc(url)}`,
  },
  {
    target: 'clashmac',
    name: 'ClashMac',
    subtitle: 'Clash YAML',
    icon: 'clashmac.png', color: '#2F82F7',
    contentMode: 'full', format: 'yaml',
  },
  {
    target: 'clash',
    name: 'Stash',
    subtitle: 'Clash YAML',
    icon: 'clash.jpg', color: '#1473E6',
    contentMode: 'full', format: 'yaml',
    importScheme: (url, name) => `stash://install-config?url=${enc(url)}&name=${enc(name)}`,
  },
  {
    target: 'karing',
    name: 'Karing',
    subtitle: 'Clash YAML',
    icon: 'karing.jpg', color: '#5367F7',
    contentMode: 'full', format: 'yaml',
    importScheme: karingImportScheme,
  },
  {
    target: 'pharos',
    name: 'Pharos Pro',
    subtitle: 'Clash.Meta YAML',
    icon: 'pharos.jpg', color: '#3A7BE8',
    contentMode: 'full', format: 'yaml',
    // Pharos Pro 1.8.8 起支持 pharos://install-config?url= 导入整份配置。
    importScheme: (url) => `pharos://install-config?url=${enc(url)}`,
  },
  // —— Surge 系 ——
  {
    target: 'surge',
    name: 'Surge',
    subtitle: '完整配置',
    icon: 'surge.jpg', color: '#3157D5',
    contentMode: 'full', format: 'ini',
    importScheme: (url) => `surge:///install-config?url=${enc(url)}`,
  },
  {
    target: 'surge-mac',
    name: 'Surge Mac',
    subtitle: '完整配置',
    icon: 'surge-mac.png', color: '#3157D5',
    contentMode: 'full', format: 'ini',
    importScheme: (url) => `surgeconfig:///install-config?url=${enc(url)}`,
  },
  // —— sing-box 系 ——
  {
    target: 'sing-box',
    name: 'sing-box MT',
    subtitle: 'sing-box JSON',
    icon: 'sing-box.png', color: '#334854',
    contentMode: 'full', format: 'json',
    importScheme: (url, name) => `sing-box://import-remote-profile?url=${enc(url)}#${enc(name)}`,
  },
  {
    target: 'hiddify',
    name: 'Hiddify',
    subtitle: 'sing-box JSON',
    icon: 'hiddify.jpg', color: '#6047D9',
    contentMode: 'full', format: 'json',
    importScheme: (url) => `hiddify://import/${url}`,
    importModes: ['full', 'nodes'],
  },
  // —— Loon / QuanX ——
  {
    target: 'loon',
    name: 'Loon',
    subtitle: '完整配置',
    icon: 'loon.jpg', color: '#6B45D8',
    contentMode: 'full', format: 'ini',
    importScheme: (url, _name, mode) => mode === 'nodes'
      ? `loon://import?nodelist=${enc(url)}`
      : `loon://import?sub=${enc(url)}`,
    importModes: ['full', 'nodes'],
  },
  {
    target: 'quanx',
    name: 'Quantumult X',
    subtitle: '完整配置',
    icon: 'quanx.jpg', color: '#14A69A',
    contentMode: 'full', format: 'ini',
    importScheme: (url, name) => `quantumult-x:///add-resource?remote-resource=${enc(quanxNodeResource(url, name))}`,
    importModes: ['nodes'],
  },
  // —— 手机订阅 / 轻量 ——
  {
    target: 'shadowrocket',
    name: 'Shadowrocket',
    subtitle: 'Clash YAML / 完整配置',
    icon: 'shadowrocket.jpg', color: '#1B98F5',
    contentMode: 'full', format: 'yaml',
    importScheme: (url, _name, mode) => mode === 'nodes'
      ? `shadowrocket://add/${url}`
      : `shadowrocket://config/add/${url}`,
    importModes: ['full', 'nodes'],
  },
  {
    target: 'egern',
    name: 'Egern',
    subtitle: 'Egern YAML',
    icon: 'egern.jpg', color: '#F08A2B',
    contentMode: 'full', format: 'yaml',
    importScheme: (url, name) => `egern:/profiles/new?url=${enc(url)}&name=${enc(name)}`,
  },
  {
    target: 'v2box',
    name: 'V2Box',
    subtitle: '节点订阅',
    icon: 'v2box.jpg', color: '#246BFD',
    contentMode: 'nodes', format: 'base64',
    importScheme: (url, name) => `v2box://install-sub?url=${enc(url)}&name=${enc(name)}`,
    importModes: ['nodes'],
  },
  {
    target: 'anywhere',
    name: 'Anywhere',
    subtitle: '节点链接',
    icon: 'anywhere.png', color: '#286BF5',
    contentMode: 'nodes', format: 'base64',
    importScheme: (url) => `anywhere://add-proxy?link=${enc(url)}`,
    importModes: ['nodes'],
  },
]

// ---------- App snapshot (localStorage) ----------

export interface TailnetConnection {
  id: string
  /** Shown in the client as the policy name. */
  name: string
  /** Empty or absent means the official Tailscale control server. */
  controlURLString?: string
  /** Prefix of the machine name each client registers as. */
  deviceName?: string
  /** LAN ranges behind a subnet router, e.g. the home network. */
  subnets: string[]
  /** MagicDNS domain, e.g. tail1234.ts.net. */
  magicDNSSuffix?: string
  isEnabled: boolean
}

/** One enabled tailnet plus the auth key this browser holds for it. */
export interface TailnetExport {
  connection: TailnetConnection
  authKey?: string
}

export interface AppState {
  sources: SubscriptionSource[]
  nodes: ProxyNode[]
  /** Ids of enabled (checked) nodes are NOT stored; exclusions live on source. */
  selectedSchemeID: string
  /** group name -> chosen policy (group name / DIRECT / REJECT / node name). */
  policySelections: Record<string, string>
}
