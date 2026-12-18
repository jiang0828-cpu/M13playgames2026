/**
 * @fileoverview T-016 教学视频片源索引契约、HTTPS 域名与路径安全校验、步骤与版本匹配、防错挂及无外链泄漏测试。
 * 使用 Node 内置 node:test 与 node:assert/strict，零第三方依赖，不修改存量 tests/acceptance.test.js。
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const YXData = require("../data/activities.js");
const YXTutorialsData = require("../data/tutorials.js");
const YXTutorials = require("../src/tutorials.js");
const YXRecommend = require("../src/recommend.js");
const YXStorage = require("../src/storage.js");
const YXApp = require("../app.js");

/**
 * 在 Node 环境下临时挂载最小无副作用的纯文本 DOM 桩，验证 buildTutorialCallout 绝不使用 innerHTML 或注入子标签。
 * @param {() => void} fn 在模拟 document 下执行的断言回调
 * @returns {void}
 */
function withMinimalDomStub(fn) {
  const prevDoc = globalThis.document;
  const makeNode = function (tag) {
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      className: "",
      attributes: {},
      dataset: {},
      children: [],
      eventListeners: {},
      setAttribute(k, v) {
        this.attributes[k] = String(v);
      },
      getAttribute(k) {
        return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null;
      },
      addEventListener(type, cb) {
        this.eventListeners[type] = cb;
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      get textContent() {
        return this.children
          .map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent))
          .join("");
      }
    };
    Object.defineProperty(el, "innerHTML", {
      get() {
        return "";
      },
      set() {
        throw new Error("禁止使用 innerHTML 渲染教学外链或片名");
      }
    });
    return el;
  };

  globalThis.document = {
    createElement: makeNode,
    createTextNode(str) {
      return { nodeType: 3, nodeValue: String(str) };
    }
  };
  try {
    fn();
  } finally {
    if (prevDoc === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = prevDoc;
    }
  }
}

// ==================== 1. 48 项全覆盖核验契约与运行时边界 ====================

test("T-016 契约 1：data/tutorials.js 覆盖全部 48 个内置活动 ID，数据只读冻结，上线项要素齐全且未通过项隐藏", () => {
  assert.ok(YXTutorialsData && Array.isArray(YXTutorialsData.TUTORIAL_RECORDS), "TUTORIAL_RECORDS 应为数组");
  assert.equal(Object.isFrozen(YXTutorialsData), true, "YXTutorialsData 应只读冻结");
  assert.equal(Object.isFrozen(YXTutorialsData.TUTORIAL_RECORDS), true, "TUTORIAL_RECORDS 应只读冻结");

  const audit = YXTutorials.validateTutorialCatalog(
    YXTutorialsData.TUTORIAL_RECORDS,
    YXData.BUILTIN_ACTIVITIES
  );
  assert.equal(audit.valid, true, "教学索引库校验错误：" + audit.errors.join("；"));
  assert.equal(audit.counts.totalActivities, 48);
  assert.equal(
    audit.counts.approved + audit.counts.pending_review + audit.counts.not_found + audit.counts.otherHidden,
    48,
    "去重分类合计必须严格等于 48"
  );
  assert.ok(audit.counts.approved >= 1, "至少应有一条经实测试播与内容复核通过的真实中文教学上线");

  for (const rec of YXTutorialsData.TUTORIAL_RECORDS) {
    assert.equal(Object.isFrozen(rec), true, rec.activityId + " 记录对象应只读冻结");
    const act = YXData.BUILTIN_ACTIVITIES.find((a) => a.id === rec.activityId);
    assert.ok(act, "记录关联的活动必须存在于内置 48 项库中：" + rec.activityId);

    const resolved = YXTutorials.resolveTutorialsForActivity(act, YXTutorialsData.TUTORIAL_RECORDS, {
      builtinActivities: YXData.BUILTIN_ACTIVITIES
    });

    if (rec.status === "approved") {
      assert.equal(rec.playbackVerified, true, rec.activityId + " 通过项须实测可播");
      assert.equal(rec.contentMatched, true, rec.activityId + " 通过项须正片内容匹配");
      assert.ok(rec.title && rec.title.trim().length > 0, rec.activityId + " 须有准确片名");
      assert.ok(rec.source === "央视网" || rec.source === "哔哩哔哩", rec.activityId + " 来源平台须在已审白名单内");
      assert.ok(rec.language && rec.language.trim().length > 0, rec.activityId + " 须标明实际语种");
      assert.ok(rec.usage && rec.usage.trim().length > 0, rec.activityId + " 须标明采用用途");
      const urlRes = YXTutorials.validateTutorialUrl(rec.url);
      assert.equal(urlRes.valid, true, rec.activityId + " URL 校验失败：" + urlRes.reason);
      assert.equal(resolved.hasAny, true, rec.activityId + " 通过项在匹配版本下应可解析显示");
    } else {
      const hasOtherApproved = YXTutorialsData.TUTORIAL_RECORDS.some(
        (x) => x.activityId === rec.activityId && x.status === "approved"
      );
      if (!hasOtherApproved) {
        assert.equal(resolved.hasAny, false, rec.activityId + " 未通过项在界面必须彻底隐藏");
        assert.equal(resolved.openingTutorial, null);
        assert.deepEqual(resolved.stepTutorials, {});
      }
    }
  }
});

