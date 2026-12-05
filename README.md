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

## 线下赛申诉记分与回顾

线下赛模块位于 `domain/offline/`，与线上对局共用牌种、赢墩与换主规则，独立处理开赛录入、按席出牌、申诉登记、证牌匹配、归责评分与逐时点回顾。

```sh
npm run offline-demo      # 验收牌局：逐墩赢家、采信变化、扣除与 3/3/5 总分
npm run offline-demo -- late   # 迟到变体：第二件申诉移到火二亮出后，报迟报并拒绝
npm run offline-demo -- guards # 出牌轮次、未跟色照记与四类申诉拒绝
npm test                  # node:test 套件，覆盖登记、匹配、归责、重放
```

验收牌局为 A、B、C 顺时针、A 首攻、潮为开场主色，三席每半各承诺一墩。亮火二后只采第一件申诉；亮火六后两件都成立，火六归第一件、火二归第二件，B 的上半履约从一减到零，最终三席依次得三、三、五分。保存的记录只含开赛设置与动作日志，打开后逐步重放即可复现每一帧的实际赢家、当时采信的证牌与扣除；示例记录见 `tools/sample-offline-record.json` 与 `tools/sample-offline-record-late.json`。
