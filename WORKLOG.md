# 工作日誌 — BuildAndShoot

> 已確認的設計決定都寫在 README.md 的表格，這份日誌記錄「做了什麼、怎麼做、踩過的坑、還沒做的」。

---

## 2026-11-16 ～ 2026-11-18

### 已完成
- **Phase 1 單機原型**：UE 5.8 純 C++，8 人 FFA，玩家加上 7 個機器人，可以畫牆。
- **手機觸控操作**（BASTouch）。Android NDK **還沒裝**，使用者交代裝之前要先問；iOS 需要 Mac。
- **5 張地圖**，每次開局隨機選一張：
  - 地圖：糖果樂園 Candy、玩具積木房 Toy、冰雪王國 Ice、海灘水上樂園 Beach、蒸氣齒輪工廠 Factory。
  - 共同規格：都是 50×50 m、有高低差，8 個重生點相同（半徑 21 m 的圓環，z=100）。
  - 每張都有會動的平台、各自的光線與霧色。
  - 用 `-BASMap=Candy|Toy|Ice|Beach|Factory` 可以強制指定地圖，log 會印 `BASMAP <名稱>`。
  - 風格參考蛋仔派對，但全部原創，不能用該遊戲的素材。
- **自動測試全過**：Candy 69、Toy 67、Ice 65、Beach 67、Factory 67 項。

### 相關檔案
| 檔案 | 用途 |
|---|---|
| `Tools/Art/candy_lib.py` | Blender 共用建模函式（rbox、cyl、wedge、join、export_fbx…） |
| `Tools/Art/candy_assets.py` | 19 個 SM_Candy* 模型 |
| `Tools/Art/theme_assets.py` | 67 個 SM_Toy* / SM_Ice* / SM_Beach* / SM_Fac* 模型 |
| `Tools/Art/FBX/` | 匯出的 FBX |
| `Tools/import_candy.py` + `Tools/ImportArt.bat` | 無頭匯入到 `/Game/Props/Meshes`，建立 `M_Candy` 材質，關閉 Nanite |
| `Source/BuildAndShoot/BASArena.h/.cpp` | 主題選擇、共用建構函式（ISM、碰撞、斜坡、移動平台、轉盤、燈光）、Tick |
| `Source/BuildAndShoot/BASArenaThemes.cpp` | 5 張地圖的佈局，每張附 probe 和截圖鏡頭 |
| `Source/BuildAndShoot/BASAssets.h/.cpp` | `Prop(Name)` 載入模型、`MakeCandy()` 材質 |
| `Source/BuildAndShoot/BASSelfTest.cpp` | 自動測試 13a–13e（地圖高度 probe、重生點淨空、移動平台有在動）與截圖導覽 |

### 常用指令
- **建置**：`$env:VSLANG='1033'; Build.bat BuildAndShootEditor Win64 Development -Project=<uproject> -WaitMutex -NoHotReload`
- **測試**：`UnrealEditor.exe "<uproject>" -game -windowed -ResX=1280 -ResY=720 -BASTest -BASMap=X -log=BASTest_X.log -unattended -nosplash`
- **截圖**：參數改成 `-BASShots -BASMap=X -ResX=1600 -ResY=900`。
  - 要跑兩次，第一次在編譯 shader。
  - 圖存在 `Saved/BASShots/<map>_*.png`。
- **重新匯入美術**：`Tools/ImportArt.bat`
  - 流程：先在 Blender 跑 `candy_assets.py` 或 `theme_assets.py` 產生 FBX，再跑這支。
- 每次跑完遊戲都要 WaitForExit，再把 process 關掉。

### 技術重點與踩過的坑
- **Nanite 必須關閉**：手機不支援，而且開著會讓輪廓變簡化。匯入腳本已經自動關掉。
- **Blender FBX 匯出**：用 `axis_forward='X', axis_up='Z'`。Blender 的 +Y 匯入後會變成 UE 的 −Y。
- **碰撞和外觀分開**：
  - 外觀 ISM 沒有碰撞。
  - 碰撞用隱藏的 cube 或 cylinder ISM（BlockAll）。
  - 斜坡用一塊加厚並旋轉過的板子。
