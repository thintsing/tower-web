// Surge full-config generation (INI).
import type { ClientTarget, ProxyNode, RoutingRule, RuleScheme } from '../models/types'
import { confName } from './naming'
import { compileRuleLine, resolveGroups, uniqueDisplayNames, type OutputOptions } from './groups'
import {
  effectiveGroupType,
  filterRulesForTarget,
  nativeGroupOptions,
  surgeConditionalFields,
} from '../rules/capabilities'
import { inlineSetReference, surgeInlinePayload } from '../rules/inlineSets'
import { supportsRuleSetReference } from '../rules/remoteFormats'
import { effectiveNetworkSettings, latencyTestURL } from '../models/networkSettings'
import { surfboardNodeSupported } from './nodeCapabilities'
import { nodeSupportedForTarget } from './nodeCapabilities'
import { surgeAcceptsVLESS, surgeAcceptsVLESSEncryption, type SurgeTier } from './surgeCapabilities'
import { withPolicyGroupIcons } from './groupIcons'
import { portHoppingEntries } from '../parser/util'
import { exportableTransportHost } from '../models/types'

function wireGuardSectionName(node: ProxyNode): string {
  const id = node.id.toLowerCase().replace(/[^a-z0-9-]/g, '')
  return `tower-${id || 'node'}`
}

function wireGuardEndpoint(node: ProxyNode): string {
  const host = node.server.includes(':') && !(node.server.startsWith('[') && node.server.endsWith(']'))
    ? `[${node.server}]`
    : node.server
  return `${host}:${node.port}`
}

/** Surge 用分号分隔端口段；先过滤越界 / 残缺条目，避免整份配置被拒。 */
function surgePortHopping(value: string | undefined): string | undefined {
  const entries = portHoppingEntries(value)
  return entries.length ? entries.join(';') : undefined
}

function wireGuardReserved(node: ProxyNode): number[] | undefined {
  const values = (node.wireGuardReserved ?? '').split(',').map((item) => item.trim()).filter(Boolean)
  if (!values.length) return []
  const bytes = values.map(Number)
  return bytes.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255) ? bytes : undefined
}

function surgeWireGuardSections(nodes: ProxyNode[]): string[] {
  const out: string[] = []
  for (const node of nodes) {
    if (node.kind !== 'wireguard') continue
    out.push('', `[WireGuard ${wireGuardSectionName(node)}]`)
    out.push(`private-key = ${node.wireGuardPrivateKey ?? ''}`)
    if (node.wireGuardIPv4) out.push(`self-ip = ${node.wireGuardIPv4}`)
    if (node.wireGuardIPv6) out.push(`self-ip-v6 = ${node.wireGuardIPv6}`)
    if (node.wireGuardDNS) out.push(`dns-server = ${node.wireGuardDNS}`)
    if (node.wireGuardMTU !== undefined) out.push(`mtu = ${node.wireGuardMTU}`)
    const peer = [
      `public-key = ${node.wireGuardPublicKey ?? ''}`,
      `allowed-ips = "${node.wireGuardAllowedIPs || '0.0.0.0/0, ::/0'}"`,
      `endpoint = ${wireGuardEndpoint(node)}`,
    ]
    if (node.wireGuardPreSharedKey) peer.push(`preshared-key = ${node.wireGuardPreSharedKey}`)
    if (node.wireGuardPersistentKeepalive !== undefined) {
      peer.push(`keepalive = ${node.wireGuardPersistentKeepalive}`)
    }
    const reserved = wireGuardReserved(node)
    if (reserved?.length === 3) peer.push(`client-id = ${reserved.join('/')}`)
    out.push(`peer = (${peer.join(', ')})`)
  }
  return out
}

/** ALPN 列表里能通过 QUIC 协商的协议；h2 / HTTP/1.x 只适用于 TCP。 */
function quicAlpn(alpn: string | undefined): string[] {
  return (alpn ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value && !['h2', 'http/1.1', 'http/1.0'].includes(value.toLowerCase()))
}

