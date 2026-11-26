// 自检：局域网共享开关 / API 访问密钥 / 密钥 cookie / 规则集豁免。
// 用 127.0.0.2 或本机网卡地址模拟「非本机」请求；环境不支持时跳过网络部分。
// 用法：npm run selfcheck:auth
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'

const PORT = 20000 + Math.floor(Math.random() * 20000)
const LOCAL = `http://127.0.0.1:${PORT}`
// Windows 会把 127.0.0.2 的来源归一成 127.0.0.1，不能用回环别名模拟局域网；
// 改用本机真实网卡地址，并要求服务端确认来源不是本机。
const LAN_CANDIDATES = lanURLs()

function lanURLs(): string[] {
  const urls: string[] = []
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal) {
        urls.push(`http://${address.address}:${PORT}`)
      }
    }
  }
  return urls
}

async function waitFor(url: string, timeoutMs = 8000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(500) })
      if (response.ok) return true
    } catch {
      // server still starting
    }
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
  return false
}

/** 模拟 DNS rebinding：连接 127.0.0.1，但 Host 是外域。 */
function rawRequest(pathname: string, headers: Record<string, string>): Promise<{ status: number }> {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1',
      port: PORT,
      path: pathname,
      method: 'GET',
      headers,
    }, (res) => {
      res.resume()
      res.on('end', () => resolve({ status: res.statusCode ?? 0 }))
    })
    req.on('error', reject)
    req.end()
  })
}

let failures = 0
async function check(label: string, run: () => Promise<void>): Promise<void> {
  try {
    await run()
    console.log(`✓ ${label}`)
  } catch (error) {
    failures += 1
    console.error(`✗ ${label}`)
    console.error(`  ${error instanceof Error ? error.message : String(error)}`)
  }
}

