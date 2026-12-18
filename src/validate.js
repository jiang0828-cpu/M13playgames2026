/**
 * @fileoverview 数据契约校验、查询入参校验、草稿完整性校验与续玩进度校验纯函数模块。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.YXValidate = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VALID_SCENES = ["solo", "family", "friends", "business"];
  const VALID_STYLES = ["compete", "explore", "cocreate", "serial"];
  const VALID_NOISE = ["silent", "quiet", "normal", "lively"];
  const VALID_ENERGY = ["low", "medium", "high"];
  const VALID_SESSION_STATUS = ["in_progress", "completed", "ended_early"];

  /**
   * 判断是否为非空字符串。
   * @param {unknown} val 待检查值
   * @returns {boolean} 是否非空字符串
   */
  function isNonEmptyString(val) {
    return typeof val === "string" && val.trim().length > 0;
  }

  /**
   * 校验单个费用分项（必须有明确非负上下界且 max >= min，或明确标记 unknown === true）。
   * @param {unknown} part 费用分项
   * @param {string} fieldName 字段名
   * @param {string[]} errors 错误收集数组
   * @returns {void}
   */
  function checkCostComponent(part, fieldName, errors) {
    if (!part || typeof part !== "object") {
      errors.push("缺少费用分项 " + fieldName);
      return;
    }
    if (part.unknown === true) {
      return;
    }
    if (
      typeof part.min !== "number" ||
      typeof part.max !== "number" ||
      Number.isNaN(part.min) ||
      Number.isNaN(part.max) ||
      part.min < 0 ||
      part.max < part.min
    ) {
      errors.push("费用分项 " + fieldName + " 上下界不合法");
    }
  }

  /**
   * 校验长局单个时长档位（精简场/完整场）的分段分钟加总是否严格等于档位总时长。
   * @param {unknown} tier 时长档对象
   * @param {string} tierKey 档位键名
   * @param {string[]} errors 错误收集数组
   * @returns {number} 档位总时长（无效时返回 0）
   */
  function checkDurationTier(tier, tierKey, errors) {
    if (!tier || typeof tier !== "object") {
      errors.push("长局缺少时长档 " + tierKey);
      return 0;
    }
    if (typeof tier.totalMinutes !== "number" || tier.totalMinutes <= 0) {
      errors.push("长局时长档 " + tierKey + " totalMinutes 必须大于 0");
      return 0;
    }
    if (!Array.isArray(tier.segments) || tier.segments.length < 3) {
      errors.push("长局时长档 " + tierKey + " segments 至少需含开场、主体与收尾三段");
      return tier.totalMinutes;
    }
    let sum = 0;
    for (let i = 0; i < tier.segments.length; i += 1) {
      const seg = tier.segments[i];
      if (!seg || !isNonEmptyString(seg.label) || typeof seg.minutes !== "number" || seg.minutes <= 0) {
        errors.push("长局时长档 " + tierKey + " 第 " + (i + 1) + " 段缺少名称或正整数分钟");
      } else {
        sum += seg.minutes;
      }
    }
    if (sum !== tier.totalMinutes) {
      errors.push(
        "长局时长档 " + tierKey + " 分段之和（" + sum + "）不等于总时长（" + tier.totalMinutes + "）"
      );
    }
    return tier.totalMinutes;
  }

  /**
   * 按说明书 3.1 数据契约完整校验单个活动对象（支持日常短局与长局）。
   * @param {Object} activity 待校验活动对象
   * @returns {{valid: boolean, errors: string[]}} 校验结果与错误明细
   */
  function validateActivity(activity) {
    const errors = [];
    if (!activity || typeof activity !== "object") {
      return { valid: false, errors: ["活动对象不能为空"] };
    }

    if (!isNonEmptyString(activity.id)) {
      errors.push("缺少稳定 id");
    }
    if (!isNonEmptyString(activity.version)) {
      errors.push("缺少规则版本 version");
    }
    if (activity.kind !== "daily" && activity.kind !== "long") {
      errors.push("kind 须为 daily 或 long");
    }
    if (!isNonEmptyString(activity.title)) {
      errors.push("缺少标题 title");
    }
    if (VALID_SCENES.indexOf(activity.primaryScene) === -1) {
      errors.push("主场景 primaryScene 不合法");
    }
    if (!Array.isArray(activity.compatibleScenes) || activity.compatibleScenes.length === 0) {
      errors.push("兼容场景 compatibleScenes 不能为空");
    } else {
      if (activity.compatibleScenes.indexOf(activity.primaryScene) === -1) {
        errors.push("compatibleScenes 必须包含 primaryScene");
      }
      activity.compatibleScenes.forEach(function (sc) {
        if (VALID_SCENES.indexOf(sc) === -1) {
          errors.push("未知兼容场景：" + sc);
        }
      });
    }

    if (!Array.isArray(activity.venues) || activity.venues.length === 0) {
      errors.push("场地 venues 不能为空");
    }

    const p = activity.players;
    if (
      !p ||
      typeof p.min !== "number" ||
      typeof p.max !== "number" ||
      !Number.isInteger(p.min) ||
      !Number.isInteger(p.max) ||
      p.min < 1 ||
      p.max < p.min ||
      !Array.isArray(p.optimal) ||
      p.optimal.length !== 2 ||
      p.optimal[0] < p.min ||
      p.optimal[1] > p.max ||
      p.optimal[0] > p.optimal[1]
    ) {
      errors.push("人数边界 players (min/max/optimal) 不合法");
    }

    if (typeof activity.minAge !== "number" || !Number.isInteger(activity.minAge) || activity.minAge < 1) {
      errors.push("最小建议年龄 minAge 须为正整数");
    }
    if (VALID_NOISE.indexOf(activity.noiseLevel) === -1) {
      errors.push("音量 noiseLevel 不合法");
    }
    if (VALID_ENERGY.indexOf(activity.energyLevel) === -1) {
      errors.push("体力 energyLevel 不合法");
    }
    if (typeof activity.interruptible !== "boolean") {
      errors.push("是否可中断 interruptible 须为布尔值");
    }

    if (typeof activity.prepMinutes !== "number" || activity.prepMinutes < 0) {
      errors.push("准备分钟 prepMinutes 须为非负数");
    }
    if (typeof activity.minPlayMinutes !== "number" || activity.minPlayMinutes <= 0) {
      errors.push("最短游玩分钟 minPlayMinutes 须大于 0");
    }
    if (
      typeof activity.regularPlayMinutes !== "number" ||
      activity.regularPlayMinutes < activity.minPlayMinutes
    ) {
      errors.push("常规游玩分钟 regularPlayMinutes 须不小于 minPlayMinutes");
    }
    if (typeof activity.advanceBookingRequired !== "boolean") {
      errors.push("提前预约 advanceBookingRequired 须为布尔值");
    }
    if (!Array.isArray(activity.requiredItems) || !Array.isArray(activity.optionalItems)) {
      errors.push("必需与可选器材须为数组");
    }
    if (!Array.isArray(activity.venueChecks)) {
      errors.push("场馆待核条件 venueChecks 须为数组");
    }

    if (!activity.cost || typeof activity.cost !== "object") {
      errors.push("缺少费用对象 cost");
    } else {
      checkCostComponent(activity.cost.groupFixed, "groupFixed", errors);
      checkCostComponent(activity.cost.perPerson, "perPerson", errors);
      checkCostComponent(activity.cost.unitRental, "unitRental", errors);
      checkCostComponent(activity.cost.deposit, "deposit", errors);
      checkCostComponent(activity.cost.purchase, "purchase", errors);
      if (!isNonEmptyString(activity.cost.basis)) {
        errors.push("缺少费用估算依据 cost.basis");
      }
      if (
        activity.cost.billingCycle !== "per_session" &&
        activity.cost.billingCycle !== "full_series"
      ) {
        errors.push("费用适用周期 cost.billingCycle 不合法");
      }
    }

    if (!isNonEmptyString(activity.openingLine)) {
      errors.push("缺少开场白 openingLine");
    }
    if (!Array.isArray(activity.steps) || activity.steps.length < 3) {
      errors.push("步骤 steps 至少需 3 条非空说明");
    } else {
      activity.steps.forEach(function (step, idx) {
        if (!isNonEmptyString(step)) {
          errors.push("第 " + (idx + 1) + " 条步骤为空");
        }
      });
    }
    if (!isNonEmptyString(activity.endingCondition)) {
      errors.push("缺少结束条件 endingCondition");
    }
    if (!isNonEmptyString(activity.benefits)) {
      errors.push("缺少收益说明 benefits");
    }
    if (!isNonEmptyString(activity.drawbacks)) {
      errors.push("缺少短板说明 drawbacks");
    }
    if (!isNonEmptyString(activity.risksAndExit)) {
      errors.push("缺少风险与退出条件 risksAndExit");
    }
    if (!isNonEmptyString(activity.fallback)) {
      errors.push("缺少备选玩法 fallback");
    }
    if (!Array.isArray(activity.sources)) {
      errors.push("必要来源 sources 须为数组");
    }

    if (activity.kind === "long") {
      const ls = activity.longSession;
      if (!ls || typeof ls !== "object") {
        errors.push("长局缺少 longSession 扩展信息");
      } else {
        if (VALID_STYLES.indexOf(ls.playStyle) === -1) {
          errors.push("长局玩法偏好 playStyle 不合法");
        }
        if (!isNonEmptyString(ls.teamSetup)) {
          errors.push("长局缺少分队或分工说明 teamSetup");
        }
        if (!ls.tiers || typeof ls.tiers !== "object") {
          errors.push("长局缺少两档时长 tiers");
        } else {
          const compactTotal = checkDurationTier(ls.tiers.compact, "compact", errors);
          const fullTotal = checkDurationTier(ls.tiers.full, "full", errors);
          if (compactTotal > 0 && fullTotal > 0 && fullTotal <= compactTotal) {
            errors.push("长局完整场总时长必须大于精简场总时长");
          }
          if (compactTotal > 0 && activity.prepMinutes + activity.minPlayMinutes !== compactTotal) {
            errors.push("长局 prepMinutes + minPlayMinutes 须等于精简场总时长");
          }
          if (fullTotal > 0 && activity.prepMinutes + activity.regularPlayMinutes !== fullTotal) {
            errors.push("长局 prepMinutes + regularPlayMinutes 须等于完整场总时长");
          }
        }
        if (!Array.isArray(ls.rounds) || ls.rounds.length < 3) {
          errors.push("长局轮次变化 rounds 至少需 3 轮");
        } else {
          ls.rounds.forEach(function (r, idx) {
            if (!r || !isNonEmptyString(r.title) || !isNonEmptyString(r.ruleChange) || !isNonEmptyString(r.instruction)) {
              errors.push("长局第 " + (idx + 1) + " 轮说明不完整");
            }
          });
        }
        if (!isNonEmptyString(ls.scoringAndTiebreak)) {
          errors.push("长局缺少计分与平局说明 scoringAndTiebreak");
        }
        if (!isNonEmptyString(ls.restPlan)) {
          errors.push("长局缺少休息安排 restPlan");
        }
        if (!isNonEmptyString(ls.exitAndWrapup)) {
          errors.push("长局缺少中途退出与收尾说明 exitAndWrapup");
        }
        if (!isNonEmptyString(ls.rainPlan)) {
          errors.push("长局缺少雨备方案 rainPlan");
        }
        if (!isNonEmptyString(ls.continueHint)) {
          errors.push("长局缺少续玩提示 continueHint");
        }
        if (ls.playStyle === "serial") {
          if (!ls.seriesInfo || ls.seriesInfo.isSerial !== true || typeof ls.seriesInfo.totalEpisodes !== "number" || ls.seriesInfo.totalEpisodes < 2) {
            errors.push("连载长局须标明总期数 seriesInfo.totalEpisodes");
          }
        }
      }
    }

    return { valid: errors.length === 0, errors: errors };
  }

  /**
   * 校验完整内置玩法库规模与分布（48 个不重复 id：32 项日常四场景各 8 个，16 项长局四偏好各 4 个，4 张主打卡）。
   * @param {Array<Object>} activities 活动列表
   * @returns {{
   *   valid: boolean,
   *   errors: string[],
   *   summary: {
   *     total: number,
   *     dailyTotal: number,
   *     longTotal: number,
   *     featuredTotal: number,
   *     byScene: Record<string, number>,
   *     byPlayStyle: Record<string, number>
   *   }
   * }} 库级校验结果
   */
  function validateLibrary(activities) {
    const errors = [];
    const byScene = { solo: 0, family: 0, friends: 0, business: 0 };
    const byPlayStyle = { compete: 0, explore: 0, cocreate: 0, serial: 0 };

    if (!Array.isArray(activities)) {
      return {
        valid: false,
        errors: ["活动库必须为数组"],
        summary: { total: 0, dailyTotal: 0, longTotal: 0, featuredTotal: 0, byScene: byScene, byPlayStyle: byPlayStyle }
      };
    }

    const idSet = new Set();
    const titleSet = new Set();
    let dailyTotal = 0;
    let longTotal = 0;
    let featuredTotal = 0;

    activities.forEach(function (act, index) {
      const label = (act && act.id) || ("#" + index);
      if (idSet.has(act.id)) {
        errors.push("存在重复活动 id：" + act.id);
      }
      idSet.add(act.id);

      if (titleSet.has(act.title)) {
        errors.push("存在重复活动标题：" + act.title);
      }
      titleSet.add(act.title);

      const res = validateActivity(act);
      if (!res.valid) {
        res.errors.forEach(function (err) {
          errors.push("[" + label + "] " + err);
        });
      }

      if (act.kind === "daily") {
        dailyTotal += 1;
        if (Object.prototype.hasOwnProperty.call(byScene, act.primaryScene)) {
          byScene[act.primaryScene] += 1;
        }
      } else if (act.kind === "long") {
        longTotal += 1;
        const style = act.longSession && act.longSession.playStyle;
        if (style && Object.prototype.hasOwnProperty.call(byPlayStyle, style)) {
          byPlayStyle[style] += 1;
        }
        if (act.longSession && act.longSession.featuredContinuation === true) {
          featuredTotal += 1;
        }
      }
    });

    if (activities.length !== 48) {
      errors.push("内置活动总数应为 48，实际为 " + activities.length);
    }
    if (dailyTotal !== 32) {
      errors.push("日常活动总数应为 32，实际为 " + dailyTotal);
    }
    if (longTotal !== 16) {
      errors.push("长局活动总数应为 16，实际为 " + longTotal);
    }
    if (featuredTotal !== 4) {
      errors.push("主打可续玩长局卡应为 4 张，实际为 " + featuredTotal);
    }
    VALID_SCENES.forEach(function (sc) {
      if (byScene[sc] !== 8) {
        errors.push("日常主场景 " + sc + " 应有 8 项，实际为 " + byScene[sc]);
      }
    });
    VALID_STYLES.forEach(function (st) {
      if (byPlayStyle[st] !== 4) {
        errors.push("长局偏好 " + st + " 应有 4 项，实际为 " + byPlayStyle[st]);
      }
    });

    return {
      valid: errors.length === 0,
      errors: errors,
      summary: {
        total: activities.length,
        dailyTotal: dailyTotal,
        longTotal: longTotal,
        featuredTotal: featuredTotal,
        byScene: byScene,
        byPlayStyle: byPlayStyle
      }
    };
  }

  /**
   * 校验用户自创草稿是否已补全所有参与推荐必需的限制条件（人数、年龄、场地、时长、步骤、结束、风险、费用）。
   * 说明书要求：“草稿补全限制后才能参与推荐”。
   * @param {Object} draft 草稿或自创活动
   * @returns {{ready: boolean, missingFields: string[]}} 是否可转为正式玩法参与推荐
   */
  function validateDraftForRecommendation(draft) {
    const check = validateActivity(draft);
    return {
      ready: check.valid,
      missingFields: check.errors
    };
  }

  /**
   * 校验筛选/推荐输入参数，拦截人数 0、时间负数、预算负数、无效年龄等异常入参并给出明确反馈。
   * @param {Object} query 用户筛选条件
   * @returns {{valid: boolean, errorCode: string|null, message: string|null}} 入参校验结果
   */
  function validateQuery(query) {
    if (!query || typeof query !== "object") {
      return { valid: false, errorCode: "INVALID_QUERY", message: "请输入有效的人数与可用分钟数。" };
    }

    if (query.scene && VALID_SCENES.indexOf(query.scene) === -1) {
      return { valid: false, errorCode: "INVALID_SCENE", message: "所选场景不存在，请选择独处、亲子、朋友或商务。" };
    }

    const people = Number(query.people);
    if (!Number.isFinite(people) || !Number.isInteger(people) || people <= 0) {
      return {
        valid: false,
        errorCode: "INVALID_PEOPLE",
        message: "总人数须为至少 1 人的正整数（当前输入不能为 0、负数或小数）。"
      };
    }

    if (people > 100) {
      return {
        valid: false,
        errorCode: "PEOPLE_OVER_LIMIT",
        message: "当前人数超过本工具支持的小组带玩规模上限（最多 16 人），请分组使用。"
      };
    }

    const minutes = Number(query.minutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      return {
        valid: false,
        errorCode: "INVALID_MINUTES",
        message: "可用时间须大于 0 分钟（不能输入 0 或负数时长）。"
      };
    }

    if (query.maxBudget !== null && query.maxBudget !== undefined && query.maxBudget !== "") {
      const budget = Number(query.maxBudget);
      if (!Number.isFinite(budget) || budget < 0) {
        return {
          valid: false,
          errorCode: "INVALID_BUDGET",
          message: "总预算上限不能为负数，请输入 0 或正数金额。"
        };
      }
    }

    if (query.childAge !== null && query.childAge !== undefined && query.childAge !== "") {
      const age = Number(query.childAge);
      if (!Number.isFinite(age) || age <= 0) {
        return {
          valid: false,
          errorCode: "INVALID_CHILD_AGE",
          message: "最小孩子年龄须为大于 0 的有效岁数。"
        };
      }
      if (age >= 18) {
        return {
          valid: false,
          errorCode: "CHILD_AGE_OVER_LIMIT",
          message: "亲子模式最小孩子年龄限 1–17 岁未成年人；全员满 18 岁成人建议切换至“朋友”或“商务”入口。"
        };
      }
    }

    return { valid: true, errorCode: null, message: null };
  }

  /**
   * 校验主打卡“接着玩”场次进度输入（拦截无效轮次、越界期数、非法状态等）。
   * @param {Object} activity 对应活动（或其规则快照）
   * @param {Object} sessionPatch 待保存的场次进度字段
   * @returns {{valid: boolean, errors: string[]}} 校验结果
   */
  function validateSessionInput(activity, sessionPatch) {
    const errors = [];
    if (!activity || typeof activity !== "object") {
      return { valid: false, errors: ["找不到对应的活动规则"] };
    }
    if (!sessionPatch || typeof sessionPatch !== "object") {
      return { valid: false, errors: ["进度数据不能为空"] };
    }

    const ls = activity.longSession || {};
    const maxStages =
      typeof ls.maxStages === "number" && ls.maxStages >= 1
        ? ls.maxStages
        : ls.rounds && ls.rounds.length
          ? ls.rounds.length
          : 3;

    if (sessionPatch.currentStage !== undefined) {
      const stage = Number(sessionPatch.currentStage);
      if (!Number.isFinite(stage) || !Number.isInteger(stage) || stage < 1 || stage > maxStages) {
        errors.push(
          "无效轮次/期数：当前活动仅支持第 1 至第 " +
            maxStages +
            " " +
            (ls.stageUnitLabel || "轮") +
            "（输入值：" +
            String(sessionPatch.currentStage) +
            "）"
        );
      }
    }

    if (sessionPatch.selectedTier !== undefined) {
      if (sessionPatch.selectedTier !== "compact" && sessionPatch.selectedTier !== "full") {
        errors.push("时长档位须为精简场（compact）或完整场（full）");
      }
    }

    if (sessionPatch.status !== undefined) {
      if (VALID_SESSION_STATUS.indexOf(sessionPatch.status) === -1) {
        errors.push("场次状态不合法");
      }
    }

    if (sessionPatch.trackerData && typeof sessionPatch.trackerData === "object") {
      const td = sessionPatch.trackerData;
      if (td.dykeSuccessCount !== undefined && td.dykeSuccessCount !== "") {
        const d = Number(td.dykeSuccessCount);
        if (!Number.isInteger(d) || d < 0 || d > 3) {
          errors.push("潮汐码头守堤成功次数须在 0 至 3 之间");
        }
      }
      if (td.nextEnvelopeNumber !== undefined && td.nextEnvelopeNumber !== "") {
        const envNo = Number(td.nextEnvelopeNumber);
        if (!Number.isInteger(envNo) || envNo < 1 || envNo > 4) {
          errors.push("周末邮局信封编号须在 1 至 4 之间");
        }
      }
      ["teamAScore", "teamBScore", "teamASolved", "teamBSolved", "teamACargoScore", "teamBCargoScore"].forEach(
        function (numKey) {
          if (td[numKey] !== undefined && td[numKey] !== "") {
            const val = Number(td[numKey]);
            if (!Number.isFinite(val) || val < 0) {
              errors.push("计分或解题数（" + numKey + "）不能为负数或非数字");
            }
          }
        }
      );
    }

    return { valid: errors.length === 0, errors: errors };
  }

  return {
    VALID_SCENES: VALID_SCENES,
    VALID_STYLES: VALID_STYLES,
    VALID_NOISE: VALID_NOISE,
    VALID_ENERGY: VALID_ENERGY,
    VALID_SESSION_STATUS: VALID_SESSION_STATUS,
    validateActivity: validateActivity,
    validateLibrary: validateLibrary,
    validateDraftForRecommendation: validateDraftForRecommendation,
    validateQuery: validateQuery,
    validateSessionInput: validateSessionInput
  };
});
