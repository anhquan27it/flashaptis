/* Kiểm thử tự động cho FlashAptis: kiểm tra ngân hàng đề (public/data/*.js) và các hàm chấm điểm/CEFR.
   Chạy bằng: npm test */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

function createSandbox() {
  const store = new Map();
  const mkEl = () => ({
    className: "", innerHTML: "", value: "", textContent: "", dataset: {}, style: {},
    classList: { toggle() {}, add() {}, remove() {} },
    querySelectorAll: () => [], querySelector: () => null,
    prepend() {}, append() {}, setAttribute() {},
  });
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    Date, Math, JSON, Promise, Object, Array, Number, String, Boolean, Error, RegExp, Set, Map, encodeURIComponent,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      get length() { return store.size; },
      key: (i) => Array.from(store.keys())[i],
    },
    document: {
      createElement: mkEl, body: mkEl(), head: mkEl(),
      getElementById: () => null, querySelectorAll: () => [], querySelector: () => null,
      addEventListener() {}, removeEventListener() {},
    },
    location: { protocol: "http:", hash: "" },
    addEventListener() {}, removeEventListener() {},
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  return sandbox;
}

function loadScripts(sandbox, relPaths) {
  for (const rel of relPaths) {
    const full = path.join(ROOT, rel);
    vm.runInContext(fs.readFileSync(full, "utf8"), sandbox, { filename: rel });
  }
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("  ✓", name);
  } catch (err) {
    console.error("  ✗", name);
    console.error("   ", err.stack || err.message);
    process.exitCode = 1;
  }
}

const sb = createSandbox();
loadScripts(sb, [
  "public/assets/js/core/common.js",
  "public/assets/js/core/roadmap.js",
  "public/data/grammar.js",
  "public/data/reading.js",
  "public/data/listening.js",
  "public/data/writing.js",
  "public/data/writing-rel.js",
  "public/data/speaking.js",
  "public/data/mock.js",
  "public/data/vocab-index.js",
  "public/assets/js/grading/relevance.js",
  "public/assets/js/grading/speaking-grader.js",
]);

const { FA, FA_GRAMMAR, FA_READING, FA_LISTENING, FA_WRITING, FA_SPEAKING, FA_MOCK, FA_VOCAB_INDEX } = sb;

console.log("1. Kiểm tra ngân hàng đề:");

test("Mỗi kỹ năng đều có ít nhất 3 đề (2 Free + Pro)", () => {
  for (const [name, arr] of [["Grammar", FA_GRAMMAR], ["Reading", FA_READING], ["Listening", FA_LISTENING], ["Writing", FA_WRITING], ["Speaking", FA_SPEAKING]]) {
    assert.ok(Array.isArray(arr) && arr.length >= 3, `${name} cần ít nhất 3 đề, hiện có ${arr && arr.length}`);
    const ids = new Set(arr.map((x) => x.id));
    assert.equal(ids.size, arr.length, `${name} có id đề bị trùng`);
  }
});

test("FA_GRAMMAR: 50 câu/đề (25 grammar + 25 vocab), đáp án & giải thích hợp lệ", () => {
  for (const t of FA_GRAMMAR) {
    assert.equal(t.questions.length, 50, `${t.id}: phải có 50 câu`);
    assert.equal(t.questions.filter((q) => q.sec === "grammar").length, 25, `${t.id}: thiếu câu grammar`);
    assert.equal(t.questions.filter((q) => q.sec === "vocab").length, 25, `${t.id}: thiếu câu vocab`);
    t.questions.forEach((q, i) => {
      assert.ok(q.q && q.q.trim(), `${t.id} câu ${i + 1}: thiếu nội dung`);
      assert.ok(Array.isArray(q.o) && q.o.length >= 3 && q.o.length <= 4, `${t.id} câu ${i + 1}: số lựa chọn không hợp lệ`);
      assert.equal(new Set(q.o).size, q.o.length, `${t.id} câu ${i + 1}: có lựa chọn trùng nhau`);
      assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < q.o.length, `${t.id} câu ${i + 1}: chỉ số đáp án a=${q.a} ngoài phạm vi`);
      assert.ok(q.e && q.e.trim(), `${t.id} câu ${i + 1}: thiếu giải thích`);
    });
  }
});

test("FA_READING: 4–5 part (1–2 bài sắp xếp), chỗ trống/ghép nối/tiêu đề hợp lệ", () => {
  for (const t of FA_READING) {
    const types = t.parts.map((p) => p.type).join(",");
    assert.ok(types === "gap,order,order,opinion,heading" || types === "gap,order,opinion,heading", `${t.id}: sai cấu trúc part (${types})`);
    const p1 = t.parts[0], p4 = t.parts[t.parts.length - 2], p5 = t.parts[t.parts.length - 1];
    p1.gaps.forEach((g, k) => {
      assert.ok(p1.text.includes(`{${k}}`), `${t.id} Part 1: thiếu chỗ trống {${k}}`);
      assert.ok(Number.isInteger(g.a) && g.a >= 0 && g.a < g.o.length, `${t.id} Part 1 gap ${k}: a không hợp lệ`);
      assert.ok(g.e && g.e.trim(), `${t.id} Part 1 gap ${k}: thiếu giải thích`);
    });
    for (const ord of t.parts.filter((p) => p.type === "order")) {
      assert.ok(ord.first && ord.sentences.length >= 4 && ord.sentences.length <= 5, `${t.id} ${ord.title}: phải có 1 câu đầu + 4–5 câu sắp xếp`);
    }
    assert.equal(p4.people.length, 4, `${t.id} Part 4: phải có 4 người`);
    assert.equal(p4.questions.length, 7, `${t.id} Part 4: phải có 7 câu hỏi`);
    p4.questions.forEach((q, k) => assert.ok(q.a >= 0 && q.a < p4.people.length, `${t.id} Part 4 câu ${k + 1}: a không hợp lệ`));
    assert.ok(p5.headings.length >= p5.paragraphs.length, `${t.id} Part 5: thiếu tiêu đề`);
    const usedHeadings = p5.paragraphs.map((p) => p.a);
    usedHeadings.forEach((a, k) => assert.ok(a >= 0 && a < p5.headings.length, `${t.id} Part 5 đoạn ${k + 1}: a không hợp lệ`));
    assert.equal(new Set(usedHeadings).size, p5.paragraphs.length, `${t.id} Part 5: có tiêu đề bị dùng trùng`);
  }
});

