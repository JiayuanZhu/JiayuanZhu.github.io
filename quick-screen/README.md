# Andover 单词快筛

手机入口：https://jiayuanzhu.github.io/quick-screen/

已部署应用：https://vocabulary-screen-bridge.nvidia.chatgpt.site

当前 Sites 工作区禁止公网发布，因此 GitHub 入口会转到**仅所有者可访问**的 Sites。先登录创建该 Site 的 ChatGPT 账号，再登录 Andover 学生账户。此版本不是免登录的公开应用；子女独立访问需要后续提供允许公开服务的托管环境。

## 使用

1. 登录 Andover，默认勾选老托福机经词频、HAPPY、GOLDEN、新托福机经词汇。NAIVE 默认不选。可展开任意 section 选择其他词库。
2. 每批 20 / 50 / 100 词，点击单词切换待背，点击 ? 标记不确定；释义会显示完整中文。最后按「其余认识，下一批」。未完整显示的词有额外确认，避免误判。
3. 点击「同步到 Andover」。结果保存到原站学生备注中的 `[Andover快筛 v1] known|learn|unsure | 时间` 行。分别对应认识、待背、不确定。保留其他备注及心形/星标；原站不会自动因此从自己的练习队列中移除认识词，后续学习规划应读取快筛状态。
4. 同步先读原站，检查其他设备冲突，再写入并重新读取核实。HTTP 200 不等同保存成功。失败项仍保留本机，重试不会重复添加备注。冲突可选择采用原站或下一次同步覆盖。
5. 本机 IndexedDB 按 Andover 用户 ID 隔离词条及未同步结果。刷新续筛；密码不保存，登录 token 仅在 sessionStorage。离线可继续筛选已缓存词条，重新联网后同步。清理浏览器数据会删除本机进度，建议导出 JSON 备份。
6. 导出包含 JSON 完整备份和 CSV 分类结果。备份含个人学习记录，请自己保管；恢复仅接受当前账户。iOS Safari 若拦截第二个下载，需允许多个下载。不同拼写相同的词条不会自动合并。

词库加载会累积加入当前账户的词条，重读相同词条会保留未同步选择。筛选是自评认识程度，不等同掌握测试。原站历史心形/星标不能直接视为认识。

## 源码与验证

前端无依赖，`index.html` / `styles.css` / `app.mjs` / `core.mjs`。部署到私有 Sites 时前端与代理同源。GitHub Pages 入口不包含学生词表或凭据。

`server/worker.mjs` 是 Cloudflare Worker 代理源文件，固定转发到 `https://api.andover.com.cn`。该 API 为 `https://vocabulary.andover.com.cn` 现用后端。只开放所需接口，不接收任意代理 URL。账号 ID 来自 JWT，所有业务请求由受保护的上游接口验证 token；同步写入前必须先通过受保护的实时词条读取。

运行逻辑验证：

```sh
node --test quick-screen/check.test.mjs
```

已进行手机 390×844 和桌面浏览器检查：批量确认、撤销、刷新恢复、分类、释义、50 词分 3 批同步及无横向溢出。后端测试覆盖备注保留、冲突、上游回读失败、来源/登录校验及词条合并。

实际账号的四个重点库已在线读取及临时写入、回读、恢复原备注，未改变心形和星标。真实学习记录和登录凭据未写入此仓库。