test("T-016 契约 2：运行时代码不请求 .handoff 工作目录，src/tutorials.js 公开函数均含 JSDoc 类型注解", () => {
  const runtimeFiles = [
    path.join(__dirname, "../index.html"),
    path.join(__dirname, "../app.js"),
    path.join(__dirname, "../data/tutorials.js"),
    path.join(__dirname, "../src/tutorials.js")
  ];
  for (const fp of runtimeFiles) {
    const content = fs.readFileSync(fp, "utf8");
    assert.equal(
      /\.handoff[\\/]/i.test(content),
      false,
      path.basename(fp) + " 不得在运行时引用或加载 .handoff/ 下的研究底表"
    );
  }

  const tutSrc = fs.readFileSync(path.join(__dirname, "../src/tutorials.js"), "utf8");
  const exportedFns = Object.keys(YXTutorials).filter((k) => typeof YXTutorials[k] === "function");
  assert.ok(exportedFns.length >= 6, "src/tutorials.js 应导出核心纯函数");
  for (const fnName of exportedFns) {
    const pattern = new RegExp("\\/\\*\\*[\\s\\S]*?@(?:returns|param)[\\s\\S]*?\\*\\/\\s*function\\s+" + fnName + "\\b");
    assert.match(tutSrc, pattern, "src/tutorials.js 公开函数 " + fnName + " 缺少 JSDoc 注解");
  }

  const reportPath = path.join(__dirname, "../.handoff/out/T-016.md");
  if (fs.existsSync(reportPath)) {
    const reportMd = fs.readFileSync(reportPath, "utf8");
    for (const act of YXData.BUILTIN_ACTIVITIES) {
      assert.ok(reportMd.includes(act.id), ".handoff/out/T-016.md 应完整包含活动 ID：" + act.id);
    }
  }
});

// ==================== 2. HTTPS 域名、路径、凭据与参数安全白名单校验 ====================

