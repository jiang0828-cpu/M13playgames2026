/**
 * @fileoverview 纯函数推荐排序、三选一去重、时长档匹配、冲突诊断、续玩条件复核与无隐私邀请文案生成模块。
 * 界面层不写任何推荐逻辑，全部通过本模块纯函数调用。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(
      require("../data/activities.js"),
      require("./cost.js"),
      require("./validate.js")
    );
  } else {
    root.YXRecommend = factory(root.YXData, root.YXCost, root.YXValidate);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (YXData, YXCost, YXValidate) {
  "use strict";

  const NOISE_RANK = { silent: 0, quiet: 1, normal: 2, lively: 3 };
  const SCENE_LABEL = { solo: "独处", family: "亲子", friends: "朋友", business: "商务" };
  const VENUE_MAP = {};
  ((YXData && YXData.VENUES) || []).forEach(function (v) {
    VENUE_MAP[v.id] = v.label;
  });

  /**
   * 为日常活动或长局匹配可用时间内的最佳时长档位。
   * - 日常活动：准备 + 最短游玩 <= 可用时间即可玩；准备 + 常规游玩 <= 可用时间算完整局。
   * - 长局活动：优先选择能完整玩完的最长档（如滚球 60/90：59 分钟不可玩，60 与 89 分钟给 60 分钟精简场，90 分钟给 90 分钟完整场）。
   *
   * @param {Object} activity 活动对象
   * @param {number} availableMinutes 用户当前可用分钟数
   * @returns {{
   *   fits: boolean,
   *   tierKey: "compact"|"full"|"min"|"regular"|null,
   *   tierLabel: string,
   *   tier: Object|null,
   *   totalMinutes: number,
   *   isFull: boolean,
   *   displayDuration: string
   * }} 时长匹配详情
   */
  function selectDurationTier(activity, availableMinutes) {
    const mins = Number(availableMinutes);
    if (!activity || !Number.isFinite(mins) || mins <= 0) {
      return {
        fits: false,
        tierKey: null,
        tierLabel: "",
        tier: null,
        totalMinutes: 0,
        isFull: false,
        displayDuration: ""
      };
    }

    if (activity.kind === "long" && activity.longSession && activity.longSession.tiers) {
      const compact = activity.longSession.tiers.compact;
      const full = activity.longSession.tiers.full;
      const prefix =
        activity.longSession.seriesInfo && activity.longSession.seriesInfo.isSerial ? "每次 " : "";

      if (full && mins >= full.totalMinutes) {
        return {
          fits: true,
          tierKey: "full",
          tierLabel: "完整场",
          tier: full,
          totalMinutes: full.totalMinutes,
          isFull: true,
          displayDuration:
            prefix + "完整场 " + full.totalMinutes + " 分钟（精简场 " + compact.totalMinutes + " 分钟）"
        };
      }
      if (compact && mins >= compact.totalMinutes) {
        return {
          fits: true,
          tierKey: "compact",
          tierLabel: "精简场",
          tier: compact,
          totalMinutes: compact.totalMinutes,
          isFull: false,
          displayDuration:
            prefix + "精简场 " + compact.totalMinutes + " 分钟（完整场 " + full.totalMinutes + " 分钟）"
        };
      }
      const need = compact ? compact.totalMinutes : activity.prepMinutes + activity.minPlayMinutes;
      return {
        fits: false,
        tierKey: null,
        tierLabel: "",
        tier: null,
        totalMinutes: need,
        isFull: false,
        displayDuration:
          prefix +
          (compact ? compact.totalMinutes : need) +
          " / " +
          (full ? full.totalMinutes : need) +
          " 分钟"
      };
    }

    const prep = typeof activity.prepMinutes === "number" ? activity.prepMinutes : 0;
    const minTotal = prep + activity.minPlayMinutes;
    const regTotal = prep + activity.regularPlayMinutes;
    const rangeText =
      minTotal === regTotal
        ? minTotal + " 分钟"
        : minTotal + "–" + regTotal + " 分钟";
    const prepSuffix = prep > 0 ? "（含准备 " + prep + " 分钟）" : "（零准备）";

    if (mins < minTotal) {
      return {
        fits: false,
        tierKey: null,
        tierLabel: "",
        tier: null,
        totalMinutes: minTotal,
        isFull: false,
        displayDuration: rangeText + prepSuffix
      };
    }
    const isFull = mins >= regTotal;
    return {
      fits: true,
      tierKey: isFull ? "regular" : "min",
      tierLabel: isFull ? "完整局" : "快玩局",
      tier: null,
      totalMinutes: isFull ? regTotal : minTotal,
      isFull: isFull,
      displayDuration: rangeText + prepSuffix
    };
  }

  /**
   * 生成亲子或有未成年人参与时的成人陪同安全提示（两队有孩子时明确要求每队均配成人陪同）。
   * @param {Object} activity 活动对象
   * @param {Object} query 筛选条件
   * @returns {string} 安全陪同提示（无需提示时返回空字符串）
   */
  function buildSupervisionNotice(activity, query) {
    const hasChild =
      (query && query.scene === "family") ||
      (query && query.childAge !== null && query.childAge !== undefined && query.childAge !== "");
    if (!hasChild || !activity) {
      return "";
    }
    if (activity.kind === "long" || (activity.players && activity.players.max >= 4)) {
      return "成人陪同提示：分两队或小组活动时，每支有孩子的队伍均须有成人全程陪同看护。";
    }
    return "成人陪同提示：儿童参与期间请由成人全程在场照看环境与器材安全。";
  }

  /**
   * 提炼卡片“最大限制”摘要（年龄、场地、必需器材或安全前提）。
   * @param {Object} activity 活动对象
   * @param {Array} [itemDict] 物品字典
   * @returns {string} 最大限制一句话摘要
   */
  function summarizeMaxLimit(activity, itemDict) {
    const parts = [];
    if (activity.minAge) {
      parts.push("建议 " + activity.minAge + " 岁起");
    }
    if (Array.isArray(activity.venues) && activity.venues.length > 0) {
      const firstVenue = VENUE_MAP[activity.venues[0]] || activity.venues[0];
      parts.push(firstVenue);
    }
    if (Array.isArray(activity.requiredItems) && activity.requiredItems.length > 0) {
      const labels = activity.requiredItems.map(function (id) {
        return YXCost.getItemLabel(id, itemDict);
      });
      parts.push("需" + labels.join("、"));
    } else {
      parts.push("无道具");
    }
    if (Array.isArray(activity.venueChecks) && activity.venueChecks.length > 0) {
      parts.push("需先核场馆安全");
    }
    return parts.join(" · ");
  }

  /**
   * 复核“上回玩到这里”的未完场次是否满足本次硬限制（人数、年龄、场地、器材、音量、时长、硬预算、场馆核验）。
   * 绝不越过年龄、安全与硬预算限制恢复。
   *
   * @param {Object} session 已保存的场次对象（含 ruleSnapshot）
   * @param {Object} query 当前筛选条件
   * @param {{itemDict?: Array}} [options] 选项
   * @returns {{canResume: boolean, hardBlockers: string[], matchedTierKey: string|null}} 恢复资格复核结果
   */
  function checkSessionResumeEligibility(session, query, options) {
    const opts = options || {};
    const blockers = [];
    if (!session || !session.ruleSnapshot) {
      return { canResume: false, hardBlockers: ["缺少场次规则快照"], matchedTierKey: null };
    }
    const qValid = YXValidate.validateQuery(query);
    if (!qValid.valid) {
      return { canResume: false, hardBlockers: [qValid.message || "当前筛选参数无效"], matchedTierKey: null };
    }

    const rule = session.ruleSnapshot;
    const people = Number(query.people);
    const minutes = Number(query.minutes);

    if (query.scene && Array.isArray(rule.compatibleScenes) && rule.compatibleScenes.indexOf(query.scene) === -1) {
      blockers.push("当前场景（" + (SCENE_LABEL[query.scene] || query.scene) + "）与该活动适用场景不符");
    }
    if (people < rule.players.min || people > rule.players.max) {
      blockers.push("当前人数 " + people + " 人超出活动要求（需 " + rule.players.min + "–" + rule.players.max + " 人）");
    }
    if (query.childAge !== null && query.childAge !== undefined && query.childAge !== "") {
      const age = Number(query.childAge);
      if (age < rule.minAge) {
        blockers.push(
          "年龄硬限制：当前最小孩子 " + age + " 岁，低于本玩法建议年龄 " + rule.minAge + " 岁，不能越过年龄限制继续"
        );
      }
    }
    if (query.venue && query.venue !== "any" && Array.isArray(rule.venues) && rule.venues.indexOf(query.venue) === -1) {
      blockers.push("场地不符：当前场地不在该活动支持范围内（如遇雨请切换室内雨备场地）");
    }

    const itemRes = YXCost.checkItemsSatisfaction(rule.requiredItems, query.availableItems, {
      noProps: query.noProps,
      itemsReady: query.itemsReady,
      itemDict: opts.itemDict
    });
    if (!itemRes.satisfied) {
      blockers.push("手边缺少续玩必需器材：" + itemRes.missingLabels.join("、"));
    }

    if (query.maxNoise && NOISE_RANK[rule.noiseLevel] > NOISE_RANK[query.maxNoise]) {
      blockers.push("当前环境音量限制低于活动所需音量");
    }

    if (Array.isArray(rule.venueChecks) && rule.venueChecks.length > 0 && !query.venueConfirmed) {
      blockers.push("场馆与安全条件尚未确认核实");
    }
    if (rule.advanceBookingRequired && !query.bookingConfirmed) {
      blockers.push("场地预约尚未确认");
    }

    const costInfo = YXCost.calculateGroupCost(rule, people, {
      availableItems: query.availableItems,
      noProps: query.noProps,
      itemsReady: query.itemsReady,
      itemDict: opts.itemDict
    });
    const budgetCheck = YXCost.evaluateBudget(costInfo, query.maxBudget);
    if (budgetCheck.status !== "ok") {
      blockers.push("预算硬限制：" + budgetCheck.reason);
    }

    const dur = selectDurationTier(rule, minutes);
    if (!dur.fits) {
      blockers.push("本次可用时间 " + minutes + " 分钟不足以完成最短场次（至少需 " + dur.totalMinutes + " 分钟）");
    }

    return {
      canResume: blockers.length === 0,
      hardBlockers: blockers,
      matchedTierKey: dur.tierKey
    };
  }

  /**
   * 根据真实命中的条件拼装推荐理由（首推、最省事、换种气氛各具侧重，且全部来源于实际命中事实）。
   * @param {Object} candidate 候选评估对象
   * @param {"top"|"easiest"|"vibe"} slot 推荐槽位
   * @param {Object} query 筛选条件
   * @returns {string} 推荐理由文案
   */
  function composeReason(candidate, slot, query) {
    const act = candidate.activity;
    const facts = [];

    if (slot === "easiest") {
      if (act.prepMinutes === 0 && act.requiredItems.length === 0) {
        facts.push("零准备、无道具开口即玩");
      } else if (act.prepMinutes <= 2) {
        facts.push("仅需 " + act.prepMinutes + " 分钟简单理场");
      }
      if (!candidate.costInfo.unknown && candidate.costInfo.max === 0) {
        facts.push("整组 0 元无花销");
      }
      if (act.interruptible) {
        facts.push("随时可停可收");
      }
    } else if (slot === "vibe") {
      facts.push("换到「" + (act.categoryTag || "不同节奏") + "」调节气氛");
      if (act.kind === "long" && act.longSession) {
        facts.push(act.longSession.whyReplay);
      } else if (act.energyLevel === "medium" || act.energyLevel === "high") {
        facts.push("带动身体轻活动不干坐");
      } else {
        facts.push("节奏舒缓全员不紧绷");
      }
    }

    if (candidate.isOptimalPeople) {
      facts.push("正中 " + query.people + " 人最佳人数");
    } else {
      facts.push("适配 " + query.people + " 人同玩");
    }

    if (act.kind === "long") {
      facts.push(
        query.minutes + " 分钟恰好可开「" + candidate.durationInfo.tierLabel + " " + candidate.durationInfo.totalMinutes + " 分钟」"
      );
    } else if (candidate.durationInfo.isFull) {
      facts.push(query.minutes + " 分钟可从容玩完完整局");
    } else {
      facts.push(query.minutes + " 分钟内可快玩收尾");
    }

    if (query.childAge !== null && query.childAge !== undefined && query.childAge !== "") {
      facts.push("满足 " + query.childAge + " 岁起参与建议");
    }

    if (candidate.notRecentlyPlayed && facts.length < 3) {
      facts.push("近期未玩过更有新鲜感");
    }

    return facts.slice(0, 3).join(" · ");
  }

  /**
   * 核心推荐与筛选纯函数（说明书 3.2 推荐顺序完整实现）。
   *
   * @param {Array<Object>} activities 全部活动（内置只读库 + 用户已补全自创/改编库）
   * @param {Object} query 筛选条件：
   *   - scene?: "solo"|"family"|"friends"|"business"
   *   - people: number
   *   - minutes: number
   *   - childAge?: number|null
   *   - playStyles?: Array<"compete"|"explore"|"cocreate"|"serial">
   *   - venue?: string|"any"|null
   *   - maxBudget?: number|null
   *   - availableItems?: string[]|"all"|null
   *   - noProps?: boolean
   *   - itemsReady?: boolean
   *   - maxNoise?: "silent"|"quiet"|"normal"|"lively"|null
   *   - canPrep?: boolean|null
   *   - venueConfirmed?: boolean
   *   - bookingConfirmed?: boolean
   * @param {{
   *   playLogs?: Array<{activityId: string, date: string}>,
   *   sessions?: Array<Object>,
   *   batchIndex?: number,
   *   itemDict?: Array,
   *   nowMs?: number
   * }} [context] 运行上下文
   * @returns {{
   *   ok: boolean,
   *   errorCode: string|null,
   *   errorMessage: string|null,
   *   picks: Array<Object>,
   *   allMatches: Array<Object>,
   *   pendingVerification: Array<Object>,
   *   draftsExcludedCount: number,
   *   resumableSessions: Array<Object>,
   *   conflicts: Array<{code: string, label: string, count: number, detail: string}>,
   *   suggestedAdjustments: Array<{key: string, label: string, patch: Object}>
   * }} 推荐输出
   */
  function recommendActivities(activities, query, context) {
    const ctx = context || {};
    const q = Object.assign({ people: 1, minutes: 15 }, query || {});
    const validation = YXValidate.validateQuery(q);

    if (!validation.valid) {
      return {
        ok: false,
        errorCode: validation.errorCode,
        errorMessage: validation.message,
        picks: [],
        allMatches: [],
        pendingVerification: [],
        draftsExcludedCount: 0,
        resumableSessions: [],
        conflicts: [{ code: validation.errorCode || "INVALID_INPUT", label: "输入有误", count: 0, detail: validation.message || "" }],
        suggestedAdjustments: []
      };
    }

    const people = Number(q.people);
    const minutes = Number(q.minutes);
    const hasChildAge = q.childAge !== null && q.childAge !== undefined && q.childAge !== "";
    const childAge = hasChildAge ? Number(q.childAge) : null;
    const selectedStyles = Array.isArray(q.playStyles) ? q.playStyles.filter(Boolean) : [];
    const nowMs = typeof ctx.nowMs === "number" ? ctx.nowMs : Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    const recentPlayedSet = new Set();
    if (Array.isArray(ctx.playLogs)) {
      ctx.playLogs.forEach(function (log) {
        if (!log || !log.activityId) {
          return;
        }
        const t = log.date ? Date.parse(log.date) : NaN;
        if (Number.isNaN(t) || Math.abs(nowMs - t) <= sevenDaysMs) {
          recentPlayedSet.add(log.activityId);
        }
      });
    }

    // 处理“上回玩到这里”连载/未完场次并复核本次硬限制
    const resumableSessions = [];
    if (Array.isArray(ctx.sessions)) {
      ctx.sessions.forEach(function (sess) {
        if (sess && sess.status === "in_progress") {
          const check = checkSessionResumeEligibility(sess, q, { itemDict: ctx.itemDict });
          resumableSessions.push({
            session: sess,
            canResume: check.canResume,
            hardBlockers: check.hardBlockers,
            matchedTierKey: check.matchedTierKey
          });
        }
      });
    }

    const tally = {
      scene: 0,
      playStyle: 0,
      people: 0,
      age: 0,
      venue: 0,
      items: 0,
      noise: 0,
      prep: 0,
      time: 0,
      budget: 0,
      pendingVenue: 0,
      pendingBudget: 0
    };
    const missingItemLabelsSet = new Set();
    let minAgeSeenInScope = Infinity;
    let minTimeSeenInScope = Infinity;

    const candidates = [];
    const pendingVerification = [];
    let draftsExcludedCount = 0;

    const list = Array.isArray(activities) ? activities : [];
    for (let i = 0; i < list.length; i += 1) {
      const act = list[i];
      if (!act || typeof act !== "object") {
        continue;
      }
      if (act.isDraft === true) {
        draftsExcludedCount += 1;
        continue;
      }

      // 1. 场景过滤
      if (q.scene && (!Array.isArray(act.compatibleScenes) || act.compatibleScenes.indexOf(q.scene) === -1)) {
        tally.scene += 1;
        continue;
      }

      // 2. 长局玩法偏好交集过滤（若点选了长局偏好）
      if (selectedStyles.length > 0) {
        if (act.kind !== "long" || !act.longSession || selectedStyles.indexOf(act.longSession.playStyle) === -1) {
          tally.playStyle += 1;
          continue;
        }
      }

      // 3. 人数过滤
      if (!act.players || people < act.players.min || people > act.players.max) {
        tally.people += 1;
        continue;
      }

      // 记录同场景+同人数下候选的年龄与最短时间基准，供冲突诊断提示
      if (typeof act.minAge === "number" && act.minAge < minAgeSeenInScope) {
        minAgeSeenInScope = act.minAge;
      }

      // 4. 年龄硬限制（绝不自动放宽）
      if (hasChildAge && childAge < act.minAge) {
        tally.age += 1;
        continue;
      }

      // 5. 场地过滤
      if (q.venue && q.venue !== "any" && (!Array.isArray(act.venues) || act.venues.indexOf(q.venue) === -1)) {
        tally.venue += 1;
        continue;
      }

      // 6. 器材过滤
      const itemRes = YXCost.checkItemsSatisfaction(act.requiredItems, q.availableItems, {
        noProps: q.noProps,
        itemsReady: q.itemsReady,
        itemDict: ctx.itemDict
      });
      if (!itemRes.satisfied) {
        tally.items += 1;
        itemRes.missingLabels.forEach(function (lbl) {
          missingItemLabelsSet.add(lbl);
        });
        continue;
      }

      // 7. 音量过滤
      if (q.maxNoise && Object.prototype.hasOwnProperty.call(NOISE_RANK, q.maxNoise)) {
        if (NOISE_RANK[act.noiseLevel] > NOISE_RANK[q.maxNoise]) {
          tally.noise += 1;
          continue;
        }
      }

      // 8. 能否准备过滤
      if (q.canPrep === false && (act.prepMinutes > 0 || act.advanceBookingRequired)) {
        tally.prep += 1;
        continue;
      }

      // 9. 时长档过滤（准备+最短时长超过可用时间则排除；长局取可完整玩完的最长档）
      const durationInfo = selectDurationTier(act, minutes);
      if (durationInfo.totalMinutes > 0 && durationInfo.totalMinutes < minTimeSeenInScope) {
        minTimeSeenInScope = durationInfo.totalMinutes;
      }
      if (!durationInfo.fits) {
        tally.time += 1;
        continue;
      }

      // 10. 费用与硬预算评估
      const costInfo = YXCost.calculateGroupCost(act, people, {
        availableItems: q.availableItems,
        noProps: q.noProps,
        itemsReady: q.itemsReady,
        itemDict: ctx.itemDict
      });
      const budgetEval = YXCost.evaluateBudget(costInfo, q.maxBudget);

      if (budgetEval.status === "over_budget") {
        tally.budget += 1;
        continue;
      }

      // 11. 预约未满足、场馆安全条件未核、未知费用或跨预算 -> 单列待核，不进即时推荐！
      const needsVenueCheck = Array.isArray(act.venueChecks) && act.venueChecks.length > 0 && !q.venueConfirmed;
      const needsBooking = act.advanceBookingRequired === true && !q.bookingConfirmed;

      if (needsVenueCheck || needsBooking || budgetEval.status === "pending_unknown" || budgetEval.status === "pending_straddle") {
        const reasons = [];
        let pendingType = "venue_or_booking";
        if (needsBooking) {
          reasons.push("需提前预约场地");
        }
        if (needsVenueCheck) {
          reasons.push("场馆与安全条件待核（" + act.venueChecks[0] + "）");
        }
        if (budgetEval.status === "pending_unknown") {
          pendingType = "unknown_cost";
          reasons.push(budgetEval.reason);
        } else if (budgetEval.status === "pending_straddle") {
          pendingType = "straddle_budget";
          reasons.push(budgetEval.reason);
        }

        if (needsVenueCheck || needsBooking) {
          tally.pendingVenue += 1;
        } else {
          tally.pendingBudget += 1;
        }

        pendingVerification.push({
          activity: act,
          pendingType: pendingType,
          pendingReason: reasons.join("；"),
          costInfo: costInfo,
          durationInfo: durationInfo,
          maxLimitText: summarizeMaxLimit(act, ctx.itemDict),
          supervisionNotice: buildSupervisionNotice(act, q)
        });
        continue;
      }

      // 通过全部硬条件，计算综合排序分（最佳人数 > 能玩完整局 > 主场景/偏好契合 > 近期未玩 > 稳定 id）
      const isOptimalPeople = people >= act.players.optimal[0] && people <= act.players.optimal[1];
      const isPrimaryScene = !q.scene || act.primaryScene === q.scene;
      const notRecentlyPlayed = !recentPlayedSet.has(act.id);
      const styleMatched =
        selectedStyles.length > 0 &&
        act.kind === "long" &&
        act.longSession &&
        selectedStyles.indexOf(act.longSession.playStyle) !== -1;

      let score = 0;
      if (isOptimalPeople) score += 40;
      if (durationInfo.isFull) score += 25;
      if (isPrimaryScene) score += 20;
      if (styleMatched) score += 20;
      if (notRecentlyPlayed) score += 15;
      if (act.kind === "long" && minutes >= 60 && selectedStyles.length === 0) {
        score += 8;
      }

      const effortCost =
        act.prepMinutes * 2 +
        act.requiredItems.length * 4 +
        (costInfo.max ? Math.min(costInfo.max, 100) * 0.05 : 0);

      candidates.push({
        activity: act,
        score: score,
        effortCost: effortCost,
        isOptimalPeople: isOptimalPeople,
        notRecentlyPlayed: notRecentlyPlayed,
        durationInfo: durationInfo,
        costInfo: costInfo,
        maxLimitText: summarizeMaxLimit(act, ctx.itemDict),
        supervisionNotice: buildSupervisionNotice(act, q)
      });
    }

    // 确定性排序：综合分降序，同分按稳定 id 升序
    candidates.sort(function (a, b) {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.activity.id.localeCompare(b.activity.id);
    });

    const allMatches = candidates.map(function (c) {
      return Object.assign({}, c, {
        reason: composeReason(c, "top", q)
      });
    });

    // 三选一去重选择：首推（综合最高）、最省事（准备与道具最少）、换种气氛（不同类型/节奏）
    const picks = [];
    if (candidates.length > 0) {
      const batchIdx =
        typeof ctx.batchIndex === "number" && ctx.batchIndex >= 0
          ? Math.floor(ctx.batchIndex)
          : 0;
      const usedIds = new Set();

      // 1. 首推
      const topIdx = (batchIdx * 3) % candidates.length;
      const topPick = candidates[topIdx];
      usedIds.add(topPick.activity.id);
      picks.push(
        Object.assign({}, topPick, {
          slot: "top",
          slotLabel: "首推",
          reason: composeReason(topPick, "top", q)
        })
      );

      // 2. 最省事（从剩余候选中选准备与器材负担最小者）
      const remainingForEasy = candidates.filter(function (c) {
        return !usedIds.has(c.activity.id);
      });
      if (remainingForEasy.length > 0) {
        remainingForEasy.sort(function (a, b) {
          if (a.effortCost !== b.effortCost) {
            return a.effortCost - b.effortCost;
          }
          if (b.score !== a.score) {
            return b.score - a.score;
          }
          return a.activity.id.localeCompare(b.activity.id);
        });
        const easyIdx = batchIdx % remainingForEasy.length;
        const easyPick = remainingForEasy[easyIdx];
        usedIds.add(easyPick.activity.id);
        picks.push(
          Object.assign({}, easyPick, {
            slot: "easiest",
            slotLabel: "最省事",
            reason: composeReason(easyPick, "easiest", q)
          })
        );
      }

      // 3. 换种气氛（优先不同 categoryTag / energyLevel / playStyle）
      const remainingForVibe = candidates.filter(function (c) {
        return !usedIds.has(c.activity.id);
      });
      if (remainingForVibe.length > 0) {
        const usedCategories = new Set(
          picks.map(function (p) {
            return p.activity.categoryTag || "";
          })
        );
        const usedEnergies = new Set(
          picks.map(function (p) {
            return p.activity.energyLevel || "";
          })
        );
        remainingForVibe.sort(function (a, b) {
          const aDiff =
            (!usedCategories.has(a.activity.categoryTag || "") ? 2 : 0) +
            (!usedEnergies.has(a.activity.energyLevel || "") ? 1 : 0);
          const bDiff =
            (!usedCategories.has(b.activity.categoryTag || "") ? 2 : 0) +
            (!usedEnergies.has(b.activity.energyLevel || "") ? 1 : 0);
          if (bDiff !== aDiff) {
            return bDiff - aDiff;
          }
          if (b.score !== a.score) {
            return b.score - a.score;
          }
          return a.activity.id.localeCompare(b.activity.id);
        });
        const vibeIdx = batchIdx % remainingForVibe.length;
        const vibePick = remainingForVibe[vibeIdx];
        usedIds.add(vibePick.activity.id);
        picks.push(
          Object.assign({}, vibePick, {
            slot: "vibe",
            slotLabel: "换种气氛",
            reason: composeReason(vibePick, "vibe", q)
          })
        );
      }
    }

    // 冲突诊断与只针对非安全/非年龄/非硬预算条件的主动调整建议
    const conflicts = [];
    const suggestedAdjustments = [];

    if (candidates.length === 0) {
      if (q.scene === "solo" && people > 1) {
        conflicts.push({
          code: "SOLO_MULTI_PEOPLE",
          label: "独处人数冲突",
          count: tally.people,
          detail: "独处场景主要面向 1 人活动，当前填了 " + people + " 人。"
        });
        suggestedAdjustments.push({
          key: "switch_friends",
          label: "切换为“朋友”场景（保留 " + people + " 人）",
          patch: { scene: "friends" }
        });
        suggestedAdjustments.push({
          key: "set_one_person",
          label: "将人数改为 1 人",
          patch: { people: 1 }
        });
      } else if (tally.people > 0) {
        conflicts.push({
          code: "PEOPLE_MISMATCH",
          label: "人数范围不匹配",
          count: tally.people,
          detail: "当前 " + people + " 人超出了部分候选玩法的人数上下限。"
        });
      }

      if (tally.age > 0) {
        conflicts.push({
          code: "AGE_RESTRICTION",
          label: "最小年龄安全限制",
          count: tally.age,
          detail:
            "最小孩子 " +
            childAge +
            " 岁低于 " +
            tally.age +
            " 个候选玩法的建议年龄（最低需 " +
            (Number.isFinite(minAgeSeenInScope) ? minAgeSeenInScope : 3) +
            " 岁起；系统不会自动放宽年龄与安全限制）。"
        });
      }

      if (tally.time > 0) {
        const neededMin = Number.isFinite(minTimeSeenInScope) ? minTimeSeenInScope : 15;
        conflicts.push({
          code: "TIME_TOO_SHORT",
          label: "可用时间不足",
          count: tally.time,
          detail: "当前可用 " + minutes + " 分钟不足以完成候选玩法的准备加最短时长（至少需 " + neededMin + " 分钟）。"
        });
        suggestedAdjustments.push({
          key: "extend_time",
          label: "将可用时间调整为 " + neededMin + " 分钟",
          patch: { minutes: neededMin }
        });
      }

      if (tally.playStyle > 0 && selectedStyles.length > 0 && minutes < 60) {
        conflicts.push({
          code: "LONG_STYLE_SHORT_TIME",
          label: "长局偏好与短时长冲突",
          count: tally.playStyle,
          detail: "勾选了“玩一下午”长局偏好，但长局最短完整场次通常需 60 分钟以上。"
        });
        suggestedAdjustments.push({
          key: "clear_play_styles",
          label: "取消长局偏好，查看短平快日常玩法",
          patch: { playStyles: [] }
        });
      }

      if (tally.items > 0) {
        const missingText = Array.from(missingItemLabelsSet).slice(0, 4).join("、");
        conflicts.push({
          code: "ITEMS_INSUFFICIENT",
          label: "手边器材不足",
          count: tally.items,
          detail: "手边物品限制排除了 " + tally.items + " 个玩法" + (missingText ? "（缺少：" + missingText + "）" : "") + "。"
        });
        suggestedAdjustments.push({
          key: "allow_all_items",
          label: "改为“不限手边器材”（查看可自备道具的玩法）",
          patch: { noProps: false, availableItems: null, itemsReady: true }
        });
      }

      if (tally.venue > 0) {
        conflicts.push({
          code: "VENUE_MISMATCH",
          label: "场地条件受限",
          count: tally.venue,
          detail: "当前指定场地排除了 " + tally.venue + " 个玩法。"
        });
        suggestedAdjustments.push({
          key: "any_venue",
          label: "将场地改为“不限场地”",
          patch: { venue: "any" }
        });
      }

      if (tally.noise > 0) {
        conflicts.push({
          code: "NOISE_LIMIT",
          label: "环境音量限制",
          count: tally.noise,
          detail: "严格的静音/轻声要求排除了 " + tally.noise + " 个需要交谈或欢呼的玩法。"
        });
        suggestedAdjustments.push({
          key: "relax_noise",
          label: "允许常规交谈音量",
          patch: { maxNoise: "normal" }
        });
      }

      if (tally.prep > 0) {
        conflicts.push({
          code: "NO_PREP_LIMIT",
          label: "零准备限制",
          count: tally.prep,
          detail: "“不能准备”排除了 " + tally.prep + " 个需要花几分钟理场或布置的玩法。"
        });
        suggestedAdjustments.push({
          key: "allow_prep",
          label: "允许几分钟现场简单准备",
          patch: { canPrep: true }
        });
      }

      if (tally.budget > 0 || tally.pendingBudget > 0) {
        conflicts.push({
          code: "BUDGET_LIMIT",
          label: "硬预算或未知费用限制",
          count: tally.budget + tally.pendingBudget,
          detail: "部分玩法费用超出硬预算上限或费用未知待核（系统不会自动放宽预算限制）。"
        });
      }

      if (tally.pendingVenue > 0) {
        conflicts.push({
          code: "PENDING_VENUE_CHECK",
          label: "场馆与安全条件待核",
          count: tally.pendingVenue,
          detail: "有 " + tally.pendingVenue + " 个项目已单列在下方“待核/提前计划”，需现场核实安全与预约后再开启。"
        });
      }

      if (conflicts.length === 0) {
        conflicts.push({
          code: "NO_MATCH",
          label: "暂无同时满足全部条件的玩法",
          count: 0,
          detail: "当前组合条件较窄，可主动调整场地、时长或取消单一偏好后再试。"
        });
      }
    }

    return {
      ok: true,
      errorCode: null,
      errorMessage: null,
      picks: picks,
      allMatches: allMatches,
      pendingVerification: pendingVerification,
      draftsExcludedCount: draftsExcludedCount,
      resumableSessions: resumableSessions,
      conflicts: conflicts,
      suggestedAdjustments: suggestedAdjustments
    };
  }

  /**
   * 生成可一键复制的简短公开邀请文案。
   * 隐私硬约束：严禁包含任何私人备注（privateNote）、参与者名单、玩后评价或场次记分数据！
   *
   * @param {Object} activity 活动对象
   * @param {{people?: number, tierKey?: string}} [options] 展示参数
   * @returns {string} 纯文本简短邀请文案
   */
  function buildInviteShareText(activity, options) {
    if (!activity || typeof activity !== "object") {
      return "";
    }
    const opts = options || {};
    const people =
      typeof opts.people === "number" && opts.people >= activity.players.min && opts.people <= activity.players.max
        ? opts.people
        : activity.players.optimal[0];

    let durationText = "";
    if (activity.kind === "long" && activity.longSession && activity.longSession.tiers) {
      const compact = activity.longSession.tiers.compact;
      const full = activity.longSession.tiers.full;
      if (opts.tierKey === "compact" && compact) {
        durationText = "精简场 " + compact.totalMinutes + " 分钟";
      } else if (opts.tierKey === "full" && full) {
        durationText = "完整场 " + full.totalMinutes + " 分钟";
      } else {
        durationText = compact.totalMinutes + " / " + full.totalMinutes + " 分钟";
      }
    } else {
      const minT = activity.prepMinutes + activity.minPlayMinutes;
      const regT = activity.prepMinutes + activity.regularPlayMinutes;
      durationText = minT === regT ? minT + " 分钟" : minT + "–" + regT + " 分钟";
    }

    const costInfo = YXCost.calculateGroupCost(activity, people, {});
    const lines = [
      "【游戏人间 · 邀你一起玩】" + activity.title + (activity.subtitle ? " · " + activity.subtitle : ""),
      "人数：" + activity.players.min + "–" + activity.players.max + " 人（建议 " + activity.minAge + " 岁起）｜时长：" + durationText + "｜整组预算：" + costInfo.formattedGroup,
      "开场一句：“" + activity.openingLine + "”",
      "三步怎么玩："
    ];
    (activity.steps || []).slice(0, 3).forEach(function (step, idx) {
      lines.push(idx + 1 + ". " + step);
    });
    lines.push("随时收尾：" + activity.endingCondition + "（允许旁观和随时跳过）");
    return lines.join("\n");
  }

  return {
    NOISE_RANK: NOISE_RANK,
    selectDurationTier: selectDurationTier,
    buildSupervisionNotice: buildSupervisionNotice,
    summarizeMaxLimit: summarizeMaxLimit,
    checkSessionResumeEligibility: checkSessionResumeEligibility,
    recommendActivities: recommendActivities,
    buildInviteShareText: buildInviteShareText
  };
});
