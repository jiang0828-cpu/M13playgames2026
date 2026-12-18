/**
 * @fileoverview 游戏人间 M1 单元测试与全场景验收测试（对应 .handoff/tasks/验收.md 必测 1–8）。
 * 使用 Node 内置 node:test 与 node:assert/strict，无第三方依赖。
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const YXData = require("../data/activities.js");
const YXCost = require("../src/cost.js");
const YXValidate = require("../src/validate.js");
const YXRecommend = require("../src/recommend.js");
const YXStorage = require("../src/storage.js");

/**
 * 构造基于内存字典的可持久化模拟 localStorage 后端（用于模拟页面刷新恢复）。
 * @returns {{getItem: (k: string) => string|null, setItem: (k: string, v: string) => void, removeItem: (k: string) => void}} 模拟存储
 */
function createMockLocalStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, val) {
      map.set(key, String(val));
    },
    removeItem(key) {
      map.delete(key);
    }
  };
}

// ==================== 必测 1 & 6：48 项数据契约、长局分段加总与公开函数注解 ====================

test("必测 1 & 6：校验 48 个不同 id（32 日常四场景各 8 + 16 长局四偏好各 4 + 4 张主打卡）及完整 3.1/长局分段契约", () => {
  const libCheck = YXValidate.validateLibrary(YXData.BUILTIN_ACTIVITIES);
  assert.equal(libCheck.valid, true, "内置库契约错误：" + libCheck.errors.join("; "));
  assert.equal(libCheck.summary.total, 48);
  assert.equal(libCheck.summary.dailyTotal, 32);
  assert.equal(libCheck.summary.longTotal, 16);
  assert.equal(libCheck.summary.featuredTotal, 4);

  assert.deepEqual(libCheck.summary.byScene, {
    solo: 8,
    family: 8,
    friends: 8,
    business: 8
  });
  assert.deepEqual(libCheck.summary.byPlayStyle, {
    compete: 4,
    explore: 4,
    cocreate: 4,
    serial: 4
  });

  // 确认只读冻结且每一项步骤非空、长局精简场与完整场分段加总严格等于总时长
  assert.equal(Object.isFrozen(YXData.BUILTIN_ACTIVITIES), true);
  for (const act of YXData.BUILTIN_ACTIVITIES) {
    assert.ok(act.steps.length >= 3, act.id + " 步骤不足 3 条");
    if (act.kind === "long") {
      const compactSum = act.longSession.tiers.compact.segments.reduce((s, x) => s + x.minutes, 0);
      const fullSum = act.longSession.tiers.full.segments.reduce((s, x) => s + x.minutes, 0);
      assert.equal(compactSum, act.longSession.tiers.compact.totalMinutes, act.id + " 精简场分段加总不一致");
      assert.equal(fullSum, act.longSession.tiers.full.totalMinutes, act.id + " 完整场分段加总不一致");
      assert.ok(fullSum > compactSum, act.id + " 完整场时长应大于精简场");
    }
  }
});

test("必测 1（代码规范）：src/ 与 app.js 公开导出函数均含 JSDoc 说明与类型注解", () => {
  const files = [
    path.join(__dirname, "../src/cost.js"),
    path.join(__dirname, "../src/validate.js"),
    path.join(__dirname, "../src/recommend.js"),
    path.join(__dirname, "../src/storage.js"),
    path.join(__dirname, "../app.js")
  ];
  const modules = [
    require("../src/cost.js"),
    require("../src/validate.js"),
    require("../src/recommend.js"),
    require("../src/storage.js"),
    require("../app.js")
  ];

  files.forEach((filePath, idx) => {
    const source = fs.readFileSync(filePath, "utf8");
    const exportedFns = Object.keys(modules[idx]).filter((k) => typeof modules[idx][k] === "function");
    assert.ok(exportedFns.length > 0, path.basename(filePath) + " 应有导出函数");
    for (const fnName of exportedFns) {
      const pattern = new RegExp("\\/\\*\\*[\\s\\S]*?@(?:returns|param)[\\s\\S]*?\\*\\/\\s*function\\s+" + fnName + "\\b");
      assert.match(source, pattern, path.basename(filePath) + " 的公开函数 " + fnName + " 缺少 JSDoc 类型注解说明");
    }
  });
});

