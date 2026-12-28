# Andover 单词快筛

手机入口：https://jiayuanzhu.github.io/quick-screen/?v=2

当前独立服务：https://d5a1cfa89ca5cc.app.lhr.life

网页和后台现运行在独立 Node.js HTTP server，通过 localhost.run 临时 HTTPS 隧道开放。无需 ChatGPT 账号，只需自己的 Andover 学生账号。GitHub Pages 正常展示筛词界面，通过 `config.mjs` 中的公开 API 地址同步，不再跳转 ChatGPT。

这是临时服务器方案：依赖该机器和隧道持续运行；重建临时隧道会改变域名，需要更新 `config.mjs`。没有长期可用性承诺。建议在 GitHub Pages 入口筛选，让本机进度留在稳定域名下。原私有 Sites 仅为旧部署，不是新入口的依赖。

## 临时后台打不开时：原站直连

安装说明：https://jiayuanzhu.github.io/quick-screen/connect.html?v=4

iPhone Safari 将说明页保存为书签，再把书签网址替换成页面提供的 JavaScript 代码。进入 `https://vocabulary.andover.com.cn` 后，点击该书签即可在原站上方打开快筛页面。

此模式只从 GitHub 加载程序文件；Andover 登录、读词及备注回写都由原站页面直接请求自己的 API，无需中转服务，不经过临时隧道域名。程序仅在准确的原站域名下启动。顶部「返回原站」可关闭快筛，保留原站页面。

本机快筛进度按网址隔离。若此前在 GitHub 页面已有未同步进度，先导出 JSON，再在原站直连页面恢复；已写回原站的状态可以重新读取。

原站直连模式已使用真实浏览器验证：账户登录、四库目录与 3,525 个词条读取、单条标记写入和回读、临时备注恢复及既有心形/星标保持不变。程序文件来源之外的业务请求均直接发送给 Andover。

## 使用

1. 登录 Andover，默认勾选老托福机经词频、HAPPY、GOLDEN、新托福机经词汇。NAIVE 默认不选。可展开任意 section 选择其他词库。
2. 每批 20 / 50 / 100 词，点击单词切换待背，点击 ? 标记不确定；释义会显示完整中文。最后按「其余认识，下一批」。未完整显示的词有额外确认，避免误判。
3. 点击「同步到 Andover」。结果保存到原站学生备注中的 `[Andover快筛 v1] known|learn|unsure | 时间` 行。分别对应认识、待背、不确定。保留其他备注及心形/星标；原站不会自动因此从自己的练习队列中移除认识词，后续学习规划应读取快筛状态。
4. 同步先读原站，检查其他设备冲突，再写入并重新读取核实。HTTP 200 不等同保存成功。失败项仍保留本机，重试不会重复添加备注。冲突可选择采用原站或下一次同步覆盖。
5. 本机 IndexedDB 按 Andover 用户 ID 隔离词条及未同步结果。刷新续筛；密码不保存，登录 token 仅在 sessionStorage。离线可继续筛选已缓存词条，重新联网后同步。清理浏览器数据会删除本机进度，建议导出 JSON 备份。
6. 分别使用「导出备份」保存 JSON 完整备份，「导出 CSV」保存分类结果。备份含个人学习记录，请自己保管；恢复仅接受当前账户。不同拼写相同的词条不会自动合并。

词库加载会累积加入当前账户的词条，重读相同词条会保留未同步选择。筛选是自评认识程度，不等同掌握测试。原站历史心形/星标不能直接视为认识。

## 源码与验证

前端无依赖，`index.html` / `styles.css` / `app.mjs` / `core.mjs`。GitHub Pages 前端调用独立服务器；独立服务器也能同源提供全部界面。入口不包含学生词表或凭据。

`server/worker.mjs` 是 Cloudflare Worker 代理源文件，固定转发到 `https://api.andover.com.cn`。该 API 为 `https://vocabulary.andover.com.cn` 现用后端。只开放所需接口，不接收任意代理 URL。账号 ID 来自 JWT，所有业务请求由受保护的上游接口验证 token；同步写入前必须先通过受保护的实时词条读取。

运行逻辑验证：

```sh
node --test quick-screen/check.test.mjs quick-screen/api.test.mjs
```

已进行手机 390×844 和桌面浏览器检查：批量确认、撤销、刷新恢复、分类、释义、50 词分 3 批同步及无横向溢出。后端测试覆盖备注保留、冲突、上游回读失败、来源/登录校验及词条合并。

实际账号的四个重点库已在线读取及临时写入、回读、恢复原备注，未改变心形和星标。真实学习记录和登录凭据未写入此仓库。

## 独立运行

需要 Node.js 22 或更新版本，无第三方依赖：

```sh
node quick-screen/server/node.mjs
# 默认监听 127.0.0.1:8787；用 PORT / HOST 环境变量调整。
ssh -T -R 80:127.0.0.1:8787 nokey@localhost.run
```

前端位于 GitHub Pages 时，更新 `quick-screen/config.mjs` 的 `API_ORIGIN` 为后端 HTTPS 地址。直接在独立服务上访问则自动使用同源后台。若反向代理不传递 HTTPS 协议信息，运行服务器时设置 `PUBLIC_ORIGIN=https://你的公网域名`；临时域名变化后需同时更新此值。服务器固定转发 Andover API，只提供明确允许的静态文件，不公开源码目录、系统文件或其他本地端口。不记录密码、token、请求体或完整上游登录 URL。已配置 systemd 用户服务保持 HTTP 服务运行；隧道进程停止后需检查新的公网地址。
