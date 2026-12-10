import { createRoot } from 'react-dom/client'
import { App } from './App'
import { captureAPIKeyFromURL } from './util/apiAuth'
import { enterDemoMode, initWorkspaceSync } from './workspaceSync'
import { DEMO_MODE } from './demo/demoMode'
// 字体随构建自托管，只打包实际用到的 latin 子集，避免运行时依赖 fonts.googleapis.com。
// 中文回退到系统字体（PingFang SC / Microsoft YaHei），不下载 CJK 字库。
import '@fontsource/archivo/latin-500.css'
import '@fontsource/archivo/latin-600.css'
import '@fontsource/archivo/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import './styles.css'

captureAPIKeyFromURL()
// 示例工作区只使用本机演示命名空间，不连接工作区同步，也不写入服务端。
// 展示所需的只读请求（局域网信息、远程规则集）仍可能经过本机服务。
if (DEMO_MODE) enterDemoMode()
// 服务器模式要在首屏交给 React 之前就开始拉工作区，避免本机缓存先写回。
// local 模式只会多发一次 /api/auth-status，行为与原来一致。
else void initWorkspaceSync()
createRoot(document.getElementById('root')!).render(<App />)

// 生产构建注册离线外壳；开发模式不注册，避免热更新拿旧缓存。
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // 首次安装时 clients.claim() 也会触发 controllerchange；只有页面本来受旧
    // Service Worker 控制时才需要刷新，避免新访客刚打开就被强制重载。
    const hadController = !!navigator.serviceWorker.controller
    let refreshing = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return
      refreshing = true
      window.location.reload()
    })
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      const notify = (worker: ServiceWorker | null) => {
        // 首次安装没有旧 controller，不需要提示更新。
        if (!worker || !navigator.serviceWorker.controller) return
        window.dispatchEvent(new CustomEvent<ServiceWorker>('tower:pwa-update', { detail: worker }))
      }
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') notify(worker)
        })
      })
      if (registration.waiting) notify(registration.waiting)
    }).catch(() => {
      // 浏览器禁用 Service Worker（隐私模式等）时不影响正常使用。
    })
  })
}
