# 交接（2026-12-04）

給接手的 session：先讀 `CLAUDE.md`（架構與慣例）、`ROADMAP.md`（待辦），再看這份（現在做到哪、下一步）。Ian 不是工程師，回報用繁體中文（台灣用語）、白話、說清楚每一步會造成什麼。

## 現況一句話

遊戲 1.0 做完、上線在網站；iOS 版 build 8（寵物頁一排四個、iPhone Duo 截圖）；App Store Connect 的「App 資訊」「App 隱私權」「價格與供應狀況」都填好了，**正在填版本頁（1.0 準備提交），還沒送審**。2026-12-04 Ian 決定送審前先換玩法（拿掉修鐘店、加誰先誰後、兩個人一起改成三個小遊戲、加「還要等多久」），送審用 **build 8**，版本頁的描述、截圖（8 張，另有 Duo 外／內螢幕）、內購說明都要換新的（`docs/store-listing.md`、`store/screenshots/`）。

## 程式與網站

- 單檔 `index.html`，**main 就是正式版**：推到 main → Cloudflare Pages 自動部署 `https://tick-town.sanbaofang.com`（GitHub Pages 也還開著）。
- Ian 的長期指示：**測試全過就直接上線**（merge 到 main、push），做到最後不用一直問。
- 開發分支 `claude/pet-fix` 已全部併進 main（最後是 017762a）。新工作開新的 `claude/<主題>` 分支，commit 訊息繁體中文一句話。
- 測試：23 組 Playwright（`tests/*.js`，清單見 `CLAUDE.md`；`petcare` 是寵物照顧那一組），全部跑一次約 20 分鐘，最後一次全過是 build 3 那一版。跑法：本機 `python3 -m http.server 8124`，`NODE_PATH=/opt/node-tools/node_modules:$(npm root -g) node tests/<名字>.js`。
- 改了介面文字要重切字型：`python3 -I tools/make-fonts.py <放 Google Fonts ttf 的資料夾>`。

## iOS／App Store Connect 進度

| 項目 | 狀態 |
|---|---|
| 協議、銀行、稅表 | ✅ 有效 |
| Bundle ID `com.sanbaofang.ticktown`、App 記錄 | ✅ |
| 內購 `ticktown.unlock_all`（非消耗型，NT$90／US$2.99 級距，家人共享開） | ✅ 建好；各語言顯示名稱與說明見 `docs/store-listing.md` 第四節（另加了簡體中文、英文（英國）） |
| TestFlight | ✅ build 1、2、3 都上傳過（本機 session 用命令列上傳）；Ian 在實機看到「購買 $90.00」 |
| 內購審查截圖 | ✅ 實機截圖 `store/iap/purchase-zh-Hant-iphone.png` |
| App 資訊（名稱、副標、類別、年齡分級＝兒童 6–8 歲、內容版權、隱私權網址） | ✅ |
| 主要語言 | ✅ 改成**英文（美國）**（沒翻譯的國家顯示英文） |
| App 隱私權 | ✅ 未收集資料（已發佈） |
| 價格與供應狀況 | ✅ 免費；**中國大陸取消**（ICP 備案、版號） |
| 版本頁（描述、關鍵字、截圖、建置版本 1.0 (3)、**內購掛上這個版本**、版權、審查資訊、手動發佈） | ⏳ Ian 正在填，還沒送審。填完請他截圖確認內購有掛上去，再「新增以供審查」 |

**各語言商店名稱**（因為撞名改過好幾次，以這裡和 `store/listing.json` 為準）：

| 語言 | 名稱 |
|---|---|
| 繁體中文 | 滴答小鎮：看時鐘練習 |
| 英文（美國） | Tick-Tock Town: Tortoise Clock |
| 英文（英國） | Clock Town: Tortoise & Rabbit |
| 日文 | とけいタウン：カメとウサギ |
| 韓文 | 시계 마을: 거북이와 토끼 |
| 西班牙文（墨西哥） | Pueblo Tictac: Leer la hora |

- 撞名的經驗：「Tick-Tock Town: Telling Time／Clock Practice／Turtle & Bunny」、日文「チクタクタウン：…」、「カメとウサギ：とけいの よみかた」都被說已被使用。同一個頁面只要一個語言有錯，整頁都存不進去，先移除那個語言再存。韓文、英國版第一個候選名稱就成功（如果 Ian 其實用了備用名稱，要改 `store/listing.json`）。
- **遊戲裡的英、日、韓、西文標題還是「Tick-Tock Town／チクタクタウン／째깍 마을／Pueblo Tictac」**，跟商店名稱不一樣。要不要把遊戲裡的標題也改成跟商店一致，**還沒決定**（Claude 提過全改成「龜兔」系列，Ian 還沒說好）。
- 副標題已改成凸顯特色（烏龜兔子指針、錯哪裡練哪裡），各語言在 `store/listing.json`。
- 每次再上傳要把 `ios/App/App.xcodeproj/project.pbxproj` 的 `CURRENT_PROJECT_VERSION` 加一（現在是 4），commit 進 main，再請本機 session 上傳。

## 送審後

- 送審：版本頁「新增以供審查」時，確認草稿裡**同時有 App 和內購兩項**才提交（九九踩過：只送 App，內購會停在「準備提交」被退件）。
- 通過後手動發佈。九九流星隊的 App Store 連結已換上（2026-12-04，`JIUJIU_URL`，介紹卡搬到設定頁；要進 App 得再出一個 build）。滴答小鎮上架後，請 Ian 給連結，九九那邊的介紹卡也改。
- 被退件：把 Apple 的信整段貼過來再回。

## 誰做什麼

- **雲端 session（這個 repo）**：改程式、測試、上線、寫文件、切圖。
- **「九九、時間本機」session**（Ian 的 Mac，`session_01WtYHKn9jiDxfUHjLJ5dUNS`，用 send_message 聯絡）：用 ChatGPT 生圖（推到 `art/*` 分支，Ian 會 push）、`git pull main` → `npm ci && npm run www && npx cap sync ios` → archive → upload TestFlight。它不能 push 到 main。
- **Ian**：App Store Connect 後台、實機測試、購買測試。

## 還沒做（上架後）

- 英、日、韓、西文請母語者看過（翻譯是 Claude 寫的）；簡體中文商店頁還沒加（遊戲裡沒有簡體）。
- 關於頁註明插畫是 AI 生成的。
- `ROADMAP.md`「遲早要面對」那一串（難度分四級、語音報時、真人試玩、Android 等）。