- **移動平台**：kinematic 元件在 Tick（TG_PrePhysics）裡更新，並設定 ComponentVelocity。
  - 轉盤（工廠中央齒輪）上的玩家會跟著轉。
- **自測環境**：測試在 z=20000 的隱藏測試台上跑，不受地圖道具干擾。
- **重生點檢查**要從重生點的高度往下打 trace。工廠的天橋曾經讓 13c 失敗，就是因為從上方打。
- **海灘地面**是 4 塊板子圍出一個洞。原本是整片板子，把泳池蓋住了。
- **冰雪地圖**原本太暗，`ExposureBias` 調成 0.6 後才正常。
- **刪檔限制**：`Saved/BASShots` 不能用 Remove-Item 刪除，會被擋。

### 尚未處理／之後要先問使用者
- 機器人不會主動走斜坡、搭平台。
- 角色和槍還是方塊造型，要不要換造型？
- 以下都還沒決定：
  - 遊戲名稱。
  - 20 殺之後的結束流程。
  - 時間限制。
  - 自殺扣分。
  - 大廳／IP 連線 UI。
  - 按鍵自訂 UI。
- 沒有選地圖的 UI，目前只能隨機或用 `-BASMap` 指定。
- 下一階段：連線，採 listen server ＋ IP 直連。
- 規則：**不要瞎猜，有問題先問；使用者不動編輯器，全部用程式或腳本處理。**

---

## 2026-11-26 網頁版（Web/）

### 已完成
- 決定：Unreal 版保留，另外做網頁版（Three.js 加 Node.js），伺服器架在使用者電腦上，先只開區網。房間用房號加入，房主在等待室設定機器人數量和地圖後按開始；房主離開時交給最早加入的人；先到 20 殺獲勝。詳見 README「網頁版」。
- 網路檢查：使用者有 HiNet 真實公網 IP、只有單層 NAT、路由器沒開 UPnP；防火牆已允許 node.exe 入站（目前網路是「公用」設定檔）。
- `shared/`：伺服器和瀏覽器共用的程式。
  - `maps.js`：5 張地圖，從 BASArenaThemes.cpp 照數字移植。
  - `physics.js`：碰撞世界，包含有方向的方塊、圓柱、移動平台、轉盤、牆。
  - `character.js`：從 ABASCharacter 移植的移動、滑鏟、步槍、畫牆。
  - `bot.js`：從 ABASBotController 移植的機器人。
- `server/`：伺服器。
  - `index.js`：提供靜態檔案和 WebSocket，讀取 DefaultGame.ini 的數值。
  - `room.js`：房間流程，命中、擊殺、重生、牆、推人、機器人、結算都在這裡判定。
- `client/`：瀏覽器端，分成 render（Three.js）、input（滑鼠鍵盤和觸控）、hud、main 四個檔案。
- 啟動方式：根目錄的 `Web-Server.bat`。
- 測試：`npm test` 共三組，`test/run.js` 106 項、`results_test.js`、`server_test.js` 28 項，全部通過。另外用 Playwright 實際開過電腦版和手機版（`?touch=1`）的畫面，5 張地圖都能載入，沒有錯誤。

### 座標與坑
- 遊戲邏輯一律用 UE 座標（cm、X 前、Y 右、Z 上）。畫面換算成 three =(ueX, ueZ, ueY)/100，剛好和 Blender 匯出 glTF（Y 朝上）一致，模型可以直接放進去。實作在 `render.js` 的 `ueMatrix()`。
- 地板碰撞要把角色「垂直往上推」，而且碰到上表面邊緣也要算站得上去（perch）。如果沿法線推，站在斜坡上會一直往下滑，也上不了泳池 40 cm 的台階。
- 貼地和上台階用 `findFloor()` 往下掃，只看地板接觸。用一般的碰撞解算會在邊緣把人往旁邊推，蛋糕斜坡頂就是這樣卡住的。
- 滑鼠靈敏度：UE 的 Mouse2D 係數 0.07 乘上 InputYawScale 2.5，等於每個像素轉 0.175°。
- 手機的 HUD 字太小，所以設了最小字級。

