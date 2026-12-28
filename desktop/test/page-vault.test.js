"use strict";

/*
 * Grid for renderer/page-vault.js — "ẩn trang có khoá".
 *
 * WHY THIS GRID EXISTS, and why it was written BEFORE the UI. Every failure mode of this
 * feature is the same failure mode: a page of the user's contract is gone and nothing
 * said so. There is no crash, no toast, no red text — the placeholder is simply there
 * forever. docs/REGRESSION-GUARD.md §1 calls that the criterion for splitting a file out
 * so it can be tested; here it was also the criterion for not writing a line of UI until
 * these cases were green.
 *
 * WHAT IS ACTUALLY EXERCISED. The real pdf-lib from node_modules (byte-identical to
 * renderer/vendor/pdf-lib.min.js — `npm run vendor` copies it verbatim) and the real
 * WebCrypto, so the encryption in this grid is the encryption that ships. Nothing is
 * stubbed except the placeholder's label PNG, which needs a canvas.
 *
 * THE FOUR SURVIVAL CASES (V4–V7) are the point of the whole design. Each replays an
 * operation the app ALREADY performs on state.bytes and asks whether the hidden page is
 * still recoverable afterwards. V4 in particular (`create()` + `copyPages`, which is what
 * reorderPages does) is the case that ruled out storing the blob on the catalog: measured
 * on pdf-lib 1.17.1, a catalog key does not survive it.
 *
 * Run: node desktop/test/page-vault.test.js      (npm run test:vault)
 */

const path = require("path");
const zlib = require("zlib");
const { PDFDocument, PDFName, PDFRawStream, PDFHexString, rgb } = require("pdf-lib");
const V = require(path.join(__dirname, "..", "renderer", "page-vault.js"));
const MC = require(path.join(__dirname, "..", "renderer", "managed-codec.js"));

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass++;
  else {
    fail++;
    console.error(`FAIL ${name}\n  expected ${b}\n  actual   ${a}`);
  }
}
function group(name) {
  console.log("\n— " + name);
}
// Every case that must NOT change the document asserts through this: an operation that
// throws is only safe if it also left the page count and the vault list alone.
async function throwsWith(fn) {
  try {
    await fn();
    return "no throw";
  } catch (e) {
    return e && e.code ? e.code : "unknown:" + (e && e.message);
  }
}

const PW = "mật khẩu 123";
// Deliberately tiny: PBKDF2 at the shipping 310 000 rounds would make this grid take
// minutes. The ITERATION COUNT itself is asserted separately (it travels in the payload,
// which is the property that matters); what these cases test is the surrounding logic.
const FAST = { iter: 1000 };

// A document whose pages are individually identifiable, so "the right page came back"
// is a measurement rather than a vibe: page k gets a rectangle k+1 units wide.
async function makeDoc(n) {
  const doc = await PDFDocument.create();
  for (let k = 0; k < n; k++) {
    const p = doc.addPage([300, 400]);
    p.drawRectangle({ x: 10, y: 10, width: k + 1, height: 20, color: rgb(0, 0, 0) });
    p.setFontSize(12);
  }
  return doc;
}
// The width of that rectangle, read back out of the page's content stream. This is the
// fingerprint the restore cases compare — it survives save/load and copyPages, which is
// exactly the journey under test.
function pageMark(doc, i) {
  const page = doc.getPage(i);
  const refs = page.node.Contents();
  const streams = refs && refs.asArray ? refs.asArray() : [refs];
  let text = "";
  for (const r of streams) {
    if (!r) continue;
    const st = doc.context.lookup(r);
    if (!st || !st.getContents) continue;
    let bytes = st.getContents();
    const filt = (st.dict || st).get(PDFName.of("Filter"));
    if (filt && String(filt) === "/FlateDecode") {
      try { bytes = zlib.inflateSync(Buffer.from(bytes)); } catch (_) { /* leave raw */ }
    }
    text += Buffer.from(bytes).toString("latin1");
  }
  // pdf-lib emits a rectangle as an explicit path (`0 0 m / 0 20 l / W 20 l / W 0 l / h`),
  // never as `re`, so the fingerprint is read off the corner that carries the width. Two
  // corners sit at y=20 — one at x=0 and one at x=W — hence the max rather than the first
  // match. Getting this wrong reads every page as `null`, which would make the restore
  // cases pass each other by agreeing on nothing.
  const widths = [...text.matchAll(/([\d.]+) 20 l/g)].map((m) => parseFloat(m[1]));
  return widths.length ? Math.round(Math.max(...widths)) : null;
}
const marks = (doc) => doc.getPages().map((_, i) => pageMark(doc, i));
// save → load, the round trip every one of these cases has to survive at least once.
const reload = async (doc) => PDFDocument.load(await doc.save());