test("T-016 安全校验：严格允许已审 HTTPS 视频直达页，拒绝非 HTTPS、内嵌凭据、伪装子域、搜索页、短链跳转与跟踪参数", () => {
  const goodCases = [
    "https://tv.cctv.com/2025/06/27/VIDE4LjIi2cP9GVHHuVS4PDp250627.shtml",
    "https://www.bilibili.com/video/BV1qW4y14717/",
    "https://www.bilibili.com/video/BV1BT4y1A7Jw/?p=1"
  ];
  for (const u of goodCases) {
    const r = YXTutorials.validateTutorialUrl(u);
    assert.equal(r.valid, true, "合法直达视频地址应通过：" + u + " (" + r.reason + ")");
  }

  const badCases = [
    ["", "EMPTY_URL"],
    ["http://tv.cctv.com/2025/06/27/VIDE4LjIi2cP9GVHHuVS4PDp250627.shtml", "NON_HTTPS_PROTOCOL"],
    ["javascript:alert(1)", "NON_HTTPS_PROTOCOL"],
    ["data:text/html,<script>alert(1)</script>", "NON_HTTPS_PROTOCOL"],
    ["file:///C:/video.mp4", "NON_HTTPS_PROTOCOL"],
    ["https://admin:secret@www.bilibili.com/video/BV1qW4y14717/", "EMBEDDED_CREDENTIALS"],
    ["https://user@tv.cctv.com/2025/06/27/VIDE4LjIi2cP9GVHHuVS4PDp250627.shtml", "EMBEDDED_CREDENTIALS"],
    ["https://www.bilibili.com:8443/video/BV1qW4y14717/", "NON_STANDARD_PORT"],
    ["https://tv.cctv.com.evil.example/2025/06/27/VIDE4LjIi2cP9GVHHuVS4PDp250627.shtml", "UNAUDITED_HOST"],
    ["https://www.bilibili.com.attacker.cn/video/BV1qW4y14717/", "UNAUDITED_HOST"],
    ["https://evilbilibili.com/video/BV1qW4y14717/", "UNAUDITED_HOST"],
    ["https://search.bilibili.com/all?keyword=%E6%95%B0%E7%8B%AC", "UNAUDITED_HOST"],
    ["https://b23.tv/abcdefg", "UNAUDITED_HOST"],
    ["https://www.youtube.com/watch?v=0aX1JfkAuQA", "UNAUDITED_HOST"],
    ["https://www.bilibili.com/", "INVALID_VIDEO_PATH"],
    ["https://www.bilibili.com/v/popular/all", "INVALID_VIDEO_PATH"],
    ["https://tv.cctv.com/index.shtml", "INVALID_VIDEO_PATH"],
    ["https://tv.cctv.com/so/?q=数独", "INVALID_VIDEO_PATH"],
    ["https://www.bilibili.com/video/BV1qW4y14717/?spm_id_from=333.337.search-card.all.click", "DISALLOWED_QUERY_PARAM"],
    ["https://www.bilibili.com/video/BV1qW4y14717/?vd_source=private_token", "DISALLOWED_QUERY_PARAM"],
    ["https://www.bilibili.com/video/BV1qW4y14717/?p=0", "INVALID_PAGE_PARAM"],
    ["https://www.bilibili.com/video/BV1qW4y14717/?p=abc", "INVALID_PAGE_PARAM"],
    ["https://www.bilibili.com/video/BV1qW4y14717/#reply123", "DISALLOWED_HASH"]
  ];

  for (const [badUrl, expectedCode] of badCases) {
    const res = YXTutorials.validateTutorialUrl(badUrl);
    assert.equal(res.valid, false, "危险或违规地址必须拒绝：" + badUrl);
    assert.equal(res.errorCode, expectedCode, "错误码不符：" + badUrl);
  }
});

// ==================== 3. 受控夹具覆盖完整教学、局部技巧、错版、改编、同名与异常 ====================