### 尚未處理／之後要先問使用者
- 還沒用真的手機測過，需要使用者實測。iPhone Safari 不支援全螢幕 API，網址列會佔掉一點畫面。
- 對外網路（Cloudflare Tunnel 或 port 轉發）等使用者決定。
- Candy.glb 有 10 MB，手機第一次載入比較慢，之後可以考慮減面。
- 其他人頭上沒有名字標籤（和 Unreal 版一樣），要不要加要問使用者。

## 2026-11-27 槍枝與角色（進行中）

### 已完成
- 決定：使用者選了以下規則，詳見 README「槍枝與角色」。
  - 用 Gemini 產生參考圖，再由我手工建模。
  - 兩個版本都要做。
  - 11 把槍，數值照決勝時刻的槍種比例，沒有距離衰減。
  - 等待室和死亡時可以選槍。
  - 所有槍都可以長按開鏡。
  - 角色只做一種造型，用顏色區分玩家。
  - 命中判定跟著模型分成頭、身體、手、腳，傷害倍率照決勝時刻。
- 槍的數值放在 `Config/DefaultGame.ini` 的 `[BuildAndShoot.Weapon.<id>]`，開鏡數值放在 `[BuildAndShoot.Common]`。兩個版本讀同一份。
- 網頁版已經完成：
  - 新增 `shared/weapons.js` 和 `shared/body.js`（各部位命中判定）。
  - `character.js` 處理射擊模式、霰彈彈丸、開鏡、各部位命中。
  - `room.js` 處理選槍、中途加入選槍、顏色、部位傷害。
  - 選槍介面、開鏡、手機開鏡鈕、瞄準鏡畫面。
  - 槍模型目前是臨時方塊，等 `client/models/Guns.glb` 做好就會自動換上；節點名稱用 `SM_Gun_<id>`，原點放在握把，槍口朝 +X。
- `npm test` 全部通過：119 項、結算測試、伺服器 31 項。
- `Tools/Art/gen_refs.py`：用 Gemini 產生 11 把槍的參考圖和角色三視圖，輸出到 `Tools/Art/Refs`。

- 使用者補充：槍的外型照真槍（M4、AK、FAMAS、MP5、Vector、M249、870、M14、AWM、M1911、單動左輪），材質是卡通玩具，不放商標；槍名改成「槍種加編號」（步槍 1…手槍 2）。`gen_refs.py` 的提示詞已經跟著改。

### 下一步
- 等使用者設定 GEMINI_API_KEY，之後要做：
  1. 跑 `gen_refs.py` 產生參考圖。
  2. 照圖在 Blender 建模，把槍匯出成 Guns.glb 加 FBX，角色匯出成 Character.glb 加 FBX。
  3. 依角色模型調整 `body.js` 的判定尺寸。
- Unreal 版要移植的部分：槍表、射擊模式、開鏡、部位判定、選槍 UI、顏色。數值讀同一份 ini 的新區段。

## 2026-11-27 網頁版試玩連結，以及單人練習（離線版）

### 已完成
- 家裡伺服器的試玩網址：
  - 這台電腦：http://localhost:8080
  - 同一個 Wi-Fi：http://192.168.0.114:8080
- 使用者要求做離線版，直接開網站就能玩，不需要連線功能。
- `Web/client/local.js`：`LocalLink` 在瀏覽器裡跑同一個 `server/room.js`。它對 `main.js` 來說就像一條 WebSocket，所以遊戲邏輯只有一份。
- `main.js`：
  - 新增「單人練習」按鈕。
  - 沒有伺服器時隱藏或停用「開新房間」和「加入」。
  - 單人模式暫停時會凍結整場遊戲的時鐘，包括機器人、重生和移動平台；切到背景也一樣。