test("FA_LISTENING: đủ 4 part (13 mcq, 4 speakers, conv, 2 mono), script & đáp án hợp lệ", () => {
  const checkScript = (sc, label) => {
    assert.ok(Array.isArray(sc) && sc.length > 0, `${label}: script rỗng`);
    sc.forEach((ln) => {
      assert.ok(ln.s === "m" || ln.s === "f", `${label}: giọng '${ln.s}' phải là m hoặc f`);
      assert.ok(ln.t && ln.t.trim(), `${label}: dòng thoại rỗng`);
    });
  };
  for (const t of FA_LISTENING) {
    assert.deepEqual(Array.from(t.parts.map((p) => p.type)), ["mcq", "speakers", "conv", "mono"], `${t.id}: sai cấu trúc 4 part`);
    const [p1, p2, p3, p4] = t.parts;
    assert.equal(p1.items.length, 13, `${t.id} Part 1: phải có 13 câu`);
    p1.items.forEach((it, k) => {
      assert.ok(it.a >= 0 && it.a < it.o.length, `${t.id} Part 1 câu ${k + 1}: a không hợp lệ`);
      checkScript(it.script, `${t.id} Part 1 câu ${k + 1}`);
    });
    assert.equal(p2.speakers.length, 4, `${t.id} Part 2: phải có 4 người nói`);
    assert.equal(p2.options.length, 6, `${t.id} Part 2: phải có 6 lựa chọn`);
    const spAns = p2.speakers.map((s) => s.a);
    assert.equal(new Set(spAns).size, 4, `${t.id} Part 2: đáp án 4 người nói bị trùng`);
    p2.speakers.forEach((sp, k) => {
      assert.ok(sp.a >= 0 && sp.a < p2.options.length, `${t.id} Part 2 speaker ${k}: a không hợp lệ`);
      checkScript(sp.script, `${t.id} Part 2 speaker ${k}`);
    });
    checkScript(p3.script, `${t.id} Part 3`);
    p3.statements.forEach((st, k) => assert.ok(["Man", "Woman", "Both"].includes(st.a), `${t.id} Part 3 câu ${k + 1}: a='${st.a}' không hợp lệ`));
    assert.equal(p4.talks.length, 2, `${t.id} Part 4: phải có 2 bài nói`);
    p4.talks.forEach((tk, k) => {
      checkScript(tk.script, `${t.id} Part 4 talk ${k + 1}`);
      assert.equal(tk.questions.length, 2, `${t.id} Part 4 talk ${k + 1}: phải có 2 câu hỏi`);
      tk.questions.forEach((q, j) => assert.ok(q.a >= 0 && q.a < q.o.length, `${t.id} Part 4 talk ${k + 1} q${j + 1}: a không hợp lệ`));
    });
  }
});

test("FA_WRITING + writing-rel.js: đủ tiêu chí REL và toàn bộ bài mẫu đạt điểm nội dung tối đa", () => {
  for (const t of FA_WRITING) {
    assert.equal(t.p1.questions.length, 5, `${t.id} p1: phải có 5 câu`);
    t.p1.questions.forEach((q, k) => {
      assert.ok(q.t, `${t.id} p1[${k}]: chưa khai báo kiểu trong writing-rel.js`);
      const r = FA.rel.p1(q.t, q.q, q.s);
      assert.equal(r.score, 1, `${t.id} p1[${k}] mẫu "${q.s}" chỉ đạt ${r.score} (${r.why})`);
      const wc = FA.wordCount(q.s);
      assert.ok(wc >= 1 && wc <= 5, `${t.id} p1[${k}] mẫu "${q.s}" có ${wc} từ (yêu cầu 1–5)`);
    });

    assert.ok(Array.isArray(t.p2.r) && t.p2.r.length > 0, `${t.id} p2: thiếu tiêu chí trong writing-rel.js`);
    const r2 = FA.rel.factor(t.p2.r, t.p2.q, t.p2.s);
    assert.equal(r2.frac, 1, `${t.id} p2 mẫu thiếu ý: ${r2.missing.join(", ")}`);
    assert.equal(r2.copied, false, `${t.id} p2 mẫu bị phạt chép đề`);

    assert.equal(t.p3.questions.length, 3, `${t.id} p3: phải có 3 câu`);
    t.p3.questions.forEach((q, k) => {
      assert.ok(Array.isArray(q.r) && q.r.length > 0, `${t.id} p3[${k}]: thiếu tiêu chí trong writing-rel.js`);
      const r3 = FA.rel.factor(q.r, q.q, q.s);
      assert.equal(r3.frac, 1, `${t.id} p3[${k}] mẫu thiếu ý: ${r3.missing.join(", ")}`);
      assert.equal(r3.copied, false, `${t.id} p3[${k}] mẫu bị phạt chép đề`);
    });

    for (const [k, em] of [["p4a", t.p4.informal], ["p4b", t.p4.formal]]) {
      assert.ok(Array.isArray(em.r) && em.r.length > 0, `${t.id} ${k}: thiếu tiêu chí trong writing-rel.js`);
      const r4 = FA.rel.factor(em.r, t.p4.notice, em.s);
      assert.equal(r4.frac, 1, `${t.id} ${k} mẫu thiếu ý: ${r4.missing.join(", ")}`);
      assert.equal(r4.copied, false, `${t.id} ${k} mẫu bị phạt chép đề`);
    }
  }
});

test("FA_SPEAKING: đầy đủ 4 part và ảnh minh họa hợp lệ", () => {
  for (const t of FA_SPEAKING) {
    assert.equal(t.p1.length, 3, `${t.id} p1: phải có 3 câu`);
    assert.ok(t.p2.photo && t.p2.photo.cap && t.p2.questions.length === 3, `${t.id} p2 không hợp lệ`);
    assert.ok(t.p3.photos.length === 2 && t.p3.questions.length === 3, `${t.id} p3 không hợp lệ`);
    assert.ok(t.p4.questions.length >= 1 && t.p4.questions.length <= 4 && t.p4.s, `${t.id} p4 không hợp lệ`);
    for (const ph of [t.p2.photo, ...t.p3.photos, t.p4.photo].filter(Boolean)) {
      assert.ok(ph.cap && (ph.emo || ph.img), `${t.id}: ảnh thiếu cap/emo/img`);
      if (ph.img) assert.ok(fs.existsSync(path.join(ROOT, "public", ph.img)), `${t.id}: không có file ảnh ${ph.img}`);
    }
  }
});