test("T-016 受控夹具：覆盖完整教学、局部步骤、越界步号、无片、待核、受限、停用、错版本、旧快照、草稿与同名改编", () => {
  const sampleAct = YXData.BUILTIN_ACTIVITIES.find((a) => a.id === "family-color-detective");
  assert.ok(sampleAct && sampleAct.steps.length === 3);

  const baseApproved = {
    activityId: "family-color-detective",
    ruleVersion: "1.0.0",
    scope: "step_tip",
    step: 2,
    title: "测试教学片名",
    url: "https://www.bilibili.com/video/BV1zEet6YEMB/",
    source: "哔哩哔哩",
    language: "中文讲解",
    usage: "演示用是或否缩小猜测范围。",
    durationSeconds: 61,
    checkedAt: "2026-12-16",
    playbackVerified: true,
    contentMatched: true,
    status: "approved"
  };

  // 1. 完整玩法教学 -> 挂在 openingTutorial，不挂局部步骤；时长核实后正确格式化
  const fullCatalog = [
    Object.assign({}, baseApproved, {
      scope: "full",
      step: null,
      durationSeconds: 64.44
    })
  ];
  const rFull = YXTutorials.resolveTutorialsForActivity(sampleAct, fullCatalog, {
    builtinActivities: YXData.BUILTIN_ACTIVITIES
  });
  assert.equal(rFull.hasAny, true);
  assert.ok(rFull.openingTutorial);
  assert.equal(rFull.openingTutorial.scopeLabel, "完整教学");
  assert.equal(rFull.openingTutorial.durationText, "1分04秒");
  assert.deepEqual(rFull.stepTutorials, {});

  // 2. 局部技巧 / 示范片段 / 安全参考 -> 仅挂对应步骤；未核实时长不猜测输出；同一步骤重复记录仅取首条
  const stepCatalog = [
    Object.assign({}, baseApproved, { step: 2, scope: "step_tip", durationSeconds: null, title: "首选第2步技巧" }),
    Object.assign({}, baseApproved, { step: 2, scope: "demo_clip", title: "重复第2步次选应被去重" }),
    Object.assign({}, baseApproved, {
      step: 1,
      scope: "safety_tip",
      source: "央视网",
      url: "https://tv.cctv.com/2025/06/27/VIDE4LjIi2cP9GVHHuVS4PDp250627.shtml",
      title: "第1步安全提示"
    })
  ];
  const rStep = YXTutorials.resolveTutorialsForActivity(sampleAct, stepCatalog, {
    builtinActivities: YXData.BUILTIN_ACTIVITIES
  });
  assert.equal(rStep.hasAny, true);
  assert.equal(rStep.openingTutorial, null);
  assert.equal(rStep.stepTutorials[1].scopeLabel, "第 1 步安全参考");
  assert.equal(rStep.stepTutorials[2].scopeLabel, "第 2 步技巧");
  assert.equal(rStep.stepTutorials[2].title, "首选第2步技巧");
  assert.equal(rStep.stepTutorials[2].durationText, "");
  assert.equal(rStep.stepTutorials[3], undefined);

  // 3. 越界步骤号（step=0、step=4）及 full 误带 step -> 拦截隐藏
  for (const badRec of [
    Object.assign({}, baseApproved, { step: 0 }),
    Object.assign({}, baseApproved, { step: 4 }),
    Object.assign({}, baseApproved, { scope: "full", step: 1 })
  ]) {
    const chk = YXTutorials.validateTutorialRecord(badRec, sampleAct);
    assert.equal(chk.valid, false);
    const res = YXTutorials.resolveTutorialsForActivity(sampleAct, [badRec]);
    assert.equal(res.hasAny, false);
  }

  // 4. 无片（not_found）、待复核（pending_review）、登录受限（restricted）、失效停用（disabled）、未实测或内容不符 -> 全部隐藏
  for (const hiddenRec of [
    { activityId: sampleAct.id, ruleVersion: "1.0.0", checkedAt: "2026-12-16", status: "not_found", reason: "暂无匹配片源" },
    { activityId: sampleAct.id, ruleVersion: "1.0.0", checkedAt: "2026-12-16", status: "pending_review", reason: "待复核时间码" },
    { activityId: sampleAct.id, ruleVersion: "1.0.0", checkedAt: "2026-12-16", status: "restricted", reason: "外站请求登录" },
    { activityId: sampleAct.id, ruleVersion: "1.0.0", checkedAt: "2026-12-16", status: "disabled", reason: "链接已失效" },
    Object.assign({}, baseApproved, { playbackVerified: false }),
    Object.assign({}, baseApproved, { contentMatched: false }),
    Object.assign({}, baseApproved, { url: "https://search.bilibili.com/all?keyword=test" })
  ]) {
    const res = YXTutorials.resolveTutorialsForActivity(sampleAct, [hiddenRec]);
    assert.equal(res.hasAny, false, "未通过或异常记录不得在界面显示：" + JSON.stringify(hiddenRec));
  }

  // 5. 规则版本不匹配 & 旧历史快照（v0.9.0 或步骤已改动的旧快照） -> 绝不错挂
  const oldVersionSnapshot = Object.assign({}, sampleAct, { version: "0.9.0" });
  assert.equal(
    YXTutorials.resolveTutorialsForActivity(oldVersionSnapshot, [baseApproved], {
      builtinActivities: YXData.BUILTIN_ACTIVITIES
    }).hasAny,
    false,
    "旧版本历史规则快照不得错挂新版教学视频"
  );

  const alteredStepSnapshot = Object.assign({}, sampleAct, {
    steps: [sampleAct.steps[0], "旧快照中完全不同的第二步规则描述", sampleAct.steps[2]]
  });
  assert.equal(
    YXTutorials.resolveTutorialsForActivity(alteredStepSnapshot, [baseApproved], {
      builtinActivities: YXData.BUILTIN_ACTIVITIES
    }).hasAny,
    false,
    "步骤内容已变更的快照不得错挂原步骤技巧视频"
  );

  // 6. 改编卡、同名自创卡与草稿卡 -> 绝不自动沿用或按同名错挂原片
  const adaptedCard = Object.assign({}, sampleAct, {
    id: "custom-adapt-color",
    title: "颜色侦探",
    parentId: "family-color-detective",
    parentTitle: "颜色侦探"
  });
  const sameTitleCustomCard = Object.assign({}, sampleAct, {
    id: "custom-same-title",
    title: "颜色侦探",
    parentId: null,
    parentTitle: null
  });
  const draftCard = Object.assign({}, sampleAct, {
    isDraft: true
  });

  for (const card of [adaptedCard, sameTitleCustomCard, draftCard]) {
    const res = YXTutorials.resolveTutorialsForActivity(card, [baseApproved], {
      builtinActivities: YXData.BUILTIN_ACTIVITIES
    });
    assert.equal(res.hasAny, false, "改编卡、同名自创卡和草稿卡均不得错挂原片");
  }
});