- client 的 import 改成相對路徑（`./shared/`、`./vendor/`），伺服器加上 `/server/room.js` 和 `/tuning.json` 兩個路徑。
- `Web/build-offline.js` 會打包出 `Web/dist-offline/`：
  - 靜態網站用的 `index.html`。
  - 給 claude.ai 頁面用的 `page.html`，模型改成 base64 文字檔。
- 已發布：https://claude.ai/artifact/4msRrrkbho9VGMLkTkqtUt（私人頁面）。
- 用 Playwright 驗證：
  - 靜態版單人練習可以開打，Candy 地圖用 base64 也能載入。
  - 暫停 10 秒不會被打死，按繼續之後正常進行。
  - 線上版開房間正常。
- `npm test` 全部通過：119 項、結算測試、伺服器 31 項。

### 待辦
- claude.ai 頁面的實際畫面要請使用者確認，我這邊沒有登入沒辦法開。
- 手機在 claude.ai App 裡可能沒辦法全螢幕。

## 2026-11-27 槍枝建模（Gemini 參考圖 → sub agent 建模）、地圖改成低多邊形

### 已完成
- 使用者的要求：
  - 槍要建模，美術風格參考 Shell Shockers。
  - 用多位 sub agent 合作。
  - 先用 Gemini 產生參考圖，再照圖建模。
- 參考圖：
  - GEMINI_API_KEY 沒有設定。使用者選擇改用自己的 Chrome，在 gemini.google.com 產生。
  - 11 張多視圖參考圖放在 `Tools/Art/Refs/Gun_<id>_sheet.jpg`。
  - 下載時出過錯：腳本把使用者 Downloads 裡一張舊的 Gemini 圖移進專案。已經搬回 `D:\Downloads\Gemini_Generated_Image_原檔名遺失_20260405.png`，原本的檔名沒能救回。
  - 腳本已改成只抓 2 分鐘內新下載的檔案。
- 建模流程（`Tools/Art/guns/`）：
  - `gun_lib.py` 是低多邊形工具函式。主要的 `profile` 是把側面輪廓沿 Y 擠出，另外有 `tube`、`box`、`ring` 等。
  - `build_guns.py` 負責建模、無視窗渲染預覽（`preview/`）和匯出。
  - 槍的規格：原點在握把、+X 是槍口、槍膛高度 z = 0.035，匯出時會加上槍口標記 `SM_Gun_<id>_Muzzle`。
  - `STYLE.md` 是風格規則和規格表，美術總監在最後補了慣例和程式片段。
- 分工：
  - 美術總監負責步槍 1、手槍 1，並定下風格基準。
  - 三位 builder 各做 3 把。
  - 第一輪做完，美術總監再審一次。
  - 參考圖出來之後，四位依參考圖重做。
- 匯出：`--all` 輸出 `Web/client/models/Guns.glb`（1 MB）和 `Tools/Art/FBX/Guns/SM_Gun_<id>.fbx`，每把 724–1476 個三角形。
- `render.js`：
  - 槍口位置改讀模型裡的槍口標記。
  - 槍的材質和地圖物件相同，都是頂點色。
  - 第一人稱改成真實尺寸的位置，開鏡時依槍的上緣（準星或瞄準鏡）高度對準。
- 地圖改成低多邊形風格。使用者的決定是：
  - 只改外觀，配置不動。
  - 保留原本 5 個主題。
  - 參考圖要等另一個 Claude 用完螢幕再用 Gemini 做。
- `candy_lib.py` 新增 `LOWPOLY`（預設開啟；設 `BAS_ART_STYLE=smooth` 可還原）：
  - 倒角只切一刀。
  - 圓的東西段數變少。
  - 全部平面著色，每個面只有一個顏色。
- 87 個地圖物件全部重建，並匯出網頁版 GLB（Candy 從 10 MB 降到 5.9 MB）。
  - 原本的 FBX 備份在 `Tools/Art/FBX_candy_style_backup/`。
