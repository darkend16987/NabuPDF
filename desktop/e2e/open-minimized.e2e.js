"use strict";

// BI-149 — MỞ FILE KHI CỬA SỔ ĐANG THU NHỎ, trong APP ELECTRON THẬT.
//
// Lỗi đã sửa: đang thu nhỏ thì getContentBounds() = 0×0, tab mới (và cả thanh tab) bị xếp vào khung 0×0; khôi phục cửa sổ
// không phát `resize`, nên cửa sổ hiện lên chỉ còn nền xanh đen cho tới khi người dùng kéo đổi kích thước.
//
// Cửa sổ được thu nhỏ / phóng to / khôi phục bằng Win32 ShowWindow (đúng thứ taskbar làm), file được mở bằng cách khởi chạy
// tiến trình thứ hai (đúng thứ Explorer làm khi bấm đúp) hoặc `openPaths`. Đo khung bằng innerWidth/innerHeight của CHÍNH
// renderer: view 0×0 thì hai số đó là 0.
//
// Chạy:  cd desktop ; npm run e2e -- open-minimized      (Windows; không cần sidecar)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { launch } = require("./lib/app-driver");
const { makePdf } = require("./lib/fixtures");

if (process.platform !== "win32") {
  console.log("BỎ QUA: chỉ chạy trên Windows.");
  process.exit(2);
}

const failures = [];
const expect = (cond, msg) => {
  console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`);
  if (!cond) failures.push(msg);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SW = { maximize: 3, minimize: 6, restore: 9 };
// Trả "min" | "max" | "normal" SAU khi làm lệnh.
function showWindow(pid, how) {
  const ps =
    `Add-Type -Name W -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h,int c);` +
    `[DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr h);[DllImport("user32.dll")] public static extern bool IsZoomed(System.IntPtr h);';` +
    `$h=(Get-Process -Id ${pid}).MainWindowHandle; if($h -eq 0){'no-window';exit};` +
    (how ? `[void][N.W]::ShowWindow($h,${SW[how]}); Start-Sleep -Milliseconds 600;` : "") +
    `if([N.W]::IsIconic($h)){'min'}elseif([N.W]::IsZoomed($h)){'max'}else{'normal'}`;
  return execFileSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", timeout: 30000 }).trim();
}

(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-e2e-min-"));
  let app = null;
  try {
    app = await launch();
    const p0 = await app.ready({ sidecar: false });
    const pid = app.child.pid;

    // Khung tài liệu của tab đang chọn phải có kích thước thật, và trang phải được vẽ. (KHÔNG đo thanh tab ở đây: renderer cũ bị
    // ép về 0×0 vẫn báo innerWidth/innerHeight cũ, nên phép đo đó không bao giờ đỏ — `test/tabs-minimized.test.js` lo phần đó.)
    const check = async (name, label) => {
      let page = null;
      try {
        page = await app.pageByName(name, { timeout: 12000 });
      } catch (_) {
        /* báo SAI bên dưới */
      }
      if (!page) return expect(false, `${label}: tab "${name}" có nạp file`);
      await sleep(1200);
      const size = "({ w: innerWidth, h: innerHeight })";
      const doc = await page.eval(size);
      expect(doc.w > 300 && doc.h > 300, `${label}: khung PDF có kích thước thật (${doc.w}×${doc.h})`);
      const drawn = await page.eval(
        `Promise.race([new Promise((r) => setTimeout(() => r(false), 6000)), (async () => {
           for (;;) { const m = (state.pageMetas || [])[0];
             if (document.getElementById("empty-state").style.display === "none" && m && m.canvas && m.canvas.width > 0) return true;
             await new Promise((r) => setTimeout(r, 150)); } })()])`,
      );
      expect(drawn, `${label}: trang đã được vẽ`);
    };
    const pdf = async (name) => {
      const f = path.join(work, name);
      fs.writeFileSync(f, await makePdf(2));
      return f;
    };

    console.log("1. Cửa sổ thường → thu nhỏ → bấm đúp file trong Explorer");
    let f = await pdf("thuong.pdf");
    expect(showWindow(pid, "minimize") === "min", "điều kiện: cửa sổ đang thu nhỏ");
    app.openFromExplorer(f);
    await sleep(2500);
    expect(showWindow(pid) !== "min", "cửa sổ tự bật lên");
    await check("thuong.pdf", "thường");

    console.log("2. Cửa sổ PHÓNG TO → thu nhỏ → bấm đúp file");
    f = await pdf("phongto.pdf");
    expect(showWindow(pid, "maximize") === "max", "điều kiện: cửa sổ đang phóng to");
    expect(showWindow(pid, "minimize") === "min", "điều kiện: cửa sổ đang thu nhỏ");
    app.openFromExplorer(f);
    await sleep(2500);
    expect(showWindow(pid) === "max", "cửa sổ bật lên và VẪN phóng to");
    await check("phongto.pdf", "phóng to");
    expect(showWindow(pid, "restore") === "normal", "điều kiện: trả cửa sổ về cỡ thường");

    console.log("3. Tab được tạo khi đang thu nhỏ, người dùng khôi phục từ taskbar");
    f = await pdf("taskbar.pdf");
    expect(showWindow(pid, "minimize") === "min", "điều kiện: cửa sổ đang thu nhỏ");
    await p0.eval(`window.desktop.openPaths(${JSON.stringify([f])}, false)`);
    await sleep(800);
    expect(showWindow(pid, "restore") === "normal", "điều kiện: đã khôi phục");
    await check("taskbar.pdf", "taskbar");

    console.log("4. Đối chứng: thu nhỏ rồi khôi phục, không mở gì");
    expect(showWindow(pid, "minimize") === "min", "điều kiện: cửa sổ đang thu nhỏ");
    expect(showWindow(pid, "restore") === "normal", "điều kiện: đã khôi phục");
    await check("taskbar.pdf", "đối chứng");
  } catch (e) {
    failures.push(e.message);
    console.error("LỖI:", e.stack || e);
  } finally {
    if (app) await app.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(failures.length ? `\n${failures.length} HỎNG` : "\nĐẠT");
  process.exit(failures.length ? 1 : 0);
})();
