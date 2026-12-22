"use strict";

// BI-150 — Ổ ĐĨA CHẬM / FILE BỊ KHOÁ: tab không bao giờ được im lặng nằm trống, trong APP ELECTRON THẬT.
//
//   1. ổ chậm: `fs.promises.stat` của tiến trình main bị làm chậm 4,5 s (NODE_OPTIONS --require, chỉ với file tên "cham*") ⇒ hiện
//      "Đang đọc file…", rồi TỰ mở. Mã cũ bỏ cuộc im lặng ở 3 s.
//   2. file bị chương trình khác khoá THẬT (FileShare.None) rồi nhả ⇒ tự mở.
//   3. file bị khoá mãi ⇒ báo lý do + nút Thử lại; nhả khoá, bấm nút ⇒ mở được.
//   4. file không còn trên đĩa ⇒ báo lý do.
//   5. đang chờ ổ chậm mà người dùng mở file khác vào tab đó ⇒ file sau mở ngay, file chậm không chen vào.
//   6. đang chờ mà tab nhận tài liệu không qua main (kết quả gộp, `loadBytes`) ⇒ file chậm về muộn chỉ được MỜI mở, không đè lên.
//
// Chạy:  cd desktop ; npm run e2e -- open-slow      (Windows; không cần sidecar)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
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

// Giữ khoá độc quyền trên `file` cho tới khi gọi hàm trả về.
async function lock(file) {
  const ps = `$f=[IO.File]::Open('${file}','Open','Read','None'); 'LOCKED'; [void][Console]::In.ReadLine(); $f.Close()`;
  const child = spawn("powershell", ["-NoProfile", "-Command", ps], { stdio: ["pipe", "pipe", "ignore"] });
  await new Promise((resolve, reject) => {
    child.stdout.on("data", (d) => /LOCKED/.test(String(d)) && resolve());
    child.once("exit", () => reject(new Error("không khoá được " + file)));
  });
  return () => new Promise((r) => { child.removeAllListeners("exit"); child.once("exit", r); child.stdin.end("\n"); });
}

// Những gì tab trống đang nói với người dùng (chỉ chữ thật sự nhìn thấy).
const SAYS = `(() => { const b = document.getElementById("open-status");
  if (!b || !b.offsetParent) return null;
  return [...b.querySelectorAll("h2,p,button")].filter((e) => e.offsetParent && !e.querySelector("button")).map((e) => e.textContent.trim()).join(" | "); })()`;