- 新增 `Tools/Art/preview_props.py`，在背景渲染每個主題的物件總覽圖（`Tools/Art/preview/props_<Theme>.png`）。
- `server_test` 的「被殺的角色會重生」偶爾失敗，原因是時序：最後幾次擊殺還沒等到重生就檢查了。已改成先等重生再檢查。
- 離線版已重新打包並發布成第 2 版（同一個連結）。

### 待辦
- 使用者通知螢幕空出來之後：
  - 用 Gemini 為 5 張地圖產生低多邊形參考圖。
  - 照圖調整顏色和比例（可以分給 sub agent）。
  - 在遊戲裡實際看效果。
- Unreal 版還沒換上：
  - 槍和新地圖要重跑 `Tools/ImportArt.bat`（槍的 FBX 在 `FBX/Guns`，匯入腳本還沒加上）。
  - 槍的系統還沒移植。
- 角色模型（Gemini 參考圖 → 建模）還沒做。

## 2026-11-27 畫牆操作、血量、轉頭速度、機器人強度（使用者要求）

- 畫牆：
  - 標記點距離從 1.5 m 改成 5 m（`WallDrawDistance=500`），轉小角度就能畫出大牆。
  - 牆框限制在畫面內：第一個角最多離準星約 90% 半個視野。
  - 預覽更清楚：牆面不透明度 0.5，加上白色外框，紅色表示太小；準星下方顯示「牆 寬 × 高 公尺」。
  - 按住畫牆（右鍵或手機的畫牆鍵）、轉頭拉大小、放開就生成。快速點一下則維持舊玩法：再點一次才生成。
  - 手機的畫牆鍵可以按住拖動，順便轉頭。
- 機器人畫牆的角度改成依 `WallDrawDistance` 計算，約 3 m 寬、從眼睛上方 0.6 m 到接近地面。
- 血量 100 → 500。
- 轉頭速度 2 倍：`MouseSensitivity` 2.0、`TouchLookSensitivity` 0.30。
- 機器人大幅弱化：反應 1.0 秒、誤差 8°、轉身 120°/秒、打頭機率 2%。
  - 使用者原本說參考三角洲行動的人機，但我無法查證實際數值，所以讓使用者從我提的選項裡挑。
- Unreal 版讀同一份 ini，數值會一起改；畫牆的「按住放開」和畫面內限制還沒移植到 Unreal。
- 伺服器新增環境變數 `BAS_TEST_TUNING`（JSON），讓自動測試可以覆蓋數值。`server_test` 用舊的血量和機器人數值，這樣 25 秒內一定打得完。
- 測試全部通過。家用伺服器已重新啟動；離線版已發布第 3 版。

## 2026-11-27 畫牆重做：第二點永遠在準星上（3 位 agent 交叉討論）

- 使用者反映三個問題：
  - 沒有「拉到畫面上的點」的感覺。
  - 看不到半透明預覽。
  - 要求不管怎麼轉，牆一定從第一點連到準星上的第二點。
- 三位 agent 各自從幾何、預覽渲染、操作手感分析，再互相審查：
  - 原因 1：第二點取的是 5 m 球面上的點，再壓到牆的平面上，所以會偏離準星（轉 30° 偏約 100 px）；另外有畫面範圍的限制。
  - 原因 2：預覽是淡藍色、0.5 不透明，又經過色調映射，在近白色的天空和霧裡幾乎看不見；外框只有 1 px；只往左右拉時高度是 0，預覽直接被隱藏。
  - 討論結果是 2 比 1 支持「對角線跟著走」。使用者同意：
    - 對角線跟著走（取代規格中「牆正對第一下方向」）。
    - 兩個點都會吸附在 5 公尺內的表面上。
    - 不另外設尺寸上限，最大約 2D = 10 m。
- 實作（`shared/character.js`）：
  - `aimPoint()`：準星射線在 `WallDrawDistance` 內碰到的第一個表面；沒碰到就取 D 遠的點。自己目前的牆會略過。
  - A 在按下時固定在世界中；B 每一格都是 `aimPoint()`。
  - 牆是以 A→B 為對角線的直立長方形，寬度沿著水平的 A→B 方向。
  - 放開時如果牆有效就生成，否則繼續畫（點一下、再點一下的玩法仍可用）。
  - 畫牆中蹲下會延後到畫完才生效，避免眼睛高度改變讓角偏離準星。