// ==================== 必测 2：四类典型日常场景精确命中与三选一去重 ====================

test("必测 2：亲子颜色侦探、朋友扑克凑十、商务桌上策展人、独处一色散步均精确可寻", () => {
  // 1. 亲子 2 人、4 岁、餐桌 5 分钟、无道具、0 元 -> 颜色侦探
  const rFamily = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "family",
    people: 2,
    childAge: 4,
    venue: "dining_table",
    minutes: 5,
    noProps: true,
    maxBudget: 0
  });
  assert.equal(rFamily.ok, true);
  assert.ok(
    rFamily.allMatches.some((m) => m.activity.id === "family-color-detective"),
    "亲子餐桌 5 分钟无道具 0 元应命中《颜色侦探》"
  );

  // 2. 朋友 4 人、有牌、15 分钟 -> 扑克凑十
  const rFriends = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "friends",
    people: 4,
    availableItems: ["有牌"],
    minutes: 15
  });
  assert.equal(rFriends.ok, true);
  assert.ok(
    rFriends.allMatches.some((m) => m.activity.id === "friends-poker-make-ten"),
    "朋友 4 人有牌 15 分钟应命中《扑克凑十》"
  );

  // 3. 商务 6 人、8 分钟 -> 桌上策展人
  const rBiz = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "business",
    people: 6,
    minutes: 8
  });
  assert.equal(rBiz.ok, true);
  assert.ok(
    rBiz.allMatches.some((m) => m.activity.id === "business-table-curator"),
    "商务 6 人 8 分钟应命中《桌上策展人》"
  );

  // 4. 独处 15 分钟 -> 一色散步
  const rSolo = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "solo",
    people: 1,
    minutes: 15
  });
  assert.equal(rSolo.ok, true);
  assert.ok(
    rSolo.allMatches.some((m) => m.activity.id === "solo-one-color-walk"),
    "独处 15 分钟应命中《一色散步》"
  );

  // 验证三选一去重且槽位齐全
  assert.equal(rBiz.picks.length, 3);
  const pickIds = new Set(rBiz.picks.map((p) => p.activity.id));
  assert.equal(pickIds.size, 3, "三选一推荐结果不得重复");
  assert.deepEqual(
    rBiz.picks.map((p) => p.slotLabel),
    ["首推", "最省事", "换种气氛"]
  );
});

// ==================== 必测 3：划船整船计费、硬预算跨界、场馆待核与异常输入反馈 ====================