test("FA_MOCK (Full Test): mỗi bộ tham chiếu đủ 5 đề lẻ có thật, id bộ không trùng, có ít nhất 1 bộ Free", () => {
  assert.ok(Array.isArray(FA_MOCK) && FA_MOCK.length >= 2, "cần ít nhất 2 bộ Full Test");
  assert.equal(new Set(FA_MOCK.map((m) => m.id)).size, FA_MOCK.length, "id Full Test bị trùng");
  const banks = { grammar: FA_GRAMMAR, listening: FA_LISTENING, reading: FA_READING, writing: FA_WRITING, speaking: FA_SPEAKING };
  let free = 0;
  for (const m of FA_MOCK) {
    let allFree = true;
    for (const k of Object.keys(banks)) {
      const idx = banks[k].findIndex((x) => x.id === m.parts[k]);
      assert.ok(idx >= 0, m.id + ": không có đề " + k + " " + m.parts[k]);
      if (idx >= 2) allFree = false; // FA.PLAN.freeTests = 2
    }
    if (allFree) free++;
  }
  assert.ok(free >= 1, "nên có ít nhất 1 Full Test làm được với gói Free");
});


test("Flashcard CEFR + chủ đề (data/vocab-index.js + data/vocab/*.js): đủ bộ, đủ trường, không trùng từ, số thẻ khớp danh mục", () => {
  assert.ok(Array.isArray(FA_VOCAB_INDEX), "thiếu FA_VOCAB_INDEX");
  const cefr = FA_VOCAB_INDEX.filter((d) => d.section === "cefr"), topic = FA_VOCAB_INDEX.filter((d) => d.section === "topic");
  assert.equal(cefr.map((d) => d.en).join(","), "A1,A2,B1,B2,C1,C2", "cần đủ 6 bậc CEFR theo thứ tự");
  assert.equal(topic.length, 23, "cần 23 chủ đề");
  const ids = new Set();
  const POS = new Set(["n", "n phr", "v", "adj", "adj phr", "phr v", "idiom", "prep phr", "adv", "prep", "art", "det", "conj", "pron", "interj", "modal", "num"]);
  const sb2 = createSandbox();
  loadScripts(sb2, FA_VOCAB_INDEX.map((d) => "public/" + d.file));
  for (const m of FA_VOCAB_INDEX) {
    assert.ok(!ids.has(m.id), "trùng id bộ: " + m.id);
    ids.add(m.id);
    const d = sb2.FA_VOCAB_DECKS[m.id];
    assert.ok(d && d.id === m.id, m.file + ": không khai báo bộ " + m.id);
    assert.equal(d.cards.length, m.n, m.id + ": số thẻ khác danh mục");
    if (m.section === "topic") assert.equal(m.n, 200, m.id + ": chủ đề cần 200 từ");
    const seen = new Set();
    for (const c of d.cards) {
      assert.ok(c.w && c.m && c.u && c.x && c.x2, m.id + ": thẻ thiếu trường " + JSON.stringify(c));
      assert.ok(c.p && /^\/[^/]+\/$/.test(c.p), m.id + ": thiếu/sai phiên âm IPA cho " + c.w);
      assert.ok(POS.has(c.t), m.id + ": loại từ lạ " + c.t);
      assert.ok(!seen.has(c.w.toLowerCase()), m.id + ": trùng từ " + c.w);
      seen.add(c.w.toLowerCase());
    }
  }
});


test("Học ngữ pháp (data/grammar-index.js + data/grammar-lessons/*.js): 6 cấp, đủ chủ điểm, mỗi bài đủ 6 mục & 3 bảng, không có dòng ghi nguồn", () => {
  const sb3 = createSandbox();
  loadScripts(sb3, ["public/data/grammar-index.js"]);
  const IDX = sb3.FA_GRAMMAR_INDEX;
  assert.equal(IDX.map((L) => L.lv + ":" + L.topics.length).join(","), "A1:19,A2:16,B1:21,B2:16,C1:21,C2:8");
  loadScripts(sb3, IDX.map((L) => "public/" + L.file));
  const ids = new Set();
  for (const L of IDX) {
    const ts = sb3.FA_GRAMMAR_LESSONS[L.lv];
    assert.equal(ts.length, L.topics.length, L.lv + ": số chủ điểm khác mục lục");
    ts.forEach((tp, i) => {
      assert.equal(tp.n, i + 1, tp.id + ": sai thứ tự");
      assert.ok(!ids.has(tp.id), "trùng id " + tp.id);
      ids.add(tp.id);
      assert.equal(tp.sections.length, 6, tp.id + ": cần 6 mục");
      const tabs = tp.sections.flatMap((s) => s.items.filter((x) => x.table));
      assert.equal(tabs.length, 3, tp.id + ": cần 3 bảng");
      tabs.forEach((tb) => tb.table.forEach((r) => assert.equal(r.length, tb.table[0].length, tp.id + ": bảng lệch cột")));
      const txt = JSON.stringify(tp);
      assert.ok(!/forum/i.test(txt), tp.id + ": còn dòng ghi nguồn tài liệu gốc");
      assert.ok(/Chưa đúng:/.test(txt), tp.id + ": thiếu phần lỗi thường gặp");
    });
  }
});