- 伺服器：邊長上限改成 2D+20；距離檢查改成 |c−e|² + (sx²+sy²)/4 ≤ (D+150)²，也就是兩個角都在範圍內。
- 機器人：畫牆距離取 min(D, 0.6 × 與攻擊者的距離)，用 `C.drawDistance`，避免牆生在攻擊者背後。
- 預覽（`client/render.js`）：
  - 飽和藍、30% 透明的填色，不受色調映射和霧影響，畫在最上層。
  - 外框是 LineSegments2：3.5 px 亮藍線，外圍有 7 px 深色光暈。
  - A 點是實心點，B 點是圓圈，大小固定、不隨距離縮放。
  - 牆太小時整個變紅。
- 驗證：
  - node 測試：轉到 179° 時，B 和準星的角度誤差是 0.0000°。
  - 看地板按下時，A 會吸在地板上（z ≈ 1 cm）。
  - 全部測試通過。
- 還沒做：沒有用瀏覽器實際看過預覽效果（等螢幕空出來，或請使用者回報）；Unreal 版還沒移植。
- 離線版已發布第 4 版，家用伺服器已重新啟動。

## 2026-11-28 畫牆改成立方體

- 使用者要求把畫牆改成立方體：第一點是左上角，第二點是靠近玩家的右下角。使用者決定：
  - 方塊正對按下時面向的方向。
  - 可以站上去。
  - 取代原本的薄片牆。
- `character.js`：
  - `beginDraw` 記下 A 點，以及按下時的朝向 F、R、yaw。
  - `drawRect` 的大小：寬＝沿 R 的差、高＝z 差、厚＝沿 F 的差（至少 `WallThickness` 3 cm），中心＝A、B 的中點。
  - B 仍然永遠在準星上，並會吸附表面。
- 方塊可以站：`World.setWall` 不再設 `walkable:false`。
- 伺服器：
  - 收下 `th`（厚度），三個邊都不能超過 2D+20。
  - 距離檢查把厚度也算進對角線。
  - 推開重疊的玩家時，距離改用方塊厚度計算。
- 預覽改成方塊的 12 條邊，加上半透明的方塊填色；準星下方顯示「寬 × 高 × 厚」。
- 測試：
  - `run.js` 原本的「牆上不能站」改成「可以站在方塊上」。
  - node 檢查：寬 1.3 × 高 2.3 × 厚 3.1 m，B 和準星的誤差為 0，玩家可以站在方塊頂。
  - 全部測試通過。
- 機器人沿用原本取點的角度，自然會畫出有厚度的方塊。
- Unreal 版還沒移植。

## 2026-11-28 推上 GitHub

- 倉庫：https://github.com/thortsui/Build-and-shoot （分支 `main`）。
- 使用這台電腦 Git Credential Manager 已存的 GitHub 登入（帳號 thortsui），不需要 `gh auth login`；之後直接 `git push` 就可以。
- 第一個 commit（293 個檔案）接在倉庫原本的「Initial commit」（只有 README）之後，README 換成本專案的版本。
- commit 作者設成 `thortsui <thortsui@users.noreply.github.com>`（只設在這個 repo），個人 email 不會公開。
- `.gitignore` 另外排除了可以重新產生的美術輸出：`Tools/Art/FBX_candy_style_backup/`、`Tools/Art/preview/`、`Tools/Art/guns/preview/`。

## 2026-11-28 各專案的 GitHub 連結整理、工作區共用規則

- 使用者要求：
  - 每個上了 GitHub 的專案，標題正下方都要有遊戲連結，範例是 Mobile-shooting-game。
  - README 一定要寫修改紀錄。
- 範圍：thortsui 名下的 Build-and-shoot、chess、words-memorized-game、Mobile-shooting-game。
  - Minecraft-helper、gamer-AI 使用者說不動。
  - 其他資料夾裡的是別人的工具（MCP、ComfyUI），不處理。