test("必测 3：四人一船 60–150 元不乘人数、硬上限 100 元不进首推、未核场馆不即时推荐及六类异常反馈", () => {
  const boating = YXData.BUILTIN_ACTIVITIES.find((a) => a.id === "family-park-boating");
  assert.ok(boating);

  // 四人租一船（核载 4 人）：整组 60–150 元，人均 15–37.5 元（绝非 240–600 元）
  const cost4 = YXCost.calculateGroupCost(boating, 4);
  assert.equal(cost4.unknown, false);
  assert.equal(cost4.unitsNeeded, 1);
  assert.equal(cost4.min, 60);
  assert.equal(cost4.max, 150);
  assert.equal(cost4.perPersonMin, 15);
  assert.equal(cost4.perPersonMax, 37.5);

  // 未核场馆条件（venueConfirmed=false）：不进入即时推荐，单列在 pendingVerification
  const unverifiedRec = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "family",
    people: 4,
    childAge: 8,
    venue: "park_water",
    minutes: 90,
    venueConfirmed: false
  });
  assert.equal(unverifiedRec.allMatches.some((m) => m.activity.id === "family-park-boating"), false);
  assert.equal(unverifiedRec.pendingVerification.some((p) => p.activity.id === "family-park-boating"), true);

  // 已核场馆条件，但硬预算上限 100 元（60–150 元上界 150 > 100）：跨预算单列待核，绝不得进首推或即时推荐
  const cap100Rec = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "family",
    people: 4,
    childAge: 8,
    venue: "park_water",
    minutes: 90,
    maxBudget: 100,
    venueConfirmed: true
  });
  assert.equal(cap100Rec.picks.some((p) => p.activity.id === "family-park-boating"), false);
  assert.equal(cap100Rec.allMatches.some((m) => m.activity.id === "family-park-boating"), false);
  const pendingBoat = cap100Rec.pendingVerification.find((p) => p.activity.id === "family-park-boating");
  assert.ok(pendingBoat, "跨预算划船应进入单列待核");
  assert.equal(pendingBoat.pendingType, "straddle_budget");

  // 异常 1：人数 0
  const zeroPeople = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, { people: 0, minutes: 15 });
  assert.equal(zeroPeople.ok, false);
  assert.equal(zeroPeople.errorCode, "INVALID_PEOPLE");
  assert.ok(zeroPeople.errorMessage.length > 0);

  // 异常 2：时间负数
  const negTime = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, { people: 2, minutes: -5 });
  assert.equal(negTime.ok, false);
  assert.equal(negTime.errorCode, "INVALID_MINUTES");

  // 异常 3：无匹配（如可用时间仅 2 分钟）且不自动放宽预算/年龄
  const noMatch = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "friends",
    people: 4,
    minutes: 2,
    maxBudget: 0
  });
  assert.equal(noMatch.ok, true);
  assert.equal(noMatch.picks.length, 0);
  assert.ok(noMatch.conflicts.some((c) => c.code === "TIME_TOO_SHORT"));

  // 异常 4：器材不足（无道具却只查保龄球馆/羽毛球或特定器材活动）
  const pokerOnlyList = YXData.BUILTIN_ACTIVITIES.filter((a) => a.id === "friends-poker-make-ten");
  const itemShort = YXRecommend.recommendActivities(pokerOnlyList, {
    scene: "friends",
    people: 4,
    minutes: 20,
    noProps: true
  });
  assert.equal(itemShort.picks.length, 0);
  assert.ok(itemShort.conflicts.some((c) => c.code === "ITEMS_INSUFFICIENT"));

  // 异常 5：年龄限制（低龄 2 岁被拒 + 亲子模式填 19 岁超龄提示）
  const tooYoung = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "family",
    people: 3,
    childAge: 2,
    minutes: 20
  });
  assert.equal(tooYoung.picks.length, 0);
  assert.ok(tooYoung.conflicts.some((c) => c.code === "AGE_RESTRICTION"));

  const overChildAge = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "family",
    people: 3,
    childAge: 19,
    minutes: 20
  });
  assert.equal(overChildAge.ok, false);
  assert.equal(overChildAge.errorCode, "CHILD_AGE_OVER_LIMIT");

  // 异常 6：费用未知（绝不标免费，单列待核）
  const unknownFeeAct = Object.assign({}, YXData.BUILTIN_ACTIVITIES[0], {
    id: "custom-unknown-fee",
    cost: {
      groupFixed: { min: null, max: null, unknown: true },
      perPerson: { min: 0, max: 0, unknown: false },
      unitRental: { min: 0, max: 0, unknown: false, capacity: null, periods: 1, unitLabel: "" },
      deposit: { min: 0, max: 0, unknown: false, note: "" },
      purchase: { min: 0, max: 0, unknown: false, optionalWhenOwned: true },
      billingCycle: "per_session",
      seriesTotalSessions: 1,
      basis: "未知场租测试"
    }
  });
  const unknownCostRes = YXCost.calculateGroupCost(unknownFeeAct, 1);
  assert.equal(unknownCostRes.unknown, true);
  assert.equal(unknownCostRes.formattedGroup, "费用待核");
  assert.notEqual(unknownCostRes.formattedGroup, "0 元");

  const unknownRec = YXRecommend.recommendActivities([unknownFeeAct], {
    scene: "solo",
    people: 1,
    minutes: 20
  });
  assert.equal(unknownRec.picks.length, 0);
  assert.equal(unknownRec.pendingVerification.length, 1);
  assert.equal(unknownRec.pendingVerification[0].pendingType, "unknown_cost");
});

