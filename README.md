# DSH Balance Indicator

在 **DSH (DeepSeek Harness) Web GUI** 左侧边栏的品牌区（"DSH LOCAL BUILD"）下方，显示你的 **DeepSeek 账户余额**，以一根渐变进度条的形式呈现：

- **余额 ≥ ¥50**：满条蓝色（健康）
- **余额 ≤ ¥10**：红色残血（告警）
- **¥10 ~ ¥50**：按余额从红渐变到蓝
- 点击进度条可**手动刷新**
- 每次对话回合结束后**自动刷新**

> 💡 **效果预览**：插件渲染在左侧边栏顶部品牌区（"DSH LOCAL BUILD"）正下方——约 8px 高的渐变进度条 + 余额数字。可以截图后保存为 `docs/screenshot.png`，并在此处插入 `![screenshot](docs/screenshot.png)`。

> 余额数据来自 DeepSeek 官方 API `GET https://api.deepseek.com/user/balance`，由插件的 Host 半在本地代理请求，**API Key 不会暴露给浏览器**。

---

## 功能

- 🎨 渐变进度条：宽度 = `min(余额/50, 100%)`，色相随余额从红（0°）渐变到蓝（220°）
- 💰 显示精确余额数字（如 `¥87.38`）
- 🔄 三种刷新时机：
  - 点击进度条手动刷新
  - 每轮对话结束自动刷新（监听会话 `running: true → false`）
  - 页面加载时自动刷新
- 🌐 支持 `DEEPSEEK_BASE_URL` 环境变量（与 `dsh-llm-deepseek` 一致），可对接内部网关
- 🌙 跟随 DSH 主题变量（浅色/深色）

## 兼容性

- 适用于 **DSH Local Build**（源码构建的 DeepSeek Harness）
- 依赖 DSH 的 client-module 插件系统（`window.__DSH_BOOT__`）
- 需要 DSH 侧一个小改动：`ui-sidebar` 新增 `sidebar.brand.extra` 槽位（见下方安装步骤）

## 安装

### 1. 给 ui-sidebar 打补丁

本插件在品牌区下方渲染，需要一个新槽位 `sidebar.brand.extra`。DSH 的 `packages/client/ui-sidebar` 尚未声明它，请应用本仓库提供的补丁：

```sh
# 在 DSH checkout 根目录执行
git apply /path/to/dsh-balance-indicator/patches/ui-sidebar-brand-extra.patch
```

补丁内容（3 个文件）：

| 文件 | 改动 |
|---|---|
| `src/client/contract/slots.ts` | 声明 `sidebar.brand.extra` 槽位（single, root scope） |
| `src/client/index.ts` | 在 `children` 中注册该槽位 |
| `src/client/SidebarRoot.tsx` | 品牌行下方渲染该槽位（仅展开态） |
| `src/client/SidebarRoot.module.css` | 新增 `.brandExtra` 容器样式 |

### 2. 复制插件包

将 `packages/client/ui-balance/` 整个目录复制到 DSH checkout：

```sh
cp -r packages/client/ui-balance /path/to/dsh-checkout/packages/client/
```

### 3. 注册进 web-app bundle

编辑 `packages/bundle/web-app/cordis.patch.yml`，在 browser roster 区（如 `ui-settings-plugin-inventory` 行后）添加：

```yaml
- id: ui-balance
  name: '@deepseek-ai/dsh-client-ui-balance'
```

在 `packages/bundle/web-app/package.json` 的 `dependencies` 中添加：

```json
"@deepseek-ai/dsh-client-ui-balance": "workspace:^",
```

### 4. 注册进 tsconfig

编辑根 `tsconfig.client.json`，在 `references` 中添加：

```json
{ "path": "./packages/client/ui-balance" },
```

### 5. 构建

```sh
# 安装 workspace 链接
pnpm install

# 编译类型 + 构建 client bundle
pnpm --filter @deepseek-ai/dsh-client-ui-balance exec tsc -b
pnpm --filter @deepseek-ai/dsh-client-ui-balance exec tsdown --env.DSH_BUILD_FACE client
pnpm --filter @deepseek-ai/dsh-client-ui-sidebar exec tsc -b
pnpm --filter @deepseek-ai/dsh-client-ui-sidebar exec tsdown --env.DSH_BUILD_FACE client
```

### 6. 重启 DSH

DSH 的 client 模块表在启动时扫描（"插件集合的变更在重启后生效"），**必须重启 DSH server**：

```sh
# 停止旧进程，然后重新启动（与你的启动方式一致）
# 例如通过 dsh-launcher.cmd，或手动：
node apps/cli/lib/bin.js --profile web
```

重启后刷新浏览器页面，左侧栏 "DSH LOCAL BUILD" 下方即出现余额进度条。

## 配置

| 项 | 默认 | 说明 |
|---|---|---|
| API Key | 环境变量 `DEEPSEEK_API_KEY` | 通过 DSH 的 credentials 服务解析（与 `llm-deepseek` 相同） |
| 端点 | `https://api.deepseek.com` | 可用环境变量 `DEEPSEEK_BASE_URL` 覆盖 |
| 满条基准 | ¥50 | 余额 ≥ 50 显示满条蓝色 |
| 低余额阈值 | ¥10 | 余额 ≤ 10 显示红色残血 |

## 工作原理

```
┌─────────────┐    ┌──────────────────────┐    ┌─────────────────┐
│ Browser     │    │ DSH Host (Node)      │    │ DeepSeek API    │
│ (client 半) │───▶│ /api/deepseek-balance│───▶│ /user/balance   │
│ BalanceBar  │    │ resolve API key      │    │ (Bearer auth)   │
└─────────────┘    └──────────────────────┘    └─────────────────┘
```

- **Host 半**（`src/index.ts`）：注册 webserver 路由 `/api/deepseek-balance`，通过 `ctx.credentials` 解析 API Key，代理请求官方余额接口。API Key 只存在于进程内，绝不进入浏览器。
- **Client 半**（`src/client/`）：注册 `sidebar.brand.extra` 槽位渲染 `BalanceBar`；通过 `ctx.sessions` 订阅当前会话的 `running` 标志，检测到对话回合结束（`true → false`）自动刷新。

## 目录结构

```
packages/client/ui-balance/
├── src/
│   ├── index.ts              # Host 半：/api/deepseek-balance 代理路由
│   ├── invariant.ts          # 包级 invariant 注册
│   └── client/
│       ├── index.ts          # Client 半：槽位注册 + 会话 turn-end 监听
│       ├── BalanceBar.tsx    # 渐变进度条组件
│       ├── BalanceBar.module.css
│       ├── locales.ts        # 中英文案
│       └── state.ts          # 余额快照类型
├── package.json              # @deepseek-ai/dsh-client-ui-balance
├── tsconfig.json
└── tsdown.config.ts
patches/
└── ui-sidebar-brand-extra.patch   # ui-sidebar 槽位补丁
```

## License

[MIT](LICENSE)