async function main(): Promise<void> {
  const dataDir = mkdtempSync(join(tmpdir(), 'tower-auth-'))
  const child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: '0.0.0.0',
      TOWER_DATA_DIR: dataDir,
      TOWER_CONTAINER: '',
      // 宿主机可能配置了放行私网；自检要固定从默认拒绝开始。
      TOWER_ALLOW_PRIVATE_FETCH: '',
    },
    stdio: 'ignore',
  })

  try {
    if (!await waitFor(LOCAL)) throw new Error('测试服务未启动')

    let lanBase = ''
    for (const candidate of LAN_CANDIDATES) {
      if (!await waitFor(candidate, 700)) continue
      const status = await fetch(`${candidate}/api/auth-status`).then((res) => res.json()).catch(() => null)
      if (status && status.local === false) { lanBase = candidate; break }
    }

    const settings = await (await fetch(`${LOCAL}/api/settings`)).json() as {
      lanSharing: boolean
      requiresAuth: boolean
      apiToken: string
      mobileURL?: string
    }
    await check('默认设置：局域网共享开启，未启用密钥', async () => {
      assert.equal(settings.lanSharing, true)
      assert.equal(settings.requiresAuth, false)
      assert.equal(settings.apiToken, '')
    })

    await check('未设置密钥时，外域 Host 的浏览器请求被拒绝', async () => {
      const rebinding = await rawRequest('/api/settings', {
        host: `evil.example:${PORT}`,
        origin: 'http://evil.example',
      })
      assert.equal(rebinding.status, 403)
    })

    const token = await (await fetch(`${LOCAL}/api/settings/token`, { method: 'POST' })).json()
      .then((body: { apiToken?: string }) => body.apiToken ?? '')
    await check('生成本机访问密钥并持久化到 settings.json', async () => {
      assert.match(token, /^[A-Za-z0-9_-]{32}$/)
      const saved = JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8'))
      assert.equal(saved.apiToken, token)
    })

    await check('跨站请求与 DNS rebinding 的 Host 被拒绝', async () => {
      const crossShare = await fetch(`${LOCAL}/api/share`, {
        method: 'POST',
        headers: { 'content-type': 'text/plain', origin: 'https://evil.example' },
        body: 'x',
      })
      assert.equal(crossShare.status, 403)
      const crossSettings = await fetch(`${LOCAL}/api/settings`, {
        headers: { origin: 'https://evil.example' },
      })
      assert.equal(crossSettings.status, 403)
      const crossFetch = await fetch(
        `${LOCAL}/api/fetch?url=${encodeURIComponent('http://127.0.0.1:1/')}`,
        { headers: { origin: 'https://evil.example' } },
      )
      assert.equal(crossFetch.status, 403)
      const rebinding = await rawRequest('/api/settings', { host: `evil.example:${PORT}` })
      assert.ok([401, 403].includes(rebinding.status), `rebinding status ${rebinding.status}`)
      // 同源浏览器请求仍可用；Vite 开发代理的 localhost ↔ 127.0.0.1 也放行。
      const sameOrigin = await fetch(`${LOCAL}/api/share`, {
        method: 'POST',
        headers: { 'content-type': 'text/plain', origin: LOCAL },
        body: 'x',
      })
      assert.equal(sameOrigin.status, 200)
    })

    await check('/api/fetch 超过 32MB 上限时拒绝且不拖垮服务', async () => {
      const upstream = createServer((_req, res) => {
        res.writeHead(200, { 'content-type': 'text/plain' })
        const chunk = Buffer.alloc(1024 * 1024, 97)
        const timer = setInterval(() => {
          if (!res.write(chunk)) {
            // 忽略背压即可：被测服务到达上限后会主动断开。
          }
        }, 4)
        res.on('close', () => clearInterval(timer))
      })
      await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve))
      const upstreamPort = (upstream.address() as AddressInfo).port
      const started = Date.now()
      try {
        const response = await fetch(
          `${LOCAL}/api/fetch?key=${encodeURIComponent(token)}&url=${encodeURIComponent(`http://127.0.0.1:${upstreamPort}/`)}`,
        )
        const body = await response.json() as { error?: string }
        assert.equal(response.status, 502)
        assert.match(body.error ?? '', /32MB/)
        assert.ok(Date.now() - started < 5000, '超限响应应立即中止而不是读完整个响应体')
      } finally {
        upstream.close()
      }
      const health = await fetch(`${LOCAL}/api/health`)
      assert.equal(health.status, 200)
    })

    await check('/api/ruleset 拒绝链路本地 / 云元数据地址，内置 file 仍可用', async () => {
      const blocked = await fetch(
        `${LOCAL}/api/ruleset?format=quanx&url=${encodeURIComponent('http://169.254.169.254/latest/meta-data/')}`,
      )
      assert.equal(blocked.status, 400)
      assert.match(await blocked.text(), /元数据|链路本地/)
      const builtin = await fetch(`${LOCAL}/api/ruleset?format=mrs&behavior=domain&file=ACL4SSR_Apple.list`)
      assert.equal(builtin.status, 200)
    })

    await check('本机请求：/api/ruleset?url=私网 / 回环 地址仍放行', async () => {
      // 私网入口层拦截只对非本机请求启用；本机请求仍可打回环 / 私网。
      const fake = createServer((_req, res) => {
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('DOMAIN-SUFFIX,example.com,DIRECT')
      })
      await new Promise<void>((resolve) => fake.listen(0, '127.0.0.1', resolve))
      const port = (fake.address() as AddressInfo).port
      try {
        const res = await fetch(
          `${LOCAL}/api/ruleset?format=classic&url=${encodeURIComponent(`http://127.0.0.1:${port}/fake.list`)}`,
        )
        assert.equal(res.status, 200)
      } finally {
        fake.close()
      }
    })

    if (LAN_CANDIDATES.length > 0) {
      await check('局域网请求：/api/ruleset?url=私网地址默认拦截', async () => {
        const lan = LAN_CANDIDATES[0]
        const res = await fetch(
          `${lan}/api/ruleset?format=classic&url=${encodeURIComponent('http://192.168.1.1/rules.list')}`,
          { headers: { 'x-tower-key': token } },
        )
        assert.equal(res.status, 400)
        assert.match(await res.text(), /私网|回环/)
      })
      await check('局域网请求：/api/fetch?url=127.0.0.1 默认拦截', async () => {
        const lan = LAN_CANDIDATES[0]
        const res = await fetch(
          `${lan}/api/fetch?url=${encodeURIComponent('http://127.0.0.1:65080/sub')}&key=${encodeURIComponent(token)}`,
        )
        assert.equal(res.status, 400)
        assert.match(await res.text(), /私网|回环/)
      })
      await check('局域网请求：/api/probe host=192.168.x.x 默认拦截', async () => {
        const lan = LAN_CANDIDATES[0]
        const res = await fetch(`${lan}/api/probe?host=192.168.1.1&port=443&key=${encodeURIComponent(token)}`)
        assert.equal(res.status, 400)
        assert.match(await res.text(), /私网|回环/)
      })
      await check('局域网请求：/api/probe 域名解析到回环也被拦截', async () => {
        const lan = LAN_CANDIDATES[0]
        const res = await fetch(`${lan}/api/probe?host=localhost&port=443&key=${encodeURIComponent(token)}`)
        assert.equal(res.status, 400)
        assert.match(await res.text(), /私网|回环/)
      })
      await check('局域网请求：/api/probe 链路本地地址始终拦截', async () => {
        const lan = LAN_CANDIDATES[0]
        const res = await fetch(`${lan}/api/probe?host=169.254.169.254&port=80&key=${encodeURIComponent(token)}`)
        assert.equal(res.status, 400)
        assert.match(await res.text(), /链路本地|云元数据|组播|保留/)
      })
      await check('局域网请求：自定义 DoH 指向私网默认拦截', async () => {
        const lan = LAN_CANDIDATES[0]
        const target = encodeURIComponent('http://example.com/sub')
        const doh = encodeURIComponent('https://127.0.0.1:8443/dns-query')
        const res = await fetch(`${lan}/api/fetch?url=${target}&doh=${doh}&key=${encodeURIComponent(token)}`)
        assert.equal(res.status, 400)
        assert.match(await res.text(), /DoH|私网|回环/)
      })
      await check('允许局域网访问私网：开关开启后放行，关闭后恢复拦截', async () => {
        const lan = LAN_CANDIDATES[0]
        const target = encodeURIComponent('http://127.0.0.1:1/sub')
        const save = async (allowPrivateNetworkFetch: boolean) => {
          const res = await fetch(`${LOCAL}/api/settings`, {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ lanSharing: true, allowPrivateNetworkFetch }),
          })
          assert.equal(res.status, 200)
          return await res.json() as {
            allowPrivateNetworkFetch?: boolean
            allowPrivateNetworkFetchLocked?: boolean
          }
        }
        const enabled = await save(true)
        assert.equal(enabled.allowPrivateNetworkFetch, true)
        assert.equal(enabled.allowPrivateNetworkFetchLocked, false)
        // 已通过私网检查，失败在连接阶段（502），而不是被入口拦下（400）。
        const allowed = await fetch(`${lan}/api/fetch?url=${target}&key=${encodeURIComponent(token)}`)
        assert.equal(allowed.status, 502)
        const allowedProbe = await fetch(`${lan}/api/probe?host=localhost&port=1&key=${encodeURIComponent(token)}`)
        assert.equal(allowedProbe.status, 200)
        // 放行普通私网后，链路本地 / 云元数据仍然绝对拦截。
        const linkLocal = await fetch(`${lan}/api/probe?host=169.254.169.254&port=80&key=${encodeURIComponent(token)}`)
        assert.equal(linkLocal.status, 400)
        assert.match(await linkLocal.text(), /链路本地|云元数据|组播|保留/)
        const disabled = await save(false)
        assert.equal(disabled.allowPrivateNetworkFetch, false)
        const blocked = await fetch(`${lan}/api/fetch?url=${target}&key=${encodeURIComponent(token)}`)
        assert.equal(blocked.status, 400)
        assert.match(await blocked.text(), /私网|回环/)
        const blockedProbe = await fetch(`${lan}/api/probe?host=localhost&port=1&key=${encodeURIComponent(token)}`)
        assert.equal(blockedProbe.status, 400)
      })
    }

    await check('发布订阅后 subscriptions.json 异步落盘', async () => {
      const publishToken = `audit-${Math.random().toString(36).slice(2, 10)}`.padEnd(32, 'x')
      const published = await fetch(`${LOCAL}/api/subscribe?token=${publishToken}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-tower-key': token },
        body: JSON.stringify({ title: 'audit', formats: { yaml: 'proxies: []\n' } }),
      })
      assert.equal(published.status, 200)
      const file = join(dataDir, 'subscriptions.json')
      const deadline = Date.now() + 3000
      let onDisk = false
      while (Date.now() < deadline) {
        try {
          const data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
          if (data[publishToken]) { onDisk = true; break }
        } catch {
          // 文件尚未生成或正在原子替换
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      assert.ok(onDisk, '发布后 3s 内未落盘')
      const removed = await fetch(`${LOCAL}/api/sub/${publishToken}?key=${encodeURIComponent(token)}`, { method: 'DELETE' })
      assert.equal(removed.status, 200)
    })

    await check('并发发布与删除不丢更新，落盘文件始终可解析', async () => {
      const prefix = `conc-${Math.random().toString(36).slice(2, 8)}-`
      const tokens = Array.from({ length: 40 }, (_, index) => `${prefix}${index}`.padEnd(24, 'x'))
      const publishes = await Promise.all(tokens.map((item) => fetch(`${LOCAL}/api/subscribe?token=${item}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: item, formats: { yaml: 'proxies: []\n' } }),
      })))
      assert.equal(publishes.filter((res) => res.status === 200).length, tokens.length)
      const deletes = await Promise.all(tokens.slice(20).map((item) =>
        fetch(`${LOCAL}/api/sub/${item}`, { method: 'DELETE' })))
      assert.equal(deletes.filter((res) => res.status === 200).length, 20)

      const file = join(dataDir, 'subscriptions.json')
      const deadline = Date.now() + 3000
      let data: Record<string, unknown> = {}
      let readable = true
      while (Date.now() < deadline) {
        try {
          data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
          readable = true
        } catch {
          readable = false
        }
        if (readable && Object.keys(data).length === 20) break
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      assert.ok(readable, '落盘文件出现无法解析的中间状态')
      assert.equal(Object.keys(data).length, 20, '并发删除后仍残留旧记录')
      for (const item of tokens.slice(0, 20)) {
        await fetch(`${LOCAL}/api/sub/${item}`, { method: 'DELETE' })
      }
    })

    await check('订阅管理列表本机可读、可删除单条，局域网匿名请求被拒绝', async () => {
      const prefix = `manage-${Math.random().toString(36).slice(2, 8)}-`
      const tokens = ['first', 'second'].map((suffix) => `${prefix}${suffix}`.padEnd(24, 'x'))
      for (const [index, item] of tokens.entries()) {
        const published = await fetch(`${LOCAL}/api/subscribe?token=${item}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: `manage-${index}`, formats: { yaml: 'proxies: []\n' } }),
        })
        assert.equal(published.status, 200)
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      const list = await fetch(`${LOCAL}/api/subscriptions`).then((res) => res.json()) as {
        limit: number
        subscriptions: { token: string; title: string; updatedAt: number }[]
      }
      assert.equal(list.limit, 64)
      assert.deepEqual(list.subscriptions.map((item) => item.title), ['manage-1', 'manage-0'])

      const lan = await rawRequest('/api/subscriptions', { host: `192.168.1.50:${PORT}` })
      assert.ok([401, 403].includes(lan.status), `局域网匿名请求应被拒绝，实际 ${lan.status}`)

      const removed = await fetch(`${LOCAL}/api/sub/${tokens[0]}`, { method: 'DELETE' })
      assert.equal(removed.status, 200)
      const after = await fetch(`${LOCAL}/api/subscriptions`).then((res) => res.json()) as {
        subscriptions: { title: string }[]
      }
      assert.deepEqual(after.subscriptions.map((item) => item.title), ['manage-1'])
      await fetch(`${LOCAL}/api/sub/${tokens[1]}`, { method: 'DELETE' })
    })

    await check('持久订阅达到 64 条后拒绝新 token，刷新已有 token 仍可用', async () => {
      const prefix = `cap-${Math.random().toString(36).slice(2, 8)}-`
      const tokens = Array.from({ length: 64 }, (_, index) => `${prefix}${index}`.padEnd(24, 'x'))
      const publishes = await Promise.all(tokens.map((item) => fetch(`${LOCAL}/api/subscribe?token=${item}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: item, formats: { yaml: 'proxies: []\n' } }),
      })))
      assert.equal(publishes.filter((res) => res.status === 200).length, tokens.length)

      const extra = await fetch(`${LOCAL}/api/subscribe?token=${`${prefix}extra`.padEnd(24, 'y')}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'extra', formats: { yaml: 'proxies: []\n' } }),
      })
      assert.equal(extra.status, 429)
      assert.equal((await extra.json() as { code?: string }).code, 'too_many_subscriptions')

      const refreshed = await fetch(`${LOCAL}/api/subscribe?token=${tokens[0]}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'refresh', formats: { yaml: 'proxies: []\n' } }),
      })
      assert.equal(refreshed.status, 200)
    })

    if (!lanBase) {
      console.log('… 当前环境没有可用的非本机地址，跳过局域网请求检查')
      return
    }

    await check('局域网请求：无密钥 401，带密钥 200', async () => {
      const denied = await fetch(`${lanBase}/api/network`, { redirect: 'manual' })
      assert.equal(denied.status, 401)
      assert.equal((await denied.json() as { code?: string }).code, 'auth_required')
      const allowed = await fetch(`${lanBase}/api/network?key=${encodeURIComponent(token)}`)
      assert.equal(allowed.status, 200)
    })

    await check('局域网请求：设置接口只能在本机修改', async () => {
      const denied = await fetch(`${lanBase}/api/settings?key=${encodeURIComponent(token)}`)
      assert.equal(denied.status, 403)
      assert.equal((await denied.json() as { code?: string }).code, 'local_only')
    })

    await check('局域网请求：订阅 / 订阅分享 / 托管规则集无需管理密钥', async () => {
      const health = await fetch(`${lanBase}/api/health`)
      assert.equal(health.status, 200)
      const ruleset = await fetch(`${lanBase}/api/ruleset?format=mrs&behavior=domain&file=ACL4SSR_Apple.list`)
      assert.equal(ruleset.status, 200)
      assert.equal(ruleset.headers.get('content-type'), 'application/octet-stream')
    })

    await check('局域网页面：?key= 登录后种下 cookie', async () => {
      const page = await fetch(`${lanBase}/?key=${encodeURIComponent(token)}`)
      assert.equal(page.status, 200)
      const cookie = page.headers.get('set-cookie') ?? ''
      assert.match(cookie, /tower_key=/)
      const cookieValue = cookie.split(';')[0]
      const api = await fetch(`${lanBase}/api/network`, {
        headers: { cookie: cookieValue },
      })
      assert.equal(api.status, 200)
    })

    await check('关闭局域网共享后：本机仍可用，局域网被拒绝', async () => {
      const update = await fetch(`${LOCAL}/api/settings`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lanSharing: false }),
      })
      assert.equal(update.status, 200)
      const local = await fetch(`${LOCAL}/api/network`)
      assert.equal(local.status, 200)
      const denied = await fetch(`${lanBase}/api/network?key=${encodeURIComponent(token)}`)
      assert.equal(denied.status, 403)
      assert.equal((await denied.json() as { code?: string }).code, 'lan_disabled')
      const ruleset = await fetch(`${lanBase}/api/ruleset?format=mrs&behavior=domain&file=ACL4SSR_Apple.list`)
      assert.equal(ruleset.status, 403)
      const status = await fetch(`${lanBase}/api/auth-status`)
      assert.equal(status.status, 200)
      assert.equal((await status.json() as { lanSharing?: boolean }).lanSharing, false)
    })

    await check('轮换密钥后旧密钥失效', async () => {
      const update = await fetch(`${LOCAL}/api/settings`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lanSharing: true }),
      })
      assert.equal(update.status, 200)
      const rotated = await (await fetch(`${LOCAL}/api/settings/token`, { method: 'POST' })).json()
        .then((body: { apiToken?: string }) => body.apiToken ?? '')
      assert.notEqual(rotated, token)
      const oldKey = await fetch(`${lanBase}/api/network?key=${encodeURIComponent(token)}`)
      assert.equal(oldKey.status, 401)
      const newKey = await fetch(`${lanBase}/api/network?key=${encodeURIComponent(rotated)}`)
      assert.equal(newKey.status, 200)
    })

    await check('关闭鉴权后局域网恢复无密钥访问', async () => {
      const removed = await fetch(`${LOCAL}/api/settings/token`, { method: 'DELETE' })
      assert.equal(removed.status, 200)
      const allowed = await fetch(`${lanBase}/api/network`)
      assert.equal(allowed.status, 200)
      const saved = JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8'))
      assert.equal(saved.apiToken, '')
    })
  } finally {
    child.kill()
    await new Promise((resolve) => setTimeout(resolve, 300))
    if (!child.killed) child.kill('SIGKILL')
    rmSync(dataDir, { recursive: true, force: true })
  }

  if (failures) {
    console.error(`\n${failures} 项检查失败`)
    process.exit(1)
  }
  console.log('\n全部局域网鉴权检查通过')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