// ==================== 必测 4：草稿门禁、改编持久化、导入去重、损坏 JSON、恶意文本、无存储退化 ====================

test("必测 4：改编刷新仍在且原卡不变、草稿补全才推荐、导出再导入零重复、坏 JSON/恶意文本/存储不可用安全退化、分享不含备注", () => {
  const mockDisk = createMockLocalStorage();
  const store1 = YXStorage.createStorageManager(YXData.BUILTIN_ACTIVITIES, mockDisk);
  assert.equal(store1.getStorageStatus().persistent, true);

  // 1. 一句话灵感草稿未补全限制前不参与推荐；补全后可参与推荐
  const draftRes = store1.createInspirationDraft({
    title: "阳台猜风向",
    ideaNote: "挂三条纸带看哪条先动",
    primaryScene: "solo"
  });
  assert.equal(draftRes.ok, true);
  assert.equal(draftRes.draft.isDraft, true);

  const beforeComplete = YXRecommend.recommendActivities(store1.getAllActivities(), {
    scene: "solo",
    people: 1,
    minutes: 20
  });
  assert.equal(beforeComplete.draftsExcludedCount, 1);
  assert.equal(beforeComplete.allMatches.some((m) => m.activity.id === draftRes.draft.id), false);

  const pubRes = store1.updateCustomActivity(
    draftRes.draft.id,
    {
      venues: ["home"],
      players: { min: 1, max: 2, optimal: [1, 1] },
      minAge: 6,
      prepMinutes: 1,
      minPlayMinutes: 5,
      regularPlayMinutes: 10,
      costMin: 0,
      costMax: 0,
      steps: ["挂三条薄纸条在窗边", "观察一分钟风向强弱", "给今天的风起个名字"],
      endingCondition: "观察满三轮即停",
      benefits: "安静放松",
      drawbacks: "无风天变化小",
      risksAndExit: "身体留在室内不探出窗外",
      fallback: "无风改看云朵移动"
    },
    { publishDraft: true }
  );
  assert.equal(pubRes.ok, true);
  assert.equal(pubRes.activity.isDraft, false);

  const afterComplete = YXRecommend.recommendActivities(store1.getAllActivities(), {
    scene: "solo",
    people: 1,
    minutes: 20
  });
  assert.equal(afterComplete.allMatches.some((m) => m.activity.id === draftRes.draft.id), true);

  // 2. 复制改编（含恶意 HTML/XSS 文本输入）与私人备注分享隔离
  const maliciousTitle = "颜色侦探<img src=x onerror=alert(1)>改编版";
  const adaptRes = store1.adaptActivity("family-color-detective", {
    title: maliciousTitle,
    openingLine: "<script>alert('xss')</script>我看到一样圆形的东西！"
  });
  assert.equal(adaptRes.ok, true);
  assert.equal(adaptRes.activity.parentId, "family-color-detective");

  // 原内置卡丝毫未变
  const origCard = store1.getActivityById("family-color-detective");
  assert.equal(origCard.title, "颜色侦探");

  // 添加含私人敏感备注的玩过记录，校验分享文本绝不包含备注
  const secretNote = "私人备注：老张对花粉过敏下次别坐窗边_SECRET_99";
  store1.addPlayLog({
    activityId: adaptRes.activity.id,
    rating: "想再玩",
    privateNote: secretNote
  });
  const shareText = YXRecommend.buildInviteShareText(adaptRes.activity, { people: 3 });
  assert.equal(shareText.includes("SECRET_99"), false, "公开邀请绝不得包含私人备注");
  assert.equal(shareText.includes("花粉过敏"), false);

  // 3. 模拟浏览器刷新（用同一底层存储重新创建管理器）：改编与草稿均完整保留
  const storeReloaded = YXStorage.createStorageManager(YXData.BUILTIN_ACTIVITIES, mockDisk);
  assert.equal(storeReloaded.getStateSnapshot().customActivities.length, 2);
  assert.ok(storeReloaded.getActivityById(adaptRes.activity.id));

  // 4. 导出再导入不产生重复
  const backupJson = storeReloaded.exportBackupJson();
  const reimportSame = storeReloaded.importBackupJson(backupJson);
  assert.equal(reimportSame.ok, true);
  assert.deepEqual(reimportSame.added, {
    favorites: 0,
    customActivities: 0,
    playLogs: 0,
    sessions: 0
  });
  assert.equal(storeReloaded.getStateSnapshot().customActivities.length, 2);
  assert.equal(storeReloaded.getStateSnapshot().playLogs.length, 1);

  // 5. 损坏 JSON 与非法版本号导入失败并 100% 保留原有数据
  const brokenRes = storeReloaded.importBackupJson("{broken json!!!");
  assert.equal(brokenRes.ok, false);
  const badVerRes = storeReloaded.importBackupJson(JSON.stringify({ app: "youxi-renjian", schemaVersion: 99, data: {} }));
  assert.equal(badVerRes.ok, false);
  assert.equal(storeReloaded.getStateSnapshot().customActivities.length, 2);

  // 6. 存储不可用（抛出 SecurityError 或传 null）安全退化为内存模式并给出明确提示
  const throwingBackend = {
    getItem() {
      throw new Error("SecurityError: storage blocked");
    },
    setItem() {
      throw new Error("QuotaExceededError");
    }
  };
  const degradedStore = YXStorage.createStorageManager(YXData.BUILTIN_ACTIVITIES, throwingBackend);
  assert.equal(degradedStore.getStorageStatus().persistent, false);
  assert.ok(degradedStore.getStorageStatus().warning.includes("仅在本次页面打开期间有效"));
  assert.equal(degradedStore.toggleFavorite("solo-one-color-walk").ok, true);
  assert.equal(degradedStore.isFavorite("solo-one-color-walk"), true);
});

