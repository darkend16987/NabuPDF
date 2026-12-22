"use strict";

// Vá pdf.js 3.11: nhóm trong suốt NON-ISOLATED (`/Group << /I false >>`) có blend mode bên trong (BI-148).
//
// Triệu chứng: PDF xuất từ Illustrator/Photoshop — hình tròn Overlay, opacity 75% hiện thành đĩa TRẮNG đục, chữ và
// biểu tượng sáng màu nằm trong đó biến mất theo (trắng trên trắng). Foxit / MuPDF vẽ đúng.
//
// Vì sao. Nhóm non-isolated phải hoà trộn với những gì ĐÃ VẼ bên dưới nó. pdf.js 3.11 vẽ mọi nhóm vào một canvas
// RỖNG (nó tự ghi "TODO: Support non-isolated groups."), nên Overlay/Multiply/Screen… bên trong không có nền để hoà
// và trả về đúng màu nguồn.
//
// Bản vá, chỉ cho nhóm non-isolated, non-knockout, không phải soft mask, VÀ có blend mode bên trong:
//   • opacity 1, blend Normal, không soft mask → theo đặc tả PDF, vẽ thẳng lên nền là tương đương: khỏi canvas phụ;
//   • còn lại (opacity < 1, hoặc đang có soft mask) → chép nền vào canvas của nhóm rồi vẽ tiếp lên đó. Lúc ghép lại,
//     kết quả = nền·(1−a) + nhóm·a. Làm bằng destination-out + lighter chứ không phải source-over, vì trang có blend
//     mode được pdf.js vẽ trên canvas TRONG SUỐT: source-over sẽ cộng đôi nền ở chỗ nền bán trong suốt.
//
// Lỗi thứ hai, cùng gốc "nhóm vẽ vào canvas phụ", sửa ở scripts/vendor-libs.js chứ không ở đây: trang rộng/cao hơn
// 4096 px thì pdf.js thu nhỏ canvas của nhóm, nhưng `composeSMask` quên tỷ lệ đó ⇒ soft mask nằm lệch chỗ (dải
// gradient bị ngắn, hình mất độ mờ dần). vendor-libs nâng ngưỡng lên 16384 (trần texture của Skia); canvas của nhóm
// không bao giờ lớn hơn canvas trang, mà trang đã có hạn mức pixel (BI-78).
//
// Mọi trường hợp khác — nhất là trang KHÔNG có blend mode nào (`transparentCanvas` rỗng) — đi nguyên đường của pdf.js.
//
// GIỚI HẠN: nhóm tự nó mang blend mode khác Normal mà bên trong lại có blend mode nữa; nhóm knockout; ô pattern —
// vẫn vẽ như pdf.js gốc.
//
// `globalThis.pdfjsCanvasGraphics` do scripts/vendor-libs.js lộ ra (pdf.js không export lớp này).
// Lưới: `npm run test:groups` và `npm run e2e -- blend-groups`.

