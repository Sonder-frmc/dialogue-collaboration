# Dialogue Collaboration · `dialogue-collaboration`

（工作群）给 DSH 的每个工作区加一个可开关的「工作群」：把**被用户拉进来的会话**当作群成员，支持群成员列表、按名字私信、会议发言（开会 / 拉人进会 / 散会 / 归档 / 收藏 / 重启 / 删除），以及右侧栏面板。工作区之间互相隔离，未开启的工作区没有任何群功能。

当前版本：0.1.0（Client + Host 单行 bundle，入口 id `dialogue-collaboration`，无第三方依赖）。

**喜欢这个插件的话，请在 GitHub 上点个 Star：** [★ Star on GitHub](https://github.com/Sonder-frmc/dialogue-collaboration)

## 截图

在工作区右键菜单里开启 / 关闭工作群：

<img src="docs/workspace-menu.png" alt="工作区右键菜单中的开启工作群入口" width="300">

右侧栏「工作群」面板：成员、会议拉人、记录与归档：

<img src="docs/meeting-panel.png" alt="工作群面板与会议记录" width="900">

## 功能

- **开启 / 关闭工作群**：工作区右键菜单里的「开启工作群 / 关闭工作群」，或右侧栏「工作群」面板顶部的按钮。关闭后立即失效（工具调用被拒、不再互发、面板不显示群内容），重新开启时恢复原成员与记录。
- **显式成员名单**：不再自动包含工作区全部会话。面板里可以「拉人 / 踢人」；只有用户直接打开的、有内容的、未归档的会话才能被拉入，子智能体不算成员。
- **私信**：`group_dm(to, text)` 按成员名字寻址，重名或部分匹配歧义会报错；会话 id、跨工作区名字、已归档会话都不可寻址；不能给自己发。
- **会议**：
  - 面板里选题（可选）→ 勾选成员 → 「开会」；会议进行中可把未参会的成员「拉入」；
  - 参会成员用 `group_say(text)` 发言，广播给会议中的其他成员；
  - 用户在面板输入框发言（仅会议进行中显示），发给参会成员；
  - 「散会」结束会议并归档（可带纪要）；同一工作区同时只能有一场会议；
  - 已归档会议默认折叠，可展开查看；支持收藏、删除、重启（保留仍在群里的原参会成员，议题最多 500 字）。
- **右侧栏面板**：「工作群」页签，显示工作区标题、启用状态、成员列表与状态（运行中 / 空闲 / 会议中）、候选会话、会议议题、记录、已归档会议；非会议时不显示用户发言框，默认不勾选任何成员。
- **工具**：`group_members()`、`group_dm(to, text)`、`group_say(text)`。工具在任何会话都可见，但只有「当前工作区已开启工作群且当前会话在成员名单里」时才可用，否则明确报错。

## 数据与安全

- 状态保存在工作区目录下的 `.dsh-work-group/`：
  - `group.json`：启用状态、成员名单（会话 id）、当前会议；
  - `transcript.jsonl`：当前记录（私信只在此文件，面板不显示）；
  - `meetings.jsonl`：已归档会议；
  - `favorites.json` / `deleted.json`：收藏与删除标记。
- 本地 RPC 走 `POST /__work-group/rpc`，请求头 `x-work-group-token`（每个页面会话随机 token，常量时间比较）；请求体上限 256KB，单条消息上限 4000 字；错误统一返回 JSON `{ok:false,error}`。
- 状态文件损坏、BOM、坏日志行、不可写路径都有容错，不会导致插件崩溃。
- 向外投递的消息带唯一 `id`、`role:'user'`、`content`、`source`，满足 DSH 的会话事件校验。

## 安装 / 启用 / 回滚

1. 确保源码目录在任意位置（例如 `D:\Plugin\work-group`）；
2. 在 DSH 会话里用插件管理器安装：

```json
{"action":"install_bundle","target":"D:\\Plugin\\work-group"}
```

或命令行：`dsh plugin install D:\Plugin\work-group`。安装后 profile 会写入 `"dialogue-collaboration": "link:<该目录>"` 并启用。

从 GitHub 获取：

```powershell
git clone https://github.com/Sonder-frmc/dialogue-collaboration.git
```

- 停用：`plugin_manager {"action":"set_bundle","target":"dialogue-collaboration","enabled":false}`；
- 重新启用：把 `enabled` 改为 `true`；
- 卸载：`plugin_manager {"action":"remove_bundle","target":"dialogue-collaboration"}`（源码目录保留）；
- 修改了 `lib/index.js` 或 `package.json` 后，需要停用再启用（或重启 DSH）让宿主重新加载；**重载后页面需要 Ctrl+R 刷新**，因为每个页面会话的 RPC token 会重新生成。只改 `lib/client.js` 时刷新页面即可。

## 测试

测试脚本在 `tests/` 目录，使用 Node 自带能力，无需安装依赖：

```powershell
cd D:\Plugin\work-group
node tests\wg-full-test.mjs        # 全态 + 风控（116 项断言）
node tests\wg-test.mjs             # 归档 / 旧记录兼容
node tests\wg-member-test.mjs      # 成员显式名单 / 迁移
node tests\wg-manage-test.mjs      # 归档管理（收藏 / 删除 / 重启）
node tests\audit-client.mjs        # 客户端消息 key / 样式类残留检查
```

所有测试在系统临时目录下创建隔离工作区并在结束后清理，不会触碰真实工作区数据。

## 已知限制

- **冷会话 / 未打开会话无法投递**：消息通过 `sessionController.resolveAgent` + `agent.steer` 投递，只能送达当前活着的 agent；未打开或已休眠的会话会失败（`resume failed…`），失败会在工具结果和面板里如实报告，不会自动唤醒对方会话（按约定保持此策略）。
- 子智能体不能作为群成员；工作区之间、不同群之间不可见、不可互发。
- 每个工作区同时只能有一场进行中的会议；关闭工作群会清掉当前会议，但保留成员名单和历史记录。
- 面板需要刷新页面才能拿到新的 RPC token（宿主重载后）。
- 包名 `dialogue-collaboration`，发布到 npm 前请确认私有名和版本策略。

## 文件结构

```
work-group/
  package.json           # name dialogue-collaboration, dsh.bundle.patch, dsh.client(web)
  cordis.patch.yml       # 入口行 id: dialogue-collaboration
  README.md
  lib/
    index.js             # Host：工具、状态、会议、归档、RPC 路由
    client.js            # Client：右侧栏面板、工作区右键菜单、图标
  tests/
    wg-full-test.mjs
    wg-test.mjs
    wg-member-test.mjs
    wg-manage-test.mjs
    audit-client.mjs
```