// ==================== 必测 6 & 7：长局跨场景偏好筛选、滚球 59/60/89/90 档位、明信片限龄与陪同、三套现成安排与整季 20 元 ====================

test("必测 6 & 7：草地滚球 59/60/89/90 分钟档位边界、明信片 5 岁排除与双队成人陪同提示、现成安排与整季 20 元不乘 4", () => {
  // 1. 六位朋友、空草地、道具齐备：59 分钟不出现滚球，60 和 89 分钟给精简场，90 分钟给完整场
  const baseLawnQuery = {
    scene: "friends",
    people: 6,
    venue: "lawn",
    itemsReady: true,
    playStyles: ["compete"]
  };

  const at59 = YXRecommend.recommendActivities(
    YXData.BUILTIN_ACTIVITIES,
    Object.assign({}, baseLawnQuery, { minutes: 59 })
  );
  assert.equal(
    at59.allMatches.some((m) => m.activity.id === "long-lawn-bowls-league"),
    false,
    "59 分钟不得出现最短 60 分钟的草地滚球联赛"
  );

  const at60 = YXRecommend.recommendActivities(
    YXData.BUILTIN_ACTIVITIES,
    Object.assign({}, baseLawnQuery, { minutes: 60 })
  );
  const bowls60 = at60.allMatches.find((m) => m.activity.id === "long-lawn-bowls-league");
  assert.ok(bowls60, "60 分钟应出现草地滚球联赛");
  assert.equal(bowls60.durationInfo.tierKey, "compact");
  assert.equal(bowls60.durationInfo.totalMinutes, 60);

  const at89 = YXRecommend.recommendActivities(
    YXData.BUILTIN_ACTIVITIES,
    Object.assign({}, baseLawnQuery, { minutes: 89 })
  );
  const bowls89 = at89.allMatches.find((m) => m.activity.id === "long-lawn-bowls-league");
  assert.ok(bowls89, "89 分钟应给精简场，不得推荐 90 分钟完整场");
  assert.equal(bowls89.durationInfo.tierKey, "compact");
  assert.equal(bowls89.durationInfo.totalMinutes, 60);

  const at90 = YXRecommend.recommendActivities(
    YXData.BUILTIN_ACTIVITIES,
    Object.assign({}, baseLawnQuery, { minutes: 90 })
  );
  const bowls90 = at90.allMatches.find((m) => m.activity.id === "long-lawn-bowls-league");
  assert.ok(bowls90, "90 分钟应给完整场");
  assert.equal(bowls90.durationInfo.tierKey, "full");
  assert.equal(bowls90.durationInfo.totalMinutes, 90);

  // 2. 亲子 4 人最小 5 岁不推荐《失踪的明信片》（建议 7 岁起）；7 岁推荐时明确提示两队有孩子均须成人陪同
  const family5yo = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "family",
    people: 4,
    childAge: 5,
    venue: "park",
    minutes: 120,
    playStyles: ["explore"]
  });
  assert.equal(
    family5yo.allMatches.some((m) => m.activity.id === "long-missing-postcard"),
    false,
    "最小 5 岁不得推荐建议 7 岁起的《失踪的明信片》"
  );

  const family7yo = YXRecommend.recommendActivities(YXData.BUILTIN_ACTIVITIES, {
    scene: "family",
    people: 4,
    childAge: 7,
    venue: "park",
    minutes: 120,
    playStyles: ["explore"]
  });
  const postcard7 = family7yo.allMatches.find((m) => m.activity.id === "long-missing-postcard");
  assert.ok(postcard7);
  assert.ok(postcard7.supervisionNotice.includes("成人全程陪同"), "亲子多队活动须提示每队成人陪同");
  assert.ok(postcard7.activity.longSession.teamSetup.includes("成人全程陪同"));

  // 3. 三项示范安排完整可读，且《周末邮局》整季四次合计 0–20 元绝不显示成 80 元
  assert.equal(YXData.FACILITATOR_SCHEDULES.length, 3);
  for (const sched of YXData.FACILITATOR_SCHEDULES) {
    assert.ok(sched.transferNote.length > 0);
    assert.ok(sched.totalMinutes > 0);
    assert.ok(sched.groupCostText.length > 0);
  }
  const postSchedule = YXData.FACILITATOR_SCHEDULES.find((s) => s.id === "sched-two-companions-weekly");
  assert.ok(postSchedule);
  assert.equal(postSchedule.costMax, 20);
  assert.equal(postSchedule.groupCostText.includes("80"), false, "整季 20 元绝不得显示成 80 元");

  const postOffice = YXData.BUILTIN_ACTIVITIES.find((a) => a.id === "long-weekend-post-office");
  const postCost = YXCost.calculateGroupCost(postOffice, 4);
  assert.equal(postCost.max, 20);
  assert.equal(postCost.seriesMax, 20);
  assert.equal(postCost.formattedGroup, "四次合计 0–20 元");
  assert.equal(postCost.formattedSeries.includes("80"), false);
});