(async () => {
  // ========================================================================
  // V1–V3 · hide and unhide
  // ========================================================================
  group("V1–V3 · hide → unhide");
  {
    const doc = await makeDoc(4);
    check("baseline: four identifiable pages", marks(doc), [1, 2, 3, 4]);

    const n = await V.hidePages(doc, [1], PW, FAST);
    check("hidePages reports one page hidden", n, 1);
    check("the page COUNT does not change — a placeholder took its place",
      doc.getPageCount(), 4);
    check("the hidden page's content is gone from the visible document",
      pageMark(doc, 1), null);
    check("its neighbours are untouched",
      [pageMark(doc, 0), pageMark(doc, 2), pageMark(doc, 3)], [1, 3, 4]);
    check("vaultPageIndices finds it", V.vaultPageIndices(doc), [1]);

    // Through the file, because that is the only journey that counts.
    const back = await reload(doc);
    check("after save → load the vault is still there", V.vaultPageIndices(back), [1]);
    check("V1 · unhide restores it", await V.unhidePages(back, [1], PW), 1);
    check("… the ORIGINAL page, in its original position", marks(back), [1, 2, 3, 4]);
    check("… and the document no longer holds a vault", V.vaultPageIndices(back), []);
  }
  {
    const doc = await makeDoc(3);
    await V.hidePages(doc, [1], PW, FAST);
    const f = await reload(doc);
    const before = f.getPageCount();
    check("V2 · a wrong password is refused", await throwsWith(() => V.unhidePages(f, [1], "sai")),
      "BAD_PASSWORD");
    check("… and changes NOTHING: same page count, vault still present",
      [f.getPageCount(), V.vaultPageIndices(f)], [before, [1]]);
    check("… so the right password still works afterwards",
      await V.unhidePages(f, [1], PW), 1);
    check("… restoring the real page", marks(f), [1, 2, 3]);
  }
  {
    // Three scattered pages, hidden together, then unhidden ONE AT A TIME. Every
    // intermediate state has to be right, not just the final one: this is where an
    // index that shifted under its own feet would show up.
    const doc = await makeDoc(6);
    check("V3 · three scattered pages hide in one call",
      await V.hidePages(doc, [4, 1, 2], PW, FAST), 3);
    check("… and they are the three we asked for", V.vaultPageIndices(doc), [1, 2, 4]);
    check("… with the others untouched",
      [pageMark(doc, 0), pageMark(doc, 3), pageMark(doc, 5)], [1, 4, 6]);
    const f = await reload(doc);
    await V.unhidePages(f, [2], PW);
    check("unhide the middle one: it returns to ITS OWN slot", marks(f), [1, null, 3, 4, null, 6]);
    await V.unhidePages(f, [4], PW);
    check("unhide the next", marks(f), [1, null, 3, 4, 5, 6]);
    await V.unhidePages(f, [1], PW);
    check("unhide the last — the document is whole again", marks(f), [1, 2, 3, 4, 5, 6]);
  }
  {
    const doc = await makeDoc(2);
    check("hiding EVERY page is refused (nothing left to look at)",
      await throwsWith(() => V.hidePages(doc, [0, 1], PW, FAST)), "ALL_PAGES");
    check("… and the document is untouched", [doc.getPageCount(), marks(doc)], [2, [1, 2]]);
    check("hiding with no password is refused",
      await throwsWith(() => V.hidePages(doc, [0], "", FAST)), "NO_PASSWORD");
    check("hiding an already-hidden page is a no-op, not a second seal",
      await (async () => {
        await V.hidePages(doc, [0], PW, FAST);
        return V.hidePages(doc, [0], "mật khẩu khác", FAST);
      })(), 0);
    check("… so the FIRST password still opens it",
      await V.unhidePages(doc, [0], PW), 1);
  }

  // ========================================================================
  // V4–V7 · the survival cases — the reason for the whole design
  // ========================================================================
  group("V4–V7 · survival through operations the app already performs");
  {
    // V4. reorderPages() (app.js) rebuilds the document with create() + copyPages. A
    // custom key on the CATALOG does not survive this — measured — which is why the
    // vault lives on the page dict. Dragging one thumbnail must not cost a hidden page.
    // (reorderPage itself now moves in place — PageRange.movePageInDoc, test:pages — but
    // the redaction bake, extract, N-up and combine still rebuild exactly like this.)
    const doc = await makeDoc(4);
    await V.hidePages(doc, [1], PW, FAST);
    const src = await reload(doc);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, [3, 1, 2, 0]); // the vault page moves to slot 1
    copied.forEach((p) => out.addPage(p));
    const after = await reload(out);
    check("V4 · the vault survives a create()+copyPages rebuild (reorderPages)",
      V.vaultPageIndices(after), [1]);
    check("… and still opens", await V.unhidePages(after, [1], PW), 1);
    check("… giving back the right page, in its new position", marks(after), [4, 2, 3, 1]);
  }
  {
    // V5. Deleting some OTHER page must not disturb the vault.
    const doc = await makeDoc(4);
    await V.hidePages(doc, [2], PW, FAST);
    const f = await reload(doc);
    f.removePage(0);
    const after = await reload(f);
    check("V5 · the vault survives removePage of another page",
      V.vaultPageIndices(after), [1]);
    check("… and opens", await V.unhidePages(after, [1], PW), 1);
    check("… correctly", marks(after), [2, 3, 4]);
  }
  {
    // V6. Merging another file in (mergeFiles / insertFile in app.js).
    const doc = await makeDoc(3);
    await V.hidePages(doc, [1], PW, FAST);
    const f = await reload(doc);
    const other = await makeDoc(2);
    const cp = await f.copyPages(other, [0, 1]);
    cp.forEach((p, k) => f.insertPage(k, p)); // pushed in at the FRONT, so the index moves
    const after = await reload(f);
    check("V6 · the vault survives a merge and moves with its page",
      V.vaultPageIndices(after), [3]);
    check("… and opens", await V.unhidePages(after, [3], PW), 1);
    check("… correctly", marks(after), [1, 2, 1, 2, 3]);
  }
  {
    // V7. THE ONE THAT NAMED THE KEY. stripManagedAnnots removes every annotation
    // carrying /NabuKind — it runs on every "Áp dụng" in the annotate overlay. If the
    // vault had been tagged that way, annotating the placeholder page would collect it.
    const doc = await makeDoc(3);
    await V.hidePages(doc, [1], PW, FAST);
    const f = await reload(doc);
    const removed = MC.stripManagedAnnots(f);
    const after = await reload(f);
    check("V7 · stripManagedAnnots does not see the vault as one of its own",
      [removed, V.vaultPageIndices(after)], [0, [1]]);
    check("… and it still opens after a bake pass", await V.unhidePages(after, [1], PW), 1);
    check("… correctly", marks(after), [1, 2, 3]);
  }
  {
    // V12. A page with real annotations and a /Rotate must come back with both. This is
    // the landscape-drawing-sheet case: a portrait placeholder in a run of landscape
    // pages is a visible defect, and losing the annots is a silent one.
    const doc = await makeDoc(3);
    const p = doc.getPage(1);
    p.node.set(PDFName.of("Rotate"), doc.context.obj(90));
    const ctx = doc.context;
    const annot = ctx.obj({ Type: "Annot", Subtype: "Square", F: 4, Rect: [10, 10, 60, 60] });
    p.node.set(PDFName.of("Annots"), ctx.obj([ctx.register(annot)]));
    await V.hidePages(doc, [1], PW, FAST);
    const held = await reload(doc);
    check("V12 · the placeholder inherits the original's /Rotate",
      String(held.getPage(1).node.get(PDFName.of("Rotate"))), "90");
    await V.unhidePages(held, [1], PW);
    check("… and the restored page brings back /Rotate and its annotation",
      [String(held.getPage(1).node.get(PDFName.of("Rotate"))),
       held.getPage(1).node.Annots() ? held.getPage(1).node.Annots().size() : 0,
       pageMark(held, 1)],
      ["90", 1, 2]);
  }

  // ========================================================================
  // V8–V11 · reading the blob back
  // ========================================================================
  group("V8–V11 · the blob is read, not refused");
  {
    // V8. THE TRAP BI-37'S RULE WOULD HAVE WALKED INTO. Our own sidecar re-compresses
    // this stream on every PyMuPDF round-trip (/add-page-numbers, /edit-text, /compress,
    // Tìm & Thay thế). Measured: a stream written with no filter comes back
    // `<< /NabuFmt /vault /Length n /Filter /FlateDecode >>`. Treating that as tampering
    // — which is the right answer for an image — would make the page unrecoverable.
    const doc = await makeDoc(3);
    await V.hidePages(doc, [1], PW, FAST);
    const f = await reload(doc);
    const info = V.vaultInfo(f, f.getPage(1));
    const st = f.context.lookup(info.blobRef);
    const deflated = new Uint8Array(zlib.deflateSync(Buffer.from(st.contents)));
    // Rewrite the stream exactly as PyMuPDF hands it back.
    f.context.assign(info.blobRef, PDFRawStream.of(
      f.context.obj({ NabuFmt: PDFName.of("vault"), Filter: PDFName.of("FlateDecode") }),
      deflated
    ));
    const after = await reload(f);
    check("V8 · a /FlateDecode'd blob is inflated and opens normally",
      await V.unhidePages(after, [1], PW), 1);
    check("… giving back the right page", marks(after), [1, 2, 3]);
  }
  {
    // V9. An unknown filter means a tool we do not model has rewritten the stream. The
    // only safe answer is to say so and touch nothing — never to remove the placeholder.
    const doc = await makeDoc(3);
    await V.hidePages(doc, [1], PW, FAST);
    const f = await reload(doc);
    const info = V.vaultInfo(f, f.getPage(1));
    f.context.assign(info.blobRef, PDFRawStream.of(
      f.context.obj({ NabuFmt: PDFName.of("vault"), Filter: PDFName.of("LZWDecode") }),
      st0(f, info)
    ));
    check("V9 · an unknown filter is refused with a distinct code",
      await throwsWith(() => V.unhidePages(f, [1], PW)), "FILTER");
    check("… and the placeholder is STILL THERE (never removed on a failed read)",
      [f.getPageCount(), V.vaultPageIndices(f)], [3, [1]]);
  }
  {
    // V10. Junk in the dict must degrade to "this is an ordinary page", not crash the
    // sidebar — vaultInfo runs while thumbnails paint.
    const doc = await makeDoc(2);
    const bad = doc.context.obj({});
    bad.set(PDFName.of("V"), doc.context.obj(1)); // no Salt / IV / Blob at all
    doc.getPage(0).node.set(V.VAULT_KEY, bad);
    check("V10 · a malformed vault dict reads as 'not a vault', with no throw",
      [V.vaultInfo(doc, doc.getPage(0)), V.vaultPageIndices(doc)], [null, []]);
    doc.getPage(1).node.set(V.VAULT_KEY, doc.context.obj(42)); // not even a dict
    check("… and so does a vault key that is not a dictionary",
      V.vaultPageIndices(doc), []);
    check("unhiding a page that has no vault is refused by code, not by exception type",
      await throwsWith(() => V.unhidePages(doc, [0], PW)), "NO_VAULT");
  }
  {
    // V11. Two pages, two different passwords. Each must open only with its own — the
    // per-page salt is what makes that true, and it is also what stops two pages sealed
    // with ONE password from sharing a key stream.
    const doc = await makeDoc(4);
    await V.hidePages(doc, [1], "mật khẩu A", FAST);
    await V.hidePages(doc, [2], "mật khẩu B", FAST);
    const f = await reload(doc);
    check("V11 · two vaults, two passwords", V.vaultPageIndices(f), [1, 2]);
    check("… page 2 refuses page 3's password",
      await throwsWith(() => V.unhidePages(f, [1], "mật khẩu B")), "BAD_PASSWORD");
    check("… each opens with its own",
      [await V.unhidePages(f, [1], "mật khẩu A"), await V.unhidePages(f, [2], "mật khẩu B")],
      [1, 1]);
    check("… and the document is whole", marks(f), [1, 2, 3, 4]);
    // Two pages sealed under ONE password must still get different salt AND different IV.
    const d2 = await makeDoc(3);
    await V.hidePages(d2, [0, 1], PW, FAST);
    const i0 = V.vaultInfo(d2, d2.getPage(0));
    const i1 = V.vaultInfo(d2, d2.getPage(1));
    check("one password, two pages ⇒ still a fresh salt and IV each",
      [V.bytesToHex(i0.salt) === V.bytesToHex(i1.salt),
       V.bytesToHex(i0.iv) === V.bytesToHex(i1.iv)], [false, false]);
  }

  // ========================================================================
  // the payload itself
  // ========================================================================
  group("the payload");
  {
    const doc = await makeDoc(2);
    await V.hidePages(doc, [0], PW, { hint: "gợi ý: tên dự án", iter: 4321 });
    const f = await reload(doc);
    const info = V.vaultInfo(f, f.getPage(0));
    check("the iteration count TRAVELS with the file, so raising the default later still opens old files",
      info.iter, 4321);
    check("the hint round-trips with its diacritics", info.hint, "gợi ý: tên dự án");
    check("salt and IV are the specified sizes", [info.salt.length, info.iv.length], [16, 12]);
    check("the shipping default is OWASP's PBKDF2-SHA256 floor", V.DEFAULT_ITER, 310000);
    // The stream is written with NO filter — that is what makes "has a filter" mean
    // "something else re-encoded this", which V8/V9 then act on.
    const st = f.context.lookup(info.blobRef);
    check("the blob goes in as an unfiltered raw stream",
      [st instanceof PDFRawStream, !!(st.dict || st).get(PDFName.of("Filter"))], [true, false]);
    // Guard: the ciphertext must not be recognisable as a PDF. If this ever reads %PDF,
    // a page is sitting in the file in the clear.
    check("the blob is ciphertext, not a PDF in disguise",
      Buffer.from(st.contents.slice(0, 4)).toString("latin1") === "%PDF", false);
  }
  {
    // looksLikeVaultFile is what saves a full parse on every render, so the property that
    // matters is that it is TRUE on our own saved bytes. That is not obvious: pdf-lib
    // packs ordinary objects into object streams, so `/NabuVault` on the page dict is
    // NOT in the clear — measured — and the marker had to move onto the blob's stream
    // dictionary, which pdf-lib never packs. If this case ever fails, the badge silently
    // stops appearing for every file that has one.
    const plain = await makeDoc(2);
    check("looksLikeVaultFile: false for an ordinary document",
      V.looksLikeVaultFile(await plain.save()), false);
    const doc = await makeDoc(3);
    await V.hidePages(doc, [1], PW, FAST);
    const sealed = await doc.save();
    check("looksLikeVaultFile: TRUE on our own pdf-lib output (object streams and all)",
      V.looksLikeVaultFile(sealed), true);
    check("guard — /NabuVault on the page dict really is NOT scannable, which is WHY the marker sits on the stream",
      Buffer.from(sealed).includes("/NabuVault "), false);
    const f = await reload(doc);
    await V.unhidePages(f, [1], PW);
    check("… and false again once the last vault is opened",
      V.looksLikeVaultFile(await f.save()), false);
    check("it tolerates empty / missing input instead of throwing",
      [V.looksLikeVaultFile(null), V.looksLikeVaultFile(new Uint8Array(0))], [false, false]);
  }
  {
    // The scan is Boyer–Moore–Horspool (R7). A skip-table search has a classic way to be
    // wrong that no "does it find our own file" case would show — an off-by-one in the
    // table, a window that stops one byte early, a missed match that straddles a skip. So
    // it is checked against the obvious reference (Buffer#includes) over every position,
    // every near-miss, and a lot of noise. It must never disagree, in EITHER direction:
    // a false negative hides the badge; a false positive costs a wasted parse.
    const MARK = "/NabuVaultBlob";
    const M = Buffer.from(MARK, "latin1");
    const ref = (u8) => Buffer.from(u8.buffer, u8.byteOffset, u8.length).includes(M);
    let seed = 0x1234abcd;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const noise = (n, alphabet) => {
      const b = new Uint8Array(n);
      for (let i = 0; i < n; i++) b[i] = alphabet ? alphabet[(rnd() * alphabet.length) | 0] : (rnd() * 256) | 0;
      return b;
    };
    let disagreements = 0;
    let trials = 0;
    const agree = (u8) => {
      trials++;
      if (V.looksLikeVaultFile(u8) !== ref(u8)) disagreements++;
    };

    // marker at EVERY offset of a short buffer, including flush against both ends
    for (let len = M.length; len <= M.length + 40; len++) {
      for (let at = 0; at + M.length <= len; at++) {
        const b = noise(len);
        M.copy(b, at);
        agree(b);
        if (!V.looksLikeVaultFile(b)) disagreements++; // and it really is found
      }
    }
    // every near miss: one byte wrong at each position, and a truncated marker at the very end
    for (let flip = 0; flip < M.length; flip++) {
      const b = noise(80, [0x2f, 0x4e, 0x61, 0x62, 0x75, 0x56, 0x6c, 0x74, 0x42, 0x6f]); // marker's own letters
      M.copy(b, 30);
      b[30 + flip] ^= 0x01;
      agree(b);
    }
    for (let cut = 1; cut < M.length; cut++) {
      const b = noise(64);
      M.copy(b, 64 - cut, 0, cut);
      agree(b);
    }
    // overlapping / repeated prefixes ("/NabuVault/NabuVaultBlob"), and the marker's own alphabet as noise
    agree(new Uint8Array(Buffer.from("/NabuVault/NabuVaultBlob", "latin1")));
    agree(new Uint8Array(Buffer.from("/NabuVaultBlo/NabuVaultBlo/NabuVaultBlo", "latin1")));
    for (let t = 0; t < 400; t++) {
      const b = noise(20 + ((rnd() * 200) | 0), [0x2f, 0x4e, 0x61, 0x62, 0x75, 0x56, 0x6c, 0x74, 0x42, 0x6f]);
      if (rnd() < 0.5) M.copy(b, (rnd() * (b.length - M.length)) | 0);
      agree(b);
    }
    // plain binary noise, a few sizes, with and without a planted marker
    for (let t = 0; t < 300; t++) {
      const b = noise(((rnd() * 4000) | 0) + M.length);
      if (rnd() < 0.5) M.copy(b, (rnd() * (b.length - M.length + 1)) | 0);
      agree(b);
    }
    // a view into the middle of a larger buffer (byteOffset != 0) must be judged on its OWN range
    const host = noise(200);
    M.copy(host, 100);
    check("subarray covering the marker: found", V.looksLikeVaultFile(host.subarray(90, 130)), true);
    check("subarray that ends one byte short of the marker: not found",
      V.looksLikeVaultFile(host.subarray(0, 100 + M.length - 1)) === ref(host.subarray(0, 100 + M.length - 1)), true);
    check("subarray starting after the marker: judged on its own range",
      V.looksLikeVaultFile(host.subarray(100 + M.length)) === ref(host.subarray(100 + M.length)), true);
    check("a Node Buffer works as well as a Uint8Array", V.looksLikeVaultFile(Buffer.concat([Buffer.from("xx"), M, Buffer.from("yy")])), true);
    check("shorter than the marker: false, no throw", [V.looksLikeVaultFile(new Uint8Array(3)), V.looksLikeVaultFile(new Uint8Array(M.length - 1))], [false, false]);
    check(`looksLikeVaultFile agrees with Buffer#includes on ${trials} generated inputs`, disagreements, 0);
  }
  {
    // Freeing the ciphertext on unhide. pdf-lib writes back every object it parsed, so
    // an unlinked-but-undeleted blob would ride along forever — BI-38 at page scale.
    const doc = await makeDoc(3);
    await V.hidePages(doc, [1], PW, FAST);
    const sealedSize = (await doc.save()).length;
    const f = await reload(doc);
    await V.unhidePages(f, [1], PW);
    const openedSize = (await f.save()).length;
    check("unhide FREES the ciphertext — the file shrinks back",
      openedSize < sealedSize, true);
  }
  {
    // "Xuất bản sao không kèm trang ẩn" — the safe copy to send outside.
    const doc = await makeDoc(4);
    await V.hidePages(doc, [1, 2], PW, FAST);
    const { bytes, dropped } = await V.exportWithoutVaults(doc);
    const out = await PDFDocument.load(bytes);
    check("exportWithoutVaults drops the hidden pages entirely",
      [dropped, out.getPageCount(), V.vaultPageIndices(out)], [2, 2, []]);
    check("… keeping the visible ones in order", marks(out), [1, 4]);
    check("… and the original is untouched",
      [doc.getPageCount(), V.vaultPageIndices(doc)], [4, [1, 2]]);
  }
  {
    // BI-153: cao độ tầng đi theo bản sao khi trang còn lại có tag; khai cho riêng trang ẩn thì KHÔNG được đi theo.
    const TS = require(path.join(__dirname, "..", "renderer", "takeoff-store.js"));
    const levels = [{ name: "Tầng kín", z: 3600, s: 120 }];
    const tag = (page) => ({ page, name: "C-1", size: "", color: "#e11d48", calc: "sec", sec: "220x400", z0: "0.000", z1: "3.600", pts: [{ bbox: [50, 50, 60, 60], src: "text" }] });
    global.window = { TakeoffStore: TS };
    for (const [on, want] of [[1, 1], [2, 0]]) {
      const doc = await makeDoc(3);
      TS.writeSettings(doc, { levels, rule: "under" });
      await TS.writeTag(doc, null, tag(on), null, new Map());
      await V.hidePages(doc, [1], PW, FAST);
      const out = await PDFDocument.load((await V.exportWithoutVaults(doc)).bytes);
      check(`takeoff levels ${want ? "follow a visible tag" : "of a hidden page stay behind"}`, TS.read(out).set.levels.length, want);
    }
    // BI-162: ẩn trang ở file sàn 120, ghép vào file sàn 200 rồi mới bỏ ẩn. join() không thấy tag nằm trong trang đã mã hoá.
    const Vol = require(path.join(__dirname, "..", "renderer", "takeoff-volume.js"));
    const state = async (hide) => {
      const B = await makeDoc(2);
      TS.writeSettings(B, { levels: [{ name: "Tầng 1", z: 0, s: 0 }, { name: "Tầng 2", z: 3600, s: 120 }], rule: "under" });
      await TS.writeTag(B, null, tag(1), null, new Map());
      if (hide === "old") { delete global.window; } // bản cũ ẩn trang mà không đóng dấu
      const a = B.context.lookup(B.getPage(0).node.Annots().get(0));
      const { lv, ...d } = JSON.parse(a.get(TS.KEY).decodeText());
      a.set(TS.KEY, PDFHexString.fromText(JSON.stringify(d))); // tag do v0.2.86 ghi
      await V.hidePages(B, [0], PW, FAST);
      global.window = { TakeoffStore: TS };
      const A = await makeDoc(1);
      TS.writeSettings(A, { levels: [{ name: "Tầng 1", z: 0, s: 0 }, { name: "Tầng 2", z: 3600, s: hide === "same" ? 120 : 200 }], rule: "under" });
      TS.join(A, B);
      for (const p of await A.copyPages(B, [0, 1])) A.addPage(p);
      const doc = await reload(A);
      await V.unhidePages(doc, [1], PW);
      const q = Vol.quantity(TS.read(await reload(doc)).tags[0]);
      return q.state === "ok" ? Vol.litres(q.mm3) : q.why;
    };
    // 0,088 × (3,6 − 0,12) = 0,30624
    check("hidden, merged, unhidden: not computed with the host's slab; same slab is fine", [await state("new"), await state("old"), await state("same")], ["levels", "levels", 306]);
    delete global.window;
  }

  group("BI-143 · the ORIGINAL page's objects must not stay in the file after hiding");
  {
    // removePage() only unhooks a page from the page tree; save() still writes every object in the
    // context, so the plaintext of a hidden page used to ride along as unreferenced objects (a
    // viewer shows only the placeholder, qpdf/PyMuPDF read the object out). The oracle looks for a
    // probe string in the raw bytes AND in every Flate stream, in ASCII and in pdf-lib's hex form.
    const PROBE = "BI-MAT-XYZ-7421";
    const has = (buf, needle) => {
      const b = Buffer.from(buf);
      const n = Buffer.from(needle, "latin1");
      const hex = n.toString("hex").toUpperCase();
      const hit = (x) => x.includes(n) || x.toString("latin1").toUpperCase().includes(hex);
      if (hit(b)) return true;
      for (let from = 0; ; ) {
        const i = b.indexOf("stream", from, "latin1");
        if (i < 0) return false;
        let st = i + 6;
        if (b[st] === 0x0d) st++;
        if (b[st] === 0x0a) st++;
        const e = b.indexOf("endstream", st, "latin1");
        if (e < 0) return false;
        try {
          if (hit(zlib.inflateSync(b.subarray(st, e)))) return true;
        } catch (_) {
          /* not a Flate stream */
        }
        from = e + 9;
      }
    };
    const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    const imageCount = (doc) => {
      let n = 0;
      for (const [, o] of doc.context.enumerateIndirectObjects()) {
        const d = o && o.dict;
        if (d && d.get(PDFName.of("Subtype")) === PDFName.of("Image")) n++;
      }
      return n;
    };
    const { StandardFonts } = require("pdf-lib");
    async function secretDoc({ shareImage = false, link = false } = {}) {
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const img = await doc.embedPng(PNG);
      const p0 = doc.addPage([300, 400]);
      p0.drawText("Trang 1", { x: 20, y: 200, size: 12, font });
      const p1 = doc.addPage([300, 400]);
      p1.drawText(PROBE, { x: 20, y: 200, size: 12, font });
      p1.drawImage(img, { x: 10, y: 10, width: 20, height: 20 });
      const p2 = doc.addPage([300, 400]);
      p2.drawText("Trang 3", { x: 20, y: 200, size: 12, font });
      if (shareImage) p2.drawImage(img, { x: 50, y: 10, width: 20, height: 20 });
      if (link) {
        const ctx = doc.context;
        const a = ctx.register(ctx.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 50, 50], Border: [0, 0, 0], Dest: [p1.ref, "Fit"] }));
        p0.node.set(PDFName.of("Annots"), ctx.obj([a]));
      }
      return doc;
    }

    {
      const doc = await secretDoc();
      const before = Buffer.from(await doc.save());
      check("B0 · the oracle is meaningful: the probe is in the file BEFORE hiding", has(before, PROBE), true);
      // (an RGBA PNG embeds as an image + its soft mask, so "has images" is the claim, not "has one")
      check("… and so is its image", imageCount(await PDFDocument.load(before)) >= 1, true);
      await V.hidePages(doc, [1], PW, FAST);
      const after = Buffer.from(await doc.save());
      check("B1 · after hiding, the probe is NOT in the saved file", has(after, PROBE), false);
      check("B2 · … and neither is the page's image (a scanned page IS its image)", imageCount(await PDFDocument.load(after)), 0);
      const back = await PDFDocument.load(after);
      check("B3 · the hidden page still opens", await V.unhidePages(back, [1], PW), 1);
      check("… and the probe is back", has(Buffer.from(await back.save()), PROBE), true);
    }
    {
      const doc = await secretDoc({ shareImage: true });
      const nBefore = imageCount(await PDFDocument.load(Buffer.from(await doc.save())));
      await V.hidePages(doc, [1], PW, FAST);
      const out = await PDFDocument.load(Buffer.from(await doc.save()));
      check("B4 · an image SHARED with a visible page is kept (same image objects as before)", [nBefore >= 1, imageCount(out)], [true, nBefore]);
      const xo = out.getPage(2).node.Resources().lookup(PDFName.of("XObject"));
      check("… and the visible page still resolves it", xo && xo.entries().length >= 1, true);
    }
    {
      const doc = await secretDoc({ link: true });
      await V.hidePages(doc, [1], PW, FAST);
      const out = await PDFDocument.load(Buffer.from(await doc.save()));
      check("B5 · a link that pointed at the hidden page does not keep the original alive", has(Buffer.from(await doc.save()), PROBE), false);
      const annot = out.getPage(0).node.Annots().lookup(0);
      const dest = annot.lookup(PDFName.of("Dest"));
      check("… it is re-pointed at the placeholder page", dest.get(0) === out.getPage(1).ref, true);
    }
    {
      const doc = await secretDoc();
      const orphan = doc.context.register(doc.context.obj({ Probe: "unrelated orphan" }));
      await V.hidePages(doc, [1], PW, FAST);
      check("B6 · an unrelated pre-existing orphan is left alone", !!doc.context.lookup(orphan), true);
    }
  }

  console.log(`\npage-vault: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("CRASH", e);
  process.exit(2);
});

// Raw bytes currently in the vault stream — used by V9 to rewrite it with a bogus filter
// while keeping the payload, so the case tests the FILTER branch and nothing else.
function st0(doc, info) {
  const st = doc.context.lookup(info.blobRef);
  return st.contents;
}
