<div align="center">

<img src="./public/logo.png" width="112" alt="塔台 Tower logo">

# 塔台 Tower Web

**订阅管理、节点测速、多客户端配置导出，一处完成。**

本地优先 · 无需账号 · 所有处理都在本机

[![CI](https://github.com/thintsing/tower-web/actions/workflows/ci.yml/badge.svg)](https://github.com/thintsing/tower-web/actions/workflows/ci.yml)
[![Docker](https://github.com/thintsing/tower-web/actions/workflows/docker.yml/badge.svg)](https://github.com/thintsing/tower-web/actions/workflows/docker.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-1e7b4f?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.12-339933?style=flat-square)](https://nodejs.org/)
[![React](https://img.shields.io/badge/react-19-61DAFB?style=flat-square)](https://react.dev/)
[![Vite](https://img.shields.io/badge/vite-7-646CFF?style=flat-square)](https://vite.dev/)

[GitHub 仓库](https://github.com/thintsing/tower-web) ·
[快速开始](#快速开始) · [支持的客户端](#支持的客户端) ·
[已知限制](#已知限制) · [常见问题](#常见问题) · [版本更新](#版本更新) · [上游与许可](#上游与许可)

</div>

<p align="center">
  <img src="./docs/screenshot-showcase.png" width="100%" alt="塔台 Tower Web：桌面端与移动端界面">
</p>

<p align="center">
  <img src="./docs/screenshot-dark.png" width="100%" alt="塔台 Tower Web：暗色界面与示例工作区">
</p>

<p align="center">
  <a href="./docs/screenshot-desktop.jpg">桌面端原图</a> ·
  <a href="./docs/screenshot-mobile.jpg">移动端原图</a> ·
  <a href="./docs/screenshot-dark.png">暗色原图</a>
</p>

> 截图使用虚构订阅、示例节点和虚构用量，不含真实节点、密码或订阅 token；暗色界面跟随系统外观。

**先看示例工作区**：启动后打开 <http://127.0.0.1:8787/?demo=1>（Docker 部署同理），会载入虚构节点、示例测速结果和默认规则方案，不需要导入真实订阅就能走完「导入 → 方案 → 检查 → 导出」。示例数据只写入独立的浏览器命名空间 `tower-web-state-demo`，不读取、不写入真实工作区。工作区数据与发布链接是两件事：前者只落在浏览器演示命名空间；后者属于服务端状态（持久订阅写入 `subscriptions.json`，一次性分享会创建临时 token），示例模式一律禁用，避免留下服务端残留。页面仍可能通过本机服务读取局域网信息、抓取远程规则集。点顶部「恢复示例数据」可回到初始状态，「退出示例」返回真实工作区。

本项目是 [塔台 Tower（iOS / macOS）](https://github.com/pengchujin/tower) 的 Web 版本，复用其领域模型、订阅解析语义和区域数据。源码与第三方素材的许可范围不同，详见 [第三方声明](THIRD_PARTY_NOTICES.md)。

> 本项目不提供代理服务或节点，只处理用户自己导入的订阅。请遵守所在地法律法规及订阅服务商的使用条款。

## 功能

- **订阅与节点**：支持订阅 URL、Base64、Clash YAML、Surge / Loon / Quantumult X 配置、sing-box endpoint JSON 和单节点 URI；支持批量添加、刷新、停用、节点排除、搜索、订阅公告、已用 / 剩余流量和到期日展示。并发刷新同一订阅时以最后一次为准，同一 URL 共享请求、同一 host 排队，批量刷新会显示完成进度。
- **协议**：Shadowsocks / SSR / VMess / VLESS / Trojan / Hysteria / Hysteria 2 / TUIC / WireGuard（含 AmneziaWG 握手参数） / AnyTLS / Snell / SOCKS5 / HTTP / SSH / TrustTunnel / MASQUE / mieru；按客户端能力自动跳过无法表达的节点。ShadowTLS、SIP003 `v2ray-plugin`、SS cipher 白名单、Snell 版本 / v6 `mode`、VLESS 版本限制和 Stash 证书 pin 都会按目标客户端校验。显式 `security=none` 的明文 Trojan 链接导入时拒绝并计数。
- **自有节点**：可从链接、配置文本、文件导入，也可逐协议手动新建 / 编辑；MASQUE 可导入 mihomo 密钥 CONNECT-IP、sing-box basic CONNECT-IP 与 Surge 方言，导出现在只写 mihomo 与 Surge（basic 需要 sing-box 1.15；独立 sing-box MT 1.14 与 Hiddify 5.5.5 的 sing-box 1.13 暂不写）；WireGuard 表单可填写 AmneziaWG 的 jc / jmin / jmax / s1–s3 / h1–h4，仅确认支持的新版 mihomo 目标会导出，分享链接会保留全部参数并兼容 `amneziawg://` 导入。mieru 可填写用户名、密码与 TCP / UDP 传输（Loon、QuanX 只支持 TCP），也支持从 mihomo / Stash YAML 与 `mierus://` 链接导入。节点不随订阅刷新，可单独启用、停用、改名、删除和标记地区。
- **测速与健康**：本机 TCP / ICMP 测速；订阅页汇总正常、异常、未测节点，可重测失败节点，并在节点详情显示来源、地区、ASN 网络组织和 TLS 信息。
- **分布地图**：按四档延迟（≤100 / ≤200 / ≤350 / >350ms）给国家着色；支持按钮 / Ctrl+滚轮缩放、放大后拖动、低倍率地区聚合圆点、地区清单、地图上的全部测速按钮，以及选中地区节点列表内的一键分享。
- **规则方案**：内置 ACL4SSR 与 Loyalsoldier 规则集；支持粘贴、文件或 URL 导入 INI、Clash / mihomo、Surge、Egern 和 sing-box 方案，也可一键导入 Self-Configuration 预设。外部方案里的规则集引用会按实际内容判断 domain / ipcidr / classical，缺少 behavior 的 provider 不会在导出后退回 classical。策略组可新建、删除、改名、按节点名正则建组、改类型、编辑候选、调整匹配顺序；导入来源方案支持全文编辑，复制自内置方案后还可恢复初始规则。条件组（Surge `subnet` / Egern `conditional`）和同方言标量参数会原样写回，其他客户端退回默认策略；Surge 策略组的 `category` 会随方案导入导出（iOS 5.23+ / Mac 6.10+），mihomo `load-balance` 的 `strategy` / `hash-key` 会随方案保留，开启 IPv6 时 mihomo 系 DNS 段写 `dns.ipv6: true`。
- **Loyalsoldier 内置方案**：13 个 provider 只保存 URL / behavior / interval，**不保存规则正文**。Clash / mihomo 系写成原生 `rule-providers` + `RULE-SET`，客户端按地址自行更新；其他客户端经塔台服务 `/api/ruleset` 托管转换为目标方言，因此需要一个手机可达的对外地址（`TOWER_PUBLIC_URL`、当前非回环地址或局域网地址）。
- **策略组展示**：可按组名识别并自动补全 Emoji，规则页可切换显示或隐藏；拖动组改变匹配顺序时，会提示哪些域名从原组改走新组，避免分流被悄悄改变。补充规则按最具体优先排序，规则集插到第一条冲突规则之前，FINAL 不参与拖动。
- **规则集**：内置 ACL4SSR 快照与 871 个在线列表；支持本地 / 在线规则集、刷新、暂停、跨客户端引用或展开。开启「优先引用规则集」后，经典列表会自动压成 mihomo / Stash 的 MRS 与 sing-box / Hiddify 的 SRS 二进制规则集，表达不了的类型保持逐条内联；sing-box DNS 投影会额外引用同一列表的 domain-only SRS。sing-box / Hiddify 的 `GEOIP` 会写成塔台托管的国家 CIDR 规则集（服务端从随包离线国家表生成 SRS），`IP-ASN` 同理从离线 ASN 表展开成 CIDR 规则集，`LAN` / `PRIVATE` 使用内核内置的私有地址字段；离线表里没有的代码返回零规则 SRS，客户端仍能正常下载，只是这条规则永不命中，不会反复报下载失败。
- **固化与屏蔽**：内置 ACL4SSR 方案可「更新并固化」到上游同一 commit 的 INI 与全部列表（任一列表失败整次放弃，原厂快照始终保留）；固化历史保留原厂 + 最近 2 版，可在方案页「回退至此版」，只改本机与同步工作区，不会回滚已导出的客户端配置。固化后的内置方案在规则页显示为「只读」规则集，可按条目「屏蔽 / 解除屏蔽」并「撤销上次屏蔽 / 解除」；被屏蔽条目标记为「已屏蔽 N 条 · 仅编译期生效」，刷新或回退快照后屏蔽仍生效。
- **DNS 与 ECS**：普通 / 国内 / 远程 DNS，跟随方案 / 标准保护 / 严格保护；mihomo 和 sing-box 使用纯节点解析组、DNS 投影与中国子网（ECS）。GEOIP / Surge IP 规则会补 `no-resolve`，仅在 DNS 已走代理时释放末尾 GEOIP 的该选项。
- **导出与分享**：一次生成 7 种载体，按客户端设置完整配置 / 仅节点、地区 / 协议筛选、排序和命名；支持代理集合、Tailscale 内网（Stash 与 Loon 可留空 Auth Key 在客户端内认证）、二维码和 `clash://` / `surge://` 一键导入。Surge 测试版按构建号分档返回 VLESS / VLESS Encryption / HTTPUpgrade；Anywhere 声明 `X-Anywhere-Format: ajson/1` 时会拿到保留跳过证书校验节点的 AJSON。发布后的订阅链接还提供 `content=nodes` 仅节点地址，不重新发布也能给客户端单独下发节点；「所有客户端链接」可一次复制 18 个客户端的完整配置 / 仅节点地址。当前方案的规则也能在导出页单独导出为 `.list` / `.yaml` / `.json` 文件。发布前可「预检发布变体」，查看各载体、Surge 档位、Anywhere AJSON 与仅节点变体的大小和失败原因；规则导出卡片还能按客户端展开规则白名单与跳过原因。发布后可「巡检全部变体」，逐个检查完整配置、仅节点、Surge 档位与 Anywhere AJSON 的真实响应；已导入方案缺少 behavior 时可「重新探测规则集类型」。
- **局域网与访问密钥**：可关闭局域网访问；也可生成管理 API 密钥，局域网页面用 `?key=` 打开一次后自动记住。订阅、一次性分享和托管规则集仍是独立凭证。
- **服务器版（可选）**：`TOWER_MODE=server` 时订阅源、节点、规则方案 / 规则集、当前方案选择和 Tailscale（含 Auth Key）保存在服务端 `workspace.json`，任何设备打开都是同一份工作区；服务端离线时只读，多设备并发按版本号检测并提示重新载入。
- **备份**：导出 / 恢复本机 JSON；覆盖恢复前自动保存，本机保留最近 3 份版本；支持一键重置所有本机配置。
- **PWA 与离线**：生产构建注册 Service Worker，可安装到桌面；同源静态资源缓存、`/api/` 与订阅请求永不缓存，离线时导航回退到缓存的首页。检测到新构建会提示刷新，不会在编辑过程中自动切换。
- **外观**：跟随系统浅色 / 深色模式，深色模式使用同一套信号轨道设计变量。
- **本地优先（默认）**：默认 `TOWER_MODE=local`，订阅源、解析后的节点、规则方案/规则集和导出偏好只在本机浏览器处理；服务端只保存已发布配置文本和局域网设置；无账号、云同步、遥测或第三方统计。

## 支持的客户端

| 载体 | 客户端 |
| --- | --- |
| Clash / YAML | Clash Verge、Clash Party、FlClash、Clash Mi、Clash、ClashMac、Stash、Karing、Shadowrocket |
| Egern YAML | Egern（2.21+ 支持 ShadowsocksR） |
| Surge | Surge、Surge Mac（含测试版 VLESS 档位） |
| Loon / Quantumult X | Loon、Quantumult X |
| sing-box JSON | sing-box、Hiddify |
| Base64 节点订阅 | V2Box、Anywhere（AJSON 一键导入） |

- sing-box 没有 SSR 出站，SSR 节点不会写入 JSON。
- 发布订阅时，YAML / Surge / Loon / QuanX / Egern 会按各自规则白名单过滤，避免把其他客户端的规则写进去。
- mihomo 的 ECS 需要较新内核并支持 `#代理组` DNS 后缀；sing-box 的 ECS 需要官方 1.14+；Hiddify 5.5.5 仍基于 sing-box 1.13，不写 ECS 提示。
- Surge 的仅节点输出是纯 `policy-path` 列表；Quantumult X 的仅节点作为 `server_remote` 资源导入；sing-box MT 完整配置提供「规则判定 / 全局代理 / 直接连接」三种模式。
- Loon 3.5.3+ 支持 `DOMAIN-WILDCARD`：`*.example.com` 会写成排除 apex 的逻辑规则，其他 glob 原样写出；Reality 节点的指纹映射为 Loon 的 `tls-profile`（chrome / safari-ios18）。
- Loon 3.5.4+ 导出 gRPC、XHTTP、VLESS Encryption、Snell v4 / v5 与 Hysteria 2 Gecko；TLS 节点统一写 `sni`，Tailscale 写成 `tailscale` 节点并把内网规则放到 `[Rule]` 最前。
- Egern 2.22+ 导出 XHTTP、HTTPUpgrade、VLESS Encryption 与 Snell v6；Snell v4 / v5 带 TLS obfs 的节点会被跳过并计数。
- Surge iOS 6.1+ / Mac 6.13+ 为 TLS-over-TCP 节点写 `client-fingerprint`（Chromium 系映射 `chromium-155`，Safari / iOS 映射 `apple-26`）；Hysteria 2 / TUIC 只保留可经 QUIC 协商的 ALPN（单独 `h3` 省略）；Surfboard 支持 Snell v6（PSK 12–255 字节）。
- Egern 2.21+ 可导出 ShadowsocksR，仅限流加密白名单和 Egern 支持的 protocol / obfs 组合；不支持的组合仍会跳过并计数。
- mieru 导出到 mihomo 系与 Stash；Loon 仅 TCP、Quantumult X 仅纯 TCP 且拒绝带 `traffic-pattern` 的节点；其他客户端跳过。分享链接使用 `mierus://`，可无损往返。
- sing-box / Hiddify 暂不导出 MASQUE：`masque-client` endpoint 需要 sing-box 1.15，独立 sing-box MT 仍是 1.14、Hiddify 5.5.5 仍是 sing-box 1.13，写入未知 endpoint 会导致整份配置加载失败；现在跳过并计数。
- Snell v6 的 `mode` 支持缺省 / `default`、`unshaped`、`unsafe-raw`；非默认 mode 必须是 v6，未知值导入时拒绝并计数。带 `obfs` 的 v6 节点在 Surge 导出时跳过（v6 不支持 obfs）。
- TrustTunnel 的 `client-random-auth-key` 写入 Surge / Surge Mac 正式版，且节点必须能发送 SNI；其他客户端会跳过该节点，避免丢掉密钥后无法连接。手动节点与 Surge / Clash 配置导入均可填写。
- 经典规则列表会按目标客户端自动转换为二进制规则集：mihomo / Stash 用 MRS（domain + ipcidr 两份引用），sing-box / Hiddify 用 SRS；无法表达的规则类型继续内联。Karing、Shadowrocket 不读 MRS，仍引用经典列表。
- Surge 订阅按请求 UA 返回对应测试版档位：iOS 4024 / 4026 / 4027 与 Mac 12820 / 12840 / 12860 分别开放 VLESS、VLESS Encryption / XHTTP、HTTPUpgrade；正式版和未知 UA 仍拿基线（不含测试版节点），这些节点在页面上标记为「仅一键导入」。订阅链接加 `content=nodes` 时只返回节点，测试版 Surge 同样按 UA 拿到带测试版节点的 policy-path 列表。TrustTunnel 的认证密钥已在正式版输出，不再触发测试版变体。
- Anywhere 订阅在请求头 `X-Anywhere-Format: ajson/1` 时返回 AJSON：跳过证书校验的 VLESS（TLS + raw / HTTPUpgrade）、Trojan、AnyTLS 写成结构化代理，其余节点保持分享链接；无 TLS 的 WS / gRPC / XHTTP 无法保真，整体退回原 Base64 列表。
- 订阅默认请求没有解析到节点时，会自动用 `clash.meta` 兼容 UA 重试；流量或到期信息缺失时，会按 Clash 方言补探测响应头（最多 6 次、只取响应头不下载正文，命中过的变体会记住）。
- 闭源客户端按规则白名单和引用完整性自检，仍建议在目标客户端实际导入确认。

## 快速开始

要求 Node.js >= 22.12，推荐使用 `.nvmrc` 指定的 Node 24。

```bash
git clone https://github.com/thintsing/tower-web.git
cd tower-web
npm install

# 开发模式：Web 5173 + API 8787
npm run dev

# 生产模式
npm run build
npm start
```

生产模式打开 <http://127.0.0.1:8787>。本项目需要 Node 运行环境，不能只靠静态托管：订阅发布、规则集托管和 TCP / ICMP 测速都依赖 `server/index.mjs`。

### Docker

镜像发布在 GHCR，支持 linux/amd64 与 linux/arm64：

```bash
docker run -d --name tower-web \
  -p 8787:8787 \
  -v tower-data:/app/data \
  ghcr.io/thintsing/tower-web:latest
```

或用仓库内的编排文件：

```bash
docker compose up -d
```

容器默认 `HOST=0.0.0.0`、`PORT=8787`，打开 <http://127.0.0.1:8787>。已发布订阅（生成好的客户端配置文本）保存在数据卷 `/app/data`，重建容器前请保留该卷；也可以用 `TOWER_DATA_DIR` 改路径。默认本地模式（`TOWER_MODE=local`）下，订阅源、解析后的节点、规则方案和规则集仍在浏览器 localStorage，不在这个数据卷里；设置 `TOWER_MODE=server` 后改为保存在 `/app/data/workspace.json`。ICMP 测速依赖镜像内的 `ping`，不可用时自动回退 TCP。

#### 数据目录必须对容器内的 node 可写（bind mount 必读）

容器默认以 `node`（UID 1000）运行。用 `-v /opt/tower/app/data:/app/data` 这类**宿主机目录**时，如果该目录由 root 创建（`sudo mkdir`、Docker 自动创建、或之前用 root 跑过），容器内的 `node` 就写不进去：服务器模式的工作区会一直为空，订阅与设置也存不下来。

镜像会让这种情况变成可见故障，而不是静默的空页面：

- `/api/health` 探测到数据目录不可写时返回 503，容器在 `docker ps` 里显示 `unhealthy`：

  ```bash
  docker inspect -f '{{.State.Health.Status}}' tower-web
  # healthy：进程存活且数据目录可写
  # unhealthy：数据目录不可写（或其它健康检查失败）
  ```

- 页面会显示「服务端数据目录不可写」，并给出修复命令。
- 日志会打印 `[tower] 数据目录不可写…`（服务器模式启动时）或 `[tower] 警告：…数据目录不可写…`（entrypoint 以非 root 启动时）。

修复任选其一：

```bash
# 1) 修正宿主机目录属主（推荐，一次即可）
sudo chown -R 1000:1000 /opt/tower/app/data
docker compose restart tower-web
```

```yaml
# 2) 让容器自己修：以 root 启动，entrypoint 会 chown 后立刻降权到 node 运行服务端
services:
  tower-web:
    user: "root"
```

> `user: "root"` 只影响容器启动的这一步，服务端进程仍是 UID 1000。不想让容器以 root 启动时用第 1 种方式。只读根文件系统（`read_only: true`）下 chown 会失败，entrypoint 只告警并继续启动，健康检查仍会给出 `unhealthy`。

#### 健康检查的含义

`healthy` = **进程存活且数据目录可写**；任一不满足就是 `unhealthy`。`unhealthy` 只是警示，**不会自动重启容器**（`restart: unless-stopped` 只对进程退出生效）。可写探测结果缓存 10 秒：修好权限后最多 10 秒恢复 `healthy`，不需要重启容器。

容器内无法可靠区分「宿主机浏览器」和伪造 `Host: localhost` 的局域网客户端。需要管理密钥时，建议启动时设置 `TOWER_API_TOKEN`。校验规则：本地模式要求 16–128 位 `A-Z/a-z/0-9/_/-`；服务器模式（`TOWER_MODE=server`）同样要求 16–128 个字符，但字符集更宽松（只排除空白 / 换行 / 控制字符）。**两种模式都建议直接使用 ≥32 位随机值**（例如 `openssl rand -hex 32`），不要用可读短词：

```bash
docker run -d --name tower-web \
  -p 8787:8787 \
  -v tower-data:/app/data \
  -e TOWER_API_TOKEN=replace-with-a-long-random-token \
  ghcr.io/thintsing/tower-web:latest
```

未设置时，宿主机设置页不能创建首个密钥；可以在容器内对回环地址调用 `POST /api/settings/token`，或重启时设置 `TOWER_API_TOKEN`。容器已经跑起来时，用下面的命令生成并打印密钥：

```bash
docker exec -it tower-web node -e "fetch('http://127.0.0.1:8787/api/settings/token',{method:'POST'}).then(r=>r.json()).then(j=>console.log(j.apiToken))"
```

拿到密钥后打开 `http://<VPS-IP>:8787/?key=<密钥>` 一次即可。

Docker 内看到的网卡地址不是宿主机地址；如果从本机打开页面又要复制订阅地址给手机，请把 `TOWER_PUBLIC_URL` 设为宿主机的局域网地址：

```bash
docker run -d --name tower-web \
  -p 8787:8787 \
  -v tower-data:/app/data \
  -e TOWER_PUBLIC_URL=http://192.168.1.10:8787 \
  ghcr.io/thintsing/tower-web:latest
```

推送 `v*.*.*` tag 后，GitHub Actions 会自动构建双架构镜像、推送 GHCR 并创建 Release：

```bash
git tag -a v0.5.0 -m "塔台 Tower Web v0.5.0"
git push origin v0.5.0
```

> 镜像默认允许局域网访问，可以在「订阅设置 → 局域网与访问密钥」关闭共享或生成 API 密钥；Docker 下生成首个密钥建议用 `TOWER_API_TOKEN`。`-p 8787:8787` 会把端口暴露到局域网，只建议在可信网络使用。

需要从外部访问、又不想把 8787 直接暴露给局域网或公网时，推荐把端口只绑到回环地址：

```bash
docker run -d --name tower-web \
  -p 127.0.0.1:8787:8787 \
  -v tower-data:/app/data \
  ghcr.io/thintsing/tower-web:latest
```

compose 里对应写 `ports: ["127.0.0.1:8787:8787"]`。仓库内的 `docker-compose.yml` 默认仍是 `"8787:8787"`（方便局域网直连），这里只是建议，不改默认值。如果这台机器上已有 cloudflared、frp 或 nginx 之类的隧道 / 反向代理，把上游指向 `127.0.0.1:8787` 就已经足够，不需要再向局域网开放端口。

> 隧道以 `127.0.0.1` 为源站时，服务端看到的源地址是回环，`/api/settings` 这类「仅本机可改」的接口会按本机放行（会返回包含管理密钥的 JSON）。因此隧道 / 公网场景必须叠加 Cloudflare Access 之类的访问控制，或让隧道侧注入 `x-tower-key`，不要只靠端口绑定。

### 局域网 / 手机访问

服务端默认监听 `0.0.0.0`，导出页会显示局域网订阅地址。设置页「订阅设置 → 局域网与访问密钥」提供两项控制：

- **允许局域网共享**：关闭后，非本机设备无法打开塔台页面、更新订阅或下载规则集；本机 `127.0.0.1` 不受影响。这个开关只控制服务端访问，本身不会把浏览器里的订阅源、节点或规则工作区同步给其他设备；需要跨设备共用工作区请开启「服务器版」。
- **管理 API 访问密钥**：生成后，局域网设备调用抓取、测速、发布订阅和网络信息等 API 时必须带密钥。在手机打开设置页复制的 `http://…:8787/?key=…`，页面会保存密钥并自动附带；默认本地模式下本机访问仍不需要密钥（服务器模式所有设备都要密钥，见下节）。订阅链接、一次性分享链接和托管规则集本身是独立凭证，不要求管理密钥。

只允许本机访问时：

```bash
HOST=127.0.0.1 npm start

# Windows PowerShell
$env:HOST='127.0.0.1'; npm start
```

> 共享开关和访问密钥用于降低误暴露与随手访问风险，不是公网级身份认证。`/api/fetch` 仍可代理 http(s) 地址，`/api/probe` 仍可探测主机端口；请只在可信网络使用，不要直接暴露到公网。公网部署需要反向代理、身份验证、限流和日志脱敏，详见 [SECURITY.md](SECURITY.md)。

### 服务器版（多设备共用一份工作区）

默认 `TOWER_MODE=local`，工作区在浏览器 localStorage，行为不变。需要多台设备共用同一份订阅源、节点、规则方案 / 规则集和当前选择时，用服务器模式启动：

```bash
TOWER_MODE=server TOWER_API_TOKEN='replace-with-a-long-random-token' npm start

# Windows PowerShell
$env:TOWER_MODE='server'; $env:TOWER_API_TOKEN='replace-with-a-long-random-token'; npm start

# Docker
docker run -d --name tower-web -p 8787:8787 -v tower-data:/app/data \
  -e TOWER_MODE=server -e TOWER_API_TOKEN='replace-with-a-long-random-token' \
  ghcr.io/thintsing/tower-web:latest
```

- 工作区保存在 `TOWER_DATA_DIR/workspace.json`（默认 `server/workspace.json`，Docker 下 `/app/data/workspace.json`），结构为 `{ version, updatedAt, data }`。服务端已有数据时不要在运行中手工编辑这个文件。
- 服务器模式下 `/api/workspace` 的所有请求都必须带访问密钥，`127.0.0.1` 也不例外；密钥来源沿用现有机制（`?key=`、`x-tower-key`、`Authorization: Bearer`、`tower_key` cookie）。
- 服务器模式密钥要求 16–128 个不含空白 / 换行 / 控制字符的字符，首尾空白会 trim；本地模式要求 16–128 位 `A-Z/a-z/0-9/_/-`。**请直接用 ≥32 位随机值**（`openssl rand -hex 32`）；短密钥能被穷举，隧道 / 公网场景还应叠加 Cloudflare Access 之类的访问控制。
- 每台设备首次访问要授权一次：用带 `?key=<密钥>` 的地址打开，或在全屏「需要访问密钥」页里粘贴密钥。密钥存进**该浏览器**的 localStorage `tower-web-api-key`，不跨设备、不跨浏览器 profile；换域名、端口或 http/https 都算另一个来源，需要重新带一次 `?key=`。
- 规则页的「上游更新检查」等管理接口返回 **HTTP 401**，表示当前浏览器来源还没有带对密钥：用 `http://…/?key=<密钥>` 打开一次即可。查看容器当前密钥：环境变量注入时用 `docker exec tower-web printenv TOWER_API_TOKEN`，否则读取 `/app/data/settings.json` 里的 `apiToken`。轮换密钥后，其他设备需要重新授权。
- 同一 IP 连续 10 次认证失败，服务端冷却 60 秒；认证成功会清零计数。注意 `/api/auth-status` 本身**不受冷却限制**（页面无密钥时也要能判断模式），带错误密钥时它会记录一次失败但仍正常响应——所以它可以被用来连续试探密钥，别把它当成防穷举的屏障。
- 首次使用：服务端还没有 `workspace.json` 时，打开页面的客户端会把本机现有工作区上传创建，并提示「已上传本机工作区」。服务端已有数据后客户端只读取；要覆盖必须按当前版本号正常写入（例如覆盖恢复），不能静默清空。
- 同步：页面可见时每 8 秒探测一次版本，窗口 `focus` / 标签页切换立即探测；本地改动 500ms 防抖后推送，内容没变不发送。
- 并发写：版本不匹配返回 409，客户端提示「另一台设备刚改过」，随后自动拉取并替换为最新版本，不做自动合并。
- 服务端离线、密钥错误或 `workspace.json` 损坏时页面进入只读，横幅提示「仅本地缓存，改动不会保存」；恢复连接后自动重连。
- 每次写入前服务端保留上一版 `workspace.json.bak`；启动时主文件解析失败会改名为 `workspace.json.broken-<时间戳>`，优先用可解析的 `.bak` 恢复（版本可能回退一版，客户端轮询会自己拉到最新）；`.bak` 也不可用时才返回明确的 `workspace_corrupt`，不会当成空工作区。
- 设备偏好（导出目标、隐藏客户端、排序、Emoji、测速模式、地图状态、高级区展开等）仍留在本机 localStorage，不跨设备同步；Tailscale Auth Key 属于工作区，会保存在服务端。
- 同一个 `TOWER_DATA_DIR` 只支持一个服务进程。两个进程同时写会各自按内存里的版本号覆盖同一个 `workspace.json`，实测会静默丢失更新；需要多副本时请为每个实例使用独立数据目录。
- 上游更新检查：服务器模式启动后按间隔检查 ACL4SSR 内置方案（已固化的比快照 commit/blob，未固化的比构建时 pin `01a41f9`）。结果只写 `TOWER_DATA_DIR/upstream-status.json`，**不写工作区**，所以检查不会让版本号 +1、也不会唤醒其他设备；只提示，不自动固化。默认每天一次，失败后至少隔 6 小时再试，重启后先等 5 分钟。可用 `TOWER_UPSTREAM_CHECK=off` 关闭，`TOWER_UPSTREAM_CHECK_INTERVAL_MS` / `TOWER_UPSTREAM_CHECK_INITIAL_DELAY_MS` 调整间隔与启动延迟；规则页也可「立即检查一次」。

## 数据存在哪里（服务端 vs 浏览器）

| 数据 | 存在位置 | 说明 |
| --- | --- | --- |
| 订阅源、解析后的节点、规则方案、规则集、当前方案/策略选择、导出配置名、Tailscale（含 Auth Key） | 本地模式：浏览器 localStorage `tower-web-state`；服务器模式：`workspace.json` | 本地模式每台电脑、每个浏览器 profile 独立；服务器模式所有设备共用同一份 |
| 设备偏好（导出目标、隐藏客户端、排序、Emoji、测速模式、地图状态、高级区展开等） | 浏览器 localStorage `tower-web-state` | 始终按设备保存，服务器模式也不会同步 |
| 已发布订阅 | `server/subscriptions.json`（Docker 下 `/app/data/subscriptions.json`） | 只保存已生成好的客户端配置文本，按 token 索引；可能包含节点地址、密码、UUID、token 等凭据，但**不是订阅源/节点工作区** |
| 服务端设置 | `server/settings.json`（Docker 下 `/app/data/settings.json`） | 只保存局域网共享开关 `lanSharing` 和管理 API 密钥 `apiToken` |
| 上游检查结果 | `server/upstream-status.json`（Docker 下 `/app/data/upstream-status.json`） | 只保存最近检查时间与各内置方案的上游 commit 状态；与工作区隔离，损坏不影响服务启动 |
| 管理 API 密钥 / 登录会话 | 原浏览器 localStorage `tower-web-api-key`；服务端下发的 HttpOnly `tower_key` cookie | 每浏览器独立；按可信设备/成员分发，轮换后旧密钥和会话失效 |
| 已发布 token / 订阅地址 | 原浏览器 localStorage `tower-sub-token` / `tower-sub-url` | 服务端按 token 保存生成产物，但没有订阅列表 API；其他电脑需手动复制已发布地址，或重新发布 |

- **本地模式换电脑**：之前添加的订阅源、解析后的节点、规则方案和规则集不会自动出现，需要重新添加订阅，或通过备份导出/导入迁移浏览器工作区。
- **服务器模式换设备**：打开同一个服务端地址（带 `?key=` 授权一次）即可看到同一份工作区；首次连接时若服务端还没有 `workspace.json`，会把本机现有工作区上传创建。
- **局域网共享开关只控制访问，不共享工作区**：开启时其他设备可以访问服务端页面和 API，默认本地模式下它们各自仍使用自己的 localStorage；关闭时非本机设备不能访问，服务端已发布的内容仍然存在，只是不可达。服务器模式下的工作区由密钥和版本号保护，与这个开关相互独立。
- **服务器模式是单用户模型**：没有角色、多人合并或资源级权限；多设备同时编辑时后写入者收到 409，客户端会提示并载入最新版本，不保留旧编辑。

## 数据与隐私

- 默认本地模式：订阅源、解析后的节点、规则方案/规则集、当前方案选择和导出偏好保存在浏览器 localStorage（`tower-web-state`）；每台电脑或每个浏览器 profile 独立。服务器模式：这些工作区数据（含 Tailscale Auth Key）改为保存在 `TOWER_DATA_DIR/workspace.json`，同样包含节点凭据，按敏感文件保护。工作区在 localStorage 中会压缩保存，内容未变时不会重复写盘。
- 已发布订阅（生成好的客户端配置文本）保存在 `server/subscriptions.json`，局域网设置与访问密钥保存在 `server/settings.json`（Docker 下为 `/app/data/`，可用 `TOWER_DATA_DIR` 改路径），均已加入 `.gitignore`；**不要提交包含真实机场节点、密码或 token 的文件**。
- 测速由本机 TCP / ICMP 完成；IP 国家 / ASN 查询使用随包离线数据库；二维码的生成、识别和相机画面都不离开本机。
- Tailscale Auth Key 在本地模式单独保存在本机 localStorage，不进入备份；服务器模式随工作区保存在服务端并存进首页快照。下载或发布配置时会写入支持的客户端。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 同时启动 Vite 与本地 API |
| `npm run build` | TypeScript 检查 + 生产构建 |
| `npm start` | 生产模式运行 `server/index.mjs` |
| `npm run lint` | ESLint 检查（含 react-hooks 规则） |
| `npm run typecheck:scripts` | 对 `scripts/` 与 `server/` 做类型检查（基线工具，存量错误待逐步收敛） |
| `npm run test:e2e` | 本地 Playwright 冒烟与 PWA 生产构建测试（自动启动 Vite / preview，不接入 CI） |
| `npm run test:e2e:install` | 首次运行前安装 Playwright Chromium |
| `npm run selfcheck:kernels` | 用真实 sing-box / mihomo 内核校验生成的配置 |
| `npm run selfcheck:clients` | 校验各客户端配置结构 |
| `npm run selfcheck:dns` | 校验 DNS 投影、纯节点组与 ECS |
| `npm run selfcheck:importers` | 校验规则方案导入与规则集类型的内容推断 |
| `npm run selfcheck:demo` | 校验示例工作区隔离：演示命名空间、真实工作区不被清除、发布操作被禁用 |
| `npm run selfcheck:surge-anywhere` | 校验 Surge 测试版分档、tier 强制档位、Anywhere AJSON 与 content=nodes 仅节点链接 |
| `npm run selfcheck:rule-files` | 校验独立规则文件、客户端规则诊断、存量规则集重新探测与跳过计数 |
| `npm run selfcheck:protocols` | 校验协议解析与降级、Loon 通配 / Reality、Egern SSR |
| `npm run selfcheck:provider-rulesets` | 校验 Loyalsoldier provider 方案、托管转换与本地模式导出 |
| `npm run selfcheck:workspace` | 校验服务器版工作区接口、版本号、密钥与并发写 |
| `npm run selfcheck:workspace-history` | 校验工作区历史、回滚版本号与容量淘汰 |
| `npm run selfcheck:upstream-status` | 校验服务端上游定时检查、失败退避与工作区隔离 |

<details>
<summary>全部 46 项自检</summary>

```text
selfcheck:asn         离线 IP / ASN 查询
selfcheck:auth        局域网共享 / API 访问密钥 / 并发落盘
selfcheck:backup      备份与版本历史
selfcheck:batch       批量订阅导入
selfcheck:catalog     在线规则目录
selfcheck:clients     客户端配置结构
selfcheck:demo        示例工作区隔离：独立键 / 恢复示例数据 / 服务端写操作禁用
selfcheck:dns         DNS 投影 / 纯节点组 / ECS
selfcheck:drift       上游漂移：diff 计数 / 忽略记忆 / 未知不冒充已最新
selfcheck:duplicates  重复规则清理：同组 / 跨组 / 前置失效 / 只读来源
selfcheck:fetch-guard 订阅抓取重定向守卫：302 / 相对地址 / 元数据 / 跳数 / 用量头
selfcheck:flow        四步状态推导与诊断
selfcheck:freeze-preview 固化前影响预览与取消
selfcheck:importers   Clash / Surge / Egern / sing-box / INI 导入
selfcheck:icons       策略组图标与能力矩阵
selfcheck:kernels     真实 sing-box / mihomo 内核校验生成产物
selfcheck:manual      自有节点导入与去重
selfcheck:manual-form 手动节点表单
selfcheck:map         地图地区聚合
selfcheck:matching    策略组拖动后的规则顺序
selfcheck:protocols   协议解析与客户端降级
selfcheck:provider-rulesets Loyalsoldier provider 方案 / 托管转换 / 缓存 / 回环地址
selfcheck:qr          二维码生成与解码
selfcheck:quota       订阅用量响应头 / Clash 方言探测 / 只取头
selfcheck:refresh-report 批量刷新与自动刷新的成功 / 失败汇总
selfcheck:regressions 审计回归：解析 / 命名 / 备份兼容 / 存储配额 / 隐式 TLS
selfcheck:remote      代理集合与远程规则集
selfcheck:ruleset-exclusions 规则集屏蔽记录：孤儿清理与移除影响
selfcheck:rulesets    规则集方言转换
selfcheck:rule-impact 自定义规则保存前的影响面
selfcheck:rule-files  独立规则文件、客户端诊断与存量重新探测
selfcheck:rule-order  规则逐条排序与撤销
selfcheck:sub-formats 订阅载体格式：单载体失败不留空
selfcheck:sub-token   固定订阅 token / 地址规范 / 重置语义
selfcheck:surge-anywhere Surge 测试版分档、tier 强制档位、Anywhere AJSON 与仅节点链接
selfcheck:upstream    上游方案更新：成功 / 部分失败 / 全部失败 / 空列表
selfcheck:upstream-status 服务端上游检查：结果文件 / 已固化与 pin / 退避 / 开关 / 不写工作区
selfcheck:workspace   服务器版工作区：版本 / 304 / 409 / 密钥 / 坏文件 / 并发
selfcheck:workspace-conflict 409 冲突：草稿保留与来源文案
selfcheck:workspace-history 工作区历史：备份 / 回滚 / 容量 / 损坏文件
selfcheck:workspace-impact 回滚前受影响订阅 / 节点 / 规则数量
selfcheck:workspace-restore 回滚冲突 / 只读 / 离线时禁用
selfcheck:workspace-validation 工作区逐字段校验与旧结构迁移
selfcheck:workspace-save 保存失败 / 退避重试 / 413 文案
selfcheck:workspace-overwrite 覆盖恢复不丢未保存改动
selfcheck:yaml        Clash YAML 结构
```

自检只使用虚构示例数据。GitHub Actions 会在 Node 24 上构建、运行 ESLint 并执行全部 46 项自检；`package.json` 与 `.github/workflows/ci.yml` 的清单逐条对齐。`selfcheck:kernels` 会下载固定版本的 sing-box / mihomo 真实校验生成产物（Linux 上自动取二进制；其他平台用 `SING_BOX_BIN` / `MIHOMO_BIN` 指定，否则跳过；GitHub Actions 下两个内核缺一即失败）。

</details>

## 已知限制

- 服务端面向本机或可信局域网；可选管理 API 密钥和局域网共享开关，但没有用户隔离、公网级限流或公网级防护（只有按 IP 的认证失败节流，10 次 / 60 秒），`/api/health`、订阅 / 分享 / 托管规则集等 GET 端点仍按独立凭证或公开规则处理。
- 服务器版是单用户模型：没有角色、多人合并和资源级权限；`/api/auth-status` 不受认证失败冷却限制，不能挡住密钥穷举。服务器模式密钥同样要求 ≥16 位，**建议 ≥32 位随机**，详见 [SECURITY.md](SECURITY.md)。
- 不能部署到 GitHub Pages，需要 Node 运行环境；公网部署必须额外加安全层。
- 订阅解析对 Surge / Loon / Quantumult X 节点段的覆盖：
  - Surge `[Proxy]`：Shadowsocks（simple-obfs / ShadowTLS）、ShadowsocksR、VMess（TLS / WebSocket）、VLESS、Trojan（TLS / WebSocket）、Hysteria2（Salamander / gecko 密码、端口跳跃）、TUIC v5（`tuic-v5`）、WireGuard（`[WireGuard <name>]`，单 peer）、HTTP / HTTPS、SOCKS5、Snell、SSH（密码登录）、AnyTLS、TrustTunnel、MASQUE。
  - Loon `[Proxy]`：Shadowsocks（simple-obfs / ShadowTLS）、ShadowsocksR、VMess、VLESS、Trojan、Hysteria2、WireGuard（单 peer）、HTTP / HTTPS、SOCKS5、AnyTLS、Snell（v4 / v5）、mieru（TCP）。
  - Quantumult X `[server_local]`：Shadowsocks（simple-obfs / over-tls / v2ray-plugin ws、wss）、ShadowsocksR、VMess、VLESS（含 REALITY 与 flow）、Trojan（含 wss / REALITY）、HTTP、SOCKS5（含 over-tls）。
- 仍不支持的节点段：Loon 的 Snell v4/v5 之外的版本、TUIC / SSH / MASQUE / TrustTunnel / mieru UDP；Quantumult X 的 Hysteria2 / TUIC / WireGuard / Snell / SSH / AnyTLS / TrustTunnel / MASQUE / mieru UDP 或带 `traffic-pattern` 的 mieru（这些客户端本身没有对应节点语法）；Surge TUIC v4 的 `token` 模式；Surge / Loon WireGuard 多 peer 配置（内部模型只保存一个 peer，整节会跳过）；Quantumult X 的 `tls13` 等握手展示字段。Surge SSH 的 Keystore 私钥引用只记录密码登录，无法导入实际私钥。
- 手动编辑 SSH 节点时表单只保留密码登录；导入时携带的私钥和口令不会回填到表单，保存后会丢失，请重新导入。
- SSR、部分协议和部分规则类型只在支持它的客户端保留，导出页会列出跳过项。
- AmneziaWG 的握手参数只导出到已确认支持新版 mihomo 内核的目标（Clash Verge、Clash Party、FlClash、Clash Mi、Clash、ClashMac）；Stash、Surge、sing-box、Hiddify 会跳过该节点，Pharos 与 Karing 因内核版本未能确认也暂不写入，普通 WireGuard 不受影响。
- Surge 测试版节点依赖请求方构建号：低于档位门槛的 Surge、或直接下载 / 复制文本时不会包含它们，页面上会提示「仅一键导入」。Anywhere AJSON 只覆盖跳过证书校验的 VLESS（TLS + raw / HTTPUpgrade）、Trojan 和 AnyTLS；无 TLS 的 WS / gRPC / XHTTP 无法保真，整份文档退回原 Base64 链接列表。
- 规则兼容性、协议能力、Tailscale 和 DNS / ECS 的具体限制随客户端不同，导出前请查看页面提示。
- **Loon 会丢 `no-resolve`（行为降级，不是 bug）**：托管转换的 classic 正文按 Surge 手册「每行是一条不带策略的规则声明」产出，不带参数；Loon 的 `[Remote Rule]` 行也没有 `no-resolve` 参数位。因此 `lancidr` / `cncidr` / `telegramcidr` 在 Loon 上会多一次 DNS 解析，规则本身不会丢。
- **Shadowrocket 会跳过 `applications`（行为降级，不是 bug）**：Shadowrocket 的经典文本口径不含 `PROCESS-NAME`，与它同一套口径的 Clash YAML 路径也不引用 `applications`；其余 12 个 provider 正常引用，导出页会点名被省略的列表。
- 数据备份是覆盖恢复，不提供合并；备份不含 Tailscale Auth Key、测速结果和已发布 token。
- 方案全文编辑依赖导入时保留的原始文本；内置 ACL4SSR 和旧版导入的自定义方案没有原文，需要重新导入或继续用表单编辑。
- 闭源客户端无法自动化导入测试，当前以配置结构、规则白名单和引用完整性自检覆盖。

## 常见问题

**Clash Verge 提示 `unsupported rule type: URL-REGEX`？**  
重新点「一键导入」或「发布订阅」，当前版本会按 mihomo 能力重新生成后再导入。

**sing-box / Egern 里节点数是 0？**  
这些载体不支持 SSR；如果订阅只有 SSR 节点，会全部跳过。

**手机扫不了码或打不开相机？**  
浏览器只在 HTTPS 或 localhost 下允许相机。局域网 HTTP 打开时，请保存二维码图片后用「选择二维码图片」上传。

**订阅链接 404 或连接失败？**  
`server/index.mjs` 没启动、端口变化或 token 失效。保持服务运行，回导出页重新发布并复制新地址。

**服务器版页面底部提示「仅本地缓存，改动不会保存」？**
说明服务端不可达、密钥无效或 `workspace.json` 损坏。先确认服务端在运行、用带 `?key=` 的地址打开一次；文件损坏时服务端日志和横幅会给出 `workspace.json.broken-<时间戳>` 路径。

## 项目结构

```text
src/      React 前端（订阅、节点、规则、导出、地图）
server/   Node 本地服务（订阅抓取、测速、离线 IP / ASN、订阅持久化、服务器版工作区）
scripts/  自检脚本
public/   客户端图标、ACL4SSR 规则、地图数据
Dockerfile / docker-compose.yml  容器镜像与本地编排
```

## 版本更新

### v0.5.5（2026-12-28）

- Clash 系导出把 `client-fingerprint` 映射为 mihomo 白名单名称（`HelloChrome_133` → `chrome` 等）；REALITY 未知指纹回落 `chrome`，普通 TLS 未知指纹省略；sing-box / Hiddify 同样按 uTLS 白名单归一。
- Hysteria 2 / TUIC 端口跳跃导出时丢弃越界、残缺条目，避免 mihomo 1.19.36 与 sing-box 因单个非法范围拒绝整份配置。
- Shadowrocket 放开 VLESS Encryption（完整配置与分享链接）；缺 Host 的 VMess / VLESS / Trojan WebSocket / HTTPUpgrade 节点按 SNI 补全 Host（IP 服务器或分享链接来源）。
- 拒绝缺少公钥的 REALITY 链接导入；VMess REALITY 支持 JSON / 老式 / 标准 `vmess://uuid@host` 链接解析与公钥保留导出；V2Box 跳过 VMess REALITY，Surge 跳过非 VLESS REALITY。
- 补充对应回归自检用例。

### v0.5.4（2026-12-26）

- 修复 Clash YAML 导出在 Reality + `fingerprint` 节点上重复写入 `client-fingerprint` 键，导致 Clash Verge 等严格 YAML 解析器报 `the remote profile data is invalid yaml` 的问题。
- 新增 Clash YAML 严格解析回归自检，覆盖 `clash-verge` / `clash` / `shadowrocket` / `karing` 与默认目标。

### v0.5.3（2026-12-22）

- 运行环境升级到 Node ≥ 22.12（CI 使用 Node 24）；升级依赖并修复全部已知安全漏洞（`npm audit` 0）。
- 上游 2026-12-05 至 2026-12-19 功能同步：
  - Surge：Hysteria2 / TUIC 仅保留 QUIC ALPN；iOS 6.1 / Mac 6.13 写 `client-fingerprint`；Surfboard 支持 Snell v6。
  - Loon 3.5.4：gRPC / XHTTP、VLESS Encryption、Snell v4 / v5、Hysteria2 Gecko、AnyTLS、Reality、mieru（TCP）与 Tailscale 节点；TLS 节点改用 `sni`。
  - Egern 2.22：XHTTP、HTTPUpgrade、VLESS Encryption、Snell v6 与 obfs / udp_relay 修正。
  - 新增 mieru 协议：Clash / `mierus://` 导入、mihomo / Stash / Loon / QuanX 导出、分享链接与手动表单。
  - Hiddify 5.5.5 的 WireGuard 改用顶层 `endpoints`；ACL4SSR 数据与 INI 同步到 `01a41f9`。
- 新增 PWA 生产构建 E2E（Service Worker 注册、缓存与离线刷新）；Loon 配置导出后可回环导入（XHTTP、VLESS Encryption、Reality、mieru）。
- 性能优化：测速期间规则页 / 诊断页不再重编译方案，订阅卡片按订阅粒度更新，地图重绘限频，测速队列查询保持 O(1)；持久化字段引用未变时跳过序列化与写盘。
- 修复 Loon 默认 TCP Trojan 被传输限制误伤、Loon 导入丢失部分字段、mieru 编辑密码被旧值覆盖等问题。

### v0.5.2（2026-12-14）

- 工作区持久化改用压缩存储：大 JSON 先压缩再写入 localStorage；内容未变时跳过重复写盘，测速不再反复写几 MB。
- 启动时自动把旧版未压缩的大缓存重写为压缩格式；配额失败会先删旧键再重试。
- 存储满提示改为建议清理固化快照或清除本机缓存，不再指向不存在的备份历史。
- 新增压缩持久化自检与「刷新后仍保留本机节点」E2E 用例。

### v0.5.1（2026-12-11）

- Surge / Surge Mac 正式版可直接写出 TrustTunnel 随机认证密钥，不再依赖测试版档位。
- Snell v6 `mode` 支持导入与导出：`unshaped` / `unsafe-raw` 只允许 v6，`default` 不落库。
- WireGuard 支持 AmneziaWG 握手参数（jc / jmin / jmax / s1–s3 / h1–h4），仅导出到确认支持的 mihomo 目标；分享链接与 `amneziawg://` 导入会保留全部参数。
- 新增 PWA 离线外壳：生产构建注册 Service Worker，离线回退首页，新版本就绪时提示刷新。
- Hiddify 5.5.5 仍基于 sing-box 1.13：保持 `download_detour`，不写 `http_clients`、MASQUE endpoint 与 ECS。
- 新增本地 Playwright 冒烟测试（9 个用例），覆盖导航、手动节点、搜索、规则导入与 PWA manifest。
- README 同步客户端能力、限制与测试命令。

### v0.5.0（2026-11-19）

- 订阅设置从弹窗改为独立页面；新增「允许局域网请求访问私网」开关，私网抓取默认只放行本机。
- Clash 导入支持顶层 `hosts:` 表：精确、`+.`、`*.`、`.` 规则与链式解析，保留原域名用于 SNI / Host 和节点身份。
- Snell v6 仅向「Clash」App 导出（PSK 12–255 字节、无 obfs）；「Clash」App 改为绘制策略组图标。
- 订阅链接新增 `target=v2ray|v2rayng|v2rayn`，并识别 V2Box User-Agent，返回 Base64 分享链接列表。
- Surge 保留策略组 `category`；节点名中的 `//` 转义为全角，避免被当成注释截断。
- subconverter 包裹链接改为探测被包裹的机场地址；1 字节占位用量头视为没有。
- 其他：Stash 的 Tailscale Auth Key 改为可选；本地服务加固 CSRF / DNS rebinding 防护。

更早的版本见 [GitHub Releases](https://github.com/thintsing/tower-web/releases)。

## 上游与许可

| 内容 | 来源 | 许可证 |
| --- | --- | --- |
| 领域模型、解析语义、区域数据、项目 Logo | [pengchujin/tower](https://github.com/pengchujin/tower) | MIT |
| ACL4SSR 规则数据 | [ACL4SSR](https://github.com/ACL4SSR/ACL4SSR/tree/01a41f92463f6386676138b85c161e7998c0c495) | CC BY-SA 4.0 |
| 离线 IP 国家 / ASN 库 | [sapics/ip-location-db](https://github.com/sapics/ip-location-db) | PDDL-1.0 |
| 世界地图 | [world-atlas](https://github.com/topojson/world-atlas) / [Natural Earth](https://www.naturalearthdata.com/) | ISC / public domain |
| 客户端图标 | 各客户端官方素材 | 商标 / 各自版权 |
| 字体（Archivo / IBM Plex） | [Omnibus-Type/Archivo](https://github.com/Omnibus-Type/Archivo) / [IBM/plex](https://github.com/IBM/plex) | SIL OFL 1.1（自托管 latin 子集） |
| npm 依赖 | 各上游仓库 | MIT / ISC 等 |

- **源码**：MIT，见 [LICENSE](LICENSE)。
- **规则数据**：CC BY-SA 4.0，见 [规则 NOTICE](public/rulesets/NOTICE.md)。
- **客户端图标**：不适用 MIT，见 [图标 NOTICE](public/client-icons/NOTICE.md)。
- **IP / ASN 数据**：PDDL-1.0，见 [IP NOTICE](server/ip-country/NOTICE.txt) 和 [ASN NOTICE](server/ip-asn/NOTICE.txt)。
- 完整依赖与素材说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

---

<div align="center">

[GitHub 仓库](https://github.com/thintsing/tower-web) ·
[版本发布](https://github.com/thintsing/tower-web/releases) ·
[反馈问题](https://github.com/thintsing/tower-web/issues) ·
[塔台 Tower（iOS / macOS）](https://github.com/pengchujin/tower) ·
[安全策略](SECURITY.md) ·
[MIT License](LICENSE)

</div>
