/**
 * @fileoverview 费用核算、器材匹配与硬预算校验纯函数模块。
 * 遵循说明书 3.1/3.2 契约：按整组核算，单位租赁按容量向上取整不乘人数，整季报价不乘期数，未知费用绝不标免费。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("../data/activities.js"));
  } else {
    root.YXCost = factory(root.YXData);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (YXData) {
  "use strict";

  const DEFAULT_ITEMS = (YXData && YXData.ITEMS) || [];

  /**
   * 将用户输入的物品标识或中文别名标准化为标准物品 ID。
   * @param {string} token 物品 ID 或中文名称/别名
   * @param {Array<{id: string, label: string, aliases?: string[]}>} [itemDict] 物品字典
   * @returns {string} 标准化后的物品 ID（若未命中字典则返回去空格原值）
   */
  function normalizeItemToken(token, itemDict) {
    if (typeof token !== "string") {
      return "";
    }
    const clean = token.trim();
    if (!clean) {
      return "";
    }
    const dict = Array.isArray(itemDict) && itemDict.length > 0 ? itemDict : DEFAULT_ITEMS;
    for (let i = 0; i < dict.length; i += 1) {
      const entry = dict[i];
      if (entry.id === clean || entry.label === clean) {
        return entry.id;
      }
      if (Array.isArray(entry.aliases) && entry.aliases.indexOf(clean) !== -1) {
        return entry.id;
      }
    }
    for (let i = 0; i < dict.length; i += 1) {
      const entry = dict[i];
      if (entry.label.indexOf(clean) !== -1 || clean.indexOf(entry.label) !== -1) {
        return entry.id;
      }
      if (Array.isArray(entry.aliases)) {
        for (let j = 0; j < entry.aliases.length; j += 1) {
          if (clean.indexOf(entry.aliases[j]) !== -1) {
            return entry.id;
          }
        }
      }
    }
    return clean;
  }

  /**
   * 获取物品的中文展示名。
   * @param {string} itemId 物品 ID
   * @param {Array<{id: string, label: string}>} [itemDict] 物品字典
   * @returns {string} 中文名称
   */
  function getItemLabel(itemId, itemDict) {
    const dict = Array.isArray(itemDict) && itemDict.length > 0 ? itemDict : DEFAULT_ITEMS;
    for (let i = 0; i < dict.length; i += 1) {
      if (dict[i].id === itemId) {
        return dict[i].label;
      }
    }
    return String(itemId || "");
  }

  /**
   * 判断手边现有物品是否满足活动必需器材。
   * @param {string[]} requiredItems 活动必需器材 ID 列表
   * @param {string[]|string|null|undefined} availableItems 用户手边物品（"all" 或 undefined 表示不限；[] 表示无道具）
   * @param {{noProps?: boolean, itemsReady?: boolean, itemDict?: Array}} [options] 附加选项
   * @returns {{satisfied: boolean, missingIds: string[], missingLabels: string[], explicitlyOwned: boolean}} 器材校验结果
   */
  function checkItemsSatisfaction(requiredItems, availableItems, options) {
    const opts = options || {};
    const reqs = Array.isArray(requiredItems) ? requiredItems : [];
    const dict = opts.itemDict || DEFAULT_ITEMS;

    if (reqs.length === 0) {
      return { satisfied: true, missingIds: [], missingLabels: [], explicitlyOwned: true };
    }
    if (opts.itemsReady === true || availableItems === "all") {
      return { satisfied: true, missingIds: [], missingLabels: [], explicitlyOwned: true };
    }
    if (opts.noProps === true) {
      return {
        satisfied: false,
        missingIds: reqs.slice(),
        missingLabels: reqs.map(function (id) { return getItemLabel(id, dict); }),
        explicitlyOwned: false
      };
    }
    if (availableItems === undefined || availableItems === null) {
      return { satisfied: true, missingIds: [], missingLabels: [], explicitlyOwned: false };
    }
    if (Array.isArray(availableItems)) {
      const normalizedSet = new Set(
        availableItems
          .map(function (t) { return normalizeItemToken(t, dict); })
          .filter(Boolean)
      );
      const missingIds = reqs.filter(function (reqId) {
        return !normalizedSet.has(normalizeItemToken(reqId, dict));
      });
      return {
        satisfied: missingIds.length === 0,
        missingIds: missingIds,
        missingLabels: missingIds.map(function (id) { return getItemLabel(id, dict); }),
        explicitlyOwned: missingIds.length === 0
      };
    }
    return { satisfied: true, missingIds: [], missingLabels: [], explicitlyOwned: false };
  }

  /**
   * 格式化金额区间（保留至多一位小数，严禁把未知费用格式化为免费）。
   * @param {number} min 下界
   * @param {number} max 上界
   * @returns {string} 金额文案
   */
  function formatAmountRange(min, max) {
    const round1 = function (n) {
      return Math.round(n * 10) / 10;
    };
    const a = round1(min);
    const b = round1(max);
    if (a === 0 && b === 0) {
      return "0 元";
    }
    if (a === b) {
      return a + " 元";
    }
    return a + "–" + b + " 元";
  }

  /**
   * 计算指定人数下的整组费用、人均费用与连载周期总额。
   * - 单位租赁（如划船一船核载 4 人 60–150 元）按 Math.ceil(人数 / 容量) 计算所需单位数，绝不直接乘人数。
   * - 连载整季报价（billingCycle === "full_series"，如周末邮局四次合计 0–20 元）绝不再乘期数变成 80 元。
   * - 任一启用分项为 unknown 或缺少上下界时，整体标记 unknown=true，文案显示“费用待核”。
   *
   * @param {Object} activity 活动对象
   * @param {number} peopleCount 参与总人数
   * @param {{availableItems?: string[]|string|null, noProps?: boolean, itemsReady?: boolean, assumeOwned?: boolean, itemDict?: Array}} [options] 选项
   * @returns {{
   *   unknown: boolean,
   *   min: number|null,
   *   max: number|null,
   *   perPersonMin: number|null,
   *   perPersonMax: number|null,
   *   billingCycle: string,
   *   seriesTotalSessions: number,
   *   seriesMin: number|null,
   *   seriesMax: number|null,
   *   unitsNeeded: number,
   *   unitLabel: string,
   *   depositUnknown: boolean,
   *   depositNote: string,
   *   formattedGroup: string,
   *   formattedPerPerson: string,
   *   formattedSeries: string,
   *   basis: string
   * }} 费用核算结果
   */
  function calculateGroupCost(activity, peopleCount, options) {
    const opts = options || {};
    const safePeople = typeof peopleCount === "number" && peopleCount > 0 ? Math.floor(peopleCount) : 1;
    const cost = (activity && activity.cost) || {};
    const billingCycle = cost.billingCycle || "per_session";
    const seriesTotalSessions =
      typeof cost.seriesTotalSessions === "number" && cost.seriesTotalSessions >= 1
        ? Math.floor(cost.seriesTotalSessions)
        : 1;
    const deposit = cost.deposit || { min: 0, max: 0, unknown: false, note: "" };
    const basis = cost.basis || "设计估算，以现场实际为准。";

    const isInvalidBound = function (part) {
      if (!part) {
        return false;
      }
      if (part.unknown === true) {
        return true;
      }
      if (part.min === null || part.max === null || typeof part.min !== "number" || typeof part.max !== "number") {
        return true;
      }
      return Number.isNaN(part.min) || Number.isNaN(part.max) || part.min < 0 || part.max < part.min;
    };

    const groupFixed = cost.groupFixed || { min: 0, max: 0, unknown: false };
    const perPerson = cost.perPerson || { min: 0, max: 0, unknown: false };
    const unitRental = cost.unitRental || { min: 0, max: 0, unknown: false, capacity: null, periods: 1, unitLabel: "" };
    const purchase = cost.purchase || { min: 0, max: 0, unknown: false, optionalWhenOwned: true };

    if (
      !activity ||
      !activity.cost ||
      isInvalidBound(groupFixed) ||
      isInvalidBound(perPerson) ||
      isInvalidBound(unitRental) ||
      isInvalidBound(purchase)
    ) {
      return {
        unknown: true,
        min: null,
        max: null,
        perPersonMin: null,
        perPersonMax: null,
        billingCycle: billingCycle,
        seriesTotalSessions: seriesTotalSessions,
        seriesMin: null,
        seriesMax: null,
        unitsNeeded: 0,
        unitLabel: unitRental.unitLabel || "",
        depositUnknown: Boolean(deposit.unknown),
        depositNote: deposit.note || "",
        formattedGroup: "费用待核",
        formattedPerPerson: "人均待核",
        formattedSeries: "整季费用待核",
        basis: basis
      };
    }

    let minTotal = groupFixed.min + perPerson.min * safePeople;
    let maxTotal = groupFixed.max + perPerson.max * safePeople;

    let unitsNeeded = 0;
    if (unitRental.max > 0 || unitRental.min > 0) {
      const capacity =
        typeof unitRental.capacity === "number" && unitRental.capacity > 0
          ? unitRental.capacity
          : safePeople;
      const periods =
        typeof unitRental.periods === "number" && unitRental.periods > 0
          ? unitRental.periods
          : 1;
      unitsNeeded = Math.ceil(safePeople / capacity);
      minTotal += unitsNeeded * periods * unitRental.min;
      maxTotal += unitsNeeded * periods * unitRental.max;
    }

    const itemCheck = checkItemsSatisfaction(activity.requiredItems, opts.availableItems, {
      noProps: opts.noProps,
      itemsReady: opts.itemsReady,
      itemDict: opts.itemDict
    });
    const ownsEquipment =
      opts.assumeOwned === true ||
      (Array.isArray(activity.requiredItems) &&
        activity.requiredItems.length > 0 &&
        (opts.itemsReady === true || (Array.isArray(opts.availableItems) && itemCheck.explicitlyOwned)));

    if (purchase.max > 0 || purchase.min > 0) {
      if (ownsEquipment && purchase.optionalWhenOwned !== false) {
        minTotal += 0;
        maxTotal += 0;
      } else if (purchase.optionalWhenOwned !== false) {
        minTotal += 0;
        maxTotal += purchase.max;
      } else {
        minTotal += purchase.min;
        maxTotal += purchase.max;
      }
    }

    const perPersonMin = Math.round((minTotal / safePeople) * 100) / 100;
    const perPersonMax = Math.round((maxTotal / safePeople) * 100) / 100;

    let seriesMin = minTotal;
    let seriesMax = maxTotal;
    let formattedGroup = "";
    let formattedSeries = "";

    if (billingCycle === "full_series" && seriesTotalSessions > 1) {
      // 整季总报价（如周末邮局四次合计 0–20 元）：严禁再乘期数！
      seriesMin = minTotal;
      seriesMax = maxTotal;
      formattedGroup = "四次合计 " + formatAmountRange(minTotal, maxTotal);
      if (seriesTotalSessions !== 4) {
        formattedGroup = "整季" + seriesTotalSessions + "次合计 " + formatAmountRange(minTotal, maxTotal);
      }
      formattedSeries = formattedGroup;
    } else if (seriesTotalSessions > 1) {
      // 单次报价的连载项目（如四周乒乓擂台每次 0–120 元）
      seriesMin = minTotal * seriesTotalSessions;
      seriesMax = maxTotal * seriesTotalSessions;
      formattedGroup = "每次 " + formatAmountRange(minTotal, maxTotal);
      formattedSeries =
        "每次 " +
        formatAmountRange(minTotal, maxTotal) +
        "（" +
        seriesTotalSessions +
        "期共 " +
        formatAmountRange(seriesMin, seriesMax) +
        "）";
    } else {
      formattedGroup = formatAmountRange(minTotal, maxTotal);
      formattedSeries = formattedGroup;
    }

    if (deposit.unknown) {
      formattedGroup += "（押金另核）";
    }

    return {
      unknown: false,
      min: minTotal,
      max: maxTotal,
      perPersonMin: perPersonMin,
      perPersonMax: perPersonMax,
      billingCycle: billingCycle,
      seriesTotalSessions: seriesTotalSessions,
      seriesMin: seriesMin,
      seriesMax: seriesMax,
      unitsNeeded: unitsNeeded,
      unitLabel: unitRental.unitLabel || "",
      depositUnknown: Boolean(deposit.unknown),
      depositNote: deposit.note || "",
      formattedGroup: formattedGroup,
      formattedPerPerson: "人均 " + formatAmountRange(perPersonMin, perPersonMax),
      formattedSeries: formattedSeries,
      basis: basis
    };
  }

  /**
   * 按硬预算（费用上界）评估候选活动：
   * - 费用未知 -> pending_unknown（单列待核，绝不当作免费放行）
   * - 费用上界 <= 预算 -> ok
   * - 费用下界 <= 预算 < 费用上界 -> pending_straddle（跨预算单列待核，不得进首推/三选一）
   * - 费用下界 > 预算 -> over_budget（超出预算排除）
   *
   * @param {ReturnType<typeof calculateGroupCost>} costResult 整组费用结果
   * @param {number|null|undefined} maxBudget 用户硬预算上限（元）
   * @returns {{status: "ok"|"pending_unknown"|"pending_straddle"|"over_budget", reason: string}} 预算判定结果
   */
  function evaluateBudget(costResult, maxBudget) {
    if (!costResult || costResult.unknown) {
      return {
        status: "pending_unknown",
        reason: "费用未知待现场核实（未知费用不标免费，单列待核）"
      };
    }
    if (maxBudget === null || maxBudget === undefined || maxBudget === "") {
      return { status: "ok", reason: "" };
    }
    const cap = Number(maxBudget);
    if (Number.isNaN(cap) || cap < 0) {
      return { status: "over_budget", reason: "预算上限无效" };
    }
    if (costResult.max <= cap) {
      return { status: "ok", reason: "" };
    }
    if (costResult.min <= cap && costResult.max > cap) {
      return {
        status: "pending_straddle",
        reason:
          "整组估 " +
          formatAmountRange(costResult.min, costResult.max) +
          "，费用上界超出硬预算 " +
          cap +
          " 元，单列待核"
      };
    }
    return {
      status: "over_budget",
      reason:
        "整组最低需 " +
        formatAmountRange(costResult.min, costResult.max) +
        "，超出硬预算 " +
        cap +
        " 元"
    };
  }

  return {
    normalizeItemToken: normalizeItemToken,
    getItemLabel: getItemLabel,
    checkItemsSatisfaction: checkItemsSatisfaction,
    formatAmountRange: formatAmountRange,
    calculateGroupCost: calculateGroupCost,
    evaluateBudget: evaluateBudget
  };
});