- README：
  - chess、words-memorized-game 的標題下加了「🎮 立即遊玩」；words 標題後面補上遊戲名稱「單字魂」。
  - 三個專案（含本專案）的 README 最後都新增「修改紀錄（由 Claude 協助修改）」。
- 倉庫 Website 欄位（GitHub 頁面上標題正下方的 🔗）：使用者執行 `gh auth login` 後，用 `gh repo edit --homepage` 設定：
  - chess、words-memorized-game：各自的 GitHub Pages 網址。
  - Build-and-shoot：claude.ai 私人單人練習連結（使用者選擇不開 GitHub Pages）。
- Mobile-shooting-game：
  - 倉庫已改名，網頁 https://thortsui.github.io/Mobile-shooting-game/ 正常。
  - 它的 README 裡「立即遊玩」還是舊名稱 `Moblie-...`，會 404。
  - 那個專案停在 feature 分支，還有沒提交的改動，可能有別的 Claude 在用，所以沒動，只告訴使用者。
- 新增 `D:\Documents\ThorWorkSpace\CLAUDE.md`（所有子專案都會讀到）：
  - 回答和 commit 訊息一律繁體中文。
  - 上 GitHub 的專案要設 Website 欄位，README 標題下要放「立即遊玩」。
  - README 必須寫修改紀錄。
  - push 用電腦已存的登入；只提交自己改的檔案。
- `gh` 已登入 thortsui（存在 keyring），之後不用再登入。

### 目前整體待辦（下次開始時看這裡）
- 地圖：用 Gemini 為 5 張地圖產生低多邊形參考圖，再照圖調整。需要用到螢幕和 Chrome，要先問使用者螢幕是否空著。
- 在瀏覽器實際確認：最終 11 把槍的第一人稱和開鏡、方塊式畫牆的預覽效果。
- Unreal 版要移植：槍、新地圖、方塊畫牆、按住放開操作、血量和機器人數值（ini 已共用）。
- 角色模型：Gemini 參考圖 → 建模。
- 手機槍戰 README 裡的舊名稱連結：等使用者決定要不要改。

## 2026-11-28 地圖外觀升級（依 Gemini 參考圖）

- 參考圖：`Tools/Art/Refs/map_<Theme>.png`（原創風格，不抄任何品牌造型或標誌）。
- 規則沿用：配置、碰撞、重生點、移動平台都不動，只改外觀；低多邊形、一面一色；不開 Nanite。
- `candy_lib.py` 新增 `sweep`（沿折線拉管子，拐杖糖、繩子、棕櫚樹幹、管線）、`ico`（多面體雲、石頭、雪堆）、`crystal`（冰晶）、`paint_faces`、`box`。
- 各主題：
  - 糖果：拐杖糖圍欄（鉤子露在牆上）、蛋糕改成金黃海綿＋白糖霜滴落、四角改成全麥餅乾夾層台、鬆餅格斜坡、螺旋棒棒糖、軟糖改成可染色（每顆不同顏色）、多面體雲。
  - 玩具：蠟筆排成的圍欄、地墊四色象限、平台改成多色積木磚（一般圓柱凸點、無商標）、房間牆加窗戶；場外加玩具車、陀螺、齒輪、娃娃屋。
  - 冰雪：冰磚＋雪堆＋冰刺圍欄、冰磚平台、青綠冰晶簇、雪松、雪人手臂；場外加雪石、木造瞭望台。
  - 海灘：繩索圍欄（看得到海）、木板救生塔＋救生圈、雉堞沙堡、新棕櫚葉；場外加石頭、高腳木屋、木箱木桶、漂流木。
  - 工廠：磚牆＋鐵絲網圍欄、水泥地（髒污、每塊轉向不同）、生鏽斜坡＋警示條紋、綠色鍋爐、紅磚廠房；場外加綠色儲槽、棧板。