// ==================== 必测 8：四张主打卡独立续玩、刷新与备份迁移、重开不覆盖、规则改版快照、无效轮次与条件复核 ====================

test("必测 8：四张主打卡分别记录进度、刷新与导出导入恢复、完成/提前收场、重开不覆盖、规则改版快照、无效轮次与隐私分享", () => {
  const diskA = createMockLocalStorage();
  const storeA = YXStorage.createStorageManager(YXData.BUILTIN_ACTIVITIES, diskA);

  // 01 草地滚球联赛：记录第三场前分数（已完成前 2 场，待打第 3 场，比分 12:9）
  const sBowls = storeA.startSession({
    activityId: "long-lawn-bowls-league",
    selectedTier: "full",
    currentStage: 3,
    trackerData: {
      teamAScore: 12,
      teamBScore: 9,
      mostMissedZone: "中间三分区",
      predictionNotes: "第三场预言场开赛前比分 12:9"
    },
    nextStep: "进行第三场预言场秘密写区"
  });
  assert.equal(sBowls.ok, true);

  // 02 失踪的明信片：记录已解题数
  const sPostcard = storeA.startSession({
    activityId: "long-missing-postcard",
    selectedTier: "full",
    currentStage: 2,
    trackerData: {
      teamASolved: 2,
      teamBSolved: 3,
      solvedSummary: "已解出石桥与长椅两题，补画了木纹",
      hardestClue: "我有四条腿，每天送走几百个人"
    }
  });
  assert.equal(sPostcard.ok, true);

  // 03 潮汐码头：记录守堤成功次数与牌序
  const sHarbour = storeA.startSession({
    activityId: "long-tidal-harbour",
    selectedTier: "compact",
    currentStage: 3,
    trackerData: {
      dykeSuccessCount: 2,
      teamACargoScore: 16,
      teamBCargoScore: 14,
      cardOrderRecord: "R1[2,8,5] R2[9,3,4]"
    },
    privateNote: "机密备注：小王算账太快下轮换小李报数_PRIVATE_77"
  });
  assert.equal(sHarbour.ok, true);

  // 04 周末邮局：记录第二封摘要
  const sLetters = storeA.startSession({
    activityId: "long-weekend-post-office",
    selectedTier: "compact",
    currentStage: 2,
    trackerData: {
      lastEnvelopeSummary: "第二封用沙发垫和纸箱给鲸鱼云造了不怕雨的屋顶并寄出路线图",
      nextEnvelopeNumber: 3,
      nextPostmanRole: "二号邮差"
    }
  });
  assert.equal(sLetters.ok, true);

  // 无效轮次拦截（第 0 轮、超过最大轮次 3 的第 4 轮、越界信封号 9）
  const badRound0 = storeA.updateSession(sBowls.session.sessionId, { currentStage: 0 });
  assert.equal(badRound0.ok, false);
  const badRound4 = storeA.updateSession(sBowls.session.sessionId, { currentStage: 4 });
  assert.equal(badRound4.ok, false);
  const badEnvelope = storeA.updateSession(sLetters.session.sessionId, {
    trackerData: { nextEnvelopeNumber: 9 }
  });
  assert.equal(badEnvelope.ok, false);

  // 完成与提前收场均可标记，且重开新局绝不覆盖旧局
  const earlyEnd = storeA.updateSession(sHarbour.session.sessionId, { status: "ended_early" });
  assert.equal(earlyEnd.ok, true);
  assert.equal(earlyEnd.session.status, "ended_early");

  const reopenHarbour = storeA.startSession({
    activityId: "long-tidal-harbour",
    selectedTier: "full",
    currentStage: 1,
    trackerData: { dykeSuccessCount: 0 }
  });
  assert.equal(reopenHarbour.ok, true);
  assert.notEqual(reopenHarbour.session.sessionId, sHarbour.session.sessionId);

  const markDone = storeA.updateSession(sPostcard.session.sessionId, { status: "completed" });
  assert.equal(markDone.ok, true);
  assert.equal(markDone.session.status, "completed");

  // 规则改版测试：改编一张长局卡 -> 开局锁定 v1.0.0 -> 编辑改编卡升至 v1.1.0 -> 原场次快照仍为 v1.0.0
  const customBowls = storeA.adaptActivity("long-lawn-bowls-league", {
    title: "室内卷袜滚球赛",
    openingLine: "走廊两米起投线，先看谁稳稳停在中心垫！"
  });
  assert.equal(customBowls.ok, true);
  assert.equal(customBowls.activity.version, "1.0.0");

  const customSess = storeA.startSession({
    activityId: customBowls.activity.id,
    selectedTier: "compact",
    currentStage: 1
  });
  assert.equal(customSess.ok, true);
  assert.equal(customSess.session.ruleVersion, "1.0.0");

  const upgradedCustom = storeA.updateCustomActivity(customBowls.activity.id, {
    openingLine: "升级版开场白：距离拉长到三米！"
  });
  assert.equal(upgradedCustom.ok, true);
  assert.equal(upgradedCustom.activity.version, "1.1.0");

  // 刷新与跨实例导出 -> 导入恢复验证
  const storeRefreshed = YXStorage.createStorageManager(YXData.BUILTIN_ACTIVITIES, diskA);
  const exported = storeRefreshed.exportBackupJson();

  const freshDiskB = createMockLocalStorage();
  const storeB = YXStorage.createStorageManager(YXData.BUILTIN_ACTIVITIES, freshDiskB);
  const importRes = storeB.importBackupJson(exported);
  assert.equal(importRes.ok, true);

  const restoredSessions = storeB.getStateSnapshot().sessions;
  assert.equal(restoredSessions.length, 6);

  const restoredBowls = restoredSessions.find((s) => s.sessionId === sBowls.session.sessionId);
  assert.equal(restoredBowls.trackerData.teamAScore, 12);
  assert.equal(restoredBowls.trackerData.teamBScore, 9);

  const restoredPostcard = restoredSessions.find((s) => s.sessionId === sPostcard.session.sessionId);
  assert.equal(restoredPostcard.status, "completed");
  assert.equal(restoredPostcard.trackerData.teamBSolved, 3);

  const restoredHarbourOld = restoredSessions.find((s) => s.sessionId === sHarbour.session.sessionId);
  assert.equal(restoredHarbourOld.status, "ended_early");
  assert.equal(restoredHarbourOld.trackerData.dykeSuccessCount, 2);

  const restoredLetters = restoredSessions.find((s) => s.sessionId === sLetters.session.sessionId);
  assert.ok(restoredLetters.trackerData.lastEnvelopeSummary.includes("第二封"));

  const restoredCustomSess = restoredSessions.find((s) => s.sessionId === customSess.session.sessionId);
  assert.equal(restoredCustomSess.ruleVersion, "1.0.0", "旧场次必须保留改版前的规则版本号");
  assert.ok(
    restoredCustomSess.ruleSnapshot.openingLine.includes("走廊两米起投线"),
    "旧场次必须保留改版前的规则快照文本"
  );

  // 条件变化复核：周末邮局（5岁起）若今天加入 3 岁幼儿或仅剩 20 分钟，不得越过硬限制恢复
  const resumeBlocked = YXRecommend.checkSessionResumeEligibility(restoredLetters, {
    scene: "family",
    people: 4,
    childAge: 3,
    minutes: 20
  });
  assert.equal(resumeBlocked.canResume, false);
  assert.ok(resumeBlocked.hardBlockers.some((b) => b.includes("年龄硬限制")));
  assert.ok(resumeBlocked.hardBlockers.some((b) => b.includes("可用时间")));

  const resumeAllowed = YXRecommend.checkSessionResumeEligibility(restoredLetters, {
    scene: "family",
    people: 4,
    childAge: 6,
    venue: "home",
    minutes: 60,
    itemsReady: true
  });
  assert.equal(resumeAllowed.canResume, true);

  // 隐私分享核验：从场次规则快照生成的公开邀请不含分数、不含邮差代号、不含私人备注
  const publicInvite = YXRecommend.buildInviteShareText(restoredHarbourOld.ruleSnapshot, {
    tierKey: restoredHarbourOld.selectedTier
  });
  assert.equal(publicInvite.includes("PRIVATE_77"), false);
  assert.equal(publicInvite.includes("16"), false);
});