(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-e2e-slow-"));
  const patch = path.join(work, "slow-stat.js");
  fs.writeFileSync(
    patch,
    `const p = require("fs").promises, stat = p.stat;
     p.stat = async (f, ...a) => { if (/cham[^\\\\/]*\\.pdf$/.test(String(f))) await new Promise((r) => setTimeout(r, 4500)); return stat.call(p, f, ...a); };`,
  );
  const pdf = async (name) => {
    const f = path.join(work, name);
    fs.writeFileSync(f, await makePdf(2));
    return f;
  };
  let app = null;
  const releases = [];
  try {
    app = await launch({ env: { NODE_OPTIONS: `--require ${patch.replace(/\\/g, "/")}` } });
    const p0 = await app.ready({ sidecar: false });
    // Mỗi ca một tab trống mới: ca đầu dùng tab sẵn có, các ca sau mở file bằng `openPaths` (tab mới).
    const open = (f, fill) => p0.eval(`window.desktop.openPaths(${JSON.stringify([f])}, ${!!fill})`);
    // Page của tab đang nói về / đang giữ file `name`.
    const tabOf = async (name) => {
      const t0 = Date.now();
      while (Date.now() - t0 < 6000) {
        for (let i = 0; i < (await app.targets("doc")).length; i++) {
          const p = await app.page(i).catch(() => null);
          const hit = p && (await p.eval(`((document.getElementById("open-status-name") || {}).textContent === ${JSON.stringify(name)}) || (typeof state !== "undefined" && state.name === ${JSON.stringify(name)})`).catch(() => false));
          if (hit) return p;
        }
        await sleep(150);
      }
      throw new Error(`không tab nào nói gì về "${name}" (tab im lặng nằm trống)`);
    };
    const opened = (p, name) => p.waitFor(`!!state.bytes && state.name === ${JSON.stringify(name)} && document.getElementById("empty-state").style.display === "none"`, { timeout: 9000 }).then(() => true, () => false);
    const step = async (label, fn) => {
      console.log(label);
      try {
        await fn();
      } catch (e) {
        expect(false, e.message);
      }
    };

    await step("1. Ổ đĩa mất 4,5 s mới trả lời", async () => {
      await open(await pdf("cham1.pdf"), true);
      const says = await p0.waitFor(SAYS, { timeout: 4000 });
      expect(/Đang đọc file….*cham1\.pdf.*tự mở/.test(says) && !/Thử lại|Mở một file/.test(says), `tab nói đang chờ: ${says}`);
      expect(await opened(p0, "cham1.pdf"), "tự mở khi ổ đĩa trả lời");
      expect((await p0.eval(SAYS)) === null, "dòng chờ biến mất");
    });

    await step("2. File bị khoá 2 s rồi nhả", async () => {
      const f = await pdf("khoa-ngan.pdf");
      const release = await lock(f);
      releases.push(release);
      await open(f);
      const p = await tabOf("khoa-ngan.pdf");
      await sleep(1000);
      await release();
      expect(await opened(p, "khoa-ngan.pdf"), "tự mở sau khi chương trình kia nhả file");
    });

    await step("3. File bị khoá mãi → báo lý do → Thử lại", async () => {
      const f = await pdf("khoa-lau.pdf");
      const release = await lock(f);
      releases.push(release);
      await open(f);
      const p = await tabOf("khoa-lau.pdf");
      const says = await p.waitFor(`(() => { const s = ${SAYS}; return s && /Thử lại/.test(s) ? s : null; })()`, { timeout: 9000 });
      expect(/Chưa mở được file.*khoa-lau\.pdf.*chương trình khác giữ/.test(says), `báo lý do: ${says}`);
      await release();
      await p.click("#open-retry");
      expect(await opened(p, "khoa-lau.pdf"), "bấm Thử lại thì mở được, ngay trong tab đó");
    });

    await step("4. File không còn trên đĩa", async () => {
      await open(path.join(work, "da-xoa.pdf"));
      const p = await tabOf("da-xoa.pdf");
      const says = await p.eval(SAYS);
      expect(/Chưa mở được file.*da-xoa\.pdf.*Không còn thấy file/.test(says), `báo lý do: ${says}`);

      console.log("5. Đang chờ ổ chậm thì mở file khác vào cùng tab");
      const slow = await pdf("cham2.pdf");
      const fast = await pdf("nhanh.pdf");
      await p.eval(`window.desktop.openPaths(${JSON.stringify([slow])}, true)`);
      await p.waitFor(`document.getElementById("open-status-name").textContent === "cham2.pdf"`, { timeout: 4000 });
      const t0 = Date.now();
      await p.eval(`window.desktop.openPaths(${JSON.stringify([fast])}, true)`);
      expect((await opened(p, "nhanh.pdf")) && Date.now() - t0 < 3000, `file sau mở ngay, không xếp hàng sau ổ chậm (${Date.now() - t0} ms)`);
      await sleep(4500);
      expect((await p.eval("state.name")) === "nhanh.pdf", "file chậm về muộn không thay tài liệu đang xem");
    });

    await step("6. Đang chờ thì tab nhận một tài liệu khác không qua main", async () => {
      await open(await pdf("cham3.pdf"));
      const p = await tabOf("cham3.pdf");
      if (process.env.E2E_SHOT) await p.screenshot(process.env.E2E_SHOT);
      await app.openPdf(await makePdf(1), "gop.pdf", { page: p });
      const said = await p.waitFor(`(() => { const s = document.getElementById("toast").textContent; return /cham3/.test(s) ? s : null; })()`, { timeout: 8000 });
      expect(/Mở trong tab mới/.test(said), `mời mở, không im lặng: ${said}`);
      expect((await p.eval("state.name")) === "gop.pdf", "tài liệu đang có trong tab còn nguyên");
    });
  } catch (e) {
    failures.push(e.message);
    console.error("LỖI:", e.stack || e);
  } finally {
    for (const r of releases) await Promise.race([r(), sleep(1500)]).catch(() => {});
    if (app) await app.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(failures.length ? `\n${failures.length} HỎNG` : "\nĐẠT");
  process.exit(failures.length ? 1 : 0);
})();