(function (globalObj) {
  /**
   * Đánh dấu nhóm nào cần nền thật. Chạy tăng dần: pdf.js giao operator list theo từng khúc.
   * @returns WeakMap group → { closed, blend }
   */
  function createScanner(OPS) {
    const lists = new WeakMap();
    const info = new WeakMap();
    function scan(list) {
      let st = lists.get(list);
      if (!st) lists.set(list, (st = { i: 0, stack: [] }));
      const { fnArray, argsArray } = list;
      for (; st.i < argsArray.length; st.i++) {
        const fn = fnArray[st.i];
        if (fn === OPS.beginGroup) {
          const g = argsArray[st.i][0];
          info.set(g, { closed: false, blend: false });
          st.stack.push(g);
        } else if (fn === OPS.endGroup) {
          const g = st.stack.pop();
          if (g) info.get(g).closed = true;
        } else if (fn === OPS.setGState) {
          if (!argsArray[st.i][0].some(([k, v]) => k === "BM" && v !== "source-over")) continue;
          // Blend mode nhìn thấy nền của MỌI nhóm cha, tới khi gặp một nhóm isolated (nền của nó rỗng thật).
          for (let k = st.stack.length - 1; k >= 0; k--) {
            const g = st.stack[k];
            if (g.isolated || g.smask) break;
            info.get(g).blend = true;
          }
        }
      }
    }
    // Nhóm chưa thấy điểm đóng (phần sau chưa tới) thì chưa biết ⇒ coi là cần: đúng trong mọi trường hợp, chỉ tốn hơn.
    function needsBackdrop(g) {
      const r = info.get(g);
      return !g.isolated && !!r && (r.blend || !r.closed);
    }
    return { scan, needsBackdrop };
  }

  function applyGroupFix(CanvasGraphics, lib) {
    if (!CanvasGraphics || !lib) return false;
    const proto = CanvasGraphics.prototype;
    if (proto.__nabuGroupFix) return false;
    const { OPS } = lib;
    const scanner = createScanner(OPS);
    const orig = { exec: proto.executeOperatorList, begin: proto.beginGroup, end: proto.endGroup };

    function executeOperatorList(list, ...rest) {
      if (this.transparentCanvas) scanner.scan(list);
      return orig.exec.call(this, list, ...rest);
    }

    function beginGroup(group) {
      if (!this.contentVisible) return;
      const modes = this.__nabuGroupModes || (this.__nabuGroupModes = []);
      // Trong soft mask, trạng thái alpha/blend của ctx đang vẽ chính là trạng thái của nhóm (xem endSMaskMode).
      const plain = this.ctx.globalCompositeOperation === "source-over" && (this.ctx.filter || "none") === "none";
      if (!this.transparentCanvas || group.knockout || group.smask || !group.bbox || !plain ||
          !scanner.needsBackdrop(group)) {
        modes.push("orig");
        orig.begin.call(this, group);
        return;
      }

      const masked = this.inSMaskMode;
      if (!masked && this.ctx.globalAlpha === 1) {
        modes.push("direct");
        this.save();
        this.setGState([["ca", 1], ["CA", 1]]);
        this.groupStack.push(null);
        this.groupLevel++;
        return;
      }

      modes.push(masked ? "masked" : "seeded");
      orig.begin.call(this, group);
      // pdf.js vừa tạo canvas rỗng cho nhóm; ctx cha đang mang đúng phép đặt canvas đó lên nền ⇒ nghịch đảo để chép nền.
      const under = this.groupStack[this.groupStack.length - 1];
      const g = this.ctx;
      g.save();
      g.setTransform(under.getTransform().inverse());
      g.drawImage(under.canvas, 0, 0);
      g.restore();
    }

    function endGroup(group) {
      if (!this.contentVisible) return;
      const mode = this.__nabuGroupModes && this.__nabuGroupModes.pop();
      if (mode === "direct") {
        this.groupLevel--;
        this.groupStack.pop();
        this.restore();
        return;
      }
      // "masked": pdf.js nhân lớp này với mask rồi source-over lên nền — với nền đục thì chính là nội suy cần có.
      if (mode !== "seeded") {
        orig.end.call(this, group);
        return;
      }
      this.groupLevel--;
      const src = this.ctx.canvas;
      const ctx = (this.ctx = this.groupStack.pop());
      ctx.restore();
      const at = ctx.getTransform();
      this.restore(); // trả lại clip + opacity mà nhóm được vẽ với
      ctx.save();
      ctx.setTransform(at);
      ctx.fillStyle = "#000";
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillRect(0, 0, src.width, src.height);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(src, 0, 0);
      ctx.restore();
    }

    const patched = { executeOperatorList, beginGroup, endGroup };
    for (const name of Object.keys(patched)) {
      proto[name] = patched[name];
      if (OPS[name] !== undefined) proto[OPS[name]] = patched[name]; // executeOperatorList gọi theo SỐ, không theo tên
    }
    proto.__nabuGroupFix = true;
    return true;
  }

  const api = { applyGroupFix, createScanner };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (globalObj && globalObj.document && !applyGroupFix(globalObj.pdfjsCanvasGraphics, globalObj.pdfjsLib)) {
    console.error("pdfjs-groups: không vá được pdf.js — nhóm trong suốt sẽ vẽ sai (chạy `npm run vendor`)");
  }
})(typeof window !== "undefined" ? window : null);