test("Video ngữ pháp (data/grammar-videos.js): đủ 101 chủ điểm, có nguồn tác giả & không trùng video", () => {
  const sbV = createSandbox();
  loadScripts(sbV, ["public/data/grammar-index.js", "public/data/grammar-videos.js"]);
  const IDX = sbV.FA_GRAMMAR_INDEX;
  const VIDS = sbV.FA_GRAMMAR_VIDEOS;
  assert.ok(VIDS && typeof VIDS === "object", "thiếu FA_GRAMMAR_VIDEOS");
  const seen = new Set();
  for (const L of IDX) {
    for (const tp of L.topics) {
      const v = VIDS[tp.id];
      assert.ok(v, tp.id + ": thiếu video YouTube");
      assert.ok(/^[A-Za-z0-9_-]{11}$/.test(v.id), tp.id + ": mã video YouTube không hợp lệ: " + v.id);
      assert.ok(v.title && v.title.trim().length > 2, tp.id + ": thiếu tiêu đề video");
      assert.ok(v.author && v.author.trim().length > 1, tp.id + ": thiếu tên tác giả/kênh");
      assert.ok(/^https?:\/\//.test(v.authorUrl || ""), tp.id + ": thiếu link kênh tác giả");
      assert.ok(!seen.has(v.id), tp.id + ": trùng video " + v.id);
      seen.add(v.id);
    }
  }
});

console.log("\n2. Kiểm tra hàm quy đổi CEFR & chấm nội dung:");

test("FA.toCEFR và FA.speakingTo50 đúng ngưỡng quy đổi", () => {
  assert.equal(FA.toCEFR("overall", 39), "A1");
  assert.equal(FA.toCEFR("overall", 40), "A2");
  assert.equal(FA.toCEFR("overall", 80), "B1");
  assert.equal(FA.toCEFR("overall", 120), "B2");
  assert.equal(FA.toCEFR("overall", 160), "C1");
  assert.equal(FA.toCEFR("overall", 180), "C1");
  assert.equal(FA.toCEFR("overall", 181), "C2");
  assert.equal(FA.toCEFR("reading", 25.9), "A2");
  assert.equal(FA.toCEFR("reading", 26), "B1");
  assert.equal(FA.speakingTo50(0), 0);
  assert.equal(FA.speakingTo50(12), 30);
  assert.equal(FA.speakingTo50(20), 50);
  assert.equal(FA.wordCount("Hello, I'm twenty-two!"), 3);
  assert.equal(FA.fmtTime(65), "01:05");
});

test("FA.rel.p1 phạt chép đề, yes/no và chấm đúng kiểu câu trả lời", () => {
  assert.equal(FA.rel.p1("age", "How old are you?", "Yes").score, 0);
  assert.equal(FA.rel.p1("age", "How old are you?", "How old are you").echo, true);
  assert.equal(FA.rel.p1("age", "How old are you?", "I'm twenty-two.").score, 1);
  assert.equal(FA.rel.p1("weather", "What's the weather like today?", "It's sunny and warm.").score, 1);
  assert.equal(FA.rel.p1("weather", "What's the weather like today?", "I like football.").score, 0);
  assert.equal(FA.rel.p1("place", "Where do you live?", "home").score, 0.5);
  assert.equal(FA.rel.p1("place", "Where do you live?", "In Hanoi.").score, 1);
});

test("FA.rel.factor phát hiện chép đề và tích hợp điểm AI hợp lệ", () => {
  const notice = "Due to rising costs, the monthly membership fee will increase from 200,000 VND to 350,000 VND starting next month.";
  const copied = FA.rel.factor(FA_WRITING[2].p4.formal.r, notice, notice);
  assert.equal(copied.copied, true);
  assert.ok(copied.factor < 1);
  const withAI = FA.rel.factor(FA_WRITING[0].p2.r, "Please tell us why...", "Unrelated words", { frac: 0.2, missing: ["thiếu lý do"] });
  assert.ok(Math.abs(withAI.factor - (0.4 + 0.6 * 0.2)) < 1e-9);
  assert.deepEqual(Array.from(withAI.missing), ["thiếu lý do"]);
});

test("FA.speakAI (speaking-grader.js): đếm từ và chỉ bật khi có AI + nhận dạng giọng nói", () => {
  assert.equal(FA.speakAI.words("I'm 20 years old, really!"), 4); // chỉ đếm từ chữ cái
  assert.equal(FA.speakAI.words(""), 0);
  assert.equal(FA.speakAI.enabled(), false); // test không nạp ai-config.js / ai-grader.js
  assert.equal(FA.speakAI.supported(), false); // Node không có SpeechRecognition
});

test("Speaking phân biệt điểm AI, câu bỏ trống và câu chưa chấm được", () => {
  const steps = [{ part: 1 }, { part: 1 }, { part: 2 }, { part: 3 }, { part: 4 }];
  const result = FA.speakAI.summarize(steps, [true, false, true, true, false], {
    0: { score: 4.5, comment: "Đúng trọng tâm." }, 1: { score: 5 }, 2: { score: 0 },
  });
  assert.deepEqual(Array.from(result.questions, (q) => [q.status, q.score]), [
    ["graded", 4.5], ["blank", 0], ["graded", 0], ["ungraded", null], ["blank", 0],
  ]);
  assert.deepEqual(Array.from(result.rates), [2.25, 0, 0, 0]);
  assert.equal(result.pending, true);
  const blank = FA.speakAI.summarize(steps, steps.map(() => false));
  assert.equal(blank.pending, false);
  assert.equal(blank.rates.reduce((sum, score) => sum + score, 0), 0);
});

test("Speaking chế độ tự chấm (không AI) hiển thị đúng giao diện, cho phép chấm 0–5 và lưu speakRate", () => {
  const s2 = createSandbox();
  const noop = { onclick: null, style: { setProperty() {} }, textContent: "", innerHTML: "", classList: { toggle() {}, add() {}, remove() {} } };
  const replayBtn = { dataset: { replay: "0" }, onclick: null };
  const rateInputs = [0, 1, 2, 3].map((k) => ({ dataset: { selfRate: String(k) }, value: "0", oninput: null }));
  const valEls = [0, 1, 2, 3].map(() => ({ textContent: "" }));
  const totalEl = { textContent: "" }, cefrEl = { textContent: "" }, saveBtn = { onclick: null };
  const reviewEl = {
    innerHTML: "",
    querySelectorAll: (sel) => (sel === "[data-self-rate]" ? rateInputs : []),
    querySelector: (sel) => {
      if (sel === "[data-self-total]") return totalEl;
      if (sel === "[data-self-cefr]") return cefrEl;
      if (sel === "[data-save-self]") return saveBtn;
      const m = /^\[data-self-value="(\d)"\]$/.exec(sel);
      return m ? valEls[+m[1]] : null;
    },
  };
  const appEl = {
    id: "app", innerHTML: "",
    querySelectorAll: (sel) => (sel === "[data-replay]" ? [replayBtn] : []),
    querySelector: (sel) => (sel === "#review" ? reviewEl : noop),
  };
  s2.document.getElementById = (id) => (id === "app" ? appEl : null);
  s2.location.hash = "#/speaking/s1";
  s2.scrollTo = () => {};
  loadScripts(s2, [
    "public/assets/js/core/common.js",
    ...["grammar", "reading", "listening", "writing", "speaking"].map((name) => "public/data/" + name + ".js"),
    "public/assets/js/grading/speaking-grader.js",
  ]);
  s2.FA.saveAttempt("speaking", "s1", 0, {
    cefr: "A0",
    ans: { rates: [0, 0, 0, 0], responses: Array(10).fill(true), selfMode: true },
  });
  loadScripts(s2, ["public/assets/js/pages/exam.js"]);
  assert.ok(typeof replayBtn.onclick === "function");
  replayBtn.onclick();
  assert.match(reviewEl.innerHTML, /Tự chấm Speaking/);
  assert.match(reviewEl.innerHTML, /min="0" max="5" step="1"/);
  assert.match(reviewEl.innerHTML, /id="selfCefr"/);
  assert.doesNotMatch(reviewEl.innerHTML, /AI chưa chấm được/);
  assert.match(reviewEl.innerHTML, /3 câu về bản thân/);
  [4, 3, 4, 3].forEach((v, k) => { rateInputs[k].value = String(v); rateInputs[k].oninput(); });
  assert.equal(totalEl.textContent, 35);
  assert.equal(cefrEl.textContent, "B1");
  saveBtn.onclick();
  assert.equal(s2.FA.getAttempts("speaking", "s1")[0].score, 35);
  assert.deepEqual(Array.from(s2.FA.getAttempts("speaking", "s1")[0].ans.manualRates), [4, 3, 4, 3]);
  assert.deepEqual(Array.from(s2.FA.store.get("speakRate:s1", [])), [4, 3, 4, 3]);

  // Lượt AI chấm dở (câu 0 có AI, câu 1 bỏ trống, câu 2 lỗi AI) vẫn giữ nguyên thông báo AI khi xem lại
  s2.FA.saveAttempt("speaking", "s1", 10, {
    cefr: "A1",
    ans: {
      rates: [2.25, 0, 0, 0],
      responses: [true, false, true, false, false, false, false, false, false, false],
      trans: ["Hello everyone", "", "I see a park"],
      ai: { items: { 0: { score: 4.5, comment: "Trả lời tốt." } }, model: "test-model" },
    },
  });
  loadScripts(s2, ["public/assets/js/pages/exam.js"]);
  replayBtn.onclick();
  assert.match(reviewEl.innerHTML, /<b>AI chấm: 4\.5\/5<\/b> — Trả lời tốt\./);
  assert.match(reviewEl.innerHTML, /0\/5.*Chưa hoàn thành/);
  assert.match(reviewEl.innerHTML, /AI chưa chấm được/);
  assert.match(reviewEl.innerHTML, /Tự chấm Speaking/, "AI chấm dở vẫn hiện phần tự chấm bù");

  // Lượt AI đã chấm xong toàn bộ câu trả lời → ẩn hẳn phần tự chấm Speaking
  s2.FA.saveAttempt("speaking", "s1", 35, {
    cefr: "B2",
    ans: {
      rates: [4.5, 0, 0, 0],
      responses: [true, false, false, false, false, false, false, false, false, false],
      trans: ["Hello everyone, my family has four people."],
      ai: { items: { 0: { score: 4.5, comment: "Trả lời tốt." } }, model: "test-model" },
    },
  });
  loadScripts(s2, ["public/assets/js/pages/exam.js"]);
  replayBtn.onclick();
  assert.match(reviewEl.innerHTML, /<b>AI chấm: 4\.5\/5<\/b> — Trả lời tốt\./);
  assert.ok(!reviewEl.innerHTML.includes("Tự chấm Speaking"), "AI đã chấm xong thì bỏ phần tự chấm Speaking");
});

test("Speaking thêm dấu câu và thay nhận xét AI bị mất dấu tiếng Việt", () => {
  const steps = [{ part: 1 }, { part: 1 }, { part: 1 }];
  const { questions } = FA.speakAI.summarize(steps, [true, true, true], {
    0: { score: 2, comment: "Banjowi tra loi hoi qua ngan va thieu chi tiet de phat trien y." },
    1: { score: 3, comment: "  bạn   đã trả lời được ý chính  " },
    2: { score: 4, comment: "Bạn đã phát triển ý rõ ràng." },
  });
  assert.match(questions[0].comment, /^Bạn có thể .*\.$/u);
  assert.equal(questions[0].score, 2);
  assert.equal(questions[1].comment, "Bạn đã trả lời được ý chính.");
  assert.equal(questions[2].comment, "Bạn đã phát triển ý rõ ràng.");
});

test("exam.js hiển thị Hub và Bảng tiến độ (#/progress) tính đúng Overall CEFR", () => {
  const s2 = createSandbox();
  const appEl = {
    id: "app", innerHTML: "",
    querySelectorAll: () => [],
    querySelector: () => ({ onclick: null, classList: { toggle() {}, add() {}, remove() {} } }),
  };
  s2.document.getElementById = (id) => (id === "app" ? appEl : null);
  s2.location.hash = "#/progress";
  s2.scrollTo = () => {};
  loadScripts(s2, [
    "public/assets/js/core/common.js",
    "public/data/grammar.js",
    "public/data/reading.js",
    "public/data/listening.js",
    "public/data/writing.js",
    "public/data/writing-rel.js",
    "public/data/speaking.js",
    "public/assets/js/grading/relevance.js",
  ]);
  s2.FA.saveAttempt("listening", "l1", 34, { cefr: "B2" });
  s2.FA.saveAttempt("reading", "r1", 38, { cefr: "B2" });
  s2.FA.saveAttempt("writing", "w1", 32, { cefr: "B1" });
  s2.FA.saveAttempt("speaking", "s1", 30, { cefr: "B1" });
  loadScripts(s2, ["public/assets/js/pages/exam.js"]);
  assert.ok(appEl.innerHTML.includes("Bảng tiến độ học tập"));
  assert.ok(appEl.innerHTML.includes("<b>134</b><span>/200</span>"));
  assert.ok(appEl.innerHTML.includes("còn 26 điểm lên C1"));
});

test("Sổ câu sai vẫn hiện danh sách khi dữ liệu cũ có mục đã gỡ", () => {
  const s2 = createSandbox();
  const control = { onclick: null };
  const body = { innerHTML: "", querySelector: () => control, querySelectorAll: () => [] };
  const app = { innerHTML: "", querySelector: (sel) => sel === "#gymBody" ? body : null, querySelectorAll: () => [] };
  s2.document.getElementById = (id) => id === "app" ? app : null;
  s2.location.hash = "#/gym/wrong";
  s2.scrollTo = () => {};
  loadScripts(s2, [
    "public/assets/js/core/common.js",
    ...["grammar", "reading", "listening", "writing", "speaking"].map((name) => "public/data/" + name + ".js"),
  ]);
  const question = { id: "l1-p0-i10", src: "Listening · Đề 1", q: "Which room is the meeting in?", o: ["Room 401", "Room 104"], a: 0 };
  const legacy = [null, { id: "l1-p0-i9", removed: true }, question];
  s2.FA.store.set("wrongbook", legacy);
  loadScripts(s2, ["public/assets/js/pages/exam.js"]);
  assert.match(app.innerHTML, /Sổ câu sai \(1\)/);
  assert.match(body.innerHTML, /Which room is the meeting in\?/);
  assert.match(body.innerHTML, /Đáp án: Room 401/);
  assert.equal(s2.FA.store.get("wrongbook", []).length, legacy.length);
  s2.FA.addWrong({ ...question, id: "l1-p0-i9" });
  assert.equal(s2.FA.getWrongbook().length, 2);
});

test("Sổ câu sai mở đúng lượt đã lưu và cuộn đến câu Listening bị sai", () => {
  const s2 = createSandbox();
  const control = { onclick: null };
  let focused = false, scrolled = false;
  const target = { dataset: { reviewQuestion: "l1-p0-i10" }, classList: { add() {} }, setAttribute() {}, focus() { focused = true; }, scrollIntoView() { scrolled = true; } };
  const body = { innerHTML: "", querySelector: () => control, querySelectorAll: () => [] };
  const review = { innerHTML: "", querySelectorAll: (sel) => sel === "[data-review-question]" ? [target] : [] };
  const app = { innerHTML: "", querySelector: (sel) => sel === "#gymBody" ? body : sel === "#review" ? review : control, querySelectorAll: () => [] };
  s2.document.getElementById = (id) => id === "app" ? app : null;
  s2.location.hash = "#/gym/wrong";
  s2.scrollTo = () => {};
  loadScripts(s2, [
    "public/assets/js/core/common.js",
    ...["grammar", "reading", "listening", "writing", "speaking"].map((name) => "public/data/" + name + ".js"),
  ]);
  const question = s2.FA_LISTENING[0].parts[0].items[10];
  const item = { ...question, id: target.dataset.reviewQuestion, src: "Listening · Đề 1" };
  const ans = Array(17).fill(null);
  ans[10] = "Room 104";
  const savedAt = s2.FA.saveAttempt("listening", "l1", 6, { ans: ans.slice() });
  ans[10] = "Room 140";
  s2.FA.saveAttempt("listening", "l1", 8, { ans: ans.slice() });
  ans[10] = "Room 401";
  s2.FA.saveAttempt("listening", "l1", 10, { ans: ans.slice() });
  s2.FA.addWrong(item);
  s2.FA.addWrong({ ...item, attemptAt: savedAt });
  loadScripts(s2, ["public/assets/js/pages/exam.js"]);
  const url = "#/gym/wrong/" + item.id + "/" + savedAt;
  assert.ok(body.innerHTML.includes('href="' + url + '"'));
  s2.location.hash = url;
  loadScripts(s2, ["public/assets/js/pages/exam.js"]);
  assert.match(app.innerHTML, /Về Sổ câu sai/);
  assert.match(review.innerHTML, /class="opt wrong"[^>]*><span[^>]*>[^<]+<\/span>Room 104/);
  assert.ok(focused && scrolled);
  assert.equal(s2.FA.getAttempts("listening", "l1").length, 3);
});

test("FA.roadmap: ngưỡng mục tiêu, tick lộ trình theo bài đã làm, chuỗi ngày và giới hạn đề Free", () => {
  const T = FA.roadmap.targets("B2");
  assert.equal(T.overall, 120);
  assert.deepEqual(JSON.parse(JSON.stringify(T.skills)), { listening: 34, reading: 38, speaking: 41, writing: 40 });
  assert.equal(FA.roadmap.targets("C1").skills.reading, 46); // C1 dùng bảng "C" của kỹ năng
  assert.equal(FA.roadmap.targets("xyz").level, "B2"); // bậc lạ → mặc định B2

  const NOW = new Date(2026, 5, 15, 12).getTime(), DAY = 86400000;
  const banks = { listening: ["l1", "l2", "l3"], reading: ["r1", "r2", "r3"], speaking: ["s1", "s2", "s3"], writing: ["w1", "w2", "w3"], grammar: ["g1", "g2", "g3"] };
  const openCount = { listening: 2, reading: 2, speaking: 2, writing: 2, grammar: 2 }; // gói Free mở 2 đề đầu
  const base = { goal: { target: "B2", examDate: "2026-07-15" }, banks, openCount, attempts: {}, fcKnown: {}, tipsDone: [], vocabTotal: 100, tipsTotal: 20, now: NOW };

  // chưa làm gì
  let r = FA.roadmap.compute(base);
  assert.equal(r.pct, 0);
  assert.equal(r.currentStage, 0);
  assert.equal(r.streak, 0);
  assert.equal(r.daysLeft, 31);
  assert.equal(r.skills.listening.cap, 2);
  assert.ok(r.stages[2].tasks.every((t) => t.need === 2)); // "làm 3 đề" bị giới hạn còn 2 do gói Free
  assert.equal(r.skills.reading.nextId, "r1");

  // đã làm: Grammar g1, 30 flashcard (hôm nay), 5 mẹo, mỗi kỹ năng chính 1 đề; Listening điểm 40 (đạt mục tiêu 34)
  const fc = {}; for (let i = 0; i < 30; i++) fc["d|w" + i] = NOW;
  const attempts = {
    "grammar:g1": [{ score: 30, at: NOW - 2 * DAY }],
    "listening:l1": [{ score: 20, at: NOW - 3 * DAY }, { score: 40, at: NOW - 1 * DAY }],
    "reading:r1": [{ score: 30, at: NOW - 1 * DAY }],
    "speaking:s1": [{ score: 35, at: NOW - 4 * DAY }],
    "writing:w1": [{ score: 28, at: NOW - 5 * DAY }],
  };
  r = FA.roadmap.compute(Object.assign({}, base, { attempts, fcKnown: fc, tipsDone: [1, 2, 3, 4, 5] }));
  assert.equal(r.stages[0].done, true);
  assert.equal(r.stages[1].done, true);
  assert.equal(r.currentStage, 2);
  assert.equal(r.stages[2].state, "current");
  assert.equal(r.skills.listening.latest, 40); // lượt mới nhất, không phải lượt cao nhất
  assert.equal(r.skills.listening.best, 40);
  assert.equal(r.skills.listening.reached, true);
  assert.equal(r.skills.reading.reached, false);
  assert.equal(r.skills.reading.nextId, "r2"); // đề tiếp theo chưa làm
  assert.equal(r.overall.latest, 40 + 30 + 35 + 28);
  assert.equal(r.overall.reached, true); // 133 ≥ 120, nhưng chưa đủ: từng kỹ năng phải đạt ngưỡng riêng
  assert.equal(r.stages[3].done, false);
  assert.equal(r.weakest, "writing"); // 28/40 = 70% thấp nhất trong các kỹ năng chưa đạt
  assert.equal(r.streak, 6); // hôm nay (flashcard) + hôm qua … 5 ngày trước, liên tục
  assert.ok(r.days.length === 14 && r.days[13].n === 30);
  assert.ok(r.pace >= 1);
  assert.ok(r.next.length > 0 && r.next.every((t) => !t.done));

  // hôm nay chưa học → chuỗi tính tới hôm qua; bỏ một ngày thì chuỗi đứt
  r = FA.roadmap.compute(Object.assign({}, base, { attempts: { "grammar:g1": [{ score: 10, at: NOW - 1 * DAY }, { score: 10, at: NOW - 2 * DAY }, { score: 10, at: NOW - 4 * DAY }] } }));
  assert.equal(r.streak, 2);

  // hoàn thành hết: mỗi kỹ năng đạt ngưỡng
  const all = {};
  Object.keys(banks).forEach((k) => banks[k].slice(0, 3).forEach((id, i) => { all[k + ":" + id] = [{ score: 50, at: NOW - (i + 1) * 3600000 }]; }));
  r = FA.roadmap.compute(Object.assign({}, base, { attempts: all, fcKnown: fc, tipsDone: [1, 2, 3, 4, 5], openCount: { listening: 3, reading: 3, speaking: 3, writing: 3, grammar: 3 } }));
  assert.equal(r.complete, true);
  assert.equal(r.pct, 100);
  assert.equal(r.overall.reached, true);
  assert.equal(r.pace, null);
});

test("dashboard.js vẽ lộ trình, nhận mục tiêu đã lưu và không chặn khi chưa cấu hình Firebase", () => {
  const s2 = createSandbox();
  const appEl = { id: "app", innerHTML: "", querySelectorAll: () => [], querySelector: () => ({ onclick: null, onsubmit: null }) };
  s2.document.getElementById = (id) => (id === "app" ? appEl : null);
  loadScripts(s2, [
    "public/assets/js/core/common.js",
    "public/assets/js/core/roadmap.js",
    "public/data/grammar.js",
    "public/data/reading.js",
    "public/data/listening.js",
    "public/data/writing.js",
    "public/data/speaking.js",
    "public/data/vocab-index.js",
  ]);
  s2.FA.store.set("roadmap", { target: "C1", examDate: "" });
  s2.FA.saveAttempt("reading", "r1", 30);
  loadScripts(s2, ["public/assets/js/pages/dashboard.js"]);
  assert.ok(appEl.innerHTML.includes("Lộ trình học của bạn"));
  assert.ok(appEl.innerHTML.includes("Mục tiêu C1 · Overall ≥ 160/200"));
  assert.ok(appEl.innerHTML.includes("Các giai đoạn lộ trình"));
  assert.ok(!appEl.innerHTML.includes("Hãy <b>đăng nhập</b>"));
  // có Firebase nhưng chưa đăng nhập → hiện màn đăng nhập thay vì dashboard
  const s3 = createSandbox();
  const app3 = { id: "app", innerHTML: "", querySelectorAll: () => [], querySelector: () => ({ onclick: null }) };
  s3.document.getElementById = (id) => (id === "app" ? app3 : null);
  loadScripts(s3, ["public/assets/js/core/common.js", "public/assets/js/core/roadmap.js", "public/data/grammar.js", "public/data/reading.js", "public/data/listening.js", "public/data/writing.js", "public/data/speaking.js", "public/data/vocab-index.js"]);
  s3.FA.cloud = { enabled: () => true, cachedUser: () => null, authKnown: () => true, onChange() {}, signIn() {} };
  loadScripts(s3, ["public/assets/js/pages/dashboard.js"]);
  assert.ok(app3.innerHTML.includes("Hãy <b>đăng nhập</b>"));
  assert.ok(!app3.innerHTML.includes("Các giai đoạn lộ trình"));
});

test("FA.daily: điểm học theo ngày, chuỗi ngày, mục tiêu ngày và ăn mừng khi vừa đạt", () => {
  const s2 = createSandbox();
  loadScripts(s2, ["public/assets/js/core/common.js"]);
  const F2 = s2.FA, DAY = 86400000, NOW = new Date(2026, 5, 15, 12).getTime();
  const cel = [];
  F2.celebrate = (o) => cel.push(o);
  assert.equal(F2.daily.goal(), 20); // mặc định
  assert.equal(F2.daily.streak(NOW), 0);
  // 3 ngày liên tiếp có học (hôm qua, hôm kia, 3 ngày trước), hôm nay chưa → chuỗi vẫn tính tới hôm qua
  F2.store.set("activity", { [F2.dayKey(NOW - DAY)]: 5, [F2.dayKey(NOW - 2 * DAY)]: 3, [F2.dayKey(NOW - 3 * DAY)]: 1, [F2.dayKey(NOW - 5 * DAY)]: 9 });
  assert.equal(F2.daily.streak(NOW), 3);
  // học hôm nay: 19 điểm chưa đạt mục tiêu 20, thêm 1 → đạt, ăn mừng đúng một lần
  F2.daily.add(19, NOW);
  assert.equal(cel.length, 0);
  assert.equal(F2.daily.add(1, NOW), 20);
  assert.equal(cel.length, 1);
  assert.ok(cel[0].title.includes("mục tiêu hôm nay"));
  F2.daily.add(5, NOW);
  assert.equal(cel.length, 1); // đã đạt rồi thì không báo lại
  assert.equal(F2.daily.streak(NOW), 4);
  // lượt làm bài cũ (trước khi có nhật ký) cũng được tính là ngày có học
  F2.store.set("attempts", { "reading:r1": [{ score: 30, at: NOW - 4 * DAY }] });
  assert.equal(F2.daily.streak(NOW), 6);
  assert.equal(F2.daily.perDay()[F2.dayKey(NOW - 4 * DAY)], 10);
  // đổi mục tiêu: chỉ nhận 10/20/40
  F2.daily.setGoal(40);
  assert.equal(F2.daily.goal(), 40);
  F2.daily.setGoal(7);
  assert.equal(F2.daily.goal(), 20);
  // nộp bài qua saveAttempt cộng 10 điểm học
  const before = F2.daily.today();
  F2.saveAttempt("grammar", "g1", 30);
  assert.equal(F2.daily.today(), Math.max(before + 10, 10));
});

test("FA.roadmap.newlyDone: lần đầu chỉ ghi nhận, sau đó báo đúng giai đoạn vừa xong một lần", () => {
  const s2 = createSandbox();
  loadScripts(s2, ["public/assets/js/core/common.js", "public/assets/js/core/roadmap.js", "public/data/grammar.js", "public/data/reading.js", "public/data/listening.js", "public/data/writing.js", "public/data/speaking.js"]);
  const F2 = s2.FA;
  F2.store.set("tips-done", [1, 2, 3, 4, 5]);
  const fc = {}; for (let i = 0; i < 30; i++) fc["d|w" + i] = Date.now();
  F2.store.set("fc-known", fc);
  assert.equal(F2.roadmap.newlyDone().length, 0); // lần đầu: chưa có mốc → chỉ ghi nhận (giai đoạn 1 chưa xong vì thiếu Grammar)
  F2.saveAttempt("grammar", s2.FA_GRAMMAR[0].id, 30);
  const fresh = F2.roadmap.newlyDone();
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].id, "s1");
  assert.equal(F2.roadmap.newlyDone().length, 0); // không báo lại
});