// ==================== 4. 纯文本 DOM 渲染防 XSS 与点击前零外部元素 ====================

test("T-016 DOM 安全：含特殊字符与脚本标签的片名按纯文本渲染，a 标签具备 _blank 与 noopener noreferrer，空输入不留空框", () => {
  withMinimalDomStub(() => {
    assert.equal(YXApp.buildTutorialCallout(null), null, "空教学对象应返回 null，不留空框");

    const sampleAct = YXData.BUILTIN_ACTIVITIES.find((a) => a.id === "solo-sudoku");
    const dangerousTitle = '《六宫数独》<img src="https://evil.example/p.png" onerror="alert(1)"> & "技巧"';
    const resolved = YXTutorials.resolveTutorialsForActivity(sampleAct, [
      {
        activityId: "solo-sudoku",
        ruleVersion: sampleAct.version,
        scope: "step_tip",
        step: 2,
        title: dangerousTitle,
        url: "https://www.bilibili.com/video/BV1qW4y14717/",
        source: "哔哩哔哩",
        language: "中文讲解",
        usage: "测试 <script>alert(2)</script> 纯文本用途说明",
        durationSeconds: 236,
        checkedAt: "2026-12-16",
        playbackVerified: true,
        contentMatched: true,
        status: "approved"
      }
    ]);

    assert.equal(resolved.hasAny, true);
    const node = YXApp.buildTutorialCallout(resolved.stepTutorials[2]);
    assert.ok(node, "有效教学条目应生成提示卡节点");

    // 递归搜集所有元素标签，确保没有任何 img / iframe / video / script 元素（点击前零站外资源请求）
    const tags = [];
    let anchorNode = null;
    const walk = (n) => {
      if (!n || n.nodeType !== 1) return;
      tags.push(n.tagName);
      if (n.tagName === "A") anchorNode = n;
      for (const ch of n.children) walk(ch);
    };
    walk(node);

    assert.equal(tags.includes("IMG"), false, "不得创建外部图片节点");
    assert.equal(tags.includes("IFRAME"), false, "不得内嵌外部播放器 iframe");
    assert.equal(tags.includes("VIDEO"), false, "不得加载站内 video 资源");
    assert.equal(tags.includes("SCRIPT"), false, "特殊字符片名不得解析为 script 标签");

    assert.ok(anchorNode, "应包含可点击 a 链接");
    assert.equal(anchorNode.getAttribute("href"), "https://www.bilibili.com/video/BV1qW4y14717/");
    assert.equal(anchorNode.getAttribute("target"), "_blank");
    assert.equal(anchorNode.getAttribute("rel"), "noopener noreferrer");
    assert.ok(anchorNode.textContent.includes(dangerousTitle), "特殊字符片名应完整按纯文本原样显示");
    assert.ok(anchorNode.textContent.includes("在新窗口打开"), "应明确提示在新窗口打开");
  });
});

// ==================== 5. 分享邀请与 JSON 备份零外链、零隐私泄漏 ====================

test("T-016 隐私与数据边界：公开邀请文案与手动 JSON 备份均不夹带任何外部视频链接或私人备注", () => {
  for (const act of YXData.BUILTIN_ACTIVITIES) {
    const invite = YXRecommend.buildInviteShareText(act, { people: act.players.optimal[0] });
    assert.equal(/https?:\/\//i.test(invite), false, act.id + " 公开邀请文本不得夹带外部链接");
    assert.equal(/bilibili\.com|cctv\.com/i.test(invite), false, act.id + " 公开邀请不得夹带视频平台域名");
  }

  const memMap = new Map();
  const mockStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, String(v)),
    removeItem: (k) => memMap.delete(k)
  };
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = mockStorage;
  try {
    const store = YXStorage.createStorageManager(YXData.BUILTIN_ACTIVITIES);
    store.toggleFavorite("solo-sudoku");
    store.addPlayLog({
      activityId: "solo-sudoku",
      playedAt: "2026-12-16",
      rating: "想再玩",
      privateNote: "私人备注：下次试试更难的六宫格"
    });
    const backupJson = store.exportBackupJson();
    assert.equal(/bilibili\.com|tv\.cctv\.com/i.test(backupJson), false, "个人 JSON 备份不得写入教学视频外链数据");
    assert.equal(/TUTORIAL_RECORDS/i.test(backupJson), false, "个人 JSON 备份不得混入静态教学目录");
  } finally {
    if (prevLS === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = prevLS;
    }
  }
});
