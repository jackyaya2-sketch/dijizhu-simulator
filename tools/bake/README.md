# 光線要怎麼重算

遊戲裡牆壁、地板、家具的明暗是事先算好的，存在 `assets/light-*`。這樣手機不用即時算光影，畫面好看又順。

## 什麼時候要重算
- 加、減、搬動家具，或改了家具的形狀
- 改了格局、門窗、燈的位置

只改顏色、文字、玩法、人物，**不用**重算。忘了重算也不會壞掉：遊戲會改用平均的光線，並在瀏覽器主控台提醒。

## 指令
```
node tools/bake/bake.mjs --fast   # 快速預覽，約 20 秒
node tools/bake/bake.mjs          # 正式品質，約 1 分鐘
node tools/version.mjs            # 上線前最後一步：更新版本號，玩家才不會拿到新舊混在一起的檔案
```

需要：Node、Google Chrome、Python 3（Pillow、numpy）。

## 檔案分工
| 檔案 | 內容 |
|---|---|
| `js/kit.js` | 基本零件（圓角方塊、軟墊、車製圓件、管子、葉子……）和全部顏色 |
| `js/models.js`、`js/decor.js` | 家具、擺設的造型 |
| `js/build.js` | 牆、窗、門、屋頂、植物、院子 |
| `js/figures.js` | 地基主、主人、訪客、道士 |
| `js/art.js` | 畫、地毯花色、匾額春聯 |
| `js/shade.js`、`js/fx.js` | 材質、反光、光暈、天空、煙霧 |
| `js/stage.js`、`js/world.js` | 把東西擺進房子、碰撞、擋住鏡頭時淡出 |
| `tools/bake/textures.py` | 產生榻榻米、草地、牆面的貼圖 |
| `tools/bake/modern.py` | 產生地磚、淺木地板、地毯、掛畫的貼圖 |
