/**
 * @fileoverview 本地存储适配、灵感草稿、复制改编、玩后记录、主打卡场次续玩与 JSON 备份恢复模块。
 * 支持 localStorage 不可用或抛异常时自动安全退化为内存模式，导入校验失败原子保留原数据，导出再导入零重复。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(
      require("../data/activities.js"),
      require("./validate.js")
    );
  } else {
    root.YXStorage = factory(root.YXData, root.YXValidate);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (YXData, YXValidate) {
  "use strict";

  const STORAGE_KEY = "youxi_renjian_state_v1";
  const BACKUP_APP_ID = "youxi-renjian";
  const BACKUP_SCHEMA_VERSION = 1;

  /**
   * 深拷贝纯数据对象，切断一切引用共享，防止篡改原卡或历史规则快照。
   * @template T
   * @param {T} value 待拷贝值
   * @returns {T} 深拷贝副本
   */
  function deepClone(value) {
    if (value === null || typeof value !== "object") {
      return value;
    }
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * 清洗用户输入的纯文本，剔除控制字符并限制长度（UI 层同时使用 textContent 纯文本渲染防 XSS）。
   * @param {unknown} input 原始文本
   * @param {number} [maxLen=500] 最大字符长度
   * @param {boolean} [allowNewlines=false] 是否保留换行符
   * @returns {string} 清洗后的纯文本
   */
  function sanitizePlainText(input, maxLen, allowNewlines) {
    if (input === null || input === undefined) {
      return "";
    }
    const limit = typeof maxLen === "number" && maxLen > 0 ? maxLen : 500;
    let text = String(input);
    if (allowNewlines) {
      text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
    } else {
      text = text.replace(/[\u0000-\u001F\u007F]/g, " ");
    }
    return text.trim().slice(0, limit);
  }

  /**
   * 递增语义化次版本号（如 "1.0.0" -> "1.1.0"）。
   * @param {string} version 当前版本号
   * @returns {string} 升级后的版本号
   */
  function bumpMinorVersion(version) {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version || "1.0.0").trim());
    if (!match) {
      return "1.1.0";
    }
    return match[1] + "." + (Number(match[2]) + 1) + ".0";
  }

  /**
   * 生成带前缀的稳定唯一 ID。
   * @param {string} prefix 前缀
   * @param {number} counter 递增序号
   * @returns {string} 唯一 ID
   */
  function makeUniqueId(prefix, counter) {
    const rand = Math.random().toString(36).slice(2, 7);
    return prefix + "_" + Date.now().toString(36) + "_" + counter + "_" + rand;
  }

  /**
   * 创建空初始状态。
   * @returns {{favorites: string[], customActivities: Object[], playLogs: Object[], sessions: Object[]}} 空状态
   */
  function createEmptyState() {
    return {
      favorites: [],
      customActivities: [],
      playLogs: [],
      sessions: []
    };
  }

  /**
   * 探测并返回可用的存储后端；若 localStorage 被禁用、沙箱拦截或写满，安全退化为内存存储。
   * @param {Object|null} [customBackend] 测试注入的自定义存储对象
   * @returns {{persistent: boolean, warning: string, read: () => string|null, write: (val: string) => boolean}} 存储适配器
   */
  function createSafeBackend(customBackend) {
    let target = customBackend;
    if (target === undefined) {
      try {
        target = typeof globalThis !== "undefined" && globalThis.localStorage ? globalThis.localStorage : null;
      } catch (_err) {
        target = null;
      }
    }

    let persistent = false;
    let memoryRaw = null;
    const degradeWarning =
      "当前浏览器本地存储不可用，收藏、改编与续玩进度仅在本次页面打开期间有效，关闭前请导出 JSON 备份。";

    if (target && typeof target.getItem === "function" && typeof target.setItem === "function") {
      try {
        const probeKey = "__yx_probe__";
        target.setItem(probeKey, "1");
        if (typeof target.removeItem === "function") {
          target.removeItem(probeKey);
        }
        persistent = true;
      } catch (_err) {
        persistent = false;
      }
    }

    return {
      isPersistent: function () {
        return persistent;
      },
      getWarning: function () {
        return persistent ? "" : degradeWarning;
      },
      read: function () {
        if (persistent && target) {
          try {
            return target.getItem(STORAGE_KEY);
          } catch (_err) {
            persistent = false;
            return memoryRaw;
          }
        }
        return memoryRaw;
      },
      write: function (raw) {
        memoryRaw = raw;
        if (persistent && target) {
          try {
            target.setItem(STORAGE_KEY, raw);
            return true;
          } catch (_err) {
            persistent = false;
            return false;
          }
        }
        return false;
      }
    };
  }

  /**
   * 为场次自动生成可读进度摘要（当用户未手写摘要时兜底）。
   * @param {Object} rule 活动规则或快照
   * @param {number} currentStage 当前轮/期
   * @param {Object} trackerData 专项记录字段
   * @returns {string} 进度摘要
   */
  function buildAutoSessionSummary(rule, currentStage, trackerData) {
    const td = trackerData || {};
    const unit = (rule.longSession && rule.longSession.stageUnitLabel) || "轮";
    const parts = ["第 " + currentStage + " " + unit];

    if (rule.id === "long-lawn-bowls-league" || rule.parentId === "long-lawn-bowls-league") {
      if (td.teamAScore !== undefined || td.teamBScore !== undefined) {
        parts.push("比分 " + (td.teamAScore || 0) + ":" + (td.teamBScore || 0));
      }
      if (td.mostMissedZone) {
        parts.push("常落空：" + td.mostMissedZone);
      }
    } else if (rule.id === "long-missing-postcard" || rule.parentId === "long-missing-postcard") {
      if (td.teamASolved !== undefined || td.teamBSolved !== undefined) {
        parts.push("已解题 " + (td.teamASolved || 0) + " / " + (td.teamBSolved || 0));
      }
      if (td.solvedSummary) {
        parts.push(td.solvedSummary);
      }
    } else if (rule.id === "long-tidal-harbour" || rule.parentId === "long-tidal-harbour") {
      if (td.dykeSuccessCount !== undefined) {
        parts.push("已守堤 " + td.dykeSuccessCount + " 次");
      }
      if (td.teamACargoScore !== undefined || td.teamBCargoScore !== undefined) {
        parts.push("货值 " + (td.teamACargoScore || 0) + ":" + (td.teamBCargoScore || 0));
      }
    } else if (rule.id === "long-weekend-post-office" || rule.parentId === "long-weekend-post-office") {
      if (td.lastEnvelopeSummary) {
        parts.push(td.lastEnvelopeSummary);
      }
      if (td.nextEnvelopeNumber) {
        parts.push("待开第 " + td.nextEnvelopeNumber + " 封");
      }
    }

    return parts.join(" · ");
  }

  /**
   * 创建状态与持久化管理器实例。
   * @param {Array<Object>} [builtinActivities] 内置只读活动列表
   * @param {Object|null} [customBackend] 可选自定义存储后端（传入 null 可模拟存储不可用）
   * @returns {Object} 存储管理器 API
   */
  function createStorageManager(builtinActivities, customBackend) {
    const builtins = Array.isArray(builtinActivities)
      ? builtinActivities
      : (YXData && YXData.BUILTIN_ACTIVITIES) || [];
    const backend = createSafeBackend(customBackend);
    let idSeq = 1;
    let state = createEmptyState();

    // 初始化读取已有本地状态；若本地数据损坏则安全退化为空状态不崩溃
    (function loadInitial() {
      const raw = backend.read();
      if (!raw) {
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          state = {
            favorites: Array.isArray(parsed.favorites)
              ? Array.from(new Set(parsed.favorites.filter(function (x) { return typeof x === "string"; })))
              : [],
            customActivities: Array.isArray(parsed.customActivities) ? parsed.customActivities : [],
            playLogs: Array.isArray(parsed.playLogs) ? parsed.playLogs : [],
            sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
          };
        }
      } catch (_err) {
        state = createEmptyState();
      }
    })();

    /**
     * 将当前状态刷入存储后端。
     * @returns {void}
     */
    function persist() {
      backend.write(JSON.stringify(state));
    }

    /**
     * 获取当前存储持久化健康状态。
     * @returns {{persistent: boolean, warning: string}} 存储状态
     */
    function getStorageStatus() {
      return {
        persistent: backend.isPersistent(),
        warning: backend.getWarning()
      };
    }

    /**
     * 获取合并后的全部玩法列表（内置只读库 + 用户自创/改编玩法，含草稿）。
     * @returns {Array<Object>} 全部活动副本
     */
    function getAllActivities() {
      return builtins.concat(deepClone(state.customActivities));
    }

    /**
     * 按 ID 查找活动（内置库或用户库）。
     * @param {string} activityId 活动 ID
     * @returns {Object|null} 活动深拷贝或 null
     */
    function getActivityById(activityId) {
      for (let i = 0; i < builtins.length; i += 1) {
        if (builtins[i].id === activityId) {
          return deepClone(builtins[i]);
        }
      }
      for (let j = 0; j < state.customActivities.length; j += 1) {
        if (state.customActivities[j].id === activityId) {
          return deepClone(state.customActivities[j]);
        }
      }
      return null;
    }

    /**
     * 切换收藏状态。
     * @param {string} activityId 活动 ID
     * @returns {{ok: boolean, favorited: boolean, favorites: string[]}} 最新收藏状态
     */
    function toggleFavorite(activityId) {
      const id = sanitizePlainText(activityId, 120, false);
      if (!id) {
        return { ok: false, favorited: false, favorites: state.favorites.slice() };
      }
      const idx = state.favorites.indexOf(id);
      let favorited = false;
      if (idx === -1) {
        state.favorites.push(id);
        favorited = true;
      } else {
        state.favorites.splice(idx, 1);
        favorited = false;
      }
      persist();
      return { ok: true, favorited: favorited, favorites: state.favorites.slice() };
    }

    /**
     * 判断活动是否已收藏。
     * @param {string} activityId 活动 ID
     * @returns {boolean} 是否已收藏
     */
    function isFavorite(activityId) {
      return state.favorites.indexOf(activityId) !== -1;
    }

    /**
     * 一句话记灵感（保存为未补全限制的草稿，isDraft=true，补全限制前绝不参与推荐）。
     * @param {{title: string, ideaNote: string, primaryScene?: string}} input 灵感草稿内容
     * @returns {{ok: boolean, error?: string, draft?: Object}} 创建结果
     */
    function createInspirationDraft(input) {
      const title = sanitizePlainText(input && input.title, 80, false);
      const ideaNote = sanitizePlainText(input && input.ideaNote, 400, true);
      if (!title || !ideaNote) {
        return { ok: false, error: "请填写灵感标题和一句话想法。" };
      }
      const scene =
        input && YXValidate.VALID_SCENES.indexOf(input.primaryScene) !== -1
          ? input.primaryScene
          : "friends";
      const id = makeUniqueId("draft", (idSeq += 1));
      const draft = {
        id: id,
        version: "0.1.0",
        kind: "daily",
        title: title,
        subtitle: "灵感草稿（补全限制后可参与推荐）",
        categoryTag: "自创灵感",
        primaryScene: scene,
        compatibleScenes: [scene],
        venues: [],
        players: null,
        minAge: null,
        noiseLevel: "normal",
        energyLevel: "low",
        interruptible: true,
        prepMinutes: 0,
        minPlayMinutes: 0,
        regularPlayMinutes: 0,
        advanceBookingRequired: false,
        requiredItems: [],
        optionalItems: [],
        venueChecks: [],
        cost: null,
        openingLine: ideaNote,
        steps: [ideaNote],
        endingCondition: "",
        benefits: "",
        drawbacks: "",
        risksAndExit: "",
        prepChecklist: [],
        fallback: "",
        sources: [],
        parentId: null,
        parentTitle: null,
        isDraft: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      state.customActivities.unshift(draft);
      persist();
      return { ok: true, draft: deepClone(draft) };
    }

    /**
     * 规范化用户提交的编辑/改编字段。
     * @param {Object} base 基底活动对象
     * @param {Object} patch 用户改动字段
     * @returns {Object} 合并并清洗纯文本后的新活动对象
     */
    function applyActivityPatch(base, patch) {
      const next = deepClone(base);
      const p = patch || {};

      if (p.title !== undefined) next.title = sanitizePlainText(p.title, 80, false);
      if (p.subtitle !== undefined) next.subtitle = sanitizePlainText(p.subtitle, 100, false);
      if (p.categoryTag !== undefined) next.categoryTag = sanitizePlainText(p.categoryTag, 40, false) || "个人改编";
      if (p.primaryScene !== undefined && YXValidate.VALID_SCENES.indexOf(p.primaryScene) !== -1) {
        next.primaryScene = p.primaryScene;
      }
      if (Array.isArray(p.compatibleScenes) && p.compatibleScenes.length > 0) {
        const scenes = p.compatibleScenes.filter(function (s) {
          return YXValidate.VALID_SCENES.indexOf(s) !== -1;
        });
        if (scenes.indexOf(next.primaryScene) === -1) {
          scenes.unshift(next.primaryScene);
        }
        next.compatibleScenes = Array.from(new Set(scenes));
      } else if (!Array.isArray(next.compatibleScenes) || next.compatibleScenes.indexOf(next.primaryScene) === -1) {
        next.compatibleScenes = [next.primaryScene];
      }

      if (Array.isArray(p.venues)) {
        next.venues = p.venues
          .map(function (v) { return sanitizePlainText(v, 40, false); })
          .filter(Boolean);
      }

      if (p.players && typeof p.players === "object") {
        const minP = Number(p.players.min);
        const maxP = Number(p.players.max);
        const optMin = p.players.optimal ? Number(p.players.optimal[0]) : minP;
        const optMax = p.players.optimal ? Number(p.players.optimal[1]) : maxP;
        next.players = {
          min: minP,
          max: maxP,
          optimal: [
            Math.max(minP, Math.min(maxP, Number.isFinite(optMin) ? optMin : minP)),
            Math.max(minP, Math.min(maxP, Number.isFinite(optMax) ? optMax : maxP))
          ]
        };
      }

      if (p.minAge !== undefined) next.minAge = Number(p.minAge);
      if (p.noiseLevel !== undefined) next.noiseLevel = sanitizePlainText(p.noiseLevel, 20, false);
      if (p.energyLevel !== undefined) next.energyLevel = sanitizePlainText(p.energyLevel, 20, false);
      if (p.interruptible !== undefined) next.interruptible = Boolean(p.interruptible);
      if (p.prepMinutes !== undefined) next.prepMinutes = Number(p.prepMinutes);
      if (p.minPlayMinutes !== undefined) next.minPlayMinutes = Number(p.minPlayMinutes);
      if (p.regularPlayMinutes !== undefined) next.regularPlayMinutes = Number(p.regularPlayMinutes);
      if (p.advanceBookingRequired !== undefined) next.advanceBookingRequired = Boolean(p.advanceBookingRequired);

      if (Array.isArray(p.requiredItems)) {
        next.requiredItems = p.requiredItems
          .map(function (x) { return sanitizePlainText(x, 40, false); })
          .filter(Boolean);
      }

      if (p.cost && typeof p.cost === "object") {
        next.cost = deepClone(p.cost);
      } else if (p.costMin !== undefined || p.costMax !== undefined || p.costUnknown !== undefined) {
        const unknown = Boolean(p.costUnknown);
        const cMin = unknown ? null : Number(p.costMin || 0);
        const cMax = unknown ? null : Number(p.costMax !== undefined ? p.costMax : cMin);
        next.cost = {
          groupFixed: { min: cMin, max: cMax, unknown: unknown },
          perPerson: { min: 0, max: 0, unknown: false },
          unitRental: { min: 0, max: 0, unknown: false, capacity: null, billingPeriodMinutes: null, periods: 1, unitLabel: "" },
          deposit: { min: 0, max: 0, unknown: false, note: "无押金" },
          purchase: { min: 0, max: 0, unknown: false, optionalWhenOwned: true, note: "" },
          billingCycle: "per_session",
          seriesTotalSessions: 1,
          basis: sanitizePlainText(p.costBasis || "个人自创/改编估算", 200, false)
        };
      }

      if (p.openingLine !== undefined) next.openingLine = sanitizePlainText(p.openingLine, 240, false);
      if (Array.isArray(p.steps)) {
        next.steps = p.steps
          .map(function (s) { return sanitizePlainText(s, 300, false); })
          .filter(Boolean);
      }
      if (p.endingCondition !== undefined) next.endingCondition = sanitizePlainText(p.endingCondition, 200, false);
      if (p.benefits !== undefined) next.benefits = sanitizePlainText(p.benefits, 240, false);
      if (p.drawbacks !== undefined) next.drawbacks = sanitizePlainText(p.drawbacks, 240, false);
      if (p.risksAndExit !== undefined) next.risksAndExit = sanitizePlainText(p.risksAndExit, 300, false);
      if (p.fallback !== undefined) next.fallback = sanitizePlainText(p.fallback, 240, false);
      if (Array.isArray(p.prepChecklist)) {
        next.prepChecklist = p.prepChecklist
          .map(function (s) { return sanitizePlainText(s, 160, false); })
          .filter(Boolean);
      }

      return next;
    }

    /**
     * 复制改编既有玩法（保留原版丝毫不变，生成带独立 id 与 parentId 的新版本）。
     * @param {string} sourceActivityId 原玩法 ID
     * @param {Object} [overrides] 改编覆盖字段
     * @returns {{ok: boolean, error?: string, errors?: string[], activity?: Object}} 改编保存结果
     */
    function adaptActivity(sourceActivityId, overrides) {
      const source = getActivityById(sourceActivityId);
      if (!source) {
        return { ok: false, error: "找不到要改编的原玩法。" };
      }

      const cloned = applyActivityPatch(source, overrides || {});
      cloned.id = makeUniqueId("custom", (idSeq += 1));
      cloned.parentId = source.id;
      cloned.parentTitle = source.title;
      cloned.version = "1.0.0";
      cloned.isDraft = false;
      if (!overrides || overrides.title === undefined || cloned.title === source.title) {
        cloned.title = sanitizePlainText(source.title + "（我的改编）", 80, false);
      }
      cloned.createdAt = new Date().toISOString();
      cloned.updatedAt = cloned.createdAt;

      const check = YXValidate.validateActivity(cloned);
      if (!check.valid) {
        return {
          ok: false,
          error: "改编内容缺少必需限制：" + check.errors.join("；"),
          errors: check.errors
        };
      }

      state.customActivities.unshift(cloned);
      persist();
      return { ok: true, activity: deepClone(cloned) };
    }

    /**
     * 编辑个人玩法或将草稿补全发布为正式可推荐玩法。
     * - 若原本已是正式玩法（isDraft === false），保存后自动升级次版本号，既有续玩场次仍保留旧版规则快照。
     * - 若原本是草稿且 publishDraft !== false，必须通过完整限制校验才转为 isDraft = false。
     *
     * @param {string} customId 自创或改编玩法 ID
     * @param {Object} patch 更新字段
     * @param {{publishDraft?: boolean}} [options] 选项
     * @returns {{ok: boolean, error?: string, errors?: string[], activity?: Object}} 更新结果
     */
    function updateCustomActivity(customId, patch, options) {
      const opts = options || {};
      const idx = state.customActivities.findIndex(function (item) {
        return item.id === customId;
      });
      if (idx === -1) {
        return { ok: false, error: "只能编辑“我的玩法”中的自创或改编卡片（内置卡请使用复制改编）。" };
      }

      const current = state.customActivities[idx];
      const next = applyActivityPatch(current, patch || {});
      const shouldPublish = current.isDraft ? opts.publishDraft !== false : true;

      if (shouldPublish) {
        const check = YXValidate.validateDraftForRecommendation(next);
        if (!check.ready) {
          return {
            ok: false,
            error: "尚未补全参与推荐必需的限制：" + check.missingFields.join("；"),
            errors: check.missingFields
          };
        }
        next.version = current.isDraft ? "1.0.0" : bumpMinorVersion(current.version);
        next.isDraft = false;
        if (next.subtitle === "灵感草稿（补全限制后可参与推荐）") {
          next.subtitle = "我的自创玩法";
        }
      } else {
        if (!next.title) {
          return { ok: false, error: "草稿标题不能为空。" };
        }
        next.isDraft = true;
      }

      next.updatedAt = new Date().toISOString();
      state.customActivities[idx] = next;
      persist();
      return { ok: true, activity: deepClone(next) };
    }

    /**
     * 删除个人自创/改编玩法（不影响已保存的独立续玩场次规则快照）。
     * @param {string} customId 自创或改编玩法 ID
     * @returns {{ok: boolean}} 删除结果
     */
    function deleteCustomActivity(customId) {
      const idx = state.customActivities.findIndex(function (item) {
        return item.id === customId;
      });
      if (idx === -1) {
        return { ok: false };
      }
      state.customActivities.splice(idx, 1);
      persist();
      return { ok: true };
    }

    /**
     * 记录一次“玩过与反馈”（含私人备注，分享时自动隐藏）。
     * @param {{activityId: string, date?: string, rating?: string, privateNote?: string}} entry 玩后记录
     * @returns {{ok: boolean, error?: string, log?: Object}} 记录结果
     */
    function addPlayLog(entry) {
      const actId = sanitizePlainText(entry && entry.activityId, 120, false);
      if (!actId) {
        return { ok: false, error: "缺少关联活动 ID。" };
      }
      const dateStr = sanitizePlainText((entry && entry.date) || new Date().toISOString().slice(0, 10), 30, false);
      const rating = sanitizePlainText((entry && entry.rating) || "想再玩", 30, false);
      const privateNote = sanitizePlainText((entry && entry.privateNote) || "", 500, true);

      const log = {
        logId: makeUniqueId("log", (idSeq += 1)),
        activityId: actId,
        date: dateStr,
        rating: rating,
        privateNote: privateNote,
        createdAt: new Date().toISOString()
      };
      state.playLogs.unshift(log);
      persist();
      return { ok: true, log: deepClone(log) };
    }

    /**
     * 开启一场新的“接着玩”独立场次（重开另存新 sessionId，绝不覆盖旧局；冻结保存当前规则快照与版本号）。
     * @param {{
     *   activityId: string,
     *   selectedTier?: "compact"|"full",
     *   currentStage?: number,
     *   trackerData?: Object,
     *   summary?: string,
     *   nextStep?: string,
     *   privateNote?: string
     * }} params 新开局参数
     * @returns {{ok: boolean, error?: string, errors?: string[], session?: Object}} 开局结果
     */
    function startSession(params) {
      const p = params || {};
      const activity = getActivityById(p.activityId);
      if (!activity) {
        return { ok: false, error: "未找到对应的长局玩法。" };
      }
      if (activity.kind !== "long" || !activity.longSession) {
        return { ok: false, error: "仅长局玩法支持多轮/多期场次续玩记录。" };
      }

      const tierKey = p.selectedTier === "full" ? "full" : "compact";
      const tierObj = activity.longSession.tiers && activity.longSession.tiers[tierKey];
      const stage = p.currentStage !== undefined ? Number(p.currentStage) : 1;

      const sanitizedTracker = {};
      if (p.trackerData && typeof p.trackerData === "object") {
        Object.keys(p.trackerData).forEach(function (k) {
          const val = p.trackerData[k];
          sanitizedTracker[k] = typeof val === "number" ? val : sanitizePlainText(val, 300, false);
        });
      }

      const check = YXValidate.validateSessionInput(activity, {
        currentStage: stage,
        selectedTier: tierKey,
        status: "in_progress",
        trackerData: sanitizedTracker
      });
      if (!check.valid) {
        return { ok: false, error: check.errors.join("；"), errors: check.errors };
      }

      const maxStages = activity.longSession.maxStages || activity.longSession.rounds.length || 3;
      const nowIso = new Date().toISOString();
      const manualSummary = sanitizePlainText(p.summary, 300, false);
      const session = {
        sessionId: makeUniqueId("sess", (idSeq += 1)),
        activityId: activity.id,
        activityTitle: activity.title,
        ruleVersion: activity.version,
        ruleSnapshot: deepClone(activity),
        selectedTier: tierKey,
        selectedDurationMinutes: tierObj ? tierObj.totalMinutes : activity.prepMinutes + activity.minPlayMinutes,
        currentStage: stage,
        maxStages: maxStages,
        stageUnitLabel: activity.longSession.stageUnitLabel || "轮",
        trackerData: sanitizedTracker,
        summary: manualSummary || buildAutoSessionSummary(activity, stage, sanitizedTracker),
        nextStep: sanitizePlainText(p.nextStep || activity.longSession.continueHint, 300, false),
        privateNote: sanitizePlainText(p.privateNote || "", 400, true),
        status: "in_progress",
        createdAt: nowIso,
        updatedAt: nowIso
      };

      state.sessions.unshift(session);
      persist();
      return { ok: true, session: deepClone(session) };
    }

    /**
     * 更新已有场次的记分、章节摘要、下一步及完成/提前收场状态（针对该场次冻结的 ruleSnapshot 严格校验轮次）。
     * @param {string} sessionId 场次 ID
     * @param {Object} patch 更新字段
     * @returns {{ok: boolean, error?: string, errors?: string[], session?: Object}} 更新结果
     */
    function updateSession(sessionId, patch) {
      const idx = state.sessions.findIndex(function (s) {
        return s.sessionId === sessionId;
      });
      if (idx === -1) {
        return { ok: false, error: "找不到指定的续玩场次记录。" };
      }

      const current = state.sessions[idx];
      const p = patch || {};
      const mergedTracker = Object.assign({}, current.trackerData);
      if (p.trackerData && typeof p.trackerData === "object") {
        Object.keys(p.trackerData).forEach(function (k) {
          const val = p.trackerData[k];
          mergedTracker[k] = typeof val === "number" ? val : sanitizePlainText(val, 300, false);
        });
      }

      const nextStage = p.currentStage !== undefined ? Number(p.currentStage) : current.currentStage;
      const nextTier = p.selectedTier !== undefined ? p.selectedTier : current.selectedTier;
      const nextStatus = p.status !== undefined ? p.status : current.status;

      const check = YXValidate.validateSessionInput(current.ruleSnapshot, {
        currentStage: nextStage,
        selectedTier: nextTier,
        status: nextStatus,
        trackerData: mergedTracker
      });
      if (!check.valid) {
        return { ok: false, error: check.errors.join("；"), errors: check.errors };
      }

      const tierObj =
        current.ruleSnapshot.longSession &&
        current.ruleSnapshot.longSession.tiers &&
        current.ruleSnapshot.longSession.tiers[nextTier];

      const updated = deepClone(current);
      updated.currentStage = nextStage;
      updated.selectedTier = nextTier;
      if (tierObj) {
        updated.selectedDurationMinutes = tierObj.totalMinutes;
      }
      updated.status = nextStatus;
      updated.trackerData = mergedTracker;

      if (p.summary !== undefined) {
        const cleanSum = sanitizePlainText(p.summary, 300, false);
        updated.summary = cleanSum || buildAutoSessionSummary(current.ruleSnapshot, nextStage, mergedTracker);
      } else {
        updated.summary = buildAutoSessionSummary(current.ruleSnapshot, nextStage, mergedTracker);
      }

      if (p.nextStep !== undefined) {
        updated.nextStep = sanitizePlainText(p.nextStep, 300, false);
      }
      if (p.privateNote !== undefined) {
        updated.privateNote = sanitizePlainText(p.privateNote, 400, true);
      }
      updated.updatedAt = new Date().toISOString();

      state.sessions[idx] = updated;
      persist();
      return { ok: true, session: deepClone(updated) };
    }

    /**
     * 导出手动 JSON 备份文本（包含收藏、自创/改编、玩后记录、续玩场次与规则快照）。
     * @returns {string} 格式化 JSON 字符串
     */
    function exportBackupJson() {
      const payload = {
        app: BACKUP_APP_ID,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        data: deepClone(state)
      };
      return JSON.stringify(payload, null, 2);
    }

    /**
     * 校验并导入 JSON 备份：
     * - 先完整校验 JSON 语法、app 标识、schemaVersion、各条目字段契约；任一处不合法立即拒绝并 100% 保留原数据。
     * - 通过校验后按唯一主键去重合并（导出再导入绝不产生重复记录）。
     *
     * @param {string} rawJson 待导入 JSON 字符串
     * @returns {{
     *   ok: boolean,
     *   error?: string,
     *   added?: {favorites: number, customActivities: number, playLogs: number, sessions: number}
     * }} 导入结果
     */
    function importBackupJson(rawJson) {
      if (typeof rawJson !== "string" || !rawJson.trim()) {
        return { ok: false, error: "备份内容为空，请选择或粘贴有效的 JSON 备份。" };
      }

      let parsed;
      try {
        parsed = JSON.parse(rawJson);
      } catch (_err) {
        return { ok: false, error: "JSON 格式损坏无法解析，已安全保留原有本地数据。" };
      }

      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, error: "备份根节点格式无效，已保留原数据。" };
      }
      if (parsed.app !== BACKUP_APP_ID) {
        return { ok: false, error: "非“游戏人间”备份文件（app 标识不匹配），已保留原数据。" };
      }
      if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
        return {
          ok: false,
          error: "不支持的备份版本（schemaVersion=" + String(parsed.schemaVersion) + "），已保留原数据。"
        };
      }

      const d = parsed.data;
      if (
        !d ||
        typeof d !== "object" ||
        !Array.isArray(d.favorites) ||
        !Array.isArray(d.customActivities) ||
        !Array.isArray(d.playLogs) ||
        !Array.isArray(d.sessions)
      ) {
        return { ok: false, error: "备份缺少必需的数据分区（favorites/customActivities/playLogs/sessions），已保留原数据。" };
      }

      // 逐项预校验，确保全量合法才落盘（原子性）
      const incomingFavorites = [];
      for (let i = 0; i < d.favorites.length; i += 1) {
        if (typeof d.favorites[i] !== "string" || !d.favorites[i].trim()) {
          return { ok: false, error: "收藏列表含非法 ID，导入已中止，原数据未受影响。" };
        }
        incomingFavorites.push(sanitizePlainText(d.favorites[i], 120, false));
      }

      const incomingCustoms = [];
      for (let i = 0; i < d.customActivities.length; i += 1) {
        const item = d.customActivities[i];
        if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id.trim()) {
          return { ok: false, error: "自创玩法第 " + (i + 1) + " 项缺少有效 id，导入已中止。" };
        }
        const cleaned = deepClone(item);
        cleaned.title = sanitizePlainText(cleaned.title, 80, false);
        cleaned.openingLine = sanitizePlainText(cleaned.openingLine, 400, true);
        if (!cleaned.title) {
          return { ok: false, error: "自创玩法 [" + cleaned.id + "] 缺少标题，导入已中止。" };
        }
        if (cleaned.isDraft !== true) {
          cleaned.isDraft = false;
          cleaned.steps = Array.isArray(cleaned.steps)
            ? cleaned.steps.map(function (s) { return sanitizePlainText(s, 300, false); })
            : [];
          const v = YXValidate.validateActivity(cleaned);
          if (!v.valid) {
            return {
              ok: false,
              error: "自创玩法 [" + cleaned.title + "] 字段校验未通过（" + v.errors[0] + "），已保留原数据。"
            };
          }
        }
        incomingCustoms.push(cleaned);
      }

      const incomingLogs = [];
      for (let i = 0; i < d.playLogs.length; i += 1) {
        const lg = d.playLogs[i];
        if (!lg || typeof lg !== "object" || typeof lg.logId !== "string" || typeof lg.activityId !== "string") {
          return { ok: false, error: "玩过记录第 " + (i + 1) + " 项缺少 logId 或 activityId，已保留原数据。" };
        }
        incomingLogs.push({
          logId: sanitizePlainText(lg.logId, 120, false),
          activityId: sanitizePlainText(lg.activityId, 120, false),
          date: sanitizePlainText(lg.date || "", 30, false),
          rating: sanitizePlainText(lg.rating || "想再玩", 30, false),
          privateNote: sanitizePlainText(lg.privateNote || "", 500, true),
          createdAt: sanitizePlainText(lg.createdAt || new Date().toISOString(), 40, false)
        });
      }

      const incomingSessions = [];
      for (let i = 0; i < d.sessions.length; i += 1) {
        const ss = d.sessions[i];
        if (
          !ss ||
          typeof ss !== "object" ||
          typeof ss.sessionId !== "string" ||
          !ss.sessionId.trim() ||
          typeof ss.activityId !== "string" ||
          !ss.ruleSnapshot ||
          typeof ss.ruleSnapshot !== "object"
        ) {
          return { ok: false, error: "续玩场次第 " + (i + 1) + " 项缺少 sessionId 或规则快照，已保留原数据。" };
        }
        const sv = YXValidate.validateSessionInput(ss.ruleSnapshot, {
          currentStage: ss.currentStage,
          selectedTier: ss.selectedTier,
          status: ss.status,
          trackerData: ss.trackerData || {}
        });
        if (!sv.valid) {
          return {
            ok: false,
            error: "续玩场次 [" + ss.sessionId + "] 数据不合法（" + sv.errors[0] + "），已保留原数据。"
          };
        }
        const cleanSess = deepClone(ss);
        cleanSess.summary = sanitizePlainText(cleanSess.summary || "", 300, false);
        cleanSess.nextStep = sanitizePlainText(cleanSess.nextStep || "", 300, false);
        cleanSess.privateNote = sanitizePlainText(cleanSess.privateNote || "", 400, true);
        if (cleanSess.trackerData && typeof cleanSess.trackerData === "object") {
          Object.keys(cleanSess.trackerData).forEach(function (k) {
            const tv = cleanSess.trackerData[k];
            cleanSess.trackerData[k] = typeof tv === "number" ? tv : sanitizePlainText(tv, 300, false);
          });
        }
        incomingSessions.push(cleanSess);
      }

      // 全部校验通过：执行去重合并
      const added = { favorites: 0, customActivities: 0, playLogs: 0, sessions: 0 };

      incomingFavorites.forEach(function (favId) {
        if (state.favorites.indexOf(favId) === -1) {
          state.favorites.push(favId);
          added.favorites += 1;
        }
      });

      incomingCustoms.forEach(function (item) {
        const existingIdx = state.customActivities.findIndex(function (x) {
          return x.id === item.id;
        });
        if (existingIdx === -1) {
          state.customActivities.push(item);
          added.customActivities += 1;
        } else {
          const cur = state.customActivities[existingIdx];
          if (item.updatedAt && cur.updatedAt && item.updatedAt > cur.updatedAt) {
            state.customActivities[existingIdx] = item;
          }
        }
      });

      incomingLogs.forEach(function (lg) {
        const exists = state.playLogs.some(function (x) {
          return x.logId === lg.logId;
        });
        if (!exists) {
          state.playLogs.push(lg);
          added.playLogs += 1;
        }
      });

      incomingSessions.forEach(function (ss) {
        const existingIdx = state.sessions.findIndex(function (x) {
          return x.sessionId === ss.sessionId;
        });
        if (existingIdx === -1) {
          state.sessions.push(ss);
          added.sessions += 1;
        } else {
          const cur = state.sessions[existingIdx];
          if (ss.updatedAt && cur.updatedAt && ss.updatedAt > cur.updatedAt) {
            state.sessions[existingIdx] = ss;
          }
        }
      });

      persist();
      return { ok: true, added: added };
    }

    /**
     * 获取只读状态快照（返回深拷贝）。
     * @returns {{favorites: string[], customActivities: Object[], playLogs: Object[], sessions: Object[]}} 状态副本
     */
    function getStateSnapshot() {
      return deepClone(state);
    }

    return {
      getStorageStatus: getStorageStatus,
      getStateSnapshot: getStateSnapshot,
      getAllActivities: getAllActivities,
      getActivityById: getActivityById,
      toggleFavorite: toggleFavorite,
      isFavorite: isFavorite,
      createInspirationDraft: createInspirationDraft,
      adaptActivity: adaptActivity,
      updateCustomActivity: updateCustomActivity,
      deleteCustomActivity: deleteCustomActivity,
      addPlayLog: addPlayLog,
      startSession: startSession,
      updateSession: updateSession,
      exportBackupJson: exportBackupJson,
      importBackupJson: importBackupJson
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    BACKUP_APP_ID: BACKUP_APP_ID,
    BACKUP_SCHEMA_VERSION: BACKUP_SCHEMA_VERSION,
    deepClone: deepClone,
    sanitizePlainText: sanitizePlainText,
    bumpMinorVersion: bumpMinorVersion,
    createStorageManager: createStorageManager
  };
});
