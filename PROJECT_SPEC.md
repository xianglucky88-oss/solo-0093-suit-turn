# 换色盟约产品规格

一名玩家与两名电脑同席。每局提前承诺上、下半局各赢几墩，必须跟首门花色，上一墩赢家所在花色决定下一墩主色。

## 操作和规则

指定牌种，先看手牌，再填前后三墩各能拿几墩并开局。每次从合法手牌出牌，两名电脑按座次行动。六墩后查看结约及座次排名，可以保存或读回 JSON 逐墩回顾。

三席各持六张。每墩有首门必须跟色，主色优先，赢家首攻下一墩，其赢牌花色成为下一墩主色。契约前半和后半分别结算，实赢一墩得一分，达标加四分，否则每差一墩扣两分。同分并列。电脑暗牌与契约在结约前分别按可见规则保留。

## 运行结构

`index.html` 加载 `ui/app.js`。`domain/` 处理领域规则、状态及数值计算。`ui/` 处理交互、呈现及本地文件输入输出。Node.js 构建检查 JavaScript 模块并将网页复制到 `dist/`，静态服务提供这些文件。业务演示调用与页面相同的领域实现。

| 流程 | 正常结果 | 边界行为 | 模块 |
| --- | --- | --- | --- |
| 同种发牌 | 相同牌种得到同一手且每席六张 | 非法牌种和契约目标被拒绝 | `domain/deck.js`、`domain/random.js`、`domain/deal.js`、`domain/contract.js` |
| 合法跟色 | 持有首门时只能跟色，余下由电脑合法推进 | 拒绝打不存在或不符跟色的牌 | `domain/hands.js`、`domain/legal-cards.js`、`domain/tricks.js`、`domain/bot-turn.js` |
| 赢牌换主 | 赢家成为新首攻，赢牌花色成为主色 | 无主色牌时从首门选赢家 | `domain/winner.js`、`domain/turn.js`、`domain/trump.js`、`domain/tricks.js` |
| 两段结约 | 生成总分和并列排名 | 未完成的手局保持未结约，电脑契约保持隐藏 | `domain/summary.js`、`domain/scoring.js`、`domain/ranking.js`、`domain/public-view.js` |
| 逐墩回顾 | 重建历史状态并按帧展示 | 非法出牌记录不被接受 | `domain/replay.js`、`ui/record-file.js`、`ui/review-control.js`、`domain/tricks.js` |
| 第四墩练习推演 | 枚举相容分牌，比较三个合法起手的公开稳保、全知可保与死局分类，并生成所选应对的拆穿过程 | 非第四墩本席领出帧、目标非 0 至 3、无相容分牌或非法应对被拒绝；推演不修改实战状态 | `domain/practice.js`、`ui/practice-view.js`、`tools/practice.js`、`tools/practice-check.js` |