/** Surge 6.1 / Mac 6.13 的 client-fingerprint 只作用于 TLS-over-TCP 代理。 */
function surgeAppliesClientFingerprint(node: ProxyNode): boolean {
  switch (node.kind) {
    case 'trojan':
    case 'anytls':
      return true
    case 'http':
    case 'socks5':
    case 'vmess':
      return node.tls
    case 'vless':
      return node.tls || !!node.realityPublicKey
    case 'trusttunnel':
      return node.trustTunnel?.quic !== true
    default:
      return false
  }
}

/** uTLS 指纹映射到 Surge 支持的两类 ClientHello；其余交给 Surge 默认 auto。 */
function surgeClientFingerprint(fingerprint: string | undefined): string | undefined {
  const value = (fingerprint ?? '').trim().toLowerCase()
  if (['chrome', 'chromium', 'edge', '360', 'qq'].includes(value)) return 'chromium-155'
  if (['safari', 'ios', 'apple'].includes(value)) return 'apple-26'
  return undefined
}

function surgeNodeBody(node: ProxyNode, name: string, target?: ClientTarget, surgeTier?: SurgeTier): string | undefined {
  // Surge Mac 与 iOS 的能力表不同（例如 Hysteria 2 Salamander 只在 Mac 文档
  // 中出现）；不能一律按 iOS 检查。
  const capabilityTarget: ClientTarget = target === 'surge-mac' ? 'surge-mac' : 'surge'
  if (!nodeSupportedForTarget(node, capabilityTarget, surgeTier)) return undefined
  const n = confName(name)
  const server = node.server.includes(':') ? `[${node.server}]` : node.server
  const tlsFlags = (quic = false) => {
    const parts: string[] = []
    if (node.sni) parts.push(`sni=${node.sni}`)
    if (node.skipCertificateVerification) parts.push('skip-cert-verify=true')
    if (quic) {
      // Hysteria 2 / TUIC 走 QUIC，只保留可协商的协议；单独 h3 是 Surge 默认值，省略。
      const protocols = quicAlpn(node.alpn)
      if (protocols.length && !(protocols.length === 1 && protocols[0].toLowerCase() === 'h3')) {
        parts.push(`alpn=${protocols.join(',')}`)
      }
    } else if (node.alpn) {
      parts.push(`alpn=${node.alpn}`)
    }
    return parts
  }
  switch (node.kind) {
    case 'ss': {
      const parts = [`${n} = ss, ${server}, ${node.port}`,
        `encrypt-method=${node.cipher ?? 'aes-256-gcm'}`,
        `password=${node.password ?? ''}`]
      if (node.shadowTLS) {
        parts.push(`shadow-tls-password=${node.shadowTLS.password.replace(/%/g, '%25')}`)
        parts.push(`shadow-tls-sni=${node.shadowTLS.host}`)
        parts.push(`shadow-tls-version=${node.shadowTLS.version}`)
      } else if (node.obfs) {
        parts.push(`obfs=${node.obfs}`)
        if (node.obfsParam) parts.push(`obfs-host=${node.obfsParam}`)
      }
      if (node.udpRelayEnabled !== undefined) parts.push(`udp-relay=${node.udpRelayEnabled}`)
      return parts.join(', ')
    }
    case 'ssr': {
      // Surge 5 原生支持 SSR（与 Loon / QuanX 的字段名不同，别混用）。
      const parts = [`${n} = ssr, ${server}, ${node.port}`,
        `encrypt-method=${node.cipher ?? 'aes-256-cfb'}`,
        `password=${node.password ?? ''}`,
        `protocol=${node.protocolName ?? 'origin'}`,
        `obfs=${node.obfs ?? 'plain'}`]
      if (node.protocolParam) parts.push(`protocol-param=${node.protocolParam}`)
      if (node.obfsParam) parts.push(`obfs-param=${node.obfsParam}`)
      return parts.join(', ')
    }
    case 'vmess': {
      const transport = (node.transport ?? 'tcp').toLowerCase()
      if (transport === 'httpupgrade' && (!surgeTier || surgeTier < 3)) return undefined
      const parts = [`${n} = vmess, ${server}, ${node.port}`, `username=${node.uuid ?? ''}`,
        `vmess-aead=${node.alterID === 0 || node.alterID === undefined}`]
      if (node.cipher && ['aes-128-gcm', 'chacha20-ietf-poly1305'].includes(node.cipher.toLowerCase())) {
        parts.push(`encrypt-method=${node.cipher}`)
      }
      if (transport === 'ws' || transport === 'httpupgrade') {
        parts.push('ws=true')
        if (transport === 'httpupgrade') parts.push('ws-http-upgrade=true')
        parts.push(`ws-path=${node.path || '/'}`)
        const host = exportableTransportHost(node)
        if (host) parts.push(`ws-headers=Host:${host}`)
      }
      if (node.tls) {
        parts.push('tls=true', ...tlsFlags())
      }
      return parts.join(', ')
    }
    case 'trojan': {
      const transport = (node.transport ?? 'tcp').toLowerCase()
      if (transport === 'httpupgrade' && (!surgeTier || surgeTier < 3)) return undefined
      const parts = [`${n} = trojan, ${server}, ${node.port}`, `password=${node.password ?? ''}`]
      parts.push(...tlsFlags())
      if (transport === 'ws' || transport === 'httpupgrade') {
        parts.push('ws=true')
        if (transport === 'httpupgrade') parts.push('ws-http-upgrade=true')
        parts.push(`ws-path=${node.path || '/'}`)
        const host = exportableTransportHost(node)
        if (host) parts.push(`ws-headers=Host:${host}`)
      }
      return parts.join(', ')
    }
    case 'vless': {
      if (!surgeTier || !surgeAcceptsVLESS(node, surgeTier)) return undefined
      const parts = [`${n} = vless, ${server}, ${node.port}`, `username=${node.uuid ?? ''}`]
      if (node.flow) parts.push(`flow=${node.flow}`)
      if (node.vlessEncryption && surgeAcceptsVLESSEncryption(node.vlessEncryption)) {
        parts.push(`encryption=${node.vlessEncryption}`)
      }
      if (node.realityPublicKey) {
        if (node.sni) parts.push(`sni=${node.sni}`)
        parts.push(`reality-public-key=${node.realityPublicKey}`)
        if (node.realityShortID) parts.push(`reality-short-id=${node.realityShortID}`)
        if (node.alpn) parts.push(`alpn=${node.alpn}`)
      } else {
        parts.push(...(node.tls ? ['tls=true'] : []), ...tlsFlags())
      }
      const transport = (node.transport ?? 'tcp').toLowerCase()
      if (transport === 'ws' || transport === 'httpupgrade') {
        parts.push('ws=true')
        if (transport === 'httpupgrade') parts.push('ws-http-upgrade=true')
        parts.push(`ws-path=${node.path || '/'}`)
        const host = exportableTransportHost(node)
        if (host) parts.push(`ws-headers=Host:${host}`)
      } else if (transport === 'grpc') {
        parts.push('grpc=true')
        if (node.path) parts.push(`grpc-service-name=${node.path}`)
        if (node.hostHeader) parts.push(`grpc-authority=${node.hostHeader}`)
      } else if (transport === 'xhttp') {
        parts.push('xhttp=true')
        if (node.path) parts.push(`xhttp-path=${node.path}`)
        if (node.hostHeader) parts.push(`xhttp-host=${node.hostHeader}`)
        const mode = (node.transportMode ?? '').trim().toLowerCase()
        if (mode && mode !== 'auto') parts.push(`xhttp-mode=${mode}`)
      }
      return parts.join(', ')
    }
    case 'hysteria2': {
      const parts = [`${n} = hysteria2, ${server}, ${node.port}`, `password=${node.password ?? ''}`, ...tlsFlags(true)]
      if (node.obfs) {
        const obfs = node.obfs.toLowerCase()
        if (obfs !== 'salamander' || !node.obfsParam) return undefined
        parts.push(`salamander-password=${node.obfsParam}`)
      }
      if (node.portHopping) {
        const ports = surgePortHopping(node.portHopping)
        if (ports) parts.push(`port-hopping=${ports}`)
      }
      if (node.downMbps !== undefined) parts.push(`download-bandwidth=${node.downMbps}`)
      return parts.join(', ')
    }
    case 'tuic': {
      // 内部模型是 TUIC v5（UUID + password）；Surge 的 v5 关键字是 tuic-v5，
      // 不能写成 v4 的 tuic（那个类型只接受 token）。
      const parts = [`${n} = tuic-v5, ${server}, ${node.port}`,
        `uuid=${node.uuid ?? ''}`, `password=${node.password ?? ''}`, ...tlsFlags(true)]
      if (node.portHopping) {
        const ports = surgePortHopping(node.portHopping)
        if (ports) parts.push(`port-hopping=${ports}`)
      }
      return parts.join(', ')
    }
    case 'snell': {
      const parts = [`${n} = snell, ${server}, ${node.port}`, `psk=${node.password ?? ''}`]
      if (node.version !== undefined) parts.push(`version=${node.version}`)
      if (node.version === 6 && node.snellMode) parts.push(`mode=${node.snellMode}`)
      if (node.shadowTLS) {
        // Surge 的 shadow-tls-* 字段同样用于 Snell；百分号要转义，
        // 否则 Surge 会把它当成百分号编码。
        parts.push(`shadow-tls-password=${node.shadowTLS.password.replace(/%/g, '%25')}`)
        parts.push(`shadow-tls-sni=${node.shadowTLS.host}`)
        parts.push(`shadow-tls-version=${node.shadowTLS.version}`)
        // ShadowTLS 只承载 TCP；只有源行显式要求时才写 UDP。
        if (node.udpRelayEnabled === true && (node.version ?? 4) >= 3) parts.push('udp-relay=true')
      } else {
        if (node.obfs) parts.push(`obfs=${node.obfs}`)
        if (node.obfsParam) parts.push(`obfs-host=${node.obfsParam}`)
      }
      return parts.join(', ')
    }
    case 'anytls': {
      const parts = [`${n} = anytls, ${server}, ${node.port}`, `password=${node.password ?? ''}`, ...tlsFlags()]
      parts.push('udp-relay=true')
      return parts.join(', ')
    }
    case 'wireguard': {
      if (!node.wireGuardPrivateKey || !node.wireGuardPublicKey) return undefined
      if (!node.wireGuardIPv4 && !node.wireGuardIPv6) return undefined
      if (!node.wireGuardAllowedIPs) return undefined
      if (wireGuardReserved(node) === undefined) return undefined
      return `${n} = wireguard, section-name=${wireGuardSectionName(node)}`
    }
    case 'masque': {
      // Surge 只接受 Basic-auth CONNECT；mihomo / sing-box 的 CONNECT-IP 方言不写。
      if (node.masque) return undefined
      if (node.username?.includes(':')) return undefined
      const parts = [`${n} = masque, ${server}, ${node.port}`]
      if (node.username) parts.push(`username=${node.username}`)
      if (node.password) parts.push(`password=${node.password}`)
      if (node.sni) parts.push(`sni=${node.sni}`)
      if (node.skipCertificateVerification) parts.push('skip-cert-verify=true')
      if (node.alpn) parts.push(`alpn=${node.alpn}`)
      if (node.certificateFingerprint) {
        parts.push(`server-cert-fingerprint-sha256=${node.certificateFingerprint}`)
      }
      return parts.join(', ')
    }
    case 'ssh': {
      // Surge 的密钥登录需要 [Keystore]；没有密钥库时只写密码登录。
      if (node.ssh?.privateKey?.trim()) return undefined
      const parts = [`${n} = ssh, ${server}, ${node.port}`, `username=${node.username ?? ''}`]
      if (node.password) parts.push(`password=${node.password}`)
      const hostKeys = node.ssh?.hostKeys ?? []
      if (hostKeys.length > 0) parts.push(`server-fingerprint="${hostKeys.join(', ')}"`)
      return parts.join(', ')
    }
    case 'trusttunnel': {
      const parts = [
        `${n} = trust-tunnel, ${server}, ${node.port}`,
        `username=${node.username ?? ''}`,
        `password=${node.password ?? ''}`,
        ...tlsFlags(),
      ]
      if (node.trustTunnel?.quic) parts.push('h3=true')
      if (node.trustTunnel?.clientRandomAuthKey) {
        parts.push(`client-random-auth-key=${node.trustTunnel.clientRandomAuthKey}`)
      }
      if (node.certificateFingerprint) {
        parts.push(`server-cert-fingerprint-sha256=${node.certificateFingerprint}`)
      }
      return parts.join(', ')
    }
    case 'socks5': {
      const parts = [`${n} = socks5, ${server}, ${node.port}`]
      if (node.username) parts.push(`username=${node.username}`)
      if (node.password) parts.push(`password=${node.password}`)
      return parts.join(', ')
    }
    case 'http': {
      const parts = [`${n} = ${node.tls ? 'https' : 'http'}, ${server}, ${node.port}`]
      if (node.username) parts.push(`username=${node.username}`)
      if (node.password) parts.push(`password=${node.password}`)
      if (node.tls) parts.push(...tlsFlags())
      return parts.join(', ')
    }
    default:
      return undefined
  }
}

