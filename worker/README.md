# 羅斯福路即時路口 CCTV 代理（Cloudflare Worker）

這支 Cloudflare Worker 負責安全保管交通部 **TDX API** 的 `Client ID / Secret`，並替 GitHub Pages 靜態前端提供具備 CORS 標頭的羅斯福路沿線即時路口監視器快照（免費額度每天 100,000 次請求，免綁信用卡）。

## 部署只要 3 步（約 3 分鐘）

### 1. 取得免費 TDX 金鑰
前往 [交通部 TDX 運輸資料流通服務平臺](https://tdx.transportdata.tw/) 免費註冊會員，於會員中心建立 API 金鑰，複製 **`Client ID`** 與 **`Client Secret`**。

### 2. 部署 Cloudflare Worker 並設定金鑰
在專案的 `worker/` 目錄下執行：

```bash
cd worker
npx wrangler login
npx wrangler secret put TDX_CLIENT_ID
npx wrangler secret put TDX_CLIENT_SECRET
npx wrangler deploy
```

部署完成後，終端機會顯示你的免費 Worker 網址，例如：
```text
https://roosevelt-cctv-proxy.<你的帳號>.workers.dev
```

### 3. 連結到羅斯福路美食街網頁
- **方式 A（全體訪客直接生效）**：將網址貼到專案 `js/core/cctv.js` 的 `DEFAULT_CCTV_WORKER_URL` 並 `git push`。
- **方式 B（自己先測試）**：直接在網頁點任一捷運站地標的 `📹` 按鈕 → 展開「⚙ 連結我的 Cloudflare Worker」貼上網址即可立刻生效！
