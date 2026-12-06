# 星原行商筆記

輸入材料或展開材料清單點選，反查可製作的料理及工藝商品；首頁不預先列出所有成品。清單列出可通往成品的最底層材料，以及風銅礦、閃錫礦、鏡鐵礦；搜尋建議也只列出目前能通往料理或工藝商品的素材。加工品配方保留在資料庫中，用於顯示成品的加工路徑，但不列為搜尋結果。品質合併顯示，保留每項材料用量。素材可依木頭、料理素材、礦物、奇波素材分類；皮革、石材與磚類標為未分類。本版沒有每日行情。

## 線上使用

直接開啟 [星原行商筆記](https://bdorz.github.io/promilia-merchant-notes/)，不需安裝程式。網站透過 GitHub Pages 發布，更新 `main` 分支後會重新部署。

## 本機預覽

需要 Node.js 20 或以上。在此資料夾執行：

```powershell
npm install
npm start
```

再開啟 <http://127.0.0.1:4173>。配方資料已存於 `data/catalog.json`，成品與材料圖片位於 `images/`；一般預覽不需要網路。

## 資料更新

```powershell
npm run data:build
npm run check
```

若資料來源暫時無法連線、只需重套目前的素材分類，可執行 `npm run data:classify`；這會使用現有的本機配方資料。

資料建置會讀取 [藍色星原配方圖鑑](https://trovebbs.com/recipe/) 的料理配方與 [星原檔案室家園產品](https://promilia.wiki/home?section=%E5%AE%B6%E5%9B%AD%E4%BA%A7%E5%93%81) 的商品、加工材料配方。圖片取自兩站的遊戲物品圖像，本機保存位置與原始網址記錄於 `images/sources.json`。這是非官方玩家工具；資料版本為國服 PC 1.0.0.30／資源 3217420。遊戲圖像及名稱等素材權利仍歸原權利人。
