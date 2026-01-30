# Skipera Extension

Chrome extension để tự động hoàn thành videos và reading materials trên Coursera.

Dựa trên [skipera](https://github.com/serv0id/skipera) by serv0id.

## Tính năng

- ✅ **Siêu nhanh** - Batch processing 5 items cùng lúc (38 items trong ~15-20s)
- ✅ **Auto-load course info** - Tự động load thông tin khóa học khi mở popup
- ✅ **Auto-start mode** - Tự động bắt đầu xử lý khi mở popup (tùy chọn)
- ✅ **Auto-skip discussions** - Tự động bỏ qua ungraded assignments
- ✅ Tự động lấy cookies từ browser (không cần config thủ công)
- ✅ Tự động detect course slug từ URL
- ✅ Hoàn thành videos (bao gồm cả video không skip được)
- ✅ Hoàn thành reading materials (supplements)
- ✅ UI hiện đại với React
- ✅ Hiển thị progress realtime
- ⏳ LLM integration cho graded assignments (coming soon)

## Cài đặt

### Development

1. Cài đặt dependencies:
```bash
npm install
```

2. Build extension:
```bash
npm run build
```

3. Load extension vào Chrome:
   - Mở `chrome://extensions/`
   - Bật "Developer mode"
   - Click "Load unpacked"
   - Chọn thư mục `dist`

### Sử dụng

1. Đăng nhập vào Coursera
2. Vào trang course bạn muốn hoàn thành (ví dụ: `https://www.coursera.org/learn/introduction-psychology/home/module/1`)
3. Click vào icon extension
4. **Extension sẽ tự động:**
   - Detect course slug từ URL
   - Load course info
   - Hiển thị số lượng videos, readings, assignments
5. Click "Start Auto-Complete" để bắt đầu

**Chế độ Auto-Start:**
- Bật checkbox "🚀 Auto-start processing when popup opens"
- Lần sau mở popup, extension sẽ tự động bắt đầu xử lý luôn (không cần click nút)

## Cấu trúc Project

```
skipera-extension/
├── manifest.json           # Chrome extension manifest
├── src/
│   ├── api/
│   │   ├── config.ts       # API configuration
│   │   ├── types.ts        # TypeScript types
│   │   ├── skipera.ts      # Main Skipera class
│   │   ├── watcher.ts      # Video watcher
│   │   └── reader.ts       # Reading completion
│   ├── background/
│   │   └── index.ts        # Service worker
│   ├── content/
│   │   └── index.ts        # Content script
│   └── popup/
│       ├── index.html
│       ├── main.tsx
│       └── App.tsx         # Popup UI
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## API Methods

### Skipera Class

- `getUserId()` - Lấy user ID từ Coursera API
- `getCourseInfo()` - Lấy thông tin course và danh sách items
- `getVideoMetadata(itemId)` - Lấy metadata của video
- `watchItem(item, metadata)` - Đánh dấu video đã xem
- `readItem(itemId)` - Đánh dấu reading material đã đọc
- `processCourse()` - Tự động xử lý toàn bộ course

### Watcher Class

- `watchItem()` - Xử lý video (skip hoặc watch đầy đủ)
- `startItem()` - Bắt đầu xem video
- `endItem()` - Kết thúc xem video
- `updateProgress()` - Cập nhật progress

### Reader Class

- `readItem()` - Đánh dấu reading đã hoàn thành

## Lưu ý

- Extension cần quyền truy cập cookies của Coursera
- Cookie `CAUTH` là bắt buộc để xác thực
- Chỉ hoạt động với videos và reading materials
- Assignments (graded) cần LLM integration (chưa implement)

## Troubleshooting

### Lỗi "Course not found"

1. **Kiểm tra đã đăng nhập Coursera chưa**
2. **Mở Console để xem logs:**
   - Mở trang Coursera course
   - Nhấn `F12` → tab Console
   - Tìm logs có prefix `[Skipera]`
3. **Xem API response:**
   - Kiểm tra `[Skipera] getCourseInfo response:` trong console
   - Nếu có lỗi 401/403 → chưa đăng nhập hoặc session hết hạn

### Lỗi "Could not authenticate"

1. **Đảm bảo đang ở trên trang Coursera**
2. **Reload trang Coursera (F5)**
3. **Reload extension:**
   - Vào `chrome://extensions/`
   - Click reload trên Skipera
4. **Kiểm tra cookies:**
   - F12 → Application → Cookies → coursera.org
   - Phải có `CAUTH` và `CSRF3-Token`

### Lỗi "Content script not ready"

1. **Reload trang Coursera**
2. **Đợi trang load xong**
3. **Kiểm tra badge "Skipera Ready" ở góc dưới màn hình**

### Debug chi tiết

Xem file `DEBUG.md` để biết cách debug chi tiết hơn.

## Tech Stack

- Vite
- TypeScript
- React
- Chrome Extension Manifest V3
- @crxjs/vite-plugin

## License

MIT
