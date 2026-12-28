// 自检：TrustTunnel / SSH / MASQUE / WireGuard / AnyTLS 的解析与跨客户端降级。
// 用法：npm run selfcheck:protocols
import assert from 'node:assert/strict'
import { parseDocument } from 'yaml'
import { CLIENTS, subFormatFor, type ProxyNode, type RuleScheme } from '../src/models/types'
import { parse } from '../src/parser'
import { generateConfig } from '../src/generator'
import { encodeBase64String, decodeBase64String, portHoppingEntries } from '../src/parser/util'
import { exportableTransportHost } from '../src/models/types'
import { buildManualNode, manualDraftFromNode } from '../src/manualNodeForm'
import { clashSkippedCount, generateClashYAML } from '../src/generator/clashYaml'
import { generateEgern } from '../src/generator/egern'
import { generateLoon } from '../src/generator/loon'
import { generateQuanX } from '../src/generator/quanx'
import { generateSingBox } from '../src/generator/singbox'
import { generateSurge } from '../src/generator/surge'
import { surgeBetaNodeCount } from '../src/generator/surgeCapabilities'
import { canonicalNodeURI, generateBase64Subscription } from '../src/generator/base64Sub'
import { nodeShareText } from '../src/generator/shareLink'
import { surfboardNodeSupported } from '../src/generator/nodeCapabilities'
import { analyzeRuleCompatibility } from '../src/generator/compatibility'

let failures = 0

function check(label: string, run: () => void): void {
  try {
    run()
    console.log(`✓ ${label}`)
  } catch (error) {
    failures += 1
    console.error(`✗ ${label}`)
    console.error(`  ${error instanceof Error ? error.message : String(error)}`)
  }
}

const CLASH = `
proxies:
  - name: TT-H2
    type: trusttunnel
    server: tt-h2.example.com
    port: 443
    username: tt-user
    password: tt-pass
    sni: tt-h2.example.com
    skip-cert-verify: false
    quic: false
  - name: TT-H3
    type: trust-tunnel
    server: tt-h3.example.com
    port: 443
    username: tt-user
    password: tt-pass
    sni: tt-h3.example.com
    skip-cert-verify: true
    quic: true
    udp: true
  - name: SSH-Password
    type: ssh
    server: ssh.example.com
    port: 22
    username: ssh-user
    password: ssh-pass
    host-key: [ssh-ed25519 AAAA-test]
  - name: SSH-Key
    type: ssh
    server: ssh-key.example.com
    port: 22
    username: ssh-user
    private-key: |
      -----BEGIN OPENSSH PRIVATE KEY-----
      test
      -----END OPENSSH PRIVATE KEY-----
    private-key-passphrase: demo-passphrase
  - name: Surge AnyTLS
    type: anytls
    server: anytls.example.com
    port: 443
    password: any-pass
    sni: anytls.example.com
  - name: MASQUE Key
    type: masque
    server: masque.example.com
    port: 443
    private-key: demo-private-key
    public-key: demo-public-key
    ip: 172.16.0.2/32
    mtu: 1400
    network: h3
    sni: masque.example.com
    remote-dns-resolve: true
    dns: [1.1.1.1, 8.8.8.8]
    udp: true
`

const scheme: RuleScheme = {
  id: 'test',
  name: 'test',
  description: '',
  groups: [{ name: '节点选择', type: 'select', options: [] }],
  rules: [{ type: 'FINAL', value: '', group: '节点选择' }],
}

const MASQUE_BASIC = {
  type: 'masque-client',
  tag: 'MASQUE Basic',
  server: 'masque-basic.example.com',
  server_port: 443,
  username: 'basic-user',
  password: 'basic-pass',
  path: '/connect',
  version: 2,
  mtu: 1400,
  headers: { 'X-Test': 'demo' },
  disable_version_fallback: true,
  tls: {
    enabled: true,
    server_name: 'masque-basic.example.com',
    insecure: true,
    alpn: ['h2'],
    certificate: ['-----BEGIN CERTIFICATE-----demo'],
  },
}

const SINGBOX_ENDPOINTS = JSON.stringify({
  endpoints: [MASQUE_BASIC],
  outbounds: [{ type: 'direct', tag: 'direct' }],
}, null, 2)

const WIREGUARD: ProxyNode = {
  id: 'wg-node',
  kind: 'wireguard',
  name: 'WG 节点',
  server: 'wg.example.com',
  port: 51820,
  wireGuardPrivateKey: 'wg-private',
  wireGuardPublicKey: 'wg-public',
  wireGuardPreSharedKey: 'wg-psk',
  wireGuardIPv4: '10.0.0.2',
  wireGuardIPv6: 'fd00::2',
  wireGuardAllowedIPs: '0.0.0.0/0,::/0',
  wireGuardReserved: '1,2,3',
  wireGuardMTU: 1420,
  wireGuardPersistentKeepalive: 30,
  tls: false,
  skipCertificateVerification: false,
  rawURI: '',
}

const SURGE_MASQUE = `
[Proxy]
Surge MASQUE = masque, masque-surge.example.com, 443, username=surge-user, password=surge-pass, sni=masque-surge.example.com, alpn=h2, skip-cert-verify=true, server-cert-fingerprint-sha256=${'a'.repeat(64)}
`

const SNELL: ProxyNode = {
  id: 'snell-node',
  kind: 'snell',
  name: 'Snell 节点',
  server: 'snell.example.com',
  port: 8443,
  password: 'snell-psk',
  version: 4,
  obfs: 'http',
  obfsParam: 'obfs.example.com',
  tls: false,
  skipCertificateVerification: false,
  rawURI: '',
}

const SNELL_V6: ProxyNode = {
  ...SNELL,
  id: 'snell-v6-node',
  name: 'Snell v6',
  version: 6,
  obfs: '',
  obfsParam: undefined,
}

const SNELL_V6_OBFS: ProxyNode = {
  ...SNELL,
  id: 'snell-v6-obfs',
  name: 'Snell v6 Obfs',
  version: 6,
}

const SHADOW_TLS: ProxyNode = {
  id: 'shadowtls-node',
  kind: 'ss',
  name: 'ShadowTLS 节点',
  server: 'stls.example.com',
  port: 443,
  cipher: 'aes-128-gcm',
  password: 'inner-password',
  plugin: 'shadow-tls',
  shadowTLS: { version: 3, host: 'front.example.com', password: 'outer-password' },
  tls: false,
  skipCertificateVerification: false,
  rawURI: '',
}

const SNELL_SHADOW_TLS: ProxyNode = {
  id: 'snell-shadowtls-node',
  kind: 'snell',
  name: 'Snell ShadowTLS',
  server: 'snell-stls.example.com',
  port: 443,
  password: 'snell-psk-0123456789ab',
  version: 4,
  plugin: 'shadow-tls',
  shadowTLS: { version: 3, host: 'front.example.com', password: 'outer%pass' },
  tls: false,
  skipCertificateVerification: false,
  rawURI: '',
}

const V2RAY_PLUGIN: ProxyNode = {
  id: 'v2ray-node',
  kind: 'ss',
  name: 'v2ray-plugin 节点',
  server: 'v2ray.example.com',
  port: 443,
  cipher: 'aes-128-gcm',
  password: 'v2-pass',
  plugin: 'v2ray-plugin',
  pluginMux: false,
  transport: 'ws',
  tls: true,
  hostHeader: 'cdn.example.com',
  path: '/ws',
  skipCertificateVerification: false,
  rawURI: '',
}

const SS_TLS: ProxyNode = {
  id: 'ss-tls-node',
  kind: 'ss',
  name: 'SS TLS 节点',
  server: 'ss-tls.example.com',
  port: 443,
  cipher: 'aes-256-gcm',
  password: 'tls-pass',
  tls: true,
  sni: 'ss-tls.example.com',
  skipCertificateVerification: true,
  rawURI: '',
}

const HYSTERIA1: ProxyNode = {
  id: 'hy1-node',
  kind: 'hysteria',
  name: 'HY1 节点',
  server: 'hy1.example.com',
  port: 8443,
  password: 'hy1-pass',
  obfs: 'salamander',
  upMbps: 50,
  downMbps: 100,
  tls: true,
  skipCertificateVerification: false,
  rawURI: '',
}

function parsedNodes(): ProxyNode[] {
  const parsed = parse(CLASH)
  assert.equal(parsed.rejectedLineCount, 0)
  assert.equal(parsed.nodes.length, 6)
  return parsed.nodes
}