test("FA.roadmap: có dữ liệu Học ngữ pháp + Full Test thì thêm việc tương ứng và tick theo tiến độ thật", () => {
  const banks = { listening: ["l1"], reading: ["r1"], speaking: ["s1"], writing: ["w1"], grammar: ["g1"] };
  const GI = [{ lv: "B1", topics: Array.from({ length: 6 }, (_, i) => ({ id: "b1-0" + (i + 1) })) }];
  const base = { goal: { target: "B2" }, banks, attempts: {}, fcKnown: {}, tipsDone: [], now: Date.now() };
  const old = FA.roadmap.compute(base);
  assert.equal(old.stages[0].tasks.length, 3, "không có dữ liệu mới → giữ nguyên lộ trình cũ");
  const r = FA.roadmap.compute(Object.assign({}, base, { grammarIndex: GI, grammarDone: { "b1-01": 1, "b1-02": 1 }, mockAvail: 2, mockDone: 0 }));
  const find = (id) => r.stages.flatMap((s) => s.tasks).find((x) => x.id === id);
  assert.equal(find("gr1").have, 2);
  assert.equal(find("gr1").need, 5);
  assert.equal(find("gr1").href, "grammar.html#b1-03", "gợi ý chủ điểm chưa học đầu tiên của cấp dưới mục tiêu");
  assert.equal(find("gr3").need, 6);
  assert.equal(find("mock").done, false);
  assert.equal(r.grammarN, 2);
  const r2 = FA.roadmap.compute(Object.assign({}, base, { grammarIndex: GI, grammarDone: {}, mockAvail: 2, mockDone: 1 }));
  assert.equal(r2.stages[3].tasks.find((x) => x.id === "mock").done, true);
});

