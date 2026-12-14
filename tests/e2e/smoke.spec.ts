import { expect, test, type Page } from '@playwright/test'

/** 桌面端侧栏导航；窄屏的 mobile-tabs 用同样的名称，这里固定走侧栏避免歧义。 */
function sidebarNav(page: Page) {
  return page.locator('nav.nav')
}

test('首页加载并显示应用标题与主要导航', async ({ page }) => {
  await page.goto('/')

  await expect(page.locator('.brand .name')).toHaveText('塔台')
  await expect(page.getByRole('heading', { level: 1, name: '管理订阅与节点' })).toBeVisible()

  const nav = sidebarNav(page)
  for (const label of ['订阅管理', '规则配置', '规则诊断', '导出', 'Tailscale', '订阅设置']) {
    await expect(nav.getByRole('button', { name: label })).toBeVisible()
  }
  await expect(nav.getByRole('button', { name: '订阅管理' })).toHaveAttribute('aria-current', 'page')
})

test('切换到规则、导出、设置页并显示各自的标志性内容', async ({ page }) => {
  await page.goto('/')
  const nav = sidebarNav(page)

  await nav.getByRole('button', { name: '规则配置' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '配置分流规则' })).toBeVisible()
  await expect(page.getByText('当前方案', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: '自定义规则' })).toBeVisible()

  await nav.getByRole('button', { name: '导出', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: '导出与发布' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '导出设置' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '配置预览' })).toBeVisible()

  await nav.getByRole('button', { name: '订阅设置', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: '订阅设置' })).toBeVisible()
  const settingsNav = page.getByRole('navigation', { name: '设置导航' })
  await expect(settingsNav.getByRole('link', { name: '基础偏好' })).toBeVisible()
  await expect(settingsNav.getByRole('link', { name: '订阅健康' })).toBeVisible()
})

test('打开「新建自有节点」对话框并看到协议、服务器、端口字段', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: '+ 自有节点' }).click()
  const importDialog = page.getByRole('dialog')
  await expect(importDialog.getByRole('heading', { name: '添加自有节点' })).toBeVisible()

  await importDialog.getByRole('button', { name: '手动填写' }).click()
  const editor = page.getByRole('dialog')
  await expect(editor.getByRole('heading', { name: '新建自有节点' })).toBeVisible()
  await expect(editor.getByLabel('协议')).toBeVisible()
  await expect(editor.getByLabel('服务器')).toBeVisible()
  await expect(editor.getByLabel('端口')).toBeVisible()
})

test('PWA manifest 可访问并声明图标', async ({ page, request }) => {
  await page.goto('/')

  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
  const response = await request.get('/manifest.webmanifest')
  expect(response.ok()).toBeTruthy()
  const manifest = await response.json() as { name?: string; icons?: unknown[] }
  expect(manifest.name).toBe('塔台 Tower Web')
  expect(manifest.icons?.length ?? 0).toBeGreaterThanOrEqual(2)
})

test('导出页在无节点时显示空状态与导出设置控件', async ({ page }) => {
  await page.goto('/')

  await sidebarNav(page).getByRole('button', { name: '导出', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: '导出与发布' })).toBeVisible()

  await expect(page.getByText('当前没有启用的节点：请先在「订阅管理」添加订阅、自有节点或启用节点。').first()).toBeVisible()
  await expect(page.getByRole('button', { name: '下载文件' })).toBeDisabled()
  await expect(page.getByLabel('配置名称')).toBeVisible()
})

test('取消新建自有节点后对话框关闭且工作区保持空状态', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: '+ 自有节点' }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: '添加自有节点' })).toBeVisible()

  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('heading', { level: 2, name: '从一条订阅开始' })).toBeVisible()
})

/** 通过手动表单创建一个 Shadowsocks 节点；后续用例复用这条主流程。 */
async function createManualSSNode(page: Page, name: string) {
  await page.getByRole('button', { name: '+ 自有节点' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '手动填写' }).click()

  const editor = page.getByRole('dialog')
  await expect(editor.getByRole('heading', { name: '新建自有节点' })).toBeVisible()
  await editor.getByLabel('名称（可选）').fill(name)
  await editor.getByLabel('服务器').fill('e2e.example.com')
  await editor.getByLabel('端口').fill('8388')
  await editor.getByLabel('密码').fill('e2e-pass')
  await editor.getByRole('button', { name: '创建节点' }).click()
  await expect(editor).toBeHidden()
}

test('手动创建 Shadowsocks 节点后进入自有节点列表与导出池', async ({ page }) => {
  await page.goto('/')
  await createManualSSNode(page, 'E2E SS')

  await expect(page.getByRole('heading', { name: '自有节点' })).toBeVisible()
  await expect(page.getByText('E2E SS', { exact: true })).toBeVisible()

  await sidebarNav(page).getByRole('button', { name: '导出', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: '导出与发布' })).toBeVisible()
  await expect(page.getByText('当前没有启用的节点：请先在「订阅管理」添加订阅、自有节点或启用节点。')).toHaveCount(0)
})

test('刷新页面后仍保留本机自有节点', async ({ page }) => {
  await page.goto('/')
  await createManualSSNode(page, 'E2E 持久化')

  await page.reload()
  await expect(page.getByRole('heading', { name: '自有节点' })).toBeVisible()
  await expect(page.getByText('E2E 持久化', { exact: true })).toBeVisible()
})

test('订阅页搜索能过滤自有节点并给出空状态', async ({ page }) => {
  await page.goto('/')
  await createManualSSNode(page, 'E2E 搜索节点')

  const search = page.getByLabel('搜索订阅与节点')
  await search.fill('E2E 搜索节点')
  await expect(page.getByText('E2E 搜索节点', { exact: true })).toBeVisible()

  await search.fill('不存在的节点')
  await expect(page.getByText('没有匹配「不存在的节点」的订阅或节点')).toBeVisible()
})

test('粘贴导入规则方案后立即启用并关闭导入卡片', async ({ page }) => {
  await page.goto('/')
  await sidebarNav(page).getByRole('button', { name: '规则配置' }).click()

  await page.getByRole('button', { name: '+ 导入方案' }).click()
  await expect(page.getByRole('heading', { name: '导入规则方案' })).toBeVisible()
  await page.getByPlaceholder('例如：ACL4SSR 精简自定义').fill('E2E 方案')
  await page.getByPlaceholder(/ruleset=广告/).fill([
    'proxy-groups:',
    '  - name: 节点选择',
    '    type: select',
    '    proxies:',
    '      - DIRECT',
    'rules:',
    '  - DOMAIN-SUFFIX,example.com,DIRECT',
    '  - MATCH,DIRECT',
    '',
  ].join('\n'))
  await page.getByRole('button', { name: '粘贴导入' }).click()

  await expect(page.getByRole('heading', { name: '导入规则方案' })).toBeHidden()
  await expect(page.getByText('E2E 方案').first()).toBeVisible()
})
