/**
 * @fileoverview 教学视频片源索引校验、HTTPS 域名与路径白名单审计、规则版本与步骤匹配纯函数模块。
 * 遵循 T-016 与说明书 3.1/5 契约：
 * - 仅匹配当前规则版本、非草稿、非自动继承改编且 status === "approved" 的实测通过记录可展示；
 * - 严格按协议、精确域名和具体视频页路径校验 HTTPS 直链，拒绝内嵌凭据、伪装子域、搜索页、短链跳转与跟踪参数；
 * - 同一挂接位置（开场完整教学或单个步骤）至多保留首条有效记录，不留空框，不向备份与公开邀请写入外链。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.YXTutorials = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VALID_SCOPES = ["full", "step_tip", "demo_clip", "safety_tip"];
  const VALID_STATUSES = ["approved", "pending_review", "not_found", "restricted", "disabled"];

  /**
   * 经过审核允许接入的国内免登录公开视频平台域名与直达视频路径规则。
   * 严格匹配精确主机名，杜绝伪装子域（如 tv.cctv.com.evil.com 或 evilbilibili.com）。
   */
  const AUDITED_HOSTS = {
    "tv.cctv.com": {
      platform: "央视网",
      pathPattern: /^\/\d{4}\/\d{2}\/\d{2}\/VIDE[A-Za-z0-9]{12,48}\.shtml$/,
      allowedQueryKeys: []
    },
    "www.bilibili.com": {
      platform: "哔哩哔哩",
      pathPattern: /^\/video\/BV[1-9A-HJ-NP-Za-km-z]{10}\/?$/,
      allowedQueryKeys: ["p"]
    }
  };

  /**
   * 清洗纯文本字段，去除控制字符并限制最大长度（UI 层同时通过 createTextNode 渲染防 XSS）。
   * @param {unknown} value 待清洗值
   * @param {number} [maxLen=240] 最大字符数
   * @returns {string} 安全纯文本
   */
  function sanitizeTutorialText(value, maxLen) {
    if (typeof value !== "string") {
      return "";
    }
    const cap = typeof maxLen === "number" && maxLen > 0 ? maxLen : 240;
    return value.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, cap);
  }

  /**
   * 严格校验教学视频 HTTPS 地址的协议、凭据、域名、直达视频路径与查询参数。
   * 拒绝非 HTTPS、内嵌账号密码、非默认端口、伪装子域、搜索页、合集首页、跳转页及跟踪参数。
   *
   * @param {unknown} rawUrl 待核验的视频链接字符串
   * @returns {{
   *   valid: boolean,
   *   normalizedUrl: string|null,
   *   platform: string|null,
   *   errorCode: string|null,
   *   reason: string|null
   * }} URL 校验结果
   */
  function validateTutorialUrl(rawUrl) {
    if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "EMPTY_URL",
        reason: "视频链接为空"
      };
    }

    const trimmed = rawUrl.trim();
    if (/[\s\u0000-\u001F\u007F]/.test(trimmed)) {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "CONTROL_OR_WHITESPACE",
        reason: "链接包含空白或控制字符"
      };
    }

    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (_err) {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "MALFORMED_URL",
        reason: "链接格式无法解析"
      };
    }

    if (parsed.protocol !== "https:") {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "NON_HTTPS_PROTOCOL",
        reason: "仅允许 HTTPS 协议直达视频页（拒绝 " + parsed.protocol + "）"
      };
    }

    if (parsed.username !== "" || parsed.password !== "") {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "EMBEDDED_CREDENTIALS",
        reason: "拒绝内嵌用户名或凭据的链接"
      };
    }

    if (parsed.port !== "") {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "NON_STANDARD_PORT",
        reason: "拒绝带自定义端口的链接"
      };
    }

    const host = parsed.hostname.toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(AUDITED_HOSTS, host)) {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "UNAUDITED_HOST",
        reason: "域名不在已审核公开教学白名单内：" + host
      };
    }

    const rule = AUDITED_HOSTS[host];
    if (!rule.pathPattern.test(parsed.pathname)) {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "INVALID_VIDEO_PATH",
        reason: "路径不是具体直达视频页（禁止首页、搜索页、合集或跳转页）：" + parsed.pathname
      };
    }

    if (parsed.hash !== "") {
      return {
        valid: false,
        normalizedUrl: null,
        platform: null,
        errorCode: "DISALLOWED_HASH",
        reason: "拒绝附带片段锚点的非纯净外链"
      };
    }

    const queryKeys = Array.from(parsed.searchParams.keys());
    for (let i = 0; i < queryKeys.length; i += 1) {
      const k = queryKeys[i];
      if (rule.allowedQueryKeys.indexOf(k) === -1) {
        return {
          valid: false,
          normalizedUrl: null,
          platform: null,
          errorCode: "DISALLOWED_QUERY_PARAM",
          reason: "拒绝无关跟踪或跳转参数：" + k
        };
      }
      if (k === "p") {
        const pVal = parsed.searchParams.get("p") || "";
        if (!/^[1-9]\d{0,2}$/.test(pVal)) {
          return {
            valid: false,
            normalizedUrl: null,
            platform: null,
            errorCode: "INVALID_PAGE_PARAM",
            reason: "分集参数 p 须为正整数"
          };
        }
      }
    }

    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      platform: rule.platform,
      errorCode: null,
      reason: null
    };
  }

  /**
   * 将实测核实的秒数格式化为友好中文时长（如 64.4 -> "1分04秒"）；未经核实的时长绝不猜测展示。
   * @param {unknown} durationSeconds 经播放器实测核实的秒数
   * @returns {string} 格式化时长文本（无效或未核实时返回空字符串）
   */
  function formatVerifiedDuration(durationSeconds) {
    if (typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      return "";
    }
    const total = Math.round(durationSeconds);
    if (total < 60) {
      return total + "秒";
    }
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    if (mins >= 60) {
      const hrs = Math.floor(mins / 60);
      const remMins = mins % 60;
      return hrs + "小时" + String(remMins).padStart(2, "0") + "分";
    }
    return secs === 0 ? mins + "分钟" : mins + "分" + String(secs).padStart(2, "0") + "秒";
  }

  /**
   * 生成教学入口在界面上的定位标签（完整教学 / 第 X 步技巧 / 第 X 步示范片段 / 第 X 步安全参考）。
   * @param {string} scope 教学适用范围类型
   * @param {number|null} step 关联步骤序号（1 基）
   * @returns {string} 界面标签文案
   */
  function buildTutorialScopeLabel(scope, step) {
    if (scope === "full") {
      return "完整教学";
    }
    const stepNo = typeof step === "number" && Number.isInteger(step) && step >= 1 ? step : 1;
    if (scope === "demo_clip") {
      return "第 " + stepNo + " 步示范片段";
    }
    if (scope === "safety_tip") {
      return "第 " + stepNo + " 步安全参考";
    }
    return "第 " + stepNo + " 步技巧";
  }

  /**
   * 校验单条教学片源记录的数据契约完整性（区分可上线通过记录与隐藏的未通过复核记录）。
   * @param {Object} record 单条教学记录
   * @param {Object|null} [targetActivity] 对应的内置活动对象（用于校验步骤上下界）
   * @returns {{valid: boolean, displayEligible: boolean, errors: string[]}} 契约校验结果
   */
  function validateTutorialRecord(record, targetActivity) {
    const errors = [];
    if (!record || typeof record !== "object") {
      return { valid: false, displayEligible: false, errors: ["教学记录对象不能为空"] };
    }

    const actId = sanitizeTutorialText(record.activityId, 120);
    if (!actId) {
      errors.push("缺少 activityId");
    }
    const ruleVer = sanitizeTutorialText(record.ruleVersion, 40);
    if (!ruleVer) {
      errors.push("缺少 ruleVersion");
    }
    if (VALID_STATUSES.indexOf(record.status) === -1) {
      errors.push("status 不合法：" + String(record.status));
    }
    const checkedAt = sanitizeTutorialText(record.checkedAt, 30);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkedAt)) {
      errors.push("缺少合法核验日期 checkedAt（YYYY-MM-DD）");
    }

    if (record.status !== "approved") {
      const reason = sanitizeTutorialText(record.reason, 300);
      if (!reason) {
        errors.push("未通过记录须写明未通过或隐藏原因 reason");
      }
      return {
        valid: errors.length === 0,
        displayEligible: false,
        errors: errors
      };
    }

    // 以下针对 status === "approved" 的上线条目执行严格审查
    if (VALID_SCOPES.indexOf(record.scope) === -1) {
      errors.push("approved 记录缺少合法 scope");
    }

    const title = sanitizeTutorialText(record.title, 200);
    if (!title) {
      errors.push("approved 记录缺少片名 title");
    }

    const source = sanitizeTutorialText(record.source, 60);
    if (!source) {
      errors.push("approved 记录缺少来源平台 source");
    }

    const usage = sanitizeTutorialText(record.usage, 260);
    if (!usage) {
      errors.push("approved 记录缺少用途说明 usage");
    }

    const language = sanitizeTutorialText(record.language, 60);
    if (!language) {
      errors.push("approved 记录缺少实际语言说明 language");
    }

    if (record.playbackVerified !== true) {
      errors.push("approved 记录必须具备实测可播放标记 playbackVerified=true");
    }
    if (record.contentMatched !== true) {
      errors.push("approved 记录必须具备正片内容匹配标记 contentMatched=true");
    }

    const urlCheck = validateTutorialUrl(record.url);
    if (!urlCheck.valid) {
      errors.push("approved 记录 URL 未通过安全校验：" + (urlCheck.reason || urlCheck.errorCode));
    } else if (source && urlCheck.platform && source !== urlCheck.platform) {
      errors.push("source（" + source + "）与 URL 所属平台（" + urlCheck.platform + "）不一致");
    }

    if (record.scope === "full") {
      if (record.step !== null && record.step !== undefined) {
        errors.push("完整教学（scope=full）不应绑定单个局部步骤号");
      }
    } else {
      if (typeof record.step !== "number" || !Number.isInteger(record.step) || record.step < 1) {
        errors.push("局部教学必须指定正整数步骤号 step");
      } else if (targetActivity && Array.isArray(targetActivity.steps)) {
        if (record.step > targetActivity.steps.length) {
          errors.push(
            "步骤号 step=" + record.step + " 超出活动《" + targetActivity.title + "》总步数 " + targetActivity.steps.length
          );
        }
      }
    }

    if (record.durationSeconds !== null && record.durationSeconds !== undefined) {
      if (typeof record.durationSeconds !== "number" || !Number.isFinite(record.durationSeconds) || record.durationSeconds <= 0) {
        errors.push("durationSeconds 若提供则须为大于 0 的实测秒数");
      }
    }

    return {
      valid: errors.length === 0,
      displayEligible: errors.length === 0,
      errors: errors
    };
  }

  /**
   * 校验完整 48 项教学索引库：确保内置活动库每个 id 均有明确复核结论，且无非法外链混入上线项。
   * @param {Array<Object>} records 教学记录数组
   * @param {Array<Object>} builtinActivities 内置 48 项活动数组
   * @returns {{
   *   valid: boolean,
   *   errors: string[],
   *   counts: {totalActivities: number, approved: number, pending_review: number, not_found: number, otherHidden: number}
   * }} 索引库级审计结果
   */
  function validateTutorialCatalog(records, builtinActivities) {
    const errors = [];
    const counts = {
      totalActivities: Array.isArray(builtinActivities) ? builtinActivities.length : 0,
      approved: 0,
      pending_review: 0,
      not_found: 0,
      otherHidden: 0
    };

    if (!Array.isArray(records)) {
      return { valid: false, errors: ["教学索引必须为数组"], counts: counts };
    }
    if (!Array.isArray(builtinActivities) || builtinActivities.length === 0) {
      return { valid: false, errors: ["内置活动列表不能为空"], counts: counts };
    }

    const actMap = new Map();
    builtinActivities.forEach(function (act) {
      actMap.set(act.id, act);
    });

    const byAct = new Map();
    records.forEach(function (rec, idx) {
      const label = (rec && rec.activityId) || ("#" + idx);
      const targetAct = rec && rec.activityId ? actMap.get(rec.activityId) : null;
      if (!targetAct) {
        errors.push("[" + label + "] 教学记录关联了不存在的内置活动 ID");
      } else if (rec.ruleVersion !== targetAct.version) {
        errors.push("[" + label + "] ruleVersion（" + rec.ruleVersion + "）与内置活动当前版本（" + targetAct.version + "）不一致");
      }

      const check = validateTutorialRecord(rec, targetAct);
      if (!check.valid) {
        check.errors.forEach(function (err) {
          errors.push("[" + label + "] " + err);
        });
      }

      if (rec && rec.activityId) {
        if (!byAct.has(rec.activityId)) {
          byAct.set(rec.activityId, []);
        }
        byAct.get(rec.activityId).push(rec);
      }
    });

    builtinActivities.forEach(function (act) {
      const list = byAct.get(act.id) || [];
      if (list.length === 0) {
        errors.push("内置活动 [" + act.id + " " + act.title + "] 缺少教学片源复核记录");
        return;
      }
      const hasApproved = list.some(function (r) { return r.status === "approved"; });
      const hasPending = list.some(function (r) { return r.status === "pending_review"; });
      const hasNotFound = list.some(function (r) { return r.status === "not_found"; });
      if (hasApproved) {
        counts.approved += 1;
      } else if (hasPending) {
        counts.pending_review += 1;
      } else if (hasNotFound) {
        counts.not_found += 1;
      } else {
        counts.otherHidden += 1;
      }
    });

    return {
      valid: errors.length === 0,
      errors: errors,
      counts: counts
    };
  }

  /**
   * 为当前正在查看的活动解析可安全展示的教学链接（供详情界面按开场白与各步骤精确挂接）。
   * 安全边界：
   * 1. 草稿卡（isDraft === true）一律不显示；
   * 2. 改编卡（含 parentId）不自动沿用原片，同名自创/改编卡亦绝不按标题匹配；
   * 3. 规则版本（activity.version）必须与记录的 ruleVersion 严格一致，旧版本历史快照绝不错挂；
   * 4. 仅 status === "approved"、实测可播、内容相符、步骤合法且通过 HTTPS 白名单校验的记录可见；
   * 5. 同一位置（开场完整教学或同一步骤号）自动去重，仅保留首条有效记录。
   *
   * @param {Object|null} activity 当前查看的活动对象（或历史场次规则快照）
   * @param {Array<Object>} [catalog] 教学片源索引列表
   * @param {{builtinActivities?: Array<Object>}} [options] 可选内置活动基线（用于校验历史快照步骤未被篡改且非自创卡）
   * @returns {{
   *   hasAny: boolean,
   *   openingTutorial: Object|null,
   *   stepTutorials: Record<number, Object>,
   *   allVisible: Array<Object>
   * }} 可直接用于纯文本 DOM 渲染的教学挂接结构
   */
  function resolveTutorialsForActivity(activity, catalog, options) {
    const emptyResult = {
      hasAny: false,
      openingTutorial: null,
      stepTutorials: {},
      allVisible: []
    };

    if (!activity || typeof activity !== "object") {
      return emptyResult;
    }
    if (activity.isDraft === true || activity.isCustom === true) {
      return emptyResult;
    }
    if (activity.parentId || activity.parentTitle) {
      // 改编卡不自动沿用原片
      return emptyResult;
    }
    if (typeof activity.id !== "string" || !activity.id.trim() || typeof activity.version !== "string") {
      return emptyResult;
    }
    if (!Array.isArray(activity.steps) || activity.steps.length === 0) {
      return emptyResult;
    }
    if (!Array.isArray(catalog) || catalog.length === 0) {
      return emptyResult;
    }

    let canonicalAct = null;
    if (options && Array.isArray(options.builtinActivities) && options.builtinActivities.length > 0) {
      for (let b = 0; b < options.builtinActivities.length; b += 1) {
        if (options.builtinActivities[b] && options.builtinActivities[b].id === activity.id) {
          canonicalAct = options.builtinActivities[b];
          break;
        }
      }
      if (!canonicalAct) {
        // ID 不在内置只读库中（例如自创卡或同名自定义卡），一律不匹配内置教学
        return emptyResult;
      }
    }

    let openingTutorial = null;
    const stepTutorials = {};
    const allVisible = [];

    for (let i = 0; i < catalog.length; i += 1) {
      const rec = catalog[i];
      if (!rec || typeof rec !== "object") {
        continue;
      }
      if (rec.activityId !== activity.id) {
        continue;
      }
      if (rec.ruleVersion !== activity.version) {
        continue;
      }
      if (rec.status !== "approved") {
        continue;
      }

      const check = validateTutorialRecord(rec, activity);
      if (!check.valid || !check.displayEligible) {
        continue;
      }
      if (canonicalAct && Array.isArray(canonicalAct.steps)) {
        if (rec.scope === "full") {
          if (
            activity.steps.length !== canonicalAct.steps.length ||
            activity.steps.some(function (s, idx) { return s !== canonicalAct.steps[idx]; })
          ) {
            continue;
          }
        } else if (activity.steps[rec.step - 1] !== canonicalAct.steps[rec.step - 1]) {
          continue;
        }
      }
      const urlCheck = validateTutorialUrl(rec.url);
      if (!urlCheck.valid || !urlCheck.normalizedUrl) {
        continue;
      }

      const normalizedEntry = {
        activityId: activity.id,
        ruleVersion: activity.version,
        scope: rec.scope,
        step: rec.scope === "full" ? null : rec.step,
        scopeLabel: buildTutorialScopeLabel(rec.scope, rec.step),
        title: sanitizeTutorialText(rec.title, 200),
        url: urlCheck.normalizedUrl,
        source: sanitizeTutorialText(rec.source, 60),
        publisher: sanitizeTutorialText(rec.publisher || rec.source, 80),
        language: sanitizeTutorialText(rec.language, 60),
        usage: sanitizeTutorialText(rec.usage, 260),
        timecode: sanitizeTutorialText(rec.timecode || "", 60),
        durationSeconds: typeof rec.durationSeconds === "number" ? rec.durationSeconds : null,
        durationText: formatVerifiedDuration(rec.durationSeconds),
        checkedAt: sanitizeTutorialText(rec.checkedAt, 30)
      };

      if (rec.scope === "full") {
        if (!openingTutorial) {
          openingTutorial = normalizedEntry;
          allVisible.push(normalizedEntry);
        }
      } else {
        if (!Object.prototype.hasOwnProperty.call(stepTutorials, rec.step)) {
          stepTutorials[rec.step] = normalizedEntry;
          allVisible.push(normalizedEntry);
        }
      }
    }

    return {
      hasAny: allVisible.length > 0,
      openingTutorial: openingTutorial,
      stepTutorials: stepTutorials,
      allVisible: allVisible
    };
  }

  return {
    VALID_SCOPES: VALID_SCOPES,
    VALID_STATUSES: VALID_STATUSES,
    AUDITED_HOSTS: AUDITED_HOSTS,
    sanitizeTutorialText: sanitizeTutorialText,
    validateTutorialUrl: validateTutorialUrl,
    formatVerifiedDuration: formatVerifiedDuration,
    buildTutorialScopeLabel: buildTutorialScopeLabel,
    validateTutorialRecord: validateTutorialRecord,
    validateTutorialCatalog: validateTutorialCatalog,
    resolveTutorialsForActivity: resolveTutorialsForActivity
  };
});