test("FA.spell: nhận diện địa danh Việt Nam (Da Nang…) và hỗ trợ bỏ qua / hoàn tác", () => {
  const s2 = createSandbox();
  loadScripts(s2, ["public/assets/js/core/common.js", "public/assets/js/grading/spellcheck.js"]);
  const sp = s2.FA.spell;
  assert.equal(sp.isProperNoun("Da Nang", { kind: "Spelling", start: 0, end: 2, problem: "Da" }), true, "Da trong Da Nang đầu câu không bị báo lỗi");
  assert.equal(sp.isProperNoun("Da Nang is a coastal city.", { kind: "Spelling", start: 0, end: 2, problem: "Da" }), true);
  assert.equal(sp.isProperNoun("Ho Chi Minh City", { kind: "Spelling", start: 0, end: 2, problem: "Ho" }), true);
  assert.equal(sp.isProperNoun("Helo world", { kind: "Spelling", start: 0, end: 4, problem: "Helo" }), false, "lỗi chính tả thật đầu câu vẫn bị bắt");
  const issues = [{ kind: "Spelling", problem: "Bana" }];
  sp.addIgnored("Bana");
  assert.equal(sp.filterIgnored(issues).length, 0, "bỏ qua lọc lỗi ra khỏi danh sách");
  sp.removeIgnored("Bana");
  assert.equal(sp.filterIgnored(issues).length, 1, "hoàn tác khôi phục lại lỗi");
  for (const r of FA_READING) {
    assert.ok(r.parts.every((p) => !/^Part 5\b/.test(p.title)), `${r.id}: không được ghi Part 5 (Reading Aptis chỉ có 4 part)`);
  }
});

