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

## 双印记简记回顾

`domain/dual-ledger.js` 在不改变普通赛 `domain/replay.js` 路径的前提下，核对带第二印记的线下简记。简记给出三席各六张完整起手牌、前后半承诺、开局主色、顺序实体牌、已记全的第二印记，以及部分已记录报色和逐墩赢家/新主色。

- 双印记牌保留原花色与点数，第二印记必须是另一花色；每次出牌只能选择一个印记作为本次报色。
- 每墩首张报出的花色即领色；后手手中若仍有任何牌可报领色，就必须用该牌报领色，不能改报另一印记。
- 判墩以本次报色为有效花色，结合原有主色、领色、点数与先出优先；同点同有效花色时墩内先出者胜。
- 赢家继续领下一墩；普通牌赢后以其报色换主，双印记牌赢后以刚才未报的另一印记作新主色。
- 枚举全部漏报补记：唯一一套时生成逐帧回放并显示补出花色，完整六墩复用 `scoring.js` 与 `ranking.js` 计分排名；多套时报告能解释整份记录的补记中最早仍不确定的报色及可行选择；零套时报告第一次无法解释的出牌或墩记位置。中途停记按实际给出的前缀核对，不强行补齐六墩或计分。
- 页面“读回顾”按记录类型分流到原普通回顾或 `ui/dual-review.js`；命令行入口为 `tools/dual-review.js`，验收演示为 `tools/dual-demo.js`，测试在 `test/dual-ledger.test.js`，样例在 `tools/sample-dual-*.json`。

| 流程 | 正常结果 | 边界行为 | 模块 |
| --- | --- | --- | --- |
| 双印记唯一补记 | 补出漏报色、逐帧重播并按两段承诺计分 | 中途停记只核对前缀且不结算 | `domain/dual-ledger.js`、`ui/dual-review.js`、`tools/dual-review.js` |
| 双印记多解 | 定位最早分歧报色与两个可行花色 | 不生成重播帧，等待补证 | `domain/dual-ledger.js`、`tools/dual-demo.js`、`test/dual-ledger.test.js` |
| 双印记无解 | 标出首次矛盾的出牌/墩记位置和原因 | 坏 JSON、非法印记、越席、重复牌、假赢家均结构化返回 | `domain/dual-ledger.js`、`ui/record-file.js` |
| 普通赛回顾 | 原 v1 JSON 仍按原规则重建 | 双印记记录不会误入旧回放器 | `domain/replay.js`、`ui/record-file.js`、`ui/app.js` |