function surgeNode(
  node: ProxyNode,
  name: string,
  target?: ClientTarget,
  surgeTier?: SurgeTier,
  clientFingerprints = false,
): string | undefined {
  const line = surgeNodeBody(node, name, target, surgeTier)
  if (!line || !clientFingerprints || !surgeAppliesClientFingerprint(node)) return line
  const fingerprint = surgeClientFingerprint(node.fingerprint)
  return fingerprint ? `${line}, client-fingerprint=${fingerprint}` : line
}

/** 配置自动更新的默认间隔：与 policy-path 的 update-interval 共用，避免两处不一致。 */
export const SURGE_UPDATE_INTERVAL = 86400

/**
 * Surge 只认文件首行的 `#!MANAGED-CONFIG <url> interval=<秒>`。
 * 地址必须能原样写进一行：带空白 / 控制字符或不是 http(s) 时宁可不写，
 * 也不要生成一行无法解析、甚至把后续配置挤坏的头部。
 */
export function surgeManagedConfigHeader(url: string | undefined): string | undefined {
  const value = (url ?? '').trim()
  if (!value || /[\s\x00-\x1f\x7f]/.test(value)) return undefined
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
    // 只允许完整绝对地址；URL 自身会编码空格等字符，这里用规范化结果。
    if (!/^https?:\/\/[^\s]+$/i.test(parsed.href)) return undefined
    return `#!MANAGED-CONFIG ${parsed.href} interval=${SURGE_UPDATE_INTERVAL}`
  } catch {
    return undefined
  }
}