function main(): void {
  const nodes = parsedNodes()

  check('Clash YAML 可解析 TrustTunnel / SSH / AnyTLS / MASQUE', () => {
    const tt = nodes.find((node) => node.name === 'TT-H2')
    assert.ok(tt)
    assert.equal(tt.kind, 'trusttunnel')
    assert.equal(tt.tls, true)
    assert.equal(tt.username, 'tt-user')
    assert.equal(tt.password, 'tt-pass')
    assert.equal(tt.trustTunnel?.quic, false)

    const tt3 = nodes.find((node) => node.name === 'TT-H3')
    assert.ok(tt3)
    assert.equal(tt3.trustTunnel?.quic, true)
    assert.equal(tt3.udpRelayEnabled, true)

    const ssh = nodes.find((node) => node.name === 'SSH-Password')
    assert.ok(ssh)
    assert.equal(ssh.kind, 'ssh')
    assert.equal(ssh.username, 'ssh-user')
    assert.deepEqual(ssh.ssh?.hostKeys, ['ssh-ed25519 AAAA-test'])

    const sshKey = nodes.find((node) => node.name === 'SSH-Key')
    assert.ok(sshKey)
    assert.ok(sshKey.ssh?.privateKey?.includes('BEGIN OPENSSH PRIVATE KEY'))
    assert.equal(sshKey.ssh?.privateKeyPassphrase, 'demo-passphrase')

    const masque = nodes.find((node) => node.name === 'MASQUE Key')
    assert.ok(masque)
    assert.equal(masque.kind, 'masque')
    assert.equal(masque.masque?.mode, 'keyConnectIP')
    assert.equal(masque.masque?.ipv4, '172.16.0.2/32')
    assert.equal(masque.masque?.mtu, 1400)
    assert.equal(masque.masque?.network, 'h3')
    assert.equal(masque.udpRelayEnabled, true)
  })

  check('Mihomo YAML 写出 TrustTunnel / SSH / MASQUE', () => {
    const text = generateClashYAML(nodes, scheme, { target: 'clash-verge' })
    assert.ok(text.includes('type: trusttunnel'))
    assert.ok(text.includes('username: "tt-user"'))
    assert.ok(text.includes('password: "tt-pass"'))
    assert.ok(text.includes('quic: true'))
    assert.ok(text.includes('udp: true'))
    assert.ok(text.includes('type: ssh'))
    assert.ok(text.includes('host-key: ["ssh-ed25519 AAAA-test"]'))
    assert.ok(text.includes('type: masque'))
    assert.ok(text.includes('private-key: "demo-private-key"'))
    assert.ok(text.includes('network: "quic"'))
    assert.ok(text.includes('remote-dns-resolve: true'))
    assert.ok(text.includes('dns: ["1.1.1.1", "8.8.8.8"]'))
    assert.ok(text.includes('SSH-Key'))
    assert.ok(text.includes('private-key: "-----BEGIN OPENSSH PRIVATE KEY-----\\ntest\\n-----END OPENSSH PRIVATE KEY-----"'))
    assert.ok(text.includes('private-key-passphrase: "demo-passphrase"'))
  })

  check('Stash 跳过 host-key SSH，但写出私钥登录', () => {
    const text = generateClashYAML(nodes, scheme, { target: 'clash' })
    assert.ok(!text.includes('TT-H2'))
    assert.ok(text.includes('TT-H3'))
    assert.ok(!text.includes('SSH-Password'))
    assert.ok(text.includes('SSH-Key'))
    assert.ok(text.includes('user: "ssh-user"'))
    assert.ok(text.includes('private-key: "-----BEGIN OPENSSH PRIVATE KEY-----\\ntest'))
    assert.ok(!text.includes('type: masque'))
  })

  check('Karing 不写 TrustTunnel', () => {
    const text = generateClashYAML(nodes, scheme, { target: 'karing' })
    assert.ok(!text.includes('type: trusttunnel'))
    assert.ok(text.includes('type: anytls'))
    assert.equal(clashSkippedCount(nodes, 'karing'), 3)
  })

  check('Surge 写出 trust-tunnel / ssh / anytls', () => {
    const result = generateSurge(nodes, scheme)
    assert.ok(result.text.includes('= trust-tunnel,'))
    assert.ok(result.text.includes('h3=true'))
    assert.ok(result.text.includes('= ssh,'))
    assert.ok(result.text.includes('server-fingerprint="ssh-ed25519 AAAA-test"'))
    assert.ok(result.text.includes('= anytls,'))
    assert.equal(result.skipped, 2) // SSH-Key 需要 [Keystore]，MASQUE 非 Surge 类型
  })

  check('Surge / Clash 导入 TrustTunnel 随机认证密钥', () => {
    const surge = parse('[Proxy]\nTT = trust-tunnel, tt.example.com, 443, username=u, password=p, sni=tt.example.com, client-random-auth-key=a1b2c3d4\nBad = trust-tunnel, tt2.example.com, 443, username=u, password=p, client-random-auth-key=not-hex\n')
    assert.equal(surge.nodes.length, 1)
    assert.equal(surge.nodes[0].trustTunnel?.clientRandomAuthKey, 'a1b2c3d4')
    assert.equal(surge.rejectedLineCount, 1)
    const clash = parse('proxies:\n  - name: TT-Key\n    type: trusttunnel\n    server: tt.example.com\n    port: 443\n    username: u\n    password: p\n    sni: tt.example.com\n    client-random-auth-key: a1b2c3d4\n')
    assert.equal(clash.nodes.length, 1)
    assert.equal(clash.nodes[0].trustTunnel?.clientRandomAuthKey, 'a1b2c3d4')
  })

  check('TrustTunnel 随机认证密钥写入 Surge 正式版', () => {
    const base = nodes.find((node) => node.name === 'TT-H2')!
    const node: ProxyNode = {
      ...base,
      id: 'tt-auth-key',
      name: 'TT Auth Key',
      trustTunnel: { quic: false, clientRandomAuthKey: 'a1b2c3d4' },
    }
    const surge = generateSurge([node], scheme)
    assert.equal(surge.skipped, 0)
    assert.ok(surge.text.includes('client-random-auth-key=a1b2c3d4'))
    const tier1 = generateSurge([node], scheme, { target: 'surge', surgeTier: 1 })
    assert.equal(tier1.skipped, 0)
    assert.ok(tier1.text.includes('client-random-auth-key=a1b2c3d4'))
    assert.equal(clashSkippedCount([node], 'clash-verge'), 1)
    // 正式版已经能写，不需要再生成 Surge 测试版档位。
    assert.equal(surgeBetaNodeCount([node]), 0)
    const ipOnly: ProxyNode = { ...node, server: '1.2.3.4', sni: undefined }
    assert.equal(generateSurge([ipOnly], scheme, { target: 'surge', surgeTier: 1 }).skipped, 1)
    const hostnameOnly: ProxyNode = { ...node, sni: undefined }
    assert.equal(generateSurge([hostnameOnly], scheme, { target: 'surge', surgeTier: 1 }).skipped, 0)
  })

  check('Surge 写出 WireGuard section', () => {
    const result = generateSurge([WIREGUARD], scheme, { target: 'surge' })
    assert.equal(result.skipped, 0)
    assert.ok(result.text.includes('= wireguard, section-name=tower-wg-node'))
    assert.ok(result.text.includes('[WireGuard tower-wg-node]'))
    assert.ok(result.text.includes('private-key = wg-private'))
    assert.ok(result.text.includes('self-ip = 10.0.0.2'))
    assert.ok(result.text.includes('self-ip-v6 = fd00::2'))
    assert.ok(result.text.includes('mtu = 1420'))
    assert.ok(result.text.includes('peer = (public-key = wg-public, allowed-ips = "0.0.0.0/0,::/0", endpoint = wg.example.com:51820, preshared-key = wg-psk, keepalive = 30, client-id = 1/2/3)'))
  })

  check('Loon 写出 WireGuard peers', () => {
    const result = generateLoon([WIREGUARD], scheme, { target: 'loon' })
    assert.equal(result.skipped, 0)
    assert.ok(result.text.includes('= wireguard, interface-ip=10.0.0.2'))
    assert.ok(result.text.includes('private-key="wg-private"'))
    assert.ok(result.text.includes('peers=[{public-key="wg-public",allowed-ips="0.0.0.0/0,::/0",endpoint=wg.example.com:51820,reserved=[1,2,3],preshared-key="wg-psk"}]'))
    assert.ok(result.text.includes('udp=true'))
  })

  check('Base64 订阅跳过没有 URI 的 TrustTunnel / SSH / MASQUE', () => {
    const result = generateBase64Subscription(nodes)
    assert.equal(result.skipped, 5) // TrustTunnel × 2 + SSH × 2 + MASQUE，AnyTLS 可写
    assert.ok(result.text.length > 0)
  })

  check('Egern 写出 SSH host key，跳过带口令的私钥', () => {
    const result = generateEgern(nodes, scheme)
    assert.equal(result.skipped, 4) // TrustTunnel × 2 + 带口令私钥 + MASQUE
    assert.ok(result.text.includes('type: ssh') || result.text.includes('  - ssh:'))
    assert.ok(result.text.includes('host_keys: ["ssh-ed25519 AAAA-test"]'))
    assert.ok(!result.text.includes('SSH-Key'))
  })

  check('V2Box 写出 WireGuard URI，Anywhere 跳过', () => {
    const v2box = generateBase64Subscription([WIREGUARD], { target: 'v2box' })
    assert.equal(v2box.skipped, 0)
    const link = new URL(decodeBase64String(v2box.text)!)
    assert.equal(link.protocol, 'wireguard:')
    assert.equal(link.username, 'wg-private')
    assert.equal(link.hostname, 'wg.example.com')
    assert.equal(link.port, '51820')
    assert.equal(link.searchParams.get('publickey'), 'wg-public')
    assert.equal(link.searchParams.get('address'), '10.0.0.2,fd00::2')
    assert.equal(link.searchParams.get('reserved'), '1,2,3')
    assert.equal(link.searchParams.get('mtu'), '1420')
    assert.equal(link.searchParams.get('keepalive'), '30')

    const anywhere = generateBase64Subscription([WIREGUARD], { target: 'anywhere' })
    assert.equal(anywhere.skipped, 1)
  })

  check('Anywhere 过滤节点并转换 URI 方言', () => {
    const sample = (id: string, kind: ProxyNode['kind']): ProxyNode => ({
      id,
      kind,
      name: id,
      server: `${id}.example.com`,
      port: 443,
      tls: true,
      skipCertificateVerification: false,
      rawURI: '',
    })
    const vless: ProxyNode = {
      ...sample('vless', 'vless'),
      uuid: '11111111-1111-1111-1111-111111111111',
      transport: 'grpc',
      hostHeader: 'grpc.example.com',
      path: 'svc',
      sni: 'vless.example.com',
      fingerprint: 'chrome',
      flow: 'xtls-rprx-vision',
      udpRelayEnabled: true,
    }
    const anytls: ProxyNode = {
      ...sample('anytls', 'anytls'),
      password: 'any-pass',
      sni: 'anytls.example.com',
      idleSessionCheckInterval: 30,
      idleSessionTimeout: 60,
      minIdleSession: 2,
      udpRelayEnabled: true,
    }
    const result = generateBase64Subscription([vless, anytls], { target: 'anywhere' })
    assert.equal(result.skipped, 0)
    const links = decodeBase64String(result.text)!.split('\n').map((uri) => new URL(uri))
    assert.equal(links[0].searchParams.get('fp'), 'chrome_133')
    assert.equal(links[0].searchParams.get('authority'), 'grpc.example.com')
    assert.equal(links[0].searchParams.get('flow'), 'xtls-rprx-vision')
    assert.equal(links[1].searchParams.get('ici'), '30')
    assert.equal(links[1].searchParams.get('it'), '60')
    assert.equal(links[1].searchParams.get('mis'), '2')

    const insecure = { ...vless, id: 'insecure', skipCertificateVerification: true }
    assert.equal(generateBase64Subscription([insecure], { target: 'anywhere' }).skipped, 1)
  })

  check('sing-box 写出 WireGuard endpoint / SSH / AnyTLS / Snell / Hysteria 1', () => {
    const all = [...nodes, WIREGUARD, SNELL, HYSTERIA1]
    const result = generateSingBox(all, scheme, { target: 'sing-box' })
    assert.equal(result.skipped, 3) // TrustTunnel × 2 + key MASQUE
    const config = JSON.parse(result.text)
    assert.equal(config.endpoints.length, 1)
    const endpoint = config.endpoints[0]
    assert.equal(endpoint.type, 'wireguard')
    assert.deepEqual(endpoint.address, ['10.0.0.2/32', 'fd00::2/128'])
    assert.equal(endpoint.private_key, 'wg-private')
    assert.equal(endpoint.mtu, 1420)
    assert.deepEqual(endpoint.peers[0], {
      address: 'wg.example.com',
      port: 51820,
      public_key: 'wg-public',
      allowed_ips: ['0.0.0.0/0', '::/0'],
      pre_shared_key: 'wg-psk',
      reserved: [1, 2, 3],
      persistent_keepalive_interval: 30,
    })
    assert.ok(!config.outbounds.some((item: { type?: string }) => item.type === 'wireguard'))
    assert.ok(config.outbounds.some((item: { type?: string }) => item.type === 'anytls'))
    assert.ok(config.outbounds.some((item: Record<string, unknown>) => item.type === 'snell' && item.psk === 'snell-psk' && item.version === 4))
    assert.ok(config.outbounds.some((item: Record<string, unknown>) => item.type === 'hysteria' && item.auth_str === 'hy1-pass'))
    const keySsh = config.outbounds.find((item: { type?: string; private_key?: string }) =>
      item.type === 'ssh' && item.private_key)
    assert.ok(keySsh)
    assert.ok(keySsh.private_key.includes('BEGIN OPENSSH PRIVATE KEY'))
    assert.equal(keySsh.private_key_passphrase, 'demo-passphrase')
    assert.ok(config.outbounds.some((item: { type?: string; host_key?: string[] }) =>
      item.type === 'ssh' && item.host_key?.[0] === 'ssh-ed25519 AAAA-test'))
  })

  check('Hiddify 使用旧式 WireGuard outbound，并跳过 Snell', () => {
    const all = [...nodes, WIREGUARD, SNELL, HYSTERIA1]
    const result = generateSingBox(all, scheme, { target: 'hiddify' })
    assert.equal(result.skipped, 4) // TrustTunnel × 2 + MASQUE + Snell
    const config = JSON.parse(result.text)
    const wireguard = config.endpoints?.find((item: { type?: string }) => item.type === 'wireguard')
    assert.ok(wireguard)
    assert.deepEqual(wireguard.address, ['10.0.0.2/32', 'fd00::2/128'])
    assert.equal(wireguard.peers[0].public_key, 'wg-public')
    assert.deepEqual(wireguard.peers[0].reserved, [1, 2, 3])
    assert.ok(!config.outbounds.some((item: { type?: string }) => item.type === 'wireguard'))
    assert.ok(config.outbounds.some((item: { type?: string }) => item.type === 'anytls'))
    assert.ok(config.outbounds.some((item: { type?: string }) => item.type === 'ssh'))
    assert.ok(config.outbounds.some((item: { type?: string }) => item.type === 'hysteria'))
    assert.ok(!config.outbounds.some((item: { type?: string }) => item.type === 'snell'))
  })

  check('Surge masque Basic-auth CONNECT 可导入并写回', () => {
    const parsed = parse(SURGE_MASQUE)
    assert.equal(parsed.rejectedLineCount, 0)
    assert.equal(parsed.nodes.length, 1)
    const node = parsed.nodes[0]
    assert.equal(node.kind, 'masque')
    assert.equal(node.masque, undefined)
    assert.equal(node.username, 'surge-user')
    assert.equal(node.password, 'surge-pass')
    assert.equal(node.sni, 'masque-surge.example.com')
    assert.equal(node.alpn, 'h2')
    assert.equal(node.skipCertificateVerification, true)
    assert.equal(node.certificateFingerprint, 'a'.repeat(64))

    const surge = generateSurge([node], scheme)
    assert.equal(surge.skipped, 0)
    assert.ok(surge.text.includes('= masque,'))
    assert.ok(surge.text.includes('username=surge-user'))
    assert.ok(surge.text.includes('alpn=h2'))
    assert.ok(surge.text.includes(`server-cert-fingerprint-sha256=${'a'.repeat(64)}`))

    const clash = generateClashYAML([node], scheme, { target: 'clash-verge' })
    assert.ok(!clash.includes('Surge MASQUE'))
    const singbox = generateSingBox([node], scheme, { target: 'sing-box' })
    assert.equal(singbox.skipped, 1)
    assert.ok(!JSON.parse(singbox.text).endpoints)
    const b64 = generateBase64Subscription([node])
    assert.equal(b64.skipped, 1)
  })

  check('非法 Surge masque 字段不会被静默丢弃', () => {
    const parsed = parse('[Proxy]\nBad MASQUE = masque, bad.example.com, 443, unknown=value\n')
    assert.equal(parsed.nodes.length, 0)
    assert.equal(parsed.rejectedLineCount, 1)
  })

  check('Snell v6 mode：default 省略，非默认保留，未知值拒绝', () => {
    const surge = parse('[Proxy]\nDefault = snell, 1.2.3.4, 443, psk=abc, version=6, mode=default\nImplicit = snell, 1.2.3.5, 443, psk=abc, version=6\nUnshaped = snell, 1.2.3.6, 443, psk=abc, version=6, mode=unshaped\nUnsafe = snell, 1.2.3.7, 443, psk=abc, version=6, mode=unsafe-raw\n')
    assert.equal(surge.nodes.length, 4)
    assert.equal(surge.rejectedLineCount, 0)
    assert.equal(surge.nodes[0].snellMode, undefined)
    assert.equal(surge.nodes[1].snellMode, undefined)
    assert.equal(surge.nodes[2].snellMode, 'unshaped')
    assert.equal(surge.nodes[3].snellMode, 'unsafe-raw')

    const surgeOut = generateSurge([surge.nodes[2]], scheme)
    assert.equal(surgeOut.skipped, 0)
    assert.ok(surgeOut.text.includes('mode=unshaped'))

    const clash = parse('proxies:\n  - name: Snell v6\n    type: snell\n    server: snell.example.com\n    port: 443\n    psk: psk-0123456789ab\n    version: 6\n    mode: unshaped\n')
    assert.equal(clash.nodes.length, 1)
    assert.equal(clash.nodes[0].snellMode, 'unshaped')
    const clashOut = generateClashYAML([clash.nodes[0]], scheme, { target: 'flclash' })
    assert.ok(clashOut.includes('mode: "unshaped"'))

    const bad = parse('proxies:\n  - name: Snell bad\n    type: snell\n    server: snell.example.com\n    port: 443\n    psk: abc\n    version: 6\n    mode: bogus\n')
    assert.equal(bad.nodes.length, 0)
    assert.equal(bad.rejectedLineCount, 1)
    const oldVersion = parse('proxies:\n  - name: Snell v4 mode\n    type: snell\n    server: snell.example.com\n    port: 443\n    psk: abc\n    version: 4\n    mode: unshaped\n')
    assert.equal(oldVersion.nodes.length, 0)
  })

  check('AmneziaWG：Clash / URI 解析，只导出到确认的 mihomo 目标', () => {
    const parsed = parse(`
proxies:
  - name: AWG
    type: wireguard
    server: wg.example.com
    port: 51820
    private-key: private
    public-key: public
    ip: 10.0.0.2/32
    jc: 5
    jmin: 200
    jmax: 300
    s1: 10
    s2: 20
    s3: 30
    h1: 1
    h2: 2
    h3: 3
    h4: 4
`)
    assert.equal(parsed.rejectedLineCount, 0)
    const node = parsed.nodes[0]
    assert.equal(node.kind, 'wireguard')
    assert.deepEqual(node.wireGuardAmnezia, {
      jc: 5, jmin: 200, jmax: 300, s1: 10, s2: 20, s3: 30, h1: 1, h2: 2, h3: 3, h4: 4,
    })
    const yamlText = generateClashYAML([node], scheme, { target: 'flclash' })
    for (const line of ['jc: 5', 'jmin: 200', 'jmax: 300', 's3: 30', 'h4: 4']) {
      assert.ok(yamlText.includes(line))
    }
    assert.equal(clashSkippedCount([node], 'flclash'), 0)
    assert.equal(clashSkippedCount([node], 'mihomo-party'), 0)
    assert.equal(clashSkippedCount([node], 'clash-verge'), 0)
    assert.equal(clashSkippedCount([node], 'clash'), 1)
    assert.equal(clashSkippedCount([node], 'karing'), 1)
    assert.equal(generateSurge([node], scheme).skipped, 1)
    assert.equal(generateSingBox([node], scheme, { target: 'hiddify' }).skipped, 1)

    const uri = parse('wireguard://private@wg.example.com:51820?publickey=public&address=10.0.0.2/32&jc=5&jmin=200&jmax=300#AWG')
    assert.equal(uri.nodes.length, 1)
    assert.equal(uri.nodes[0].wireGuardAmnezia?.jc, 5)

    // amneziawg:// 链接与 Base64 订阅必须保留全部混淆参数，不能退化成普通 WireGuard。
    const amnezia = parse('amneziawg://private@wg.example.com:51820?publickey=public&address=10.0.0.2/32&jc=5&jmin=200&jmax=300&s1=10&s2=20&s3=30&h1=1&h2=2&h3=3&h4=4#AWG')
    assert.equal(amnezia.nodes.length, 1)
    assert.equal(amnezia.nodes[0].kind, 'wireguard')
    assert.deepEqual(amnezia.nodes[0].wireGuardAmnezia, {
      jc: 5, jmin: 200, jmax: 300, s1: 10, s2: 20, s3: 30, h1: 1, h2: 2, h3: 3, h4: 4,
    })

    const shared = generateBase64Subscription([amnezia.nodes[0]], { target: 'v2box' })
    // Base64 目标仍按客户端能力跳过 AmneziaWG 节点，不能退化成普通 WireGuard。
    assert.equal(shared.skipped, 1)
    const manualShare = nodeShareText({ ...amnezia.nodes[0], rawURI: '', isManual: true })
    assert.ok(manualShare?.startsWith('wireguard://'))
    assert.ok(manualShare?.includes('jc=5'))
    assert.ok(manualShare?.includes('h4=4'))
    assert.deepEqual(parse(manualShare!).nodes[0].wireGuardAmnezia, amnezia.nodes[0].wireGuardAmnezia)
    const wrapped = parse(encodeBase64String(manualShare!))
    assert.equal(wrapped.nodes.length, 1)
    assert.deepEqual(wrapped.nodes[0].wireGuardAmnezia, amnezia.nodes[0].wireGuardAmnezia)

    const badJc = parse('proxies:\n  - name: AWG bad\n    type: wireguard\n    server: wg.example.com\n    port: 51820\n    private-key: p\n    public-key: q\n    jc: 0\n')
    assert.equal(badJc.nodes.length, 0)
    const badRange = parse('proxies:\n  - name: AWG range\n    type: wireguard\n    server: wg.example.com\n    port: 51820\n    private-key: p\n    public-key: q\n    jmin: 300\n    jmax: 200\n')
    assert.equal(badRange.nodes.length, 0)
  })

  check('Surge 跳过带 obfs 的 Snell v6', () => {
    const skipped = generateSurge([SNELL_V6_OBFS], scheme)
    assert.equal(skipped.skipped, 1)
    assert.ok(!skipped.text.includes('Snell v6 Obfs'))
    const ok = generateSurge([SNELL_V6], scheme)
    assert.equal(ok.skipped, 0)
    assert.ok(ok.text.includes('version=6'))
  })

  check('sing-box masque-client 可导入为 basic CONNECT-IP', () => {
    const parsed = parse(SINGBOX_ENDPOINTS)
    assert.equal(parsed.rejectedLineCount, 0)
    assert.equal(parsed.nodes.length, 1)
    const node = parsed.nodes[0]
    assert.equal(node.kind, 'masque')
    assert.equal(node.name, 'MASQUE Basic')
    assert.equal(node.server, 'masque-basic.example.com')
    assert.equal(node.port, 443)
    assert.equal(node.username, 'basic-user')
    assert.equal(node.password, 'basic-pass')
    assert.equal(node.path, '/connect')
    assert.equal(node.tls, true)
    assert.equal(node.sni, 'masque-basic.example.com')
    assert.equal(node.alpn, 'h2')
    assert.equal(node.skipCertificateVerification, true)
    assert.equal(node.masque?.mode, 'basicConnectIP')
    assert.equal(node.masque?.httpVersion, 2)
    assert.equal(node.masque?.mtu, 1400)
    assert.deepEqual(node.masque?.headers, { 'X-Test': 'demo' })
    assert.equal(node.masque?.disableVersionFallback, true)
    assert.deepEqual(node.masque?.certificate, ['-----BEGIN CERTIFICATE-----demo'])
  })

  check('Base64 包装的 masque-client JSON 也能导入', () => {
    const parsed = parse(encodeBase64String(SINGBOX_ENDPOINTS))
    assert.equal(parsed.nodes.length, 1)
    assert.equal(parsed.nodes[0].masque?.mode, 'basicConnectIP')
  })

  check('sing-box MT 暂不写 basic MASQUE endpoint（等 1.15）', () => {
    const node = parse(SINGBOX_ENDPOINTS).nodes[0]
    const result = generateSingBox([node], scheme, { target: 'sing-box' })
    assert.equal(result.skipped, 1)
    const config = JSON.parse(result.text)
    assert.ok(!config.endpoints)
  })

  check('basic MASQUE 不写入 mihomo、sing-box 或 Hiddify', () => {
    const node = parse(SINGBOX_ENDPOINTS).nodes[0]
    assert.equal(clashSkippedCount([node], 'clash-verge'), 1)
    const clash = generateClashYAML([node], scheme, { target: 'clash-verge' })
    assert.ok(!clash.includes('MASQUE Basic'))
    for (const target of ['sing-box', 'hiddify'] as const) {
      const result = generateSingBox([node], scheme, { target })
      assert.equal(result.skipped, 1)
      assert.ok(!JSON.parse(result.text).endpoints)
    }
  })

  check('非法或未支持的 masque-client 字段不会被静默降级', () => {
    const bad = JSON.stringify({
      endpoints: [
        { ...MASQUE_BASIC, system: true },
        { ...MASQUE_BASIC, 'unknown-field': true },
        { ...MASQUE_BASIC, version: 1, tls: { enabled: false } },
      ],
    })
    const parsed = parse(bad)
    assert.equal(parsed.nodes.length, 0)
    assert.equal(parsed.rejectedLineCount, 3)
  })

  check('ShadowTLS：Surge / Loon / sing-box / Hiddify 写出，QuanX 跳过', () => {
    const surge = generateSurge([SHADOW_TLS], scheme)
    assert.equal(surge.skipped, 0)
    assert.ok(surge.text.includes('shadow-tls-password=outer-password'))
    assert.ok(surge.text.includes('shadow-tls-sni=front.example.com'))
    assert.ok(surge.text.includes('shadow-tls-version=3'))

    const loon = generateLoon([SHADOW_TLS], scheme, { target: 'loon' })
    assert.equal(loon.skipped, 0)
    assert.ok(loon.text.includes('shadow-tls-password=outer-password'))

    const singbox = generateSingBox([SHADOW_TLS], scheme, { target: 'sing-box' })
    assert.equal(singbox.skipped, 0)
    const config = JSON.parse(singbox.text)
    const helper = config.outbounds.find((item: { type?: string }) => item.type === 'shadowtls')
    assert.ok(helper)
    assert.equal(helper.version, 3)
    assert.equal(helper.tls.server_name, 'front.example.com')
    const inner = config.outbounds.find((item: { tag?: string }) => item.tag === 'ShadowTLS 节点')
    assert.equal(inner.detour, helper.tag)
    assert.equal(inner.network, 'tcp')

    const hiddify = generateSingBox([SHADOW_TLS], scheme, { target: 'hiddify' })
    assert.equal(hiddify.skipped, 0)
    assert.ok(JSON.parse(hiddify.text).outbounds.some((item: { tag?: string }) =>
      String(item.tag).startsWith('§hide§tower-shadowtls-')))

    const quanx = generateQuanX([SHADOW_TLS], scheme)
    assert.equal(quanx.skipped, 1)
  })

  check('Snell + ShadowTLS：解析保留，仅 Surge 导出', () => {
    const parsed = parse('[Proxy]\nWrapped = snell, snell.example.com, 443, psk=psk-0123456789ab, version=4, shadow-tls-password=outer-pass, shadow-tls-sni=front.example.com, shadow-tls-version=3\n')
    assert.equal(parsed.rejectedLineCount, 0)
    assert.equal(parsed.nodes.length, 1)
    const node = parsed.nodes[0]
    assert.equal(node.kind, 'snell')
    assert.equal(node.plugin, 'shadow-tls')
    assert.deepEqual(node.shadowTLS, {
      version: 3,
      host: 'front.example.com',
      password: 'outer-pass',
      skipCertificateVerification: false,
    })

    const surge = generateSurge([node], scheme)
    assert.equal(surge.skipped, 0)
    assert.ok(surge.text.includes('shadow-tls-password=outer-pass'))
    assert.ok(surge.text.includes('shadow-tls-sni=front.example.com'))
    assert.ok(surge.text.includes('shadow-tls-version=3'))

    const escaped = generateSurge([SNELL_SHADOW_TLS], scheme)
    assert.equal(escaped.skipped, 0)
    assert.ok(escaped.text.includes('shadow-tls-password=outer%25pass'))

    assert.equal(generateQuanX([SNELL_SHADOW_TLS], scheme).skipped, 1)
    assert.equal(generateLoon([SNELL_SHADOW_TLS], scheme, { target: 'loon' }).skipped, 1)
    assert.equal(clashSkippedCount([SNELL_SHADOW_TLS], 'clash-verge'), 1)

    // 不完整的组合与未知 shadow-tls 键必须拒绝，不能导出成裸 Snell。
    const missingHost = parse('[Proxy]\nNo Host = snell, snell.example.com, 443, psk=abc, shadow-tls-password=outer-pass, shadow-tls-version=3\n')
    assert.equal(missingHost.nodes.length, 0)
    const unknown = parse('[Proxy]\nUnknown = snell, snell.example.com, 443, psk=abc, shadow-tls-password=outer-pass, shadow-tls-sni=front.example.com, shadow-tls-version=3, shadow-tls-skip-verify=true\n')
    assert.equal(unknown.nodes.length, 0)
    // version 1 不要求密码。
    const v1 = parse('[Proxy]\nV1 = snell, snell.example.com, 443, psk=abc, shadow-tls-sni=front.example.com, shadow-tls-version=1\n')
    assert.equal(v1.nodes.length, 1)
    assert.equal(v1.nodes[0].shadowTLS?.version, 1)
  })

  check('Clash Snell + ShadowTLS：plugin 与 obfs-opts 两种写法', () => {
    const pluginNode = parse(`
proxies:
  - name: Snell Plugin
    type: snell
    server: snell.example.com
    port: 443
    psk: psk-0123456789ab
    version: 4
    plugin: shadow-tls
    plugin-opts:
      host: front.example.com
      password: outer-pass
      version: 3
`)
    assert.equal(pluginNode.rejectedLineCount, 0)
    const node = pluginNode.nodes[0]
    assert.equal(node.kind, 'snell')
    assert.equal(node.plugin, 'shadow-tls')
    assert.deepEqual(node.shadowTLS, {
      version: 3,
      host: 'front.example.com',
      password: 'outer-pass',
      skipCertificateVerification: false,
    })

    const obfsNode = parse(`
proxies:
  - name: Snell Obfs Opts
    type: snell
    server: snell.example.com
    port: 443
    psk: psk-0123456789ab
    version: 4
    obfs-opts:
      mode: shadow-tls
      host: front.example.com
      password: outer-pass
      version: 3
`)
    assert.equal(obfsNode.rejectedLineCount, 0)
    assert.equal(obfsNode.nodes[0].plugin, 'shadow-tls')
    assert.equal(obfsNode.nodes[0].obfs, undefined)
    assert.equal(obfsNode.nodes[0].shadowTLS?.host, 'front.example.com')

    const surge = generateSurge([node], scheme)
    assert.equal(surge.skipped, 0)
    assert.ok(surge.text.includes('shadow-tls-password=outer-pass'))

    const simpleObfs = parse(`
proxies:
  - name: Snell HTTP
    type: snell
    server: snell.example.com
    port: 443
    psk: psk-0123456789ab
    version: 4
    obfs-opts:
      mode: http
      host: obfs.example.com
`)
    assert.equal(simpleObfs.rejectedLineCount, 0)
    assert.equal(simpleObfs.nodes[0].obfs, 'http')
    assert.equal(simpleObfs.nodes[0].obfsParam, 'obfs.example.com')
    assert.equal(simpleObfs.nodes[0].shadowTLS, undefined)

    const unknownMode = parse(`
proxies:
  - name: Snell Unknown
    type: snell
    server: snell.example.com
    port: 443
    psk: psk-0123456789ab
    version: 4
    obfs-opts:
      mode: grpc
`)
    assert.equal(unknownMode.nodes.length, 0)
    const unknownPlugin = parse(`
proxies:
  - name: Snell Plugin Unknown
    type: snell
    server: snell.example.com
    port: 443
    psk: psk-0123456789ab
    version: 4
    plugin: v2ray-plugin
`)
    assert.equal(unknownPlugin.nodes.length, 0)
    const missingPassword = parse(`
proxies:
  - name: Snell No Password
    type: snell
    server: snell.example.com
    port: 443
    psk: psk-0123456789ab
    version: 4
    plugin: shadow-tls
    plugin-opts:
      host: front.example.com
      version: 3
`)
    assert.equal(missingPassword.nodes.length, 0)
  })

  check('v2ray-plugin：不支持的目标跳过，支持的写出插件', () => {
    for (const result of [
      generateSurge([V2RAY_PLUGIN], scheme),
      generateLoon([V2RAY_PLUGIN], scheme, { target: 'loon' }),
      generateEgern([V2RAY_PLUGIN], scheme),
    ]) {
      assert.equal(result.skipped, 1)
      assert.ok(!result.text.includes('v2ray-plugin 节点'))
    }

    const quanx = generateQuanX([V2RAY_PLUGIN], scheme)
    assert.equal(quanx.skipped, 0)
    assert.ok(quanx.text.includes('obfs=wss'))
    assert.ok(quanx.text.includes('obfs-host=cdn.example.com'))
    assert.ok(quanx.text.includes('obfs-uri=/ws'))

    const singbox = generateSingBox([V2RAY_PLUGIN], scheme, { target: 'sing-box' })
    assert.equal(singbox.skipped, 0)
    const ss = JSON.parse(singbox.text).outbounds.find((item: { type?: string }) =>
      item.type === 'shadowsocks')
    assert.equal(ss.plugin, 'v2ray-plugin')
    assert.match(ss.plugin_opts, /mode=websocket/)
    assert.match(ss.plugin_opts, /mux=0/)
    assert.match(ss.plugin_opts, /host=cdn\.example\.com/)
    assert.match(ss.plugin_opts, /path=\/ws/)

    const clash = generateClashYAML([V2RAY_PLUGIN], scheme, { target: 'clash-verge' })
    assert.ok(clash.includes('plugin: v2ray-plugin'))
    assert.ok(clash.includes('mode: websocket'))
    assert.equal(generateBase64Subscription([V2RAY_PLUGIN]).skipped, 1)
  })

  check('Quantumult X 1.9.0 导出 Hysteria 2', () => {
    const base: ProxyNode = {
      id: 'hy2-quanx',
      kind: 'hysteria2',
      name: 'Hy2 QuanX',
      server: 'hy2.example.com',
      port: 443,
      password: 'hy2-pass',
      tls: true,
      skipCertificateVerification: false,
      rawURI: '',
    }
    const plain = generateQuanX([base], scheme)
    assert.equal(plain.skipped, 0)
    assert.ok(plain.text.includes('hysteria2=hy2.example.com:443'))
    assert.ok(plain.text.includes('password=hy2-pass'))
    assert.ok(plain.text.includes('udp-relay=true'))

    const salamander = generateQuanX([{ ...base, id: 'hy2-salamander', obfs: 'salamander', obfsParam: 'obfs-pass' }], scheme)
    assert.equal(salamander.skipped, 0)
    assert.ok(salamander.text.includes('salamander-password=obfs-pass'))
    assert.ok(!salamander.text.includes('obfs=salamander'))

    const gecko = generateQuanX([{ ...base, id: 'hy2-gecko', obfs: 'gecko', obfsParam: 'gecko-pass' }], scheme)
    assert.equal(gecko.skipped, 0)
    assert.ok(gecko.text.includes('gecko-password=gecko-pass'))

    const shortObfs = generateQuanX([{ ...base, id: 'hy2-short', obfs: 'salamander', obfsParam: 'abc' }], scheme)
    assert.equal(shortObfs.skipped, 1)
    const unknownObfs = generateQuanX([{ ...base, id: 'hy2-unknown', obfs: 'xor', obfsParam: 'long-enough' }], scheme)
    assert.equal(unknownObfs.skipped, 1)

    const hopping = generateQuanX([{ ...base, id: 'hy2-hopping', portHopping: '20000-30000' }], scheme)
    assert.equal(hopping.skipped, 0)
    assert.ok(hopping.text.includes('port-hopping=20000-30000'))
    const listed = generateQuanX([{ ...base, id: 'hy2-list', portHopping: '20000-30000,40000-50000' }], scheme)
    assert.equal(listed.skipped, 0)
    assert.ok(!listed.text.includes('port-hopping='))
  })

  check('Surfboard 方言：按手册跳过协议 / 传输 / 插件', () => {
    assert.equal(surfboardNodeSupported({ ...SNELL, id: 'surf-snell5', version: 5 }), true)
    assert.equal(surfboardNodeSupported({ ...SNELL, id: 'surf-snell6', version: 6 }), false)

    const ssh: ProxyNode = {
      ...SS_TLS,
      id: 'surf-ssh',
      kind: 'ssh',
      username: 'user',
      password: 'pass',
      ssh: { hostKeys: [] },
    }
    assert.equal(surfboardNodeSupported(ssh), false)

    const vmessUpgrade: ProxyNode = {
      ...SS_TLS,
      id: 'surf-vmess',
      kind: 'vmess',
      uuid: '11111111-1111-1111-1111-111111111111',
      transport: 'httpupgrade',
    }
    assert.equal(surfboardNodeSupported(vmessUpgrade), false)
    assert.equal(surfboardNodeSupported({ ...vmessUpgrade, transport: 'ws' }), true)
    assert.equal(surfboardNodeSupported(SHADOW_TLS), false)

    const wireguard: ProxyNode = {
      ...SS_TLS,
      id: 'surf-wg',
      kind: 'wireguard',
      wireGuardPrivateKey: 'private',
      wireGuardPublicKey: 'public',
      wireGuardDNS: '',
      wireGuardMTU: 1280,
    }
    assert.equal(surfboardNodeSupported(wireguard), false)
    assert.equal(surfboardNodeSupported({ ...wireguard, wireGuardDNS: '1.1.1.1' }), true)
    assert.equal(surfboardNodeSupported({ ...wireguard, wireGuardDNS: '1.1.1.1', wireGuardReserved: '[1, 2, 3]' }), false)

    const surfSS: ProxyNode = { ...SS_TLS, id: 'surf-ss', tls: false, sni: undefined }
    const surf = generateSurge([surfSS, ssh], scheme, { target: 'surge', surgeDialect: 'surfboard' })
    assert.equal(surf.skipped, 1)
    assert.ok(surf.text.includes('ss-tls.example.com'))
    assert.ok(!surf.text.includes('surf-ssh'))
    const surge = generateSurge([surfSS, ssh], scheme, { target: 'surge' })
    assert.equal(surge.skipped, 0)
  })

  check('SS cipher / Snell 版本 / VLESS encryption 按目标限制', () => {
    const chacha2022: ProxyNode = { ...SS_TLS, id: 'chacha', tls: false, sni: undefined, cipher: '2022-blake3-chacha20-poly1305' }
    assert.equal(generateSurge([chacha2022], scheme).skipped, 1)
    assert.equal(generateLoon([chacha2022], scheme, { target: 'loon' }).skipped, 1)
    assert.equal(generateQuanX([chacha2022], scheme).skipped, 1)
    assert.equal(clashSkippedCount([chacha2022], 'clash'), 1)
    assert.equal(clashSkippedCount([chacha2022], 'clash-verge'), 0)

    const snellV5: ProxyNode = { ...SNELL, id: 'snell-v5', version: 5 }
    assert.equal(clashSkippedCount([snellV5], 'clash'), 1)
    assert.equal(clashSkippedCount([snellV5], 'clash-verge'), 0)

    // Snell v6 给带 mihomo 1.19.34 的客户端：Clash App 1.0.18+、
    // FlClash 0.9.4+、Clash Party 2.0.5+；PSK 要 12–255 字节。
    const snellV6: ProxyNode = { ...SNELL_V6, id: 'snell-v6', password: 'psk-0123456789ab' }
    assert.equal(clashSkippedCount([snellV6], 'clash-apple'), 0)
    assert.equal(clashSkippedCount([snellV6], 'flclash'), 0)
    assert.equal(clashSkippedCount([snellV6], 'mihomo-party'), 0)
    assert.equal(clashSkippedCount([snellV6], 'clash-verge'), 1)
    assert.equal(clashSkippedCount([snellV6], 'clashmac'), 1)
    assert.equal(clashSkippedCount([snellV6], 'clash-mi'), 1)
    assert.equal(clashSkippedCount([SNELL_V6], 'clash-apple'), 1, 'v6 短 PSK 必须跳过')
    assert.equal(clashSkippedCount([SNELL_V6_OBFS], 'clash-apple'), 1, 'v6 带 obfs 必须跳过')
    const clashAppV6 = generateClashYAML([snellV6], scheme, { target: 'clash-apple' })
    assert.ok(clashAppV6.includes('version: 6'))
    const snellBox = generateSingBox([snellV5], scheme, { target: 'sing-box' })
    assert.equal(snellBox.skipped, 0)
    assert.ok(JSON.parse(snellBox.text).outbounds.some((item: { version?: number }) => item.version === 4))

    const vlessEncrypted: ProxyNode = {
      ...SS_TLS,
      id: 'vless-encrypted',
      kind: 'vless',
      uuid: '11111111-1111-1111-1111-111111111111',
      cipher: undefined,
      password: undefined,
      vlessEncryption: 'mlkem768x25519plus',
    }
    assert.equal(clashSkippedCount([vlessEncrypted], 'clash'), 1)
    const mihomo = generateClashYAML([vlessEncrypted], scheme, { target: 'clash-verge' })
    assert.ok(mihomo.includes('encryption: "mlkem768x25519plus"'))
    assert.equal(generateSingBox([vlessEncrypted], scheme, { target: 'sing-box' }).skipped, 1)
  })

  check('SNI 去掉 http(s) 协议头，导出同样规范化', () => {
    const parsed = parse(`
proxies:
  - name: URL SNI
    type: vless
    server: sni.example.com
    port: 443
    uuid: 11111111-1111-1111-1111-111111111111
    tls: true
    servername: "http://front.example.com/path"
  - name: Plain SNI
    type: vless
    server: sni2.example.com
    port: 443
    uuid: 22222222-2222-2222-2222-222222222222
    tls: true
    servername: front.example.com
`)
    assert.equal(parsed.rejectedLineCount, 0)
    assert.equal(parsed.nodes.length, 2)
    assert.equal(parsed.nodes[0].sni, 'front.example.com')
    assert.equal(parsed.nodes[1].sni, 'front.example.com')

    // 旧快照或服务端工作区里残留的协议头，在导出入口也要还原。
    const stale: ProxyNode = {
      id: 'stale-sni',
      kind: 'vless',
      name: 'Stale SNI',
      server: 'sni.example.com',
      port: 443,
      uuid: '33333333-3333-3333-3333-333333333333',
      tls: true,
      sni: 'https://front.example.com',
      skipCertificateVerification: false,
      rawURI: '',
    }
    const client = CLIENTS.find((item) => item.target === 'clash-verge')!
    const exported = generateConfig(client, [stale], scheme, { contentMode: 'nodes' }).text
    assert.ok(exported.includes('servername: "front.example.com"'))
    assert.ok(!exported.includes('https://front'))
  })

  check('VLESS ML-KEM：自动写 support-x25519mlkem768', () => {
    const mlkem: ProxyNode = {
      id: 'mlkem-node',
      kind: 'vless',
      name: 'ML-KEM',
      server: 'mlkem.example.com',
      port: 443,
      uuid: '11111111-1111-1111-1111-111111111111',
      tls: true,
      sni: 'front.example.com',
      realityPublicKey: 'pubkey',
      vlessEncryption: 'mlkem768x25519plus.native.0rtt',
      skipCertificateVerification: false,
      rawURI: '',
    }
    const mihomo = generateClashYAML([mlkem], scheme, { target: 'clash-verge' })
    assert.ok(mihomo.includes('support-x25519mlkem768: true'))

    const flagged: ProxyNode = {
      ...mlkem,
      id: 'mlkem-flagged',
      vlessEncryption: undefined,
      realitySupportsX25519MLKEM768: true,
    }
    assert.ok(generateClashYAML([flagged], scheme, { target: 'clash-verge' }).includes('support-x25519mlkem768: true'))
    // Stash / Karing 用自己的内核，不写 mihomo 专属字段。
    assert.ok(!generateClashYAML([flagged], scheme, { target: 'clash' }).includes('support-x25519mlkem768'))
    assert.ok(!generateClashYAML([flagged], scheme, { target: 'karing' }).includes('support-x25519mlkem768'))
    const disabled: ProxyNode = { ...flagged, id: 'mlkem-disabled', realitySupportsX25519MLKEM768: false }
    assert.ok(!generateClashYAML([disabled], scheme, { target: 'clash-verge' }).includes('support-x25519mlkem768'))

    const parsed = parse(`
proxies:
  - name: ML-KEM parsed
    type: vless
    server: mlkem.example.com
    port: 443
    uuid: 11111111-1111-1111-1111-111111111111
    tls: true
    servername: front.example.com
    reality-opts:
      public-key: pubkey
      short-id: abcd
      support-x25519mlkem768: true
`)
    assert.equal(parsed.rejectedLineCount, 0)
    assert.equal(parsed.nodes[0].realitySupportsX25519MLKEM768, true)
  })

  check('Pharos Pro：Clash.Meta 目标过滤未宣布的能力', () => {
    const pharos = CLIENTS.find((client) => client.target === 'pharos')
    assert.ok(pharos)
    assert.equal(subFormatFor(pharos), 'yaml')
    assert.ok(pharos.importScheme?.('http://127.0.0.1:1/t.yaml', 'tower')
      ?.startsWith('pharos://install-config?url='))
    // Snell 从未被 Pharos 提及，跳过。
    assert.equal(clashSkippedCount([SNELL], 'pharos'), 1)

    const xhttp: ProxyNode = {
      ...SS_TLS,
      id: 'pharos-xhttp',
      kind: 'vless',
      uuid: '11111111-1111-1111-1111-111111111111',
      transport: 'xhttp',
      transportMode: 'auto',
    }
    assert.equal(clashSkippedCount([xhttp], 'pharos'), 1)
    const ws: ProxyNode = { ...xhttp, id: 'pharos-ws', transport: 'ws', path: '/ws' }
    assert.equal(clashSkippedCount([ws], 'pharos'), 0)
    const written = generateClashYAML([ws], scheme, { target: 'pharos' })
    assert.ok(written.includes('type: vless'))
    assert.ok(written.includes('network: "ws"'))

    const encrypted: ProxyNode = {
      ...ws,
      id: 'pharos-enc',
      vlessEncryption: 'mlkem768x25519plus.native.0rtt',
      realityPublicKey: 'pubkey',
    }
    assert.equal(clashSkippedCount([encrypted], 'pharos'), 1)
    // 手动开关的 REALITY ML-KEM 字段属于 mihomo 写法，Pharos 同样保留。
    const flagged: ProxyNode = {
      ...ws,
      id: 'pharos-mlkem',
      realityPublicKey: 'pubkey',
      realitySupportsX25519MLKEM768: true,
    }
    assert.ok(generateClashYAML([flagged], scheme, { target: 'pharos' })
      .includes('support-x25519mlkem768: true'))
  })

  check('进程规则跳过只汇总成一条提示', () => {
    const loon = CLIENTS.find((client) => client.target === 'loon')
    assert.ok(loon)
    const report = analyzeRuleCompatibility(loon, {
      ...scheme,
      rules: [
        { type: 'PROCESS-NAME', value: 'foo.exe', group: '节点选择' },
        { type: 'PROCESS-NAME', value: 'bar.exe', group: '节点选择' },
        { type: 'FINAL', value: '', group: '节点选择' },
      ],
    }, {})
    assert.equal(report.skipped, 2)
    assert.ok(report.note?.includes('PROCESS-NAME'))
    assert.ok(!report.note?.includes('foo.exe'))
    assert.ok(!report.note?.includes('bar.exe'))
  })

  check('Stash 证书 pin 字段与原生 SS TLS', () => {
    const pinned: ProxyNode = {
      ...SS_TLS,
      kind: 'trojan',
      cipher: undefined,
      password: 'trojan-pass',
      certificateFingerprint: 'aa'.repeat(32),
    }
    const stash = generateClashYAML([pinned], scheme, { target: 'clash' })
    assert.ok(stash.includes(`server-cert-fingerprint: "${'aa'.repeat(32)}"`))
    assert.ok(!/\n    fingerprint:/.test(stash))
    const mihomo = generateClashYAML([pinned], scheme, { target: 'clash-verge' })
    assert.ok(mihomo.includes(`fingerprint: "${'aa'.repeat(32)}"`))

    const karing = generateClashYAML([SS_TLS], scheme, { target: 'karing' })
    assert.ok(karing.includes('tls: true'))
    assert.ok(karing.includes('servername: "ss-tls.example.com"'))
    const shadowrocket = generateClashYAML([SS_TLS], scheme, { target: 'shadowrocket' })
    assert.ok(shadowrocket.includes('tls: true'))
    assert.equal(generateSurge([SS_TLS], scheme).skipped, 1)
    assert.equal(generateLoon([SS_TLS], scheme, { target: 'loon' }).skipped, 1)
    assert.equal(clashSkippedCount([SS_TLS], 'clash-verge'), 1)
    const quanx = generateQuanX([SS_TLS], scheme)
    assert.equal(quanx.skipped, 0)
    assert.ok(quanx.text.includes('obfs=over-tls'))
  })

  check('节点分享：标准 URI 与特殊协议的可移植片段', () => {
    const tt = nodes.find((node) => node.name === 'TT-H2')!
    const ssh = nodes.find((node) => node.name === 'SSH-Password')!
    const masque = nodes.find((node) => node.name === 'MASQUE Key')!
    assert.ok(nodeShareText(tt)?.includes('type: trusttunnel'))
    assert.ok(nodeShareText(ssh)?.includes('type: ssh'))
    assert.ok(nodeShareText(masque)?.includes('type: masque'))
    assert.ok(nodeShareText(SNELL)?.includes('= snell,'))
    assert.ok(nodeShareText(SHADOW_TLS)?.includes('plugin=shadow-tls'))
    assert.ok(nodeShareText(V2RAY_PLUGIN)?.includes('plugin=v2ray-plugin'))
    assert.match(nodeShareText(SS_TLS) ?? '', /^ss:\/\/[A-Za-z0-9_-]+@ss-tls\.example\.com:443/)

    const basic = parse(SINGBOX_ENDPOINTS).nodes[0]
    const shared = nodeShareText(basic)
    assert.ok(shared)
    assert.equal(JSON.parse(shared).endpoints[0].type, 'masque-client')
  })

  check('Loon 通配规则：*. 排除 apex，其余 glob 走 DOMAIN-WILDCARD', () => {
    const wildcardScheme: RuleScheme = {
      ...scheme,
      rules: [
        { type: 'DOMAIN-WILDCARD', value: '*.wild.example', group: '节点选择' },
        { type: 'DOMAIN-WILDCARD', value: 'api-*.example.com', group: '节点选择' },
        { type: 'DOMAIN-WILDCARD', value: 'literal.example', group: '节点选择' },
        { type: 'DOMAIN-WILDCARD', value: 'bad[ab]*.example', group: '节点选择' },
        { type: 'FINAL', group: '节点选择' },
      ],
    }
    const result = generateLoon([], wildcardScheme, { target: 'loon' })
    assert.match(result.text, /AND,\(\(DOMAIN-SUFFIX,wild\.example\),\(NOT,\(DOMAIN,wild\.example\)\)\)/)
    assert.match(result.text, /DOMAIN-WILDCARD,api-\*\.example\.com/)
    assert.match(result.text, /DOMAIN,literal\.example/)
    assert.doesNotMatch(result.text, /bad\[ab\]/)
  })

  check('Loon VLESS Reality 写出 public-key / short-id / tls-profile', () => {
    const reality = {
      id: 'loon-reality',
      kind: 'vless',
      name: 'Loon Reality',
      server: 'reality.example.com',
      port: 443,
      uuid: '11111111-1111-4111-8111-111111111111',
      tls: true,
      sni: 'www.example.com',
      realityPublicKey: 'pubkey',
      realityShortID: 'abcd',
      fingerprint: 'chrome',
      flow: 'xtls-rprx-vision',
      skipCertificateVerification: false,
    } as ProxyNode
    const result = generateLoon([reality], scheme, { target: 'loon' })
    assert.equal(result.skipped, 0)
    assert.match(result.text, /public-key="pubkey"/)
    assert.match(result.text, /short-id=abcd/)
    assert.match(result.text, /tls-profile=chrome/)
    assert.match(result.text, /flow=xtls-rprx-vision/)
    assert.match(result.text, /sni=www\.example\.com/)

    const safari = generateLoon([{ ...reality, fingerprint: 'safari' }], scheme, { target: 'loon' })
    assert.match(safari.text, /tls-profile=safari-ios18/)
  })

  check('Egern 2.21 写出 SSR，并跳过非流加密', () => {
    const ssr = {
      id: 'egern-ssr',
      kind: 'ssr',
      name: 'Egern SSR',
      server: 'ssr.example.com',
      port: 32103,
      cipher: 'aes-256-cfb',
      password: 'p2',
      protocolName: 'auth_aes128_md5',
      protocolParam: '10102:demo',
      obfs: 'tls1.2_ticket_auth',
      obfsParam: 'obfs.example.com',
      tls: false,
      skipCertificateVerification: false,
      udpRelayEnabled: true,
    } as ProxyNode
    const result = generateEgern([ssr], scheme, { target: 'egern' })
    assert.equal(result.skipped, 0)
    assert.match(result.text, /- shadowsocksr:/)
    assert.match(result.text, /method: "aes-256-cfb"/)
    assert.match(result.text, /protocol: "auth_aes128_md5"/)
    assert.match(result.text, /protocol_param: "10102:demo"/)
    assert.match(result.text, /obfs: "tls1\.2_ticket_auth"/)
    assert.match(result.text, /obfs_param: "obfs\.example\.com"/)
    assert.match(result.text, /udp_relay: true/)

    assert.equal(generateEgern([{ ...ssr, cipher: 'aes-256-gcm' }], scheme, { target: 'egern' }).skipped, 1)
    assert.equal(generateEgern([{ ...ssr, obfs: 'unknown-obfs' }], scheme, { target: 'egern' }).skipped, 1)
  })

  check('Surge QUIC ALPN、client-fingerprint 与 Surfboard Snell v6', () => {
    // Hysteria 2 / TUIC 走 QUIC：过滤 TCP-only 的 h2 / http/1.1，单独 h3 省略。
    const quic = parse('[Proxy]\nHY = hysteria2, hy.example.com, 443, password=p, alpn=h3,h2,http/1.1\nTU = tuic-v5, tu.example.com, 443, uuid=11111111-2222-3333-4444-555555555555, password=p, alpn=h3\n')
    assert.equal(quic.nodes.length, 2)
    const quicOut = generateSurge(quic.nodes, scheme, { target: 'surge' }).text
    const hyLine = quicOut.split('\n').find((line) => line.startsWith('HY = ')) ?? ''
    const tuLine = quicOut.split('\n').find((line) => line.startsWith('TU = ')) ?? ''
    assert.ok(hyLine && !hyLine.includes('alpn='))
    assert.ok(tuLine && !tuLine.includes('alpn='))
    const extra = { ...quic.nodes[0], alpn: 'h3,spdy/3' } as ProxyNode
    assert.ok(generateSurge([extra], scheme, { target: 'surge' }).text.includes('alpn=h3,spdy/3'))

    // client-fingerprint 只写 Surge iOS / Mac，按两类 ClientHello 映射。
    const tlsNode = (fingerprint: string): ProxyNode => ({
      id: `fp-${fingerprint}`,
      kind: 'trojan',
      name: `FP ${fingerprint}`,
      server: 'tr.example.com',
      port: 443,
      password: 'p',
      tls: true,
      sni: 'tr.example.com',
      fingerprint,
      skipCertificateVerification: false,
      rawURI: '',
    })
    const mac = generateSurge([tlsNode('chrome'), tlsNode('safari'), tlsNode('firefox')], scheme, { target: 'surge-mac' }).text
    assert.ok(mac.includes('client-fingerprint=chromium-155'))
    assert.ok(mac.includes('client-fingerprint=apple-26'))
    assert.ok(!mac.includes('client-fingerprint=auto'))
    assert.equal((mac.match(/client-fingerprint=/g) ?? []).length, 2)
    assert.ok(generateSurge([tlsNode('chrome')], scheme, { target: 'surge' }).text.includes('client-fingerprint=chromium-155'))
    const surfboard = generateSurge([tlsNode('chrome')], scheme, { target: 'surge', surgeDialect: 'surfboard' }).text
    assert.ok(!surfboard.includes('client-fingerprint='))
    const quicFp = { ...tlsNode('chrome'), kind: 'hysteria2', password: 'p' } as ProxyNode
    assert.ok(!generateSurge([quicFp], scheme, { target: 'surge-mac' }).text.includes('client-fingerprint='))

    // Surfboard 自 2026-12-10 起支持 Snell v6（PSK 12–255 字节）。
    const snellV6 = { ...SNELL_V6, id: 'surf-snell-v6', password: 'psk-0123456789ab', obfs: undefined, obfsParam: undefined } as ProxyNode
    assert.equal(generateSurge([snellV6], scheme, { target: 'surge', surgeDialect: 'surfboard' }).skipped, 0)
    assert.equal(generateSurge([{ ...snellV6, snellMode: 'unshaped' }], scheme, { target: 'surge', surgeDialect: 'surfboard' }).skipped, 1)
    assert.equal(generateSurge([{ ...snellV6, password: 'short' }], scheme, { target: 'surge', surgeDialect: 'surfboard' }).skipped, 1)
    assert.equal(generateSurge([SNELL], scheme, { target: 'surge', surgeDialect: 'surfboard' }).skipped, 0)

    // 明文 Trojan（security=none）直接拒绝，不伪装成 TLS 节点。
    const plain = parse('trojan://pass@tr.example.com:443?security=none&type=grpc&serviceName=svc#Plain')
    assert.equal(plain.nodes.length, 0)
    assert.equal(plain.rejectedLineCount, 1)
    const tlsTrojan = parse('trojan://pass@tr.example.com:443?security=tls&sni=tr.example.com#TLS')
    assert.equal(tlsTrojan.nodes.length, 1)
  })

  check('Loon 3.5.4：gRPC、XHTTP、Snell、Gecko、VLESS Encryption 与 sni', () => {
    const grpc = parse('vless://11111111-2222-3333-4444-555555555555@vl.example.com:443?security=tls&type=grpc&serviceName=svc&sni=vl.example.com#GRPC')
    assert.equal(grpc.nodes.length, 1)
    const grpcOut = generateLoon(grpc.nodes, scheme, { target: 'loon' })
    assert.equal(grpcOut.skipped, 0)
    assert.match(grpcOut.text, /transport=grpc/)
    assert.match(grpcOut.text, /grpc-service-name="svc"/)
    assert.match(grpcOut.text, /sni=vl\.example\.com/)

    // Vision + gRPC / XHTTP 需要 VLESS Encryption；加密值拆成 Loon 的 encryption-* 字段。
    const visionNoEnc = parse('vless://11111111-2222-3333-4444-555555555555@vl.example.com:443?security=tls&type=grpc&flow=xtls-rprx-vision&sni=vl.example.com#NoEnc')
    assert.equal(generateLoon(visionNoEnc.nodes, scheme, { target: 'loon' }).skipped, 1)
    const encrypted = parse('vless://11111111-2222-3333-4444-555555555555@vl.example.com:443?security=tls&type=xhttp&path=%2Fx&mode=packet-up&flow=xtls-rprx-vision&encryption=mlkem768x25519plus.native.0rtt.1-2-3.PUBKEY&sni=vl.example.com#Enc')
    assert.equal(encrypted.nodes.length, 1)
    const encOut = generateLoon(encrypted.nodes, scheme, { target: 'loon' })
    assert.equal(encOut.skipped, 0)
    assert.match(encOut.text, /transport=xhttp/)
    assert.match(encOut.text, /xhttp-mode=packet-up/)
    assert.match(encOut.text, /encryption-mode=native/)
    assert.match(encOut.text, /encryption-rtt=0rtt/)
    assert.match(encOut.text, /encryption-public-keys=PUBKEY/)
    assert.match(encOut.text, /encryption-padding=1-2-3/)
    // 导出的 Loon 配置能原样读回：XHTTP 模式与 VLESS Encryption 不丢。
    const encRound = parse(encOut.text)
    assert.equal(encRound.nodes.length, 1)
    assert.equal(encRound.nodes[0].transport, 'xhttp')
    assert.equal(encRound.nodes[0].transportMode, 'packet-up')
    assert.equal(encRound.nodes[0].vlessEncryption, 'mlkem768x25519plus.native.0rtt.1-2-3.PUBKEY')

    // Snell v4 / v5；v6 与未标版本仍跳过。
    const snellV5 = parse('[Proxy]\nS5 = snell, 1.2.3.4, 443, psk=psk-0123456789ab, version=5\nS6 = snell, 1.2.3.5, 443, psk=psk-0123456789ab, version=6\n')
    const snellOut = generateLoon([snellV5.nodes[0]], scheme, { target: 'loon' })
    assert.equal(snellOut.skipped, 0)
    assert.match(snellOut.text, /"psk-0123456789ab"/)
    assert.match(snellOut.text, /version=5/)
    assert.match(snellOut.text, /udp=true/)
    assert.equal(generateLoon([snellV5.nodes[1]], scheme, { target: 'loon' }).skipped, 1)

    // Hysteria 2 Gecko 与 Salamander 都写裸密码字段；sni 不再写 tls-name。
    const gecko = parse('hysteria2://p4@hy.example.com:8443?obfs=gecko&obfs-password=geo-pass&sni=hy.example.com#Gecko')
    assert.equal(gecko.nodes.length, 1)
    const geckoOut = generateLoon(gecko.nodes, scheme, { target: 'loon' })
    assert.equal(geckoOut.skipped, 0)
    assert.match(geckoOut.text, /gecko-password=geo-pass/)
    assert.doesNotMatch(geckoOut.text, /obfs=/)
    assert.match(geckoOut.text, /sni=hy\.example\.com/)
    assert.doesNotMatch(geckoOut.text, /tls-name=/)

    // 普通 TCP Trojan 与 AnyTLS 不应被传输限制误伤。
    const trojanTcp = parse('trojan://pw@tr.example.com:443?sni=tr.example.com#TrojanTCP')
    const trojanOut = generateLoon(trojanTcp.nodes, scheme, { target: 'loon' })
    assert.equal(trojanOut.skipped, 0)
    assert.match(trojanOut.text, /TrojanTCP = Trojan, tr\.example\.com, 443, "pw", transport=tcp/)
    const anytls = parse('anytls://pw@at.example.com:443?sni=at.example.com#AnyTLS')
    const anytlsOut = generateLoon(anytls.nodes, scheme, { target: 'loon' })
    assert.equal(anytlsOut.skipped, 0)
    assert.match(anytlsOut.text, /AnyTLS = anytls, at\.example\.com, 443, "pw"/)
    assert.match(anytlsOut.text, /sni=at\.example\.com/)
    // VMess / VLESS 必须显式写 udp=true，否则 Loon 默认关闭 UDP。
    assert.match(grpcOut.text, /udp=true/)
    // AnyTLS 也支持 Reality；Loon 的 SOCKS5 / HTTP 没有 Reality 字段，必须跳过。
    const anytlsReality = { ...anytls.nodes[0], realityPublicKey: 'at-pub', realityShortID: 'abcd', fingerprint: 'chrome' }
    const anytlsRealityOut = generateLoon([anytlsReality], scheme, { target: 'loon' })
    assert.equal(anytlsRealityOut.skipped, 0)
    assert.match(anytlsRealityOut.text, /public-key="at-pub"/)
    assert.match(anytlsRealityOut.text, /short-id=abcd/)
    const anytlsRealityRound = parse(anytlsRealityOut.text).nodes[0]
    assert.equal(anytlsRealityRound.realityPublicKey, 'at-pub')
    assert.equal(anytlsRealityRound.realityShortID, 'abcd')
    assert.equal(anytlsRealityRound.fingerprint, 'chrome')
    const socksReality = { ...anytls.nodes[0], kind: 'socks5' as const, realityPublicKey: 'pub' }
    assert.equal(generateLoon([socksReality], scheme, { target: 'loon' }).skipped, 1)
  })

  check('Egern 2.22：XHTTP、HTTPUpgrade、VLESS Encryption 与 Snell v6', () => {
    const xhttp = parse('vless://11111111-2222-3333-4444-555555555555@vl.example.com:443?security=tls&type=xhttp&path=%2Fx&host=x.example.com&mode=packet-up&flow=xtls-rprx-vision&encryption=mlkem768x25519plus.native.0rtt.PUBKEY&sni=vl.example.com#EgernXHTTP')
    assert.equal(xhttp.nodes.length, 1)
    const xhttpOut = generateEgern(xhttp.nodes, scheme, { target: 'egern' })
    assert.equal(xhttpOut.skipped, 0)
    assert.match(xhttpOut.text, /xhttp:/)
    assert.match(xhttpOut.text, /mode: "packet-up"/)
    assert.match(xhttpOut.text, /encryption: "mlkem768x25519plus\.native\.0rtt\.PUBKEY"/)
    assert.match(xhttpOut.text, /tls: true/)

    const vmessUpgrade = parse('vmess://' + encodeBase64String(JSON.stringify({
      v: '2', ps: 'VUp', add: 'vm.example.com', port: '443', id: '11111111-2222-3333-4444-555555555555',
      aid: '0', scy: 'auto', net: 'httpupgrade', type: 'none', host: 'cdn.example.com', path: '/up', tls: 'tls',
    })))
    assert.equal(vmessUpgrade.nodes.length, 1)
    const vmessOut = generateEgern(vmessUpgrade.nodes, scheme, { target: 'egern' })
    assert.equal(vmessOut.skipped, 0)
    assert.match(vmessOut.text, /http_upgrade_tls:/)
    assert.match(vmessOut.text, /Host: "cdn\.example\.com"/)

    // Vision 没有 VLESS Encryption 时不能写入不支持它的传输。
    const visionNoEnc = parse('vless://11111111-2222-3333-4444-555555555555@vl.example.com:443?security=tls&type=ws&flow=xtls-rprx-vision&sni=vl.example.com#NoEnc')
    assert.equal(generateEgern(visionNoEnc.nodes, scheme, { target: 'egern' }).skipped, 1)

    const snellV6 = parse('proxies:\n  - name: E-Snell6\n    type: snell\n    server: sn.example.com\n    port: 443\n    psk: psk-0123456789ab\n    version: 6\n')
    const snellOut = generateEgern(snellV6.nodes, scheme, { target: 'egern' })
    assert.equal(snellOut.skipped, 0)
    assert.match(snellOut.text, /version: 6/)
    const obfsTls = parse('proxies:\n  - name: E-Snell5\n    type: snell\n    server: sn.example.com\n    port: 443\n    psk: psk-0123456789ab\n    version: 5\n    obfs-opts:\n      mode: tls\n')
    assert.equal(generateEgern(obfsTls.nodes, scheme, { target: 'egern' }).skipped, 1)
    const obfsHttp = parse('proxies:\n  - name: E-Snell5H\n    type: snell\n    server: sn.example.com\n    port: 443\n    psk: psk-0123456789ab\n    version: 5\n    obfs-opts:\n      mode: http\n      host: obfs.example.com\n')
    const obfsOut = generateEgern(obfsHttp.nodes, scheme, { target: 'egern' })
    assert.equal(obfsOut.skipped, 0)
    assert.match(obfsOut.text, /obfs: "http"/)
    assert.match(obfsOut.text, /obfs_host: "obfs\.example\.com"/)
  })

  check('Clash YAML 严格解析：REALITY + fingerprint 不产生重复键', () => {
    const reality = parse('vless://11111111-2222-3333-4444-555555555555@r.example.com:443?security=reality&sni=www.example.com&pbk=pub&sid=abcd&fp=chrome&flow=xtls-rprx-vision&type=tcp#Reality')
    assert.equal(reality.nodes.length, 1)
    for (const target of ['clash-verge', 'clash', 'shadowrocket', 'karing', undefined] as const) {
      const text = generateClashYAML(reality.nodes, scheme, target ? { target } : {})
      const doc = parseDocument(text)
      assert.deepEqual(doc.errors.map((error) => error.message), [], `${target ?? 'default'} 生成的 YAML 必须严格合法`)
      const proxies = (doc.toJS() as { proxies?: Array<Record<string, unknown>> }).proxies ?? []
      assert.equal(proxies.length, 1)
      assert.equal(proxies[0]['client-fingerprint'], 'chrome')
      assert.ok(proxies[0]['reality-opts'])
    }
    // 没有指纹时仍补缺省 chrome，且只出现一次。
    const noFp = { ...reality.nodes[0], fingerprint: undefined as string | undefined }
    const noFpText = generateClashYAML([noFp], scheme, { target: 'clash-verge' })
    assert.equal(parseDocument(noFpText).errors.length, 0)
    assert.equal((noFpText.match(/client-fingerprint:/g) ?? []).length, 1)
  })

  check('mieru：Clash / mierus:// 解析，导出 mihomo / Stash / Loon / QuanX', () => {
    const parsed = parse(`
proxies:
  - name: M1
    type: mieru
    server: m1.example.com
    port-range: 2012-2022
    transport: TCP
    username: mu
    password: mp
    multiplexing: MULTIPLEXING_LOW
    handshake-mode: HANDSHAKE_NO_WAIT
`)
    assert.equal(parsed.rejectedLineCount, 0)
    const node = parsed.nodes[0]
    assert.equal(node.kind, 'mieru')
    assert.equal(node.port, 2012)
    assert.deepEqual(node.mieru, {
      transport: 'TCP', portRange: '2012-2022',
      multiplexing: 'MULTIPLEXING_LOW', handshakeMode: 'HANDSHAKE_NO_WAIT',
    })
    const yamlText = generateClashYAML([node], scheme, { target: 'flclash' })
    assert.ok(yamlText.includes('port-range: "2012-2022"'))
    assert.ok(!/^\s+port: 2012$/m.test(yamlText))
    assert.ok(yamlText.includes('transport: TCP'))
    assert.ok(yamlText.includes('multiplexing: MULTIPLEXING_LOW'))
    assert.equal(clashSkippedCount([node], 'flclash'), 0)
    assert.equal(clashSkippedCount([node], 'clash'), 0)
    assert.equal(clashSkippedCount([node], 'clash-verge'), 0)
    assert.equal(clashSkippedCount([node], 'karing'), 1)
    assert.equal(generateSurge([node], scheme).skipped, 1)
    assert.equal(generateEgern([node], scheme, { target: 'egern' }).skipped, 1)
    assert.equal(generateSingBox([node], scheme, { target: 'sing-box' }).skipped, 1)

    // mierus:// 链接取 TCP 绑定；分享链接可无损往返。
    const uri = parse('mierus://mu:mp@m1.example.com?profile=default&port=2012-2022&protocol=UDP&port=2012-2022&protocol=TCP&multiplexing=MULTIPLEXING_LOW&traffic-pattern=YWJjZA==#Mieru')
    assert.equal(uri.nodes.length, 1)
    assert.equal(uri.nodes[0].kind, 'mieru')
    assert.equal(uri.nodes[0].port, 2012)
    assert.equal(uri.nodes[0].mieru?.transport, 'TCP')
    assert.equal(uri.nodes[0].mieru?.portRange, '2012-2022')
    assert.equal(uri.nodes[0].mieru?.trafficPattern, 'YWJjZA==')
    const shared = nodeShareText({ ...uri.nodes[0], rawURI: '' })
    assert.ok(shared?.startsWith('mierus://'))
    assert.equal(parse(shared!).nodes[0].mieru?.trafficPattern, 'YWJjZA==')
    assert.equal(parse(shared!).nodes[0].name, 'Mieru')

    const loon = generateLoon([uri.nodes[0]], scheme, { target: 'loon' })
    assert.equal(loon.skipped, 0)
    assert.match(loon.text, /mieru, m1\.example\.com, 2012, "mu", "mp"/)
    assert.match(loon.text, /traffic-pattern=YWJjZA==/)
    const loonParsed = parse(loon.text)
    assert.equal(loonParsed.nodes.length, 1)
    assert.equal(loonParsed.nodes[0].kind, 'mieru')
    assert.equal(loonParsed.nodes[0].username, 'mu')
    assert.equal(loonParsed.nodes[0].password, 'mp')
    assert.equal(loonParsed.nodes[0].mieru?.transport, 'TCP')
    assert.equal(loonParsed.nodes[0].mieru?.trafficPattern, 'YWJjZA==')
    const quanxNode = { ...uri.nodes[0], mieru: { transport: 'TCP' as const } }
    const quanx = generateQuanX([quanxNode], scheme, { target: 'quanx' })
    assert.equal(quanx.skipped, 0)
    assert.match(quanx.text, /mieru=m1\.example\.com:2012/)
    assert.match(quanx.text, /udp-over-tcp=true/)
    const quanxParsed = parse(quanx.text)
    assert.equal(quanxParsed.nodes.length, 1)
    assert.equal(quanxParsed.nodes[0].kind, 'mieru')
    assert.equal(quanxParsed.nodes[0].username, 'mu')
    assert.equal(quanxParsed.nodes[0].password, 'mp')
    // QuanX 不接受 traffic-pattern；Loon / QuanX 只接受 TCP。
    assert.equal(generateQuanX([uri.nodes[0]], scheme, { target: 'quanx' }).skipped, 1)
    const udpNode = { ...uri.nodes[0], mieru: { transport: 'UDP' as const } }
    assert.equal(generateLoon([udpNode], scheme, { target: 'loon' }).skipped, 1)
    assert.equal(generateQuanX([udpNode], scheme, { target: 'quanx' }).skipped, 1)
    const patterned = { ...udpNode, mieru: { transport: 'TCP' as const, trafficPattern: 'YWJj' } }
    assert.equal(generateQuanX([patterned], scheme, { target: 'quanx' }).skipped, 1)

    // 双方都有 port / port-range 或非法值必须拒绝。
    const invalid = parse('proxies:\n  - name: Bad\n    type: mieru\n    server: m1.example.com\n    port: 2012\n    port-range: 2012-2022\n    username: mu\n    password: mp\n')
    assert.equal(invalid.nodes.length, 0)
    assert.equal(invalid.rejectedLineCount, 1)
    const badTransport = parse('proxies:\n  - name: BadT\n    type: mieru\n    server: m1.example.com\n    port: 2012\n    transport: SCTP\n    username: mu\n    password: mp\n')
    assert.equal(badTransport.nodes.length, 0)
  })

  check('Clash 系 TLS 指纹名映射为 mihomo 白名单', () => {
    const realityUrl = (fp: string) => `vless://11111111-1111-1111-1111-111111111111@edge.example.com:443?security=reality&type=tcp&sni=cover.example.com&pbk=TestPublicKey&sid=0123456789abcdef&fp=${encodeURIComponent(fp)}#R`
    const tlsUrl = (fp: string) => `vless://11111111-1111-1111-1111-111111111111@edge.example.com:443?security=tls&type=tcp&sni=a.example.com&fp=${encodeURIComponent(fp)}#T`
    const cases: Array<[string, string, string | undefined]> = [
      ['Chrome', 'chrome', 'chrome'],
      ['HelloChrome_133', 'chrome', 'chrome'],
      ['hellosafari_26_3', 'safari', 'safari'],
      ['Hello360_Auto', '360', '360'],
      ['randomizednoalpn', 'randomized', 'randomized'],
      ['chrome120', 'chrome120', 'chrome120'],
      ['firefox', 'firefox', 'firefox'],
      ['hellogolang', 'chrome', undefined],
      ['unsafe', 'chrome', undefined],
      ['none', 'chrome', undefined],
      ['', 'chrome', undefined],
    ]
    for (const [fp, expectedReality, expectedTLS] of cases) {
      const reality = parse(realityUrl(fp)).nodes[0]
      const tls = parse(tlsUrl(fp)).nodes[0]
      for (const target of ['clash-verge', 'shadowrocket'] as const) {
        const realityText = generateClashYAML([reality], scheme, { target })
        assert.ok(realityText.includes(`    client-fingerprint: "${expectedReality}"\n`), `${target} ${fp} reality`)
        assert.equal(parseDocument(realityText).errors.length, 0)
        const tlsText = generateClashYAML([tls], scheme, { target })
        if (expectedTLS) {
          assert.ok(tlsText.includes(`    client-fingerprint: "${expectedTLS}"\n`), `${target} ${fp} tls`)
        } else {
          assert.ok(!tlsText.includes('client-fingerprint'), `${target} ${fp} tls 不应写指纹`)
        }
      }
    }
    // sing-box 同样只接受自己的 uTLS 白名单：REALITY 回落 chrome，普通 TLS 未知名字省略。
    const realityMapped = parse(realityUrl('HelloChrome_133')).nodes[0]
    const tlsUnknown = parse(tlsUrl('unsafe')).nodes[0]
    const singReality = JSON.parse(generateSingBox([realityMapped], scheme, { target: 'sing-box' }).text)
    const singTLS = JSON.parse(generateSingBox([tlsUnknown], scheme, { target: 'sing-box' }).text)
    const singRealityNode = singReality.outbounds.find((item: { type?: string }) => item.type === 'vless')
    const singTLSNode = singTLS.outbounds.find((item: { type?: string }) => item.type === 'vless')
    assert.equal(singRealityNode.tls.utls.fingerprint, 'chrome')
    assert.equal(singTLSNode.tls.utls, undefined)
  })

  check('端口跳跃越界条目导出时丢弃', () => {
    assert.deepEqual(portHoppingEntries('443, 20000 - 20100;30000:30100'), ['443', '20000-20100', '30000-30100'])
    for (const bad of ['20000-70000', '70000', '20000-', '-20000', '1-2-3', 'abc', '99999999999999999999']) {
      assert.deepEqual(portHoppingEntries(bad), [], bad)
      assert.deepEqual(portHoppingEntries(`443,${bad}`), ['443'], bad)
    }
    const hy2: ProxyNode = {
      id: 'hy2-hop', kind: 'hysteria2', name: 'HY2 Hop', server: 'hy.example.com', port: 443,
      password: 'pw', tls: true, sni: 'hy.example.com', portHopping: '20000-70000',
      skipCertificateVerification: false, rawURI: '',
    }
    const tuic: ProxyNode = {
      id: 'tuic-hop', kind: 'tuic', name: 'TUIC Hop', server: 'tu.example.com', port: 443,
      uuid: '11111111-1111-4111-8111-111111111111', password: 'pw', tls: true, portHopping: '20000-70000',
      skipCertificateVerification: false, rawURI: '',
    }
    for (const target of ['clash-verge', 'clash'] as const) {
      const out = generateClashYAML([hy2, tuic], scheme, { target })
      assert.ok(!out.includes('70000'))
      assert.ok(out.includes('hy.example.com'))
      assert.ok(out.includes('tu.example.com'))
    }
    assert.ok(!generateSingBox([hy2], scheme, { target: 'sing-box' }).text.includes('70000'))
    assert.ok(generateSingBox([hy2], scheme, { target: 'sing-box' }).text.includes('hy.example.com'))
    assert.ok(!generateSurge([hy2], scheme, { target: 'surge' }).text.includes('70000'))
    assert.ok(generateSurge([hy2], scheme, { target: 'surge' }).text.includes('hy.example.com'))
    assert.ok(!generateEgern([hy2], scheme, { target: 'egern' }).text.includes('70000'))
    assert.ok(!generateQuanX([hy2], scheme, { target: 'quanx' }).text.includes('70000'))
    // 合法条目保留，非法条目被剔除。
    const good: ProxyNode = { ...hy2, portHopping: '443, 20000 - 20100;30000:30100' }
    const clashGood = generateClashYAML([good], scheme, { target: 'clash-verge' })
    assert.ok(clashGood.includes('ports: "443,20000-20100,30000-30100"'))
    assert.ok(generateSingBox([good], scheme, { target: 'sing-box' }).text.includes('"20000:20100"'))
    assert.ok(generateSurge([good], scheme, { target: 'surge' }).text.includes('port-hopping=443;20000-20100;30000-30100'))
    assert.ok(generateEgern([good], scheme, { target: 'egern' }).text.includes('port_hopping: "443,20000-20100,30000-30100"'))
    const goodSingle: ProxyNode = { ...hy2, portHopping: '30000:30100' }
    assert.ok(generateQuanX([goodSingle], scheme, { target: 'quanx' }).text.includes('port-hopping=30000-30100'))
  })

  check('Shadowrocket VLESS Encryption 与缺 Host 补全', () => {
    const key = 'mlkem768x25519plus.native.0rtt.fixture-key'
    const encNode = parse(`vless://11111111-1111-1111-1111-111111111111@v.example.com:443?encryption=${key}&security=none&type=tcp#Enc`).nodes[0]
    const realityNode = parse(`vless://11111111-1111-1111-1111-111111111111@r.example.com:443?encryption=${key}&security=reality&pbk=fixture-pbk&sid=01&sni=www.example.com&fp=chrome&flow=xtls-rprx-vision&type=tcp#EncReality`).nodes[0]
    const profile = generateClashYAML([encNode, realityNode], scheme, { target: 'shadowrocket' })
    assert.equal((profile.match(/encryption: "mlkem768x25519plus/g) ?? []).length, 2)
    assert.ok(profile.includes('flow: "xtls-rprx-vision"'))
    const list = generateBase64Subscription([encNode, realityNode], { target: 'shadowrocket' })
    assert.equal(list.skipped, 0)
    const decoded = decodeBase64String(list.text) ?? ''
    const parsedNodes = decoded.split('\n').filter(Boolean).map((line) => parse(line).nodes[0])
    assert.deepEqual(parsedNodes.map((node) => node.vlessEncryption), [key, key])
    assert.equal(parsedNodes[1].realityPublicKey, 'fixture-pbk')
    const unknown = parse('vless://11111111-1111-1111-1111-111111111111@u.example.com:443?encryption=futurekem.native.0rtt.key&security=none&type=tcp#Unknown').nodes[0]
    assert.equal(generateBase64Subscription([unknown], { target: 'shadowrocket' }).skipped, 1)
    assert.equal(clashSkippedCount([unknown], 'shadowrocket'), 1)
    assert.ok(!generateClashYAML([unknown], scheme, { target: 'shadowrocket' }).includes('u.example.com'))

    const missing: ProxyNode = {
      id: 'no-host', kind: 'vmess', name: 'Missing Host', server: '203.0.113.10', port: 443,
      uuid: '11111111-1111-1111-1111-111111111111', transport: 'ws', tls: true, sni: 'cdn.example.com',
      path: '/ws', skipCertificateVerification: false, rawURI: '',
    }
    assert.equal(exportableTransportHost(missing), 'cdn.example.com')
    const domainEndpoint: ProxyNode = { ...missing, server: 'edge.example.com' }
    assert.equal(exportableTransportHost(domainEndpoint), undefined)
    const shareLinkNode: ProxyNode = {
      ...domainEndpoint,
      rawURI: 'vmess://11111111-1111-1111-1111-111111111111@edge.example.com:443?security=tls&type=ws&sni=cdn.example.com#X',
    }
    assert.equal(exportableTransportHost(shareLinkNode), 'cdn.example.com')
    const clashPlaceholder: ProxyNode = { ...domainEndpoint, rawURI: 'clash://local/abc' }
    assert.equal(exportableTransportHost(clashPlaceholder), undefined)
    assert.equal(exportableTransportHost({ ...missing, realityPublicKey: 'pub' }), undefined)
    assert.equal(exportableTransportHost({ ...missing, tls: false }), undefined)
    assert.equal(exportableTransportHost({ ...missing, sni: '203.0.113.10' }), undefined)
    assert.equal(exportableTransportHost({ ...missing, sni: '123.45.67.89' }), undefined)
    assert.equal(exportableTransportHost({ ...missing, hostHeader: 'origin.example.com' }), 'origin.example.com')
    const clashOut = generateClashYAML([missing], scheme, { target: 'clash-verge' })
    assert.ok(clashOut.includes('Host: "cdn.example.com"'))
    assert.ok(generateSurge([missing], scheme, { target: 'surge' }).text.includes('ws-headers=Host:cdn.example.com'))
    assert.ok(generateLoon([missing], scheme, { target: 'loon' }).text.includes('host=cdn.example.com'))
    assert.ok(generateQuanX([missing], scheme, { target: 'quanx' }).text.includes('obfs-host=cdn.example.com'))
    assert.ok(generateEgern([missing], scheme, { target: 'egern' }).text.includes('Host: "cdn.example.com"'))
    assert.ok(generateSingBox([missing], scheme, { target: 'sing-box' }).text.includes('"Host": "cdn.example.com"'))
    assert.equal(parse(canonicalNodeURI(missing) ?? '').nodes[0].hostHeader, 'cdn.example.com')
    const vlessUpgrade: ProxyNode = { ...missing, kind: 'vless', transport: 'httpupgrade', name: 'VLESS Upgrade' }
    assert.equal(exportableTransportHost(vlessUpgrade), 'cdn.example.com')
    assert.ok(generateClashYAML([vlessUpgrade], scheme, { target: 'clash-verge' }).includes('Host: "cdn.example.com"'))
    const trojanWs: ProxyNode = { ...missing, kind: 'trojan', name: 'Trojan WS', password: 'pw' }
    assert.equal(exportableTransportHost(trojanWs), 'cdn.example.com')
    const draft = manualDraftFromNode(clashPlaceholder)
    draft.name = 'Renamed'
    const edited = buildManualNode(draft, clashPlaceholder)
    assert.ok((edited.rawURI ?? '').startsWith('clash://local/'))
    assert.equal(exportableTransportHost(edited), undefined)
  })

  check('REALITY 缺公钥拒绝、VMess 标准链接与导出', () => {
    const uuid = '11111111-2222-4333-8444-555555555555'
    const key = 'TestPublicKeyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
    const vmessJSON = (extra: Record<string, string>) => 'vmess://' + encodeBase64String(JSON.stringify({
      v: '2', ps: 'Reality', add: 'edge.example.com', port: '443', id: uuid,
      aid: '0', scy: 'auto', net: 'tcp', type: 'none', host: '', path: '',
      sni: 'www.example.com', fp: 'chrome', ...extra,
    }))
    const legacy = encodeBase64String(`auto:${uuid}@edge.example.com:443`)
    const rejected = [
      vmessJSON({ tls: 'reality' }),
      vmessJSON({ tls: 'reality', pbk: '' }),
      `vmess://${legacy}?remarks=Reality&tls=reality`,
      `vmess://${uuid}@edge.example.com:443?security=reality&type=tcp#Reality`,
      `vless://${uuid}@edge.example.com:443?security=reality&type=tcp#Reality`,
      `vless://${legacy}?remarks=Reality&tls=reality`,
      'trojan://fixture@edge.example.com:443?security=reality&type=tcp#Reality',
    ]
    for (const link of rejected) {
      assert.equal(parse(link).nodes.length, 0, link)
    }

    const links = [
      vmessJSON({ tls: 'reality', pbk: key, sid: '0123' }),
      `vmess://${legacy}?remarks=Reality&tls=reality&pbk=${key}&sid=0123&peer=www.example.com&fp=chrome`,
      `vmess://${uuid}@edge.example.com:443?encryption=auto&security=reality&pbk=${key}&sid=0123&sni=www.example.com&fp=chrome&type=tcp#Reality`,
    ]
    for (const link of links) {
      const parsed = parse(link)
      assert.equal(parsed.nodes.length, 1, link)
      const node = parsed.nodes[0]
      assert.equal(node.kind, 'vmess')
      assert.equal(node.name, 'Reality')
      assert.equal(node.server, 'edge.example.com')
      assert.equal(node.uuid, uuid)
      assert.equal(node.cipher, 'auto')
      assert.equal(node.tls, true)
      assert.equal(node.realityPublicKey, key)
      assert.equal(node.realityShortID, '0123')
      assert.equal(node.sni, 'www.example.com')
      assert.equal(node.fingerprint, 'chrome')
      const shared = nodeShareText(node)
      assert.ok(shared?.startsWith('vmess://'))
      const reparsed = parse(shared!).nodes[0]
      assert.equal(reparsed.realityPublicKey, key)
      assert.equal(reparsed.realityShortID, '0123')
      assert.equal(reparsed.uuid, uuid)
      const clash = generateClashYAML([node], scheme, { target: 'clash-verge' })
      assert.ok(clash.includes(`public-key: "${key}"`))
      for (const client of CLIENTS) {
        const result = generateConfig(client, [node], scheme, {})
        if (result.text.includes(key)) continue
        assert.ok(result.skipped >= 1, `${client.name} 应写出公钥或跳过`)
      }
      assert.equal(generateBase64Subscription([node], { target: 'v2box' }).skipped, 1)
      assert.ok(generateClashYAML([node], scheme, { target: 'shadowrocket', contentMode: 'nodes' }).includes('reality-opts:'))
    }

    const ws = parse(`vmess://${uuid}@edge.example.com:443?encryption=aes-128-gcm&security=tls&type=ws&host=cdn.example.com&path=%2Fws&sni=cdn.example.com#WS%20%40%20Node`)
    assert.equal(ws.nodes.length, 1)
    const wsNode = ws.nodes[0]
    assert.equal(wsNode.name, 'WS @ Node')
    assert.equal(wsNode.cipher, 'aes-128-gcm')
    assert.equal(wsNode.transport, 'ws')
    assert.equal(wsNode.hostHeader, 'cdn.example.com')
    assert.equal(wsNode.tls, true)
    assert.equal(wsNode.realityPublicKey, undefined)
    assert.equal(parse(`vmess://ws+tls:${uuid}-0@edge.example.com:443/?path=/ws#Old`).nodes.length, 0)
  })

  if (failures) {
    console.error(`\n${failures} 项检查失败`)
    process.exit(1)
  }
  console.log('\n全部协议补全检查通过')
}

main()
