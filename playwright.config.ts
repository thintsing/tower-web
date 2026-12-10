import { defineConfig, devices } from '@playwright/test'

// 本地 E2E：只启动 Vite 开发服务器，不依赖后端服务，也不接入 CI。
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5199',
    locale: 'zh-CN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    // `npm run dev` 由 concurrently 包装，额外参数不会传给 Vite；
    // 直接使用 web（vite）脚本，E2E 不需要启动后端。
    command: 'npm run web -- --host 127.0.0.1 --port 5199 --strictPort',
    url: 'http://127.0.0.1:5199',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