export function generateSurge(
  nodes: ProxyNode[],
  scheme: RuleScheme,
  options: OutputOptions = {},
): { text: string; skipped: number } {
  scheme = withPolicyGroupIcons(scheme, options.iconTarget ?? options.target)
  const nodesOnly = options.contentMode === 'nodes'
  const remoteSources = nodesOnly
    ? []
    : (options.remoteSubscriptions ?? []).filter((source) => /^https?:\/\//i.test(source.url))
  const remoteSourceIDs = new Set(remoteSources.map((source) => source.id))
  const usable = nodes.filter((n) => !n.isSubscriptionMetadata)
  const inlineNodes = usable.filter((n) => !(n.sourceID && remoteSourceIDs.has(n.sourceID)))
  const names = uniqueDisplayNames(usable, confName, options.nameForNode)
  const displayName = (n: ProxyNode) => names.get(n.id)!
  const network = effectiveNetworkSettings(scheme.networkSettings)
  const testURL = latencyTestURL(scheme.networkSettings)

  const proxyLines: string[] = []
  let skipped = 0
  const emitted = new Set<string>()
  // Surfboard 手册没有 client-fingerprint；仅 Surge iOS / Mac 目标写出。
  const writesClientFingerprint = options.surgeDialect !== 'surfboard'
    && (options.target === undefined || options.target === 'surge' || options.target === 'surge-mac')
  for (const node of inlineNodes) {
    // Surge's policy-path list is proxy lines only and cannot carry the
    // separate [WireGuard …] section, so keep those in full-profile export.
    if (nodesOnly && node.kind === 'wireguard') {
      skipped += 1
      continue
    }
    // Surfboard 与 Surge 共用写法，但它的手册没有这些协议 / 传输 / 插件。
    if (options.surgeDialect === 'surfboard' && !surfboardNodeSupported(node)) {
      skipped += 1
      continue
    }
    const line = surgeNode(node, displayName(node), options.target, options.surgeTier, writesClientFingerprint)
    if (line) {
      proxyLines.push(line)
      emitted.add(node.id)
    } else {
      skipped += 1
    }
  }
  if (nodesOnly) {
    return { text: proxyLines.join('\n') + (proxyLines.length ? '\n' : ''), skipped }
  }
  const emittedNodes = inlineNodes.filter((n) => emitted.has(n.id))
  const allNames = new Set(usable.map(displayName))
  const emittedNames = new Set(emittedNodes.map(displayName))
  const groupNodes = remoteSources.length > 0 ? usable : emittedNodes
  const resolved = nodesOnly ? [] : resolveGroups(scheme, groupNodes, displayName)

  const remoteNameToSource = new Map<string, string>()
  for (const node of usable) {
    if (node.sourceID && remoteSourceIDs.has(node.sourceID)) {
      remoteNameToSource.set(displayName(node), node.sourceID)
    }
  }
  const usedSourceNames = new Set(resolved.map((item) => confName(item.group.name)))
  for (const name of emittedNodes.map(displayName)) usedSourceNames.add(name)
  const sourceGroupNames = new Map<string, string>()
  for (const source of remoteSources) {
    const base = confName(source.name) || '代理集合'
    let candidate = base
    let suffix = 2
    while (usedSourceNames.has(candidate)) {
      candidate = `${base} ${suffix}`
      suffix += 1
    }
    usedSourceNames.add(candidate)
    sourceGroupNames.set(source.id, candidate)
  }
  const quote = (value: string) => `"${value.replace(/"/g, '\\"')}"`
  // 只有完整配置才有自更新意义；节点列表 / 无可发布地址时不写首行。
  const managedHeader = surgeManagedConfigHeader(options.managedConfigURL)
  // 导入方案带 skip-proxy 时原样写出；没有则保留塔台原来的默认直连列表。
  const skipProxy = network.skipProxyHosts?.length
    ? network.skipProxyHosts.join(', ')
    : '127.0.0.1, 192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12, localhost, *.local'

  const out: string[] = [
    ...(managedHeader ? [managedHeader] : []),
    '[General]',
    'loglevel = notify',
    `skip-proxy = ${skipProxy}`,
    // Surfboard 手册没有 tun-excluded-routes，只写 skip-proxy。
    ...(options.surgeDialect !== 'surfboard' && network.tunExcludedRoutes?.length
      ? [`tun-excluded-routes = ${network.tunExcludedRoutes.join(', ')}`]
      : []),
    `dns-server = ${network.dnsServers.join(', ')}`,
    'test-timeout = 5',
    '',
    '[Proxy]',
    ...proxyLines,
    ...surgeWireGuardSections(inlineNodes.filter((node) => emitted.has(node.id) && node.kind === 'wireguard')),
  ]
  if (!nodesOnly) {
    out.push('', '[Proxy Group]')
    for (const source of remoteSources) {
      const name = sourceGroupNames.get(source.id)!
      out.push(`${name} = select, policy-path=${quote(source.url)}, update-interval=${SURGE_UPDATE_INTERVAL}, hidden=true`)
    }
    for (const { group, members } of resolved) {
      const inlineMembers = members.filter(
        (member) => !remoteNameToSource.has(member) && (emittedNames.has(member) || !allNames.has(member)),
      )
      const includedSources = group.nodeFilter
        ? [...new Set(
            members
              .map((member) => remoteNameToSource.get(member))
              .filter((sourceID): sourceID is string => !!sourceID),
          )].map((sourceID) => sourceGroupNames.get(sourceID)).filter(Boolean) as string[]
        : []
      const list = inlineMembers.length ? inlineMembers : includedSources.length ? [] : ['DIRECT']
      const kind = effectiveGroupType(group.type, options.target, group.parameters)
      const parts: string[] = []
      if (kind === 'conditional') {
        // Surge subnet 组：设备名/网段=策略，default= 必须存在。
        const fields = surgeConditionalFields(group.parameters) ?? []
        for (const field of fields) {
          const equal = field.indexOf('=')
          if (equal < 0) continue
          parts.push(`${quote(field.slice(0, equal).trim())}=${confName(field.slice(equal + 1).trim())}`)
        }
      } else {
        parts.push(...list)
        if (kind !== 'select') {
          parts.push(`url=${group.url ?? testURL}`)
          parts.push(`interval=${group.interval ?? 300}`)
          if (group.tolerance) parts.push(`tolerance=${group.tolerance}`)
        }
        if (includedSources.length) {
          parts.push(`include-other-group=${quote(includedSources.join(','))}`)
          if (group.nodeFilter) parts.push(`policy-regex-filter=${quote(group.nodeFilter)}`)
        }
      }
      if (parts.length === 0) parts.push('DIRECT')
      const keyword = kind === 'conditional' ? 'subnet' : kind
      let line = `${confName(group.name)} = ${keyword}, ${parts.join(', ')}`
      const native = nativeGroupOptions(group.parameters, options.target)
      if (native.length) line += native.map(({ key, value }) => `, ${key}=${value}`).join('')
      if (group.icon) line += `, icon-url=${group.icon}`
      if (group.category) line += `, category=${quote(group.category)}`
      out.push(line)
    }
    const filteredRules = filterRulesForTarget(scheme.rules, options.target)
    const inlineRuleSets = new Map<string, {
      key: string
      meta: NonNullable<RoutingRule['inlineSet']>
      lines: string[]
    }>()
    for (const rule of filteredRules) {
      if (!rule.inlineSet) continue
      const existing = inlineRuleSets.get(rule.inlineSet.id)
      const line = surgeInlinePayload(rule)
      if (!line) continue
      if (existing) {
        if (!existing.lines.includes(line)) existing.lines.push(line)
        continue
      }
      inlineRuleSets.set(rule.inlineSet.id, {
        key: `tower-local-${inlineRuleSets.size + 1}`,
        meta: rule.inlineSet,
        lines: [line],
      })
    }

    out.push('', '[Rule]')
    const emittedInlineSets = new Set<string>()
    for (const rule of filteredRules) {
      const group = confName(rule.group)
      if (rule.inlineSet) {
        if (emittedInlineSets.has(rule.inlineSet.id)) continue
        const set = inlineRuleSets.get(rule.inlineSet.id)
        if (set) {
          emittedInlineSets.add(rule.inlineSet.id)
          out.push(inlineSetReference(set.key, set.meta, group))
          continue
        }
      }
      if (rule.type === 'FINAL') out.push(`FINAL,${group}`)
      else if (rule.type === 'RULE-SET' && !supportsRuleSetReference(rule, 'surge', options.target)) continue
      else out.push(compileRuleLine(rule, group, options.target === 'surge-mac' ? 'surge-mac' : 'surge'))
    }
    for (const set of inlineRuleSets.values()) {
      out.push('', `[Ruleset ${set.key}]`, ...set.lines)
    }
  }
  return { text: out.join('\n') + '\n', skipped }
}
