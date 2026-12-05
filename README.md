# 换色盟约

一名玩家与两名电脑同席。每局提前承诺上、下半局各赢几墩，必须跟首门花色，上一墩赢家所在花色决定下一墩主色。

## 本地启动

需要 Node.js 20 或更高版本及 npm。Linux 可运行，界面采用原生 JavaScript、HTML、CSS，运行不需要安装第三方 npm 包。

```sh
npm run build
npm start
```

浏览器打开 `http://127.0.0.1:8080`。用 `PORT=8081 npm start` 可更换端口。

## 操作

指定牌种，先看手牌，再填前后三墩各能拿几墩并开局。每次从合法手牌出牌，两名电脑按座次行动。六墩后查看结约及座次排名，可以保存或读回 JSON 逐墩回顾。

## 业务演示

```sh
npm run demo
```

演示以小规模素材验证领域流程与错误处理。专用测试套件留待后续开发。更多规则和入口见 [PROJECT_SPEC.md](PROJECT_SPEC.md)。

## 双印记简记回顾

双印记牌局使用独立的简记格式；原有 `version: 1` 普通赛 JSON 仍由原逐墩回顾打开，规则不变。

简记至少包含：

- `openingTrump`：开局主色，可用 `ember` / `wave` / `leaf` 或 `火` / `潮` / `叶`。
- `hands`：三席各六张、合计 18 张互不重复的实体牌；牌可写 `ember-2` 或 `火二`。
- `marks`：每张双印记牌对应的另一花色，例如 `{ "leaf-3": "ember" }`；第二印记必须不同于牌面原色。
- `plays`：按顺序打出的实体牌；每条可写 `"leaf-3"`，或 `{ "card": "leaf-3", "report": "ember" }`。漏报时省略 `report`/置 `null`。
- `contracts`：三席各自的 `[前半承诺, 后半承诺]`；只给玩家 `goals: [1,1]` 时，电脑契约按原手牌规则生成。
- `tricks`：可选的逐墩记录，每项可含 `winner`（`0/1/2`、`A/B/C` 或 `你/北席/南席`）与 `nextTrump`。

回顾器会枚举所有漏报补法，并强制：首墩玩家领出、出牌席位按上一墩赢家轮转、实体牌不重复且属于当前席位、后手在仍有牌能报领色时必须报领色；判墩使用本次报色、当前主色、牌面点数和同点先出优先；双印记赢家以未报的另一印记换主。

- 唯一合法补记：返回 `status: "unique"` 与 19 个左右的逐帧（含开局帧），界面可拖动重播并标出“补”的花色；完整六墩按原契约公式计分和排名。
- 多套补记：返回 `status: "ambiguous"`、最早分歧位置 `ambiguity` 和可行报色，不生成重播帧。
- 无合法补记：返回 `status: "impossible"` 与 `firstError.position`，指向第一次无法解释的出牌或墩记。

命令行验收：

```sh
npm run dual-demo
npm test
npm run dual-review -- tools/sample-dual-unique.json
npm run dual-review -- tools/sample-dual-ambiguous.json
npm run dual-review -- tools/sample-dual-impossible.json
```

页面的“读回顾”选择上述 JSON 后会自动分流：唯一补记进入双印记逐帧回放；多解或无解在回顾区显示定位与选择。样例文件为 `tools/sample-dual-unique.json`、`tools/sample-dual-ambiguous.json`、`tools/sample-dual-impossible.json`。