test("FA_STATS (data/stats.js): khớp 100% với số lượng thực tế trong ngân hàng đề", () => {
  const s2 = createSandbox();
  loadScripts(s2, ["public/data/stats.js"]);
  const st = s2.FA_STATS;
  assert.ok(st && typeof st === "object", "thiếu FA_STATS");
  assert.equal(st.grammarQuestions, FA_GRAMMAR.reduce((n, t) => n + t.questions.length, 0));
  assert.equal(st.grammarTests, FA_GRAMMAR.length);
  assert.equal(st.readingTests, FA_READING.length);
  assert.equal(st.listeningTests, FA_LISTENING.length);
  assert.equal(st.writingTests, FA_WRITING.length);
  assert.equal(st.speakingTests, FA_SPEAKING.length);
  assert.equal(st.mockTests, FA_MOCK.length);
  assert.equal(st.vocabCards, FA_VOCAB_INDEX.reduce((n, d) => n + d.n, 0));
  loadScripts(s2, ["public/data/exam-index.js"]);
  const ex = s2.FA_EXAM_INDEX;
  assert.ok(ex && typeof ex === "object", "thiếu FA_EXAM_INDEX");
  const fullMap = { grammar: FA_GRAMMAR, reading: FA_READING, listening: FA_LISTENING, writing: FA_WRITING, speaking: FA_SPEAKING };
  for (const k of Object.keys(fullMap)) {
    assert.equal(ex[k].length, fullMap[k].length, "FA_EXAM_INDEX." + k + " lệch số đề");
    ex[k].forEach((m, i) => {
      assert.equal(m.id, fullMap[k][i].id, "FA_EXAM_INDEX." + k + " lệch id");
      assert.equal(m.title, fullMap[k][i].title, "FA_EXAM_INDEX." + k + " lệch title");
    });
  }
});

if (process.exitCode) {
  console.error("\nMột số kiểm thử thất bại!");
} else {
  console.log(`\nTất cả ${passed} nhóm kiểm thử đều đạt!`);
}