- `maps.js`：只改地板顏色、外圍地面顏色、`look`（光、霧、天空）、雲的顏色，加上純裝飾物件。新增 `scatterOut()`，保證裝飾物不會擺進場內。
- 驗證：
  - 新舊 `maps.js` 的碰撞方塊、圓柱、移動平台、probe、重生點逐一比對，完全相同。`npm test` 全過。
  - GLB：Candy 5.94→1.82 MB、Toy 1.40→1.17、Ice 0.46→0.42、Beach 0.74→0.60、Factory 1.54→1.34（主要是糖粒改成小方塊、減少水滴數）。
  - Playwright 截圖（前後對照與實際遊戲畫面）放在 `Tools/Art/preview/map_shots/`（不進 git）。
- 還沒做：Unreal 版要重跑 `Tools/ImportArt.bat` 才會換上新模型；`BASArenaThemes.cpp` 的地板顏色和光線還是舊的（新的裝飾物件也還沒放進 Unreal）。離線版還沒重新打包發布。


## 2026-11-28 人物重做＋動畫、瞄準切換、設定（按鍵自訂）、地圖參考圖

- 使用者決定：
  - 瞄準按一下切換。衝刺和畫牆時暫停，結束後自動恢復；只有死亡才取消。
  - 設定：手機拖位置和大小，電腦改鍵位。
  - 人物採低多邊形軍人。
  - 可以用 Gemini。
- Gemini 參考圖（在使用者的 Chrome 操作，新分頁、用完關閉）：
  - 存成 `Tools/Art/refs/character_soldier.png` 和 `map_<Theme>.png`。
  - 存檔方法：用 JS 把 blob 圖放大到整個視窗，再用 zoom 截圖存檔。Gemini 的 CSP 擋住 POST 到 localhost，blob 也不能用 fetch。
  - 同一個對話連續生太多張圖，Gemini 會出錯；開新對話就好。
- 瞄準與設定：
  - `shared/character.js`：新增 `inputToggleAim`、`canAim`、`aimPaused`。
  - `client/input.js` 改成查按鍵對照表，存在 localStorage `bas_keys_v1`；手機配置存在 `bas_touch_layout_v1`。
  - 新檔 `client/settings.js`；右上角齒輪，暫停畫面也有「設定」按鈕。
  - 注意：重新綁定某個動作後，它只剩一個按鍵，例如 Q 和中鍵兩個預設按鍵都會被取代。
- 人物：
  - 新檔 `client/avatar.js`：15 根骨頭的 SkinnedMesh，平面著色。手臂、腿都用 2-bone IK，左手位置依每把槍的護木計算。
  - 動畫：步伐相位連續、步幅依速度變；狀態切換用臨界阻尼彈簧。第一人稱有雙手持槍和相關動作。
  - `'st'` 多送 `rl`（換彈進度）、`sp`（衝刺）；伺服器快照多帶 `v`、`g`、`sp`、`rl`，機器人也有動畫。
  - 除錯檢視頁：`client/avatar_test.html`，例如 `?view=tp&modes=idle,walk,run,sprint`、`?view=fp&fp=reload`。
- 測試全部通過；`build-offline.js` 正常。
- 離線版的 artifact 重新發布被自動權限擋下，要等使用者同意後再發布：`Web/dist-offline/page.html`，`files` 列出所有檔案，`avatar_test.*` 不要放。

### 待辦
- 重新發布單人練習連結。
- 地圖 agent 的建議：粉彩地板偏白，可以把 `HemisphereLight` 強度降到約 0.4 × skyIntensity，或改用 `NeutralToneMapping`，要實際比較過再決定。
- 人物可以再調：
  - 被打中的反應（伺服器沒有廣播誰被打中）。
  - 換彈時手上沒有彈匣模型。
  - 霰彈槍的左手要伸很長。
  - 角色偏瘦長。
- 還沒實測：手機效能（8 個角色）、真人連線對戰。
- Unreal 版要移植：人物、瞄準切換、按鍵設定，以及新地圖（重跑 `Tools/ImportArt.bat`、地板顏色和光線、靠染色的白色物件）。
