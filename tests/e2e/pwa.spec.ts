import { expect, test } from '@playwright/test'

test('生产构建注册 Service Worker 并缓存首页外壳', async ({ page }) => {
  await page.goto('/')

  await expect(page.locator('.brand .name')).toHaveText('塔台')
  const registration = await page.evaluate(async () => {
    const ready = await navigator.serviceWorker.ready
    return {
      scope: ready.scope,
      active: ready.active?.scriptURL ?? '',
      controller: navigator.serviceWorker.controller?.scriptURL ?? '',
    }
  })
  expect(registration.active).toContain('/sw.js')
  expect(registration.scope).toContain('127.0.0.1:5200')

  // 首次安装后由 clients.claim() 接管当前页面。
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const shellCached = await page.evaluate(async () => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      if (await cache.match('/index.html')) return true
    }
    return false
  })
  expect(shellCached).toBe(true)
})

test('离线后刷新仍能从缓存返回应用外壳', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  // 在线再加载一次，让带哈希的 JS / CSS 资源进入运行时缓存。
  await page.reload()
  await expect(page.locator('.brand .name')).toHaveText('塔台')
  await page.waitForFunction(async () => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      const requests = await cache.keys()
      if (requests.some((request) => new URL(request.url).pathname.startsWith('/assets/'))) return true
    }
    return false
  })

  await context.setOffline(true)
  try {
    await page.reload()
    await expect(page.locator('.brand .name')).toHaveText('塔台')
    await expect(page.getByRole('heading', { level: 1, name: '管理订阅与节点' })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})
