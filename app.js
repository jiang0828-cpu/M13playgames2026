/**
 * @fileoverview 游戏人间前端交互入口、无障碍键盘控制、纯文本 DOM 渲染与分享交互模块。
 * 所有推荐排序、费用核算、契约校验与存储读写均调用 src/ 纯函数模块，界面层不内嵌业务推荐逻辑。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    let tutorialsData = { TUTORIAL_RECORDS: [] };
    try {
      tutorialsData = require("./data/tutorials.js");
    } catch (_err) {
      tutorialsData = { TUTORIAL_RECORDS: [] };
    }
    module.exports = factory(
      require("./data/activities.js"),
      require("./src/cost.js"),
      require("./src/validate.js"),
      require("./src/recommend.js"),
      require("./src/storage.js"),
      tutorialsData,
      require("./src/tutorials.js")
    );
  } else {
    root.YXApp = factory(
      root.YXData,
      root.YXCost,
      root.YXValidate,
      root.YXRecommend,
      root.YXStorage,
      root.YXTutorialsData,
      root.YXTutorials
    );
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (
  YXData,
  YXCost,
  YXValidate,
  YXRecommend,
  YXStorage,
  YXTutorialsData,
  YXTutorials
) {
  "use strict";

  const SCENE_NAME = { solo: "独处", family: "亲子", friends: "朋友", business: "商务" };
  const FEATURED_IDS = [
    "long-lawn-bowls-league",
    "long-missing-postcard",
    "long-tidal-harbour",
    "long-weekend-post-office"
  ];
  const ANCHOR_TO_ID = {
    "#roll": "long-lawn-bowls-league",
    "#postcard": "long-missing-postcard",
    "#harbour": "long-tidal-harbour",
    "#letters": "long-weekend-post-office"
  };

  /**
   * 安全创建 DOM 节点，所有字符串子节点一律走 createTextNode 纯文本渲染，彻底杜绝 XSS 注入。
   * @param {string} tag HTML 标签名
   * @param {Record<string, unknown>|null} [attrs] 属性与事件映射
   * @param {Array<Node|string|null|undefined>|Node|string} [children] 子节点
   * @returns {HTMLElement} 构建完成的 DOM 元素
   */
  function createEl(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs && typeof attrs === "object") {
      Object.keys(attrs).forEach(function (key) {
        const val = attrs[key];
        if (val === undefined || val === null || val === false) {
          return;
        }
        if (key === "className") {
          node.className = String(val);
        } else if (key.slice(0, 2) === "on" && typeof val === "function") {
          node.addEventListener(key.slice(2).toLowerCase(), val);
        } else if (key === "dataset" && typeof val === "object") {
          Object.keys(val).forEach(function (dk) {
            node.dataset[dk] = String(val[dk]);
          });
        } else if (val === true) {
          node.setAttribute(key, "");
        } else {
          node.setAttribute(key, String(val));
        }
      });
    }

    const appendChildSafe = function (ch) {
      if (ch === null || ch === undefined || ch === false) {
        return;
      }
      if (Array.isArray(ch)) {
        ch.forEach(appendChildSafe);
      } else if (typeof ch === "object" && ch.nodeType) {
        node.appendChild(ch);
      } else {
        node.appendChild(document.createTextNode(String(ch)));
      }
    };

    appendChildSafe(children);
    return node;
  }

  /**
   * 清空容器全部子节点。
   * @param {HTMLElement|null} container 目标容器
   * @returns {void}
   */
  function clearNode(container) {
    if (!container) {
      return;
    }
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
  }

  /**
   * 复制纯文本到剪贴板（兼容 file:// 本地双击环境与 HTTP 环境）。
   * @param {string} text 待复制纯文本
   * @returns {Promise<boolean>} 是否成功写入剪贴板
   */
  function copyTextSafe(text) {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return fallbackExecCopy(text); }
      );
    }
    return Promise.resolve(fallbackExecCopy(text));
  }

  /**
   * 传统隐藏 textarea 复制降级方案（供 file:// 非安全上下文使用）。
   * @param {string} text 待复制纯文本
   * @returns {boolean} 是否成功
   */
  function fallbackExecCopy(text) {
    if (typeof document === "undefined") {
      return false;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_err) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  /**
   * 构建单条经过核验的教学视频纯文本外链提示卡（零 innerHTML、点击前零站外网络请求）。
   * @param {Object|null} entry 由 YXTutorials.resolveTutorialsForActivity 产出的单条已核验教学对象
   * @returns {HTMLElement|null} 教学视频外链 DOM 节点（无有效条目时返回 null，绝不留空框）
   */
  function buildTutorialCallout(entry) {
    if (!entry || typeof entry !== "object" || !entry.url || !entry.title) {
      return null;
    }
    const metaParts = [entry.source, entry.language];
    if (entry.durationText) {
      metaParts.push("实测时长 " + entry.durationText);
    }
    if (entry.timecode) {
      metaParts.push("参考片段 " + entry.timecode);
    }
    const metaLine = metaParts.filter(Boolean).join(" · ");
    const stepAttr = entry.step !== null && entry.step !== undefined ? String(entry.step) : "opening";

    return createEl(
      "div",
      {
        className: "tutorial-callout",
        dataset: { tutorialScope: entry.scope || "step_tip", tutorialStep: stepAttr }
      },
      [
        createEl("div", { className: "tutorial-callout-head" }, [
          createEl("span", { className: "tutorial-scope-badge" }, entry.scopeLabel || "看教学"),
          metaLine ? createEl("span", { className: "tutorial-meta-text" }, metaLine) : null
        ]),
        createEl("div", null, [
          createEl(
            "a",
            {
              className: "tutorial-link",
              href: entry.url,
              target: "_blank",
              rel: "noopener noreferrer",
              "aria-label":
                (entry.scopeLabel || "教学视频") +
                "：" +
                entry.title +
                "（" +
                (entry.source || "外部视频平台") +
                "，在新窗口打开）"
            },
            [
              entry.title,
              createEl("span", { className: "tutorial-ext-hint", "aria-hidden": "true" }, "↗ 在新窗口打开")
            ]
          )
        ]),
        entry.usage ? createEl("p", { className: "tutorial-usage" }, entry.usage) : null
      ]
    );
  }

  /**
   * 初始化完整页面应用绑定。
   * @param {{tutorialRecords?: Array<Object>}} [customOptions] 可选运行注入项（供受控测试传入自定义教学目录）
   * @returns {Object} 应用运行实例控制器（便于自动化实测与调试）
   */
  function initBrowserApp(customOptions) {
    const store = YXStorage.createStorageManager(YXData.BUILTIN_ACTIVITIES);
    const activeTutorialRecords =
      customOptions && Array.isArray(customOptions.tutorialRecords)
        ? customOptions.tutorialRecords
        : YXTutorialsData && Array.isArray(YXTutorialsData.TUTORIAL_RECORDS)
          ? YXTutorialsData.TUTORIAL_RECORDS
          : [];

    const uiState = {
      activeTab: "now",
      scene: "friends",
      playStyles: [],
      batchIndex: 0,
      showAllMatches: false,
      afternoonStyle: "all",
      afternoonScene: "all",
      activeSessionId: null,
      detailActivity: null,
      detailIsSnapshot: false,
      detailPaperMode: false,
      lastFocusedBeforeModal: null
    };

    const els = {
      storageWarning: document.getElementById("storage-warning"),
      toastRegion: document.getElementById("toast-region"),
      tabButtons: Array.from(document.querySelectorAll(".nav-tab")),
      badgeActiveSessions: document.getElementById("badge-active-sessions"),
      badgeMineCount: document.getElementById("badge-mine-count"),
      sceneSelector: document.getElementById("scene-selector"),
      inputPeople: document.getElementById("input-people"),
      inputMinutes: document.getElementById("input-minutes"),
      childAgeWrap: document.getElementById("field-child-age-wrap"),
      inputChildAge: document.getElementById("input-child-age"),
      homePlaystylePills: document.getElementById("home-playstyle-pills"),
      selectVenue: document.getElementById("select-venue"),
      inputBudget: document.getElementById("input-budget"),
      selectNoise: document.getElementById("select-noise"),
      selectPrep: document.getElementById("select-prep"),
      selectItemMode: document.getElementById("select-item-mode"),
      customItemsCheckboxes: document.getElementById("custom-items-checkboxes"),
      checkVenueConfirmed: document.getElementById("check-venue-confirmed"),
      checkBookingConfirmed: document.getElementById("check-booking-confirmed"),
      btnResetFilters: document.getElementById("btn-reset-filters"),
      btnNextBatch: document.getElementById("btn-next-batch"),
      btnToggleAllMatches: document.getElementById("btn-toggle-all-matches"),
      resumableSection: document.getElementById("resumable-banner-section"),
      resumableList: document.getElementById("resumable-list"),
      resultsMeta: document.getElementById("results-meta"),
      queryErrorBox: document.getElementById("query-error-box"),
      threePicksGrid: document.getElementById("three-picks-grid"),
      conflictBox: document.getElementById("conflict-box"),
      allMatchesSection: document.getElementById("all-matches-section"),
      allMatchesTitle: document.getElementById("all-matches-title"),
      allMatchesGrid: document.getElementById("all-matches-grid"),
      pendingSection: document.getElementById("pending-section"),
      pendingGrid: document.getElementById("pending-grid"),
      afternoonStylePills: document.getElementById("afternoon-style-pills"),
      afternoonSceneSelect: document.getElementById("afternoon-scene-select"),
      afternoonCardsGrid: document.getElementById("afternoon-cards-grid"),
      schedulesGrid: document.getElementById("schedules-grid"),
      featuredLauncherGrid: document.getElementById("featured-launcher-grid"),
      sessionEditorWrap: document.getElementById("active-session-editor-wrap"),
      sessionEditorTitle: document.getElementById("session-editor-title"),
      sessionRuleBanner: document.getElementById("session-rule-version-banner"),
      sessionEditorError: document.getElementById("session-editor-error"),
      sessionEditorForm: document.getElementById("session-editor-form"),
      sessionIdField: document.getElementById("session-id-field"),
      sessionTierSelect: document.getElementById("session-tier-select"),
      sessionStageLabel: document.getElementById("session-stage-label"),
      sessionStageInput: document.getElementById("session-stage-input"),
      sessionStatusSelect: document.getElementById("session-status-select"),
      sessionCustomFields: document.getElementById("session-custom-fields"),
      sessionNextStep: document.getElementById("session-next-step"),
      sessionPrivateNote: document.getElementById("session-private-note"),
      sessionsCountLabel: document.getElementById("sessions-count-label"),
      sessionsHistoryList: document.getElementById("sessions-history-list"),
      draftForm: document.getElementById("draft-form"),
      draftTitle: document.getElementById("draft-title"),
      draftScene: document.getElementById("draft-scene"),
      draftIdea: document.getElementById("draft-idea"),
      draftFormError: document.getElementById("draft-form-error"),
      btnExportBackup: document.getElementById("btn-export-backup"),
      inputImportFile: document.getElementById("input-import-file"),
      labelImportFile: document.getElementById("label-import-file"),
      backupTextarea: document.getElementById("backup-json-textarea"),
      btnFillExportText: document.getElementById("btn-fill-export-text"),
      btnImportFromText: document.getElementById("btn-import-from-text"),
      backupFeedback: document.getElementById("backup-feedback"),
      myCustomList: document.getElementById("my-custom-list"),
      myFavoritesList: document.getElementById("my-favorites-list"),
      myLogsList: document.getElementById("my-logs-list"),
      libraryKeyword: document.getElementById("library-keyword"),
      libraryKindFilter: document.getElementById("library-kind-filter"),
      librarySceneFilter: document.getElementById("library-scene-filter"),
      librarySummaryBadge: document.getElementById("library-summary-badge"),
      libraryAllGrid: document.getElementById("library-all-grid"),
      detailBackdrop: document.getElementById("detail-modal-backdrop"),
      detailModal: document.getElementById("detail-modal"),
      detailBadges: document.getElementById("detail-badges"),
      detailBody: document.getElementById("detail-body"),
      btnDetailPaperMode: document.getElementById("btn-detail-paper-mode"),
      btnCloseDetail: document.getElementById("btn-close-detail"),
      editorBackdrop: document.getElementById("editor-modal-backdrop"),
      editorModal: document.getElementById("editor-modal"),
      editorTitle: document.getElementById("editor-modal-title"),
      editorForm: document.getElementById("activity-editor-form"),
      editModeField: document.getElementById("edit-mode-field"),
      editTargetIdField: document.getElementById("edit-target-id-field"),
      editorLineageHint: document.getElementById("editor-lineage-hint"),
      editorErrorBox: document.getElementById("editor-error-box"),
      btnCloseEditor: document.getElementById("btn-close-editor"),
      btnCancelEditor: document.getElementById("btn-cancel-editor")
    };

    let toastTimer = null;

    /**
     * 显示轻提示消息。
     * @param {string} msg 提示文本
     * @returns {void}
     */
    function showToast(msg) {
      clearNode(els.toastRegion);
      els.toastRegion.appendChild(createEl("div", { className: "toast-msg" }, msg));
      if (toastTimer) {
        clearTimeout(toastTimer);
      }
      toastTimer = setTimeout(function () {
        clearNode(els.toastRegion);
      }, 3200);
    }

    /**
     * 检查存储健康状态并在不可用时展示退化横幅。
     * @returns {void}
     */
    function refreshStorageBanner() {
      const st = store.getStorageStatus();
      if (!st.persistent && st.warning) {
        els.storageWarning.textContent = st.warning;
        els.storageWarning.hidden = false;
      } else {
        els.storageWarning.hidden = true;
      }
    }

    /**
     * 刷新导航栏角标计数。
     * @returns {void}
     */
    function refreshNavBadges() {
      const snap = store.getStateSnapshot();
      const activeCount = snap.sessions.filter(function (s) {
        return s.status === "in_progress";
      }).length;
      if (activeCount > 0) {
        els.badgeActiveSessions.textContent = String(activeCount);
        els.badgeActiveSessions.hidden = false;
      } else {
        els.badgeActiveSessions.hidden = true;
      }

      const mineTotal = snap.customActivities.length + snap.favorites.length;
      if (mineTotal > 0) {
        els.badgeMineCount.textContent = String(mineTotal);
        els.badgeMineCount.hidden = false;
      } else {
        els.badgeMineCount.hidden = true;
      }
    }

    /**
     * 切换顶部主功能分区标签。
     * @param {string} tabKey 分区标识
     * @returns {void}
     */
    function switchTab(tabKey) {
      uiState.activeTab = tabKey;
      els.tabButtons.forEach(function (btn) {
        const matched = btn.dataset.tab === tabKey;
        btn.classList.toggle("is-active", matched);
        btn.setAttribute("aria-selected", matched ? "true" : "false");
        const panel = document.getElementById("panel-" + btn.dataset.tab);
        if (panel) {
          panel.hidden = !matched;
        }
      });
      if (tabKey === "now") renderNowPanel();
      if (tabKey === "afternoon") renderAfternoonPanel();
      if (tabKey === "continue") renderContinuePanel();
      if (tabKey === "mine") renderMinePanel();
      if (tabKey === "all") renderLibraryPanel();
    }

    /**
     * 从当前界面表单收集推荐筛选参数。
     * @returns {Object} 标准筛选参数对象
     */
    function collectCurrentQuery() {
      const rawPeople = els.inputPeople.value.trim();
      const rawMinutes = els.inputMinutes.value.trim();
      const rawAge = els.inputChildAge.value.trim();
      const rawBudget = els.inputBudget.value.trim();
      const itemMode = els.selectItemMode.value;

      let availableItems = null;
      let noProps = false;
      let itemsReady = false;

      if (itemMode === "none") {
        noProps = true;
        availableItems = [];
      } else if (itemMode === "all") {
        itemsReady = true;
        availableItems = "all";
      } else if (itemMode === "custom") {
        const checked = Array.from(
          els.customItemsCheckboxes.querySelectorAll('input[type="checkbox"]:checked')
        ).map(function (cb) {
          return cb.value;
        });
        availableItems = checked;
      }

      return {
        scene: uiState.scene,
        people: rawPeople === "" ? 0 : Number(rawPeople),
        minutes: rawMinutes === "" ? 0 : Number(rawMinutes),
        childAge: uiState.scene === "family" && rawAge !== "" ? Number(rawAge) : null,
        playStyles: uiState.playStyles.slice(),
        venue: els.selectVenue.value,
        maxBudget: rawBudget === "" ? null : Number(rawBudget),
        availableItems: availableItems,
        noProps: noProps,
        itemsReady: itemsReady,
        maxNoise: els.selectNoise.value || null,
        canPrep: els.selectPrep.value === "zero" ? false : null,
        venueConfirmed: els.checkVenueConfirmed.checked,
        bookingConfirmed: els.checkBookingConfirmed.checked
      };
    }

    /**
     * 渲染四个社交场景选择卡片。
     * @returns {void}
     */
    function renderSceneSelector() {
      clearNode(els.sceneSelector);
      YXData.SCENES.forEach(function (sc) {
        const selected = uiState.scene === sc.id;
        const btn = createEl(
          "button",
          {
            type: "button",
            role: "radio",
            "aria-checked": selected ? "true" : "false",
            className: "scene-btn" + (selected ? " is-selected" : ""),
            onClick: function () {
              uiState.scene = sc.id;
              uiState.batchIndex = 0;
              if (sc.id === "solo") {
                els.inputPeople.value = "1";
              } else if (Number(els.inputPeople.value) <= 1) {
                els.inputPeople.value = String(sc.defaultPeople);
              }
              els.childAgeWrap.hidden = sc.id !== "family";
              renderSceneSelector();
              renderNowPanel();
            }
          },
          [
            createEl("span", { className: "scene-btn-title" }, sc.label),
            createEl("span", { className: "scene-btn-desc" }, sc.desc)
          ]
        );
        els.sceneSelector.appendChild(btn);
      });
      els.childAgeWrap.hidden = uiState.scene !== "family";
    }

    /**
     * 渲染首页多选长局偏好胶囊。
     * @returns {void}
     */
    function renderHomePlayStylePills() {
      clearNode(els.homePlaystylePills);
      YXData.PLAY_STYLES.forEach(function (ps) {
        const active = uiState.playStyles.indexOf(ps.id) !== -1;
        const pill = createEl(
          "button",
          {
            type: "button",
            className: "toggle-pill" + (active ? " is-selected" : ""),
            "aria-pressed": active ? "true" : "false",
            onClick: function () {
              const idx = uiState.playStyles.indexOf(ps.id);
              if (idx === -1) {
                uiState.playStyles.push(ps.id);
                if (Number(els.inputMinutes.value) < 60) {
                  els.inputMinutes.value = "90";
                }
              } else {
                uiState.playStyles.splice(idx, 1);
              }
              uiState.batchIndex = 0;
              renderHomePlayStylePills();
              renderNowPanel();
            }
          },
          ps.label + "（" + ps.shortLabel + "）"
        );
        els.homePlaystylePills.appendChild(pill);
      });
    }

    /**
     * 构建单张活动展示卡片。
     * @param {Object} item 推荐项或原始活动包装项
     * @param {{isPending?: boolean, showEditActions?: boolean}} [cardOpts] 展示选项
     * @returns {HTMLElement} 活动卡片节点
     */
    function buildActivityCard(item, cardOpts) {
      const opts = cardOpts || {};
      const act = item.activity || item;
      const isFav = store.isFavorite(act.id);
      const peopleForCost = Math.max(
        act.players ? act.players.min : 1,
        Math.min(act.players ? act.players.max : 4, Number(els.inputPeople.value) || 2)
      );
      const costInfo = item.costInfo || (act.cost ? YXCost.calculateGroupCost(act, peopleForCost, {}) : null);
      const durationInfo =
        item.durationInfo ||
        (act.isDraft
          ? { displayDuration: "待补全时长限制" }
          : YXRecommend.selectDurationTier(act, act.kind === "long" ? 180 : 60));
      const limitText = item.maxLimitText || (act.isDraft ? "草稿未设置限制，暂不参与推荐" : YXRecommend.summarizeMaxLimit(act));

      const badges = [];
      if (item.slot === "top") {
        badges.push(createEl("span", { className: "badge badge-slot-top" }, "首推"));
      } else if (item.slot === "easiest") {
        badges.push(createEl("span", { className: "badge badge-slot-easiest" }, "最省事"));
      } else if (item.slot === "vibe") {
        badges.push(createEl("span", { className: "badge badge-slot-vibe" }, "换种气氛"));
      }

      if (act.isDraft) {
        badges.push(createEl("span", { className: "badge badge-draft" }, "灵感草稿 · 待补全限制"));
      } else if (act.kind === "long" && act.longSession) {
        badges.push(createEl("span", { className: "badge badge-kind-long" }, "长局 · " + act.longSession.playStyleLabel));
        if (act.longSession.featuredContinuation) {
          badges.push(createEl("span", { className: "badge badge-featured" }, "主打卡 · 可记分续玩"));
        }
      } else {
        badges.push(createEl("span", { className: "badge badge-neutral" }, SCENE_NAME[act.primaryScene] || "日常"));
      }

      if (act.parentId) {
        badges.push(createEl("span", { className: "badge badge-neutral" }, "改编 v" + act.version));
      }

      const actions = [];
      if (!act.isDraft) {
        actions.push(
          createEl(
            "button",
            {
              type: "button",
              className: "btn btn-primary btn-sm",
              onClick: function (ev) {
                openDetailModal(act, { trigger: ev.currentTarget, preferredTier: durationInfo.tierKey });
              }
            },
            "带着玩"
          )
        );
      }

      if (act.kind === "long" && act.longSession && act.longSession.featuredContinuation) {
        actions.push(
          createEl(
            "button",
            {
              type: "button",
              className: "btn btn-secondary btn-sm",
              onClick: function () {
                startOrFocusFeaturedSession(act.id, durationInfo.tierKey === "full" ? "full" : "compact");
              }
            },
            "记分 / 接着玩"
          )
        );
      }

      actions.push(
        createEl(
          "button",
          {
            type: "button",
            className: "btn btn-ghost btn-sm",
            "aria-pressed": isFav ? "true" : "false",
            onClick: function () {
              const res = store.toggleFavorite(act.id);
              showToast(res.favorited ? "已收藏《" + act.title + "》" : "已取消收藏");
              refreshNavBadges();
              rerenderCurrentTab();
            }
          },
          isFav ? "已收藏" : "收藏"
        )
      );

      if (!act.isDraft) {
        actions.push(
          createEl(
            "button",
            {
              type: "button",
              className: "btn btn-ghost btn-sm",
              onClick: function (ev) {
                openEditorModal("adapt", act, ev.currentTarget);
              }
            },
            "复制改编"
          )
        );
      }

      if (opts.showEditActions) {
        actions.push(
          createEl(
            "button",
            {
              type: "button",
              className: "btn btn-secondary btn-sm",
              onClick: function (ev) {
                openEditorModal("edit", act, ev.currentTarget);
              }
            },
            act.isDraft ? "补全限制并启用" : "编辑规则"
          )
        );
        actions.push(
          createEl(
            "button",
            {
              type: "button",
              className: "btn btn-ghost btn-sm",
              onClick: function () {
                store.deleteCustomActivity(act.id);
                showToast("已删除《" + act.title + "》");
                refreshNavBadges();
                rerenderCurrentTab();
              }
            },
            "删除"
          )
        );
      }

      const topChildren = [
        createEl("div", { className: "card-badges" }, badges),
        createEl("div", { className: "card-title-row" }, [
          createEl("h3", null, act.title),
          act.subtitle ? createEl("p", { className: "card-subtitle" }, act.subtitle) : null
        ]),
        act.openingLine ? createEl("p", { className: "card-opening" }, "“" + act.openingLine + "”") : null
      ];

      if (opts.isPending && item.pendingReason) {
        topChildren.push(createEl("p", { className: "card-pending-reason" }, "待核原因：" + item.pendingReason));
      } else if (item.reason) {
        topChildren.push(createEl("p", { className: "card-reason" }, "推荐理由：" + item.reason));
      }

      if (item.supervisionNotice) {
        topChildren.push(createEl("p", { className: "card-supervision" }, item.supervisionNotice));
      }

      if (!act.isDraft) {
        const peopleSpan = act.players.min === act.players.max
          ? act.players.min + " 人"
          : act.players.min + "–" + act.players.max + " 人";
        topChildren.push(
          createEl("ul", { className: "card-meta-list" }, [
            createEl("li", null, [createEl("strong", null, "总耗时："), durationInfo.displayDuration]),
            createEl("li", null, [
              createEl("strong", null, "整组费用："),
              costInfo ? costInfo.formattedGroup : "费用待核"
            ]),
            createEl("li", null, [createEl("strong", null, "人数与限制："), peopleSpan + " · " + limitText])
          ])
        );
      } else if (act.parentTitle) {
        topChildren.push(createEl("p", { className: "section-sub" }, "改编自：" + act.parentTitle));
      }

      return createEl(
        "article",
        {
          className:
            "activity-card" +
            (item.slot === "top" ? " is-top-pick" : "") +
            (opts.isPending ? " is-pending-card" : "")
        },
        [createEl("div", null, topChildren), createEl("div", { className: "card-actions" }, actions)]
      );
    }

    /**
     * 渲染“现在玩”主面板（含上回玩到这里、三选一、全部匹配、待核单列与冲突诊断）。
     * @returns {void}
     */
    function renderNowPanel() {
      const query = collectCurrentQuery();
      const snap = store.getStateSnapshot();
      const allActivities = store.getAllActivities();
      const rec = YXRecommend.recommendActivities(allActivities, query, {
        playLogs: snap.playLogs,
        sessions: snap.sessions,
        batchIndex: uiState.batchIndex,
        itemDict: YXData.ITEMS
      });

      // 1. 渲染“上回玩到这里”
      clearNode(els.resumableList);
      if (rec.resumableSessions && rec.resumableSessions.length > 0) {
        els.resumableSection.hidden = false;
        rec.resumableSessions.forEach(function (rs) {
          const s = rs.session;
          const statusLine = rs.canResume
            ? "已通过本次条件复核，可直接继续"
            : "不能越过硬限制直接恢复：" + rs.hardBlockers.join("；");
          els.resumableList.appendChild(
            createEl("div", { className: "resumable-item" }, [
              createEl("strong", null, s.activityTitle + "（规则 v" + s.ruleVersion + " · " + (s.selectedTier === "full" ? "完整场" : "精简场") + "）"),
              createEl("div", { className: "section-sub" }, "当前进度：" + s.summary),
              s.nextStep ? createEl("div", { className: "section-sub" }, "下次任务：" + s.nextStep) : null,
              createEl(
                "div",
                { className: rs.canResume ? "card-reason" : "card-pending-reason" },
                statusLine
              ),
              createEl("div", { className: "card-actions" }, [
                createEl(
                  "button",
                  {
                    type: "button",
                    className: rs.canResume ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm",
                    onClick: function () {
                      if (!rs.canResume) {
                        showToast("请先满足硬限制后再现场开玩，您可进入“接着玩”查看档案");
                      }
                      uiState.activeSessionId = s.sessionId;
                      switchTab("continue");
                    }
                  },
                  rs.canResume ? "按今天条件接着玩" : "查看已存档案"
                )
              ])
            ])
          );
        });
      } else {
        els.resumableSection.hidden = true;
      }

      // 2. 处理非法输入拦截
      clearNode(els.threePicksGrid);
      clearNode(els.allMatchesGrid);
      clearNode(els.pendingGrid);
      clearNode(els.conflictBox);

      if (!rec.ok) {
        els.queryErrorBox.textContent = rec.errorMessage || "筛选输入有误，请检查人数与时长。";
        els.queryErrorBox.hidden = false;
        els.resultsMeta.textContent = "请修正上方红色提示的输入项";
        els.conflictBox.hidden = true;
        els.allMatchesSection.hidden = true;
        els.pendingSection.hidden = true;
        els.btnNextBatch.disabled = true;
        els.btnToggleAllMatches.disabled = true;
        return;
      }

      els.queryErrorBox.hidden = true;
      const draftHint = rec.draftsExcludedCount > 0 ? "（另有 " + rec.draftsExcludedCount + " 项草稿待补全限制后参与推荐）" : "";
      els.resultsMeta.textContent =
        "共命中 " +
        rec.allMatches.length +
        " 个可直接开玩的玩法" +
        (rec.pendingVerification.length > 0 ? "，另有 " + rec.pendingVerification.length + " 项单列待核" : "") +
        draftHint;

      // 3. 三选一渲染（少于三项照实显示不凑数）
      if (rec.picks.length > 0) {
        els.conflictBox.hidden = true;
        rec.picks.forEach(function (pick) {
          els.threePicksGrid.appendChild(buildActivityCard(pick));
        });
      } else {
        // 无结果冲突诊断与安全主动调整
        els.conflictBox.hidden = false;
        const adjBtns = (rec.suggestedAdjustments || []).map(function (adj) {
          return createEl(
            "button",
            {
              type: "button",
              className: "btn btn-secondary btn-sm",
              onClick: function () {
                applySafeAdjustment(adj.patch);
              }
            },
            adj.label
          );
        });
        els.conflictBox.appendChild(
          createEl("div", null, [
            createEl("h3", { style: "margin:0 0 6px" }, "当前组合没有可直接推荐的玩法"),
            createEl("p", { className: "section-sub" }, "具体冲突原因如下（年龄、安全与硬预算限制不会自动放宽，您可主动调整一项普通偏好）："),
            createEl(
              "ul",
              { className: "conflict-list" },
              rec.conflicts.map(function (c) {
                return createEl("li", null, [createEl("strong", null, c.label + "："), c.detail]);
              })
            ),
            adjBtns.length > 0 ? createEl("div", { className: "adjust-buttons" }, adjBtns) : null
          ])
        );
      }

      els.btnNextBatch.disabled = rec.allMatches.length <= 3;
      els.btnToggleAllMatches.disabled = rec.allMatches.length === 0;
      els.btnToggleAllMatches.textContent = uiState.showAllMatches
        ? "收起全部匹配"
        : "查看全部匹配（" + rec.allMatches.length + "）";

      // 4. 全部匹配列表
      if (uiState.showAllMatches && rec.allMatches.length > 0) {
        els.allMatchesSection.hidden = false;
        els.allMatchesTitle.textContent = "当前条件全部可行候选（共 " + rec.allMatches.length + " 项）";
        rec.allMatches.forEach(function (m) {
          els.allMatchesGrid.appendChild(buildActivityCard(m));
        });
      } else {
        els.allMatchesSection.hidden = true;
      }

      // 5. 单列待核项目（场馆未核、预约未满、未知费用、跨预算）
      if (rec.pendingVerification.length > 0) {
        els.pendingSection.hidden = false;
        rec.pendingVerification.forEach(function (pv) {
          els.pendingGrid.appendChild(buildActivityCard(pv, { isPending: true }));
        });
      } else {
        els.pendingSection.hidden = true;
      }
    }

    /**
     * 执行用户主动点击的非安全类筛选放宽操作。
     * @param {Object} patch 调整项
     * @returns {void}
     */
    function applySafeAdjustment(patch) {
      if (!patch) return;
      if (patch.scene) {
        uiState.scene = patch.scene;
        renderSceneSelector();
      }
      if (patch.people !== undefined) {
        els.inputPeople.value = String(patch.people);
      }
      if (patch.minutes !== undefined) {
        els.inputMinutes.value = String(patch.minutes);
      }
      if (Array.isArray(patch.playStyles)) {
        uiState.playStyles = patch.playStyles.slice();
        renderHomePlayStylePills();
      }
      if (patch.venue !== undefined) {
        els.selectVenue.value = patch.venue;
      }
      if (patch.itemsReady === true) {
        els.selectItemMode.value = "any";
        els.customItemsCheckboxes.hidden = true;
      }
      if (patch.maxNoise !== undefined) {
        els.selectNoise.value = patch.maxNoise;
      }
      if (patch.canPrep === true) {
        els.selectPrep.value = "any";
      }
      uiState.batchIndex = 0;
      renderNowPanel();
    }

    /**
     * 渲染“玩一下午”面板（16 项长局交叉筛选 + 3 个现成带玩安排）。
     * @returns {void}
     */
    function renderAfternoonPanel() {
      clearNode(els.afternoonStylePills);
      const styleOptions = [{ id: "all", label: "全部长局（16）" }].concat(
        YXData.PLAY_STYLES.map(function (ps) {
          return { id: ps.id, label: ps.label + " · " + ps.shortLabel };
        })
      );
      styleOptions.forEach(function (opt) {
        const active = uiState.afternoonStyle === opt.id;
        els.afternoonStylePills.appendChild(
          createEl(
            "button",
            {
              type: "button",
              className: "toggle-pill" + (active ? " is-selected" : ""),
              "aria-pressed": active ? "true" : "false",
              onClick: function () {
                uiState.afternoonStyle = opt.id;
                renderAfternoonPanel();
              }
            },
            opt.label
          )
        );
      });

      clearNode(els.afternoonCardsGrid);
      const longList = store.getAllActivities().filter(function (a) {
        if (a.isDraft || a.kind !== "long" || !a.longSession) return false;
        if (uiState.afternoonStyle !== "all" && a.longSession.playStyle !== uiState.afternoonStyle) {
          return false;
        }
        if (uiState.afternoonScene !== "all" && a.compatibleScenes.indexOf(uiState.afternoonScene) === -1) {
          return false;
        }
        return true;
      });

      if (longList.length === 0) {
        els.afternoonCardsGrid.appendChild(
          createEl("p", { className: "section-sub" }, "当前场景与长局偏好交叉下暂无条目，请切换场景为“全部场景”查看。")
        );
      } else {
        longList.forEach(function (act) {
          const supervision =
            uiState.afternoonScene === "family"
              ? YXRecommend.buildSupervisionNotice(act, { scene: "family", childAge: act.minAge })
              : "";
          els.afternoonCardsGrid.appendChild(
            buildActivityCard({
              activity: act,
              reason: act.longSession.whyReplay,
              supervisionNotice: supervision
            })
          );
        });
      }

      // 渲染三个现成带玩安排
      clearNode(els.schedulesGrid);
      YXData.FACILITATOR_SCHEDULES.forEach(function (sc) {
        els.schedulesGrid.appendChild(
          createEl("article", { className: "schedule-card" }, [
            createEl("h3", null, sc.agreement),
            createEl("p", { style: "margin:0;font-weight:600" }, sc.planSummary),
            createEl(
              "ul",
              { className: "schedule-timeline" },
              sc.timeline.map(function (t) {
                return createEl("li", null, [createEl("strong", null, t.time + "："), t.task]);
              })
            ),
            createEl("div", { className: "schedule-box" }, [
              createEl("strong", null, "转场与节奏："),
              sc.transferNote
            ]),
            createEl("div", { className: "schedule-box" }, [
              createEl("strong", null, "每人参与部分："),
              sc.participation
            ]),
            createEl("div", { className: "schedule-box" }, [
              createEl("strong", null, "总时长与整组费用："),
              (sc.sessionsCount
                ? "共 " + sc.sessionsCount + " 次、每次 " + sc.perSessionMinutes + " 分钟（总计 " + sc.totalMinutes + " 分钟）｜"
                : "总时长 " + sc.totalMinutes + " 分钟｜") + sc.groupCostText
            ]),
            createEl("div", { className: "schedule-box" }, [
              createEl("strong", null, "改计划时："),
              sc.fallbackWhenChanged
            ]),
            createEl(
              "div",
              { className: "card-actions" },
              sc.linkedActivityIds.map(function (aid) {
                const act = store.getActivityById(aid);
                if (!act) return null;
                return createEl(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-secondary btn-sm",
                    onClick: function (ev) {
                      openDetailModal(act, { trigger: ev.currentTarget });
                    }
                  },
                  "打开《" + act.title + "》规则卡"
                );
              })
            )
          ])
        );
      });
    }

    /**
     * 新开或定位到指定主打卡的续玩记分面板。
     * @param {string} activityId 主打卡 ID
     * @param {"compact"|"full"} [preferredTier] 默认时长档
     * @param {boolean} [forceNew=false] 是否强制新开一局（不覆盖旧局）
     * @returns {void}
     */
    function startOrFocusFeaturedSession(activityId, preferredTier, forceNew) {
      const snap = store.getStateSnapshot();
      const existing = !forceNew
        ? snap.sessions.find(function (s) {
            return s.activityId === activityId && s.status === "in_progress";
          })
        : null;

      if (existing) {
        uiState.activeSessionId = existing.sessionId;
        switchTab("continue");
        showToast("已定位到《" + existing.activityTitle + "》进行中的场次");
        return;
      }

      const res = store.startSession({
        activityId: activityId,
        selectedTier: preferredTier || "compact"
      });
      if (!res.ok) {
        showToast(res.error || "开局失败");
        return;
      }
      uiState.activeSessionId = res.session.sessionId;
      refreshNavBadges();
      switchTab("continue");
      showToast("已新开《" + res.session.activityTitle + "》独立场次档案（旧局保留）");
    }

    /**
     * 渲染“接着玩”面板（四张主打卡启动台 + 当前场次记分编辑器 + 全部场次历史）。
     * @returns {void}
     */
    function renderContinuePanel() {
      const snap = store.getStateSnapshot();
      clearNode(els.featuredLauncherGrid);

      FEATURED_IDS.forEach(function (fid) {
        const act = store.getActivityById(fid);
        if (!act) return;
        const activeForCard = snap.sessions.filter(function (s) {
          return s.activityId === fid && s.status === "in_progress";
        });
        els.featuredLauncherGrid.appendChild(
          createEl("div", { className: "launcher-card" }, [
            createEl("div", null, [
              createEl("span", { className: "badge badge-featured" }, act.longSession.playStyleLabel),
              createEl("h3", null, act.title),
              createEl(
                "p",
                { className: "section-sub" },
                act.longSession.tiers.compact.totalMinutes +
                  " / " +
                  act.longSession.tiers.full.totalMinutes +
                  " 分钟 · 共 " +
                  act.longSession.maxStages +
                  " " +
                  act.longSession.stageUnitLabel
              )
            ]),
            createEl("div", { className: "card-actions" }, [
              activeForCard.length > 0
                ? createEl(
                    "button",
                    {
                      type: "button",
                      className: "btn btn-primary btn-sm",
                      onClick: function () {
                        uiState.activeSessionId = activeForCard[0].sessionId;
                        renderContinuePanel();
                      }
                    },
                    "继续当前局"
                  )
                : null,
              createEl(
                "button",
                {
                  type: "button",
                  className: activeForCard.length > 0 ? "btn btn-secondary btn-sm" : "btn btn-primary btn-sm",
                  onClick: function () {
                    startOrFocusFeaturedSession(fid, "compact", true);
                  }
                },
                activeForCard.length > 0 ? "新开一局（不覆盖旧局）" : "开始记分建档"
              ),
              createEl(
                "button",
                {
                  type: "button",
                  className: "btn btn-ghost btn-sm",
                  onClick: function (ev) {
                    openDetailModal(act, { trigger: ev.currentTarget });
                  }
                },
                "规则纸卡"
              )
            ])
          ])
        );
      });

      // 渲染当前选中的场次编辑器
      const activeSession = snap.sessions.find(function (s) {
        return s.sessionId === uiState.activeSessionId;
      });

      if (activeSession) {
        els.sessionEditorWrap.hidden = false;
        els.sessionEditorError.hidden = true;
        els.sessionIdField.value = activeSession.sessionId;
        els.sessionEditorTitle.textContent =
          "正在记录：《" + activeSession.activityTitle + "》（档案号 " + activeSession.sessionId.slice(-6) + "）";

        const latestAct = store.getActivityById(activeSession.activityId);
        if (!latestAct) {
          els.sessionRuleBanner.textContent =
            "原活动卡片已删除，本场仍完整保留开局时的规则快照（v" + activeSession.ruleVersion + "）。";
          els.sessionRuleBanner.hidden = false;
        } else if (latestAct.version !== activeSession.ruleVersion) {
          els.sessionRuleBanner.textContent =
            "提示：该规则后续已升版至 v" +
            latestAct.version +
            "，本场继续沿用开局时锁定的规则快照 v" +
            activeSession.ruleVersion +
            " 进行校验与记分。";
          els.sessionRuleBanner.hidden = false;
        } else {
          els.sessionRuleBanner.hidden = true;
        }

        const rule = activeSession.ruleSnapshot;
        const compactMin = rule.longSession.tiers.compact.totalMinutes;
        const fullMin = rule.longSession.tiers.full.totalMinutes;
        els.sessionTierSelect.options[0].textContent = "精简场（" + compactMin + " 分钟）";
        els.sessionTierSelect.options[1].textContent = "完整场（" + fullMin + " 分钟）";
        els.sessionTierSelect.value = activeSession.selectedTier;

        els.sessionStageLabel.textContent =
          "当前第几" + activeSession.stageUnitLabel + "（1–" + activeSession.maxStages + "）";
        els.sessionStageInput.max = String(activeSession.maxStages);
        els.sessionStageInput.value = String(activeSession.currentStage);
        els.sessionStatusSelect.value = activeSession.status;
        els.sessionNextStep.value = activeSession.nextStep || "";
        els.sessionPrivateNote.value = activeSession.privateNote || "";

        clearNode(els.sessionCustomFields);
        const schemaFields = (rule.longSession && rule.longSession.continuationFields) || [];
        schemaFields.forEach(function (fd) {
          const inputId = "tracker-field-" + fd.key;
          const curVal =
            activeSession.trackerData && activeSession.trackerData[fd.key] !== undefined
              ? activeSession.trackerData[fd.key]
              : fd.defaultValue !== undefined
                ? fd.defaultValue
                : "";
          const inp = createEl("input", {
            type: fd.type === "number" ? "number" : "text",
            id: inputId,
            dataset: { trackerKey: fd.key, trackerType: fd.type },
            value: String(curVal),
            placeholder: fd.placeholder || "",
            min: fd.type === "number" ? "0" : null
          });
          els.sessionCustomFields.appendChild(
            createEl("div", { className: "field-group" }, [
              createEl("label", { for: inputId }, fd.label),
              inp
            ])
          );
        });
      } else {
        els.sessionEditorWrap.hidden = true;
      }

      // 渲染历史场次档案列表
      clearNode(els.sessionsHistoryList);
      els.sessionsCountLabel.textContent = "共 " + snap.sessions.length + " 场独立记录";
      if (snap.sessions.length === 0) {
        els.sessionsHistoryList.appendChild(
          createEl("p", { className: "section-sub" }, "尚未创建续玩档案。点击上方任意一张主打卡的“开始记分建档”即可记录。")
        );
      } else {
        const statusMap = {
          in_progress: "进行中",
          completed: "已完成通关",
          ended_early: "提前收场"
        };
        snap.sessions.forEach(function (sess) {
          els.sessionsHistoryList.appendChild(
            createEl("div", { className: "session-row" }, [
              createEl("div", { style: "min-width:0;flex:1" }, [
                createEl("div", { className: "card-badges" }, [
                  createEl(
                    "span",
                    { className: "badge " + (sess.status === "in_progress" ? "badge-featured" : "badge-neutral") },
                    statusMap[sess.status] || sess.status
                  ),
                  createEl("span", { className: "badge badge-neutral" }, "规则快照 v" + sess.ruleVersion),
                  createEl(
                    "span",
                    { className: "badge badge-neutral" },
                    (sess.selectedTier === "full" ? "完整场 " : "精简场 ") + sess.selectedDurationMinutes + " 分钟"
                  )
                ]),
                createEl("h4", { style: "margin:6px 0 3px" }, sess.activityTitle),
                createEl("p", { className: "section-sub" }, "进度摘要：" + sess.summary),
                sess.nextStep ? createEl("p", { className: "section-sub" }, "下一步：" + sess.nextStep) : null
              ]),
              createEl("div", { className: "card-actions" }, [
                createEl(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-primary btn-sm",
                    onClick: function () {
                      uiState.activeSessionId = sess.sessionId;
                      renderContinuePanel();
                    }
                  },
                  "打开/编辑进度"
                ),
                createEl(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-ghost btn-sm",
                    onClick: function (ev) {
                      openDetailModal(sess.ruleSnapshot, {
                        trigger: ev.currentTarget,
                        isSnapshot: true,
                        preferredTier: sess.selectedTier
                      });
                    }
                  },
                  "查看规则快照"
                )
              ])
            ])
          );
        });
      }
    }

    /**
     * 保存当前场次表单进度。
     * @param {"in_progress"|"completed"|"ended_early"|null} [overrideStatus] 强制状态
     * @returns {void}
     */
    function saveActiveSessionForm(overrideStatus) {
      const sid = els.sessionIdField.value;
      if (!sid) return;

      const trackerData = {};
      Array.from(els.sessionCustomFields.querySelectorAll("input[data-tracker-key]")).forEach(function (inp) {
        const k = inp.dataset.trackerKey;
        const tp = inp.dataset.trackerType;
        if (tp === "number") {
          trackerData[k] = inp.value.trim() === "" ? 0 : Number(inp.value);
        } else {
          trackerData[k] = inp.value;
        }
      });

      const statusVal = overrideStatus || els.sessionStatusSelect.value;
      const res = store.updateSession(sid, {
        selectedTier: els.sessionTierSelect.value,
        currentStage: Number(els.sessionStageInput.value),
        status: statusVal,
        trackerData: trackerData,
        nextStep: els.sessionNextStep.value,
        privateNote: els.sessionPrivateNote.value
      });

      if (!res.ok) {
        els.sessionEditorError.textContent = res.error || "进度校验未通过";
        els.sessionEditorError.hidden = false;
        return;
      }

      els.sessionEditorError.hidden = true;
      refreshNavBadges();
      renderContinuePanel();
      showToast(
        statusVal === "completed"
          ? "已标记本场圆满完成！"
          : statusVal === "ended_early"
            ? "已标记提前收场并妥善保留分数档案"
            : "本场进度已保存，刷新与备份均可恢复"
      );
    }

    /**
     * 渲染“我的玩法”面板（草稿、改编、收藏、玩过记录与备份恢复）。
     * @returns {void}
     */
    function renderMinePanel() {
      const snap = store.getStateSnapshot();

      clearNode(els.myCustomList);
      if (snap.customActivities.length === 0) {
        els.myCustomList.appendChild(
          createEl("p", { className: "section-sub" }, "暂无个人灵感或改编玩法。您可在上方记一句灵感，或在任意玩法卡片上点“复制改编”。")
        );
      } else {
        snap.customActivities.forEach(function (act) {
          els.myCustomList.appendChild(buildActivityCard(act, { showEditActions: true }));
        });
      }

      clearNode(els.myFavoritesList);
      if (snap.favorites.length === 0) {
        els.myFavoritesList.appendChild(createEl("p", { className: "section-sub" }, "收藏夹为空。点击任意卡片上的“收藏”即可留在这里随时翻看。"));
      } else {
        snap.favorites.forEach(function (fid) {
          const act = store.getActivityById(fid);
          if (act) {
            els.myFavoritesList.appendChild(buildActivityCard(act));
          }
        });
      }

      clearNode(els.myLogsList);
      if (snap.playLogs.length === 0) {
        els.myLogsList.appendChild(createEl("p", { className: "section-sub" }, "暂无玩过记录。在玩法详情页点“记录玩过与反馈”即可记下下次怎么改。"));
      } else {
        snap.playLogs.forEach(function (lg) {
          const act = store.getActivityById(lg.activityId);
          const title = act ? act.title : lg.activityId;
          els.myLogsList.appendChild(
            createEl("div", { className: "log-row" }, [
              createEl("div", { style: "min-width:0;flex:1" }, [
                createEl("strong", null, title + " · " + lg.rating),
                createEl("div", { className: "section-sub" }, "日期：" + (lg.date || "今日")),
                lg.privateNote
                  ? createEl("div", { className: "section-sub" }, "私人备注（仅本地可见）：" + lg.privateNote)
                  : null
              ])
            ])
          );
        });
      }
    }

    /**
     * 渲染“全部 48 项”检索面板。
     * @returns {void}
     */
    function renderLibraryPanel() {
      const kw = els.libraryKeyword.value.trim().toLowerCase();
      const kind = els.libraryKindFilter.value;
      const sc = els.librarySceneFilter.value;

      const all = store.getAllActivities().filter(function (a) {
        return !a.isDraft;
      });
      const filtered = all.filter(function (a) {
        if (kind !== "all" && a.kind !== kind) return false;
        if (sc !== "all" && a.compatibleScenes.indexOf(sc) === -1) return false;
        if (kw) {
          const hay = [a.title, a.subtitle, a.openingLine, a.categoryTag, (a.steps || []).join(" ")]
            .join(" ")
            .toLowerCase();
          if (hay.indexOf(kw) === -1) return false;
        }
        return true;
      });

      const dailyCount = filtered.filter(function (x) { return x.kind === "daily"; }).length;
      const longCount = filtered.filter(function (x) { return x.kind === "long"; }).length;
      els.librarySummaryBadge.textContent =
        "当前显示 " + filtered.length + " 项（日常 " + dailyCount + " 项 + 长局 " + longCount + " 项）";

      clearNode(els.libraryAllGrid);
      if (filtered.length === 0) {
        els.libraryAllGrid.appendChild(createEl("p", { className: "section-sub" }, "没有找到匹配的玩法，请换个关键词试试。"));
      } else {
        filtered.forEach(function (act) {
          els.libraryAllGrid.appendChild(buildActivityCard(act));
        });
      }
    }

    /**
     * 重新渲染当前激活面板。
     * @returns {void}
     */
    function rerenderCurrentTab() {
      switchTab(uiState.activeTab);
    }

    // ==================== 详情模态框（带着玩 · 大字少看屏） ====================

    /**
     * 打开带着玩详情大字模态框。
     * @param {Object} activity 活动对象
     * @param {{trigger?: HTMLElement, isSnapshot?: boolean, preferredTier?: string}} [options] 选项
     * @returns {void}
     */
    function openDetailModal(activity, options) {
      if (!activity) return;
      const opts = options || {};
      uiState.lastFocusedBeforeModal = opts.trigger || document.activeElement;
      uiState.detailActivity = activity;
      uiState.detailIsSnapshot = Boolean(opts.isSnapshot);
      uiState.detailPaperMode = false;
      els.detailModal.classList.remove("is-paper-mode");

      renderDetailModalContent(opts.preferredTier);
      els.detailBackdrop.hidden = false;
      els.detailModal.focus();
    }

    /**
     * 渲染详情模态框内部结构。
     * @param {string} [preferredTier] 初始选中的长局档位
     * @returns {void}
     */
    function renderDetailModalContent(preferredTier) {
      const act = uiState.detailActivity;
      if (!act) return;

      clearNode(els.detailBadges);
      if (uiState.detailIsSnapshot) {
        els.detailBadges.appendChild(
          createEl("span", { className: "badge badge-featured" }, "历史场次锁定规则快照 v" + act.version)
        );
      } else {
        els.detailBadges.appendChild(
          createEl(
            "span",
            { className: "badge " + (act.kind === "long" ? "badge-kind-long" : "badge-neutral") },
            act.kind === "long" ? "长局 · " + act.longSession.playStyleLabel : "日常 · " + (SCENE_NAME[act.primaryScene] || "")
          )
        );
        els.detailBadges.appendChild(createEl("span", { className: "badge badge-neutral" }, "版本 v" + act.version));
      }
      if (act.parentTitle || act.parentId) {
        els.detailBadges.appendChild(
          createEl("span", { className: "badge badge-neutral" }, "改编自：" + (act.parentTitle || act.parentId))
        );
      }

      els.btnDetailPaperMode.hidden = act.kind !== "long";
      els.btnDetailPaperMode.textContent = uiState.detailPaperMode ? "退出纸卡全展开" : "纸卡全展开模式";

      clearNode(els.detailBody);
      const peopleForCost = Math.max(
        act.players.min,
        Math.min(act.players.max, Number(els.inputPeople.value) || act.players.optimal[0])
      );
      const costInfo = YXCost.calculateGroupCost(act, peopleForCost, {});
      let currentTierKey = preferredTier === "full" ? "full" : "compact";
      if (act.kind === "long" && !preferredTier && Number(els.inputMinutes.value) >= act.longSession.tiers.full.totalMinutes) {
        currentTierKey = "full";
      }

      // 标题区
      els.detailBody.appendChild(
        createEl("div", null, [
          createEl("h2", { id: "detail-modal-title", className: "detail-hero-title" }, act.title),
          act.subtitle ? createEl("p", { className: "detail-hero-sub" }, act.subtitle) : null
        ])
      );

      // 亲子分队成人陪同提示
      const hasChildContext = uiState.scene === "family" || act.primaryScene === "family";
      if (hasChildContext) {
        const sup = YXRecommend.buildSupervisionNotice(act, { scene: "family", childAge: act.minAge });
        if (sup) {
          els.detailBody.appendChild(createEl("div", { className: "alert-box alert-info" }, sup));
        }
      }

      // 解析当前活动经过核验的教学视频直链（草稿、改编卡、旧版快照、未通过项均自动返回空结果，不留空框）
      const resolvedTutorials =
        YXTutorials && typeof YXTutorials.resolveTutorialsForActivity === "function"
          ? YXTutorials.resolveTutorialsForActivity(act, activeTutorialRecords, {
              builtinActivities: YXData.BUILTIN_ACTIVITIES
            })
          : { hasAny: false, openingTutorial: null, stepTutorials: {}, allVisible: [] };

      // 开场白与一键无隐私复制邀请（如有完整玩法教学视频，挂在开场白下方）
      const sharePreviewBox = createEl("pre", {
        className: "info-tile",
        style: "white-space:pre-wrap;margin:10px 0 0;font-size:13px",
        hidden: true
      });
      const openingTutorialNode = resolvedTutorials.openingTutorial
        ? buildTutorialCallout(resolvedTutorials.openingTutorial)
        : null;
      els.detailBody.appendChild(
        createEl("div", { className: "detail-opening-box" }, [
          createEl("div", { className: "detail-opening-label" }, "照读这句开场白（允许旁观和跳过）"),
          createEl("p", { className: "detail-opening-quote" }, "“" + act.openingLine + "”"),
          createEl("div", { className: "card-actions", style: "border:0;padding:0" }, [
            createEl(
              "button",
              {
                type: "button",
                className: "btn btn-primary btn-sm",
                onClick: function () {
                  const text = YXRecommend.buildInviteShareText(act, {
                    people: peopleForCost,
                    tierKey: act.kind === "long" ? currentTierKey : undefined
                  });
                  sharePreviewBox.textContent = text;
                  sharePreviewBox.hidden = false;
                  copyTextSafe(text).then(function (copied) {
                    showToast(
                      copied
                        ? "已复制简短邀请（已自动隐藏所有私人备注与记分）"
                        : "已生成公开邀请文本（私人备注已隐藏），可直接全选复制"
                    );
                  });
                }
              },
              "复制简短邀请（隐藏私人备注）"
            )
          ]),
          sharePreviewBox,
          openingTutorialNode
        ])
      );

      // 三步大字规则与结束条件（局部技巧与示范片段精确挂接在对应原步骤下）
      els.detailBody.appendChild(
        createEl("div", { className: "big-steps-box" }, [
          createEl("h3", null, "放下手机也能玩的三步规则"),
          createEl(
            "ol",
            { className: "big-steps-list" },
            act.steps.map(function (st, stepIdx) {
              const stepNo = stepIdx + 1;
              const stepTut =
                resolvedTutorials.stepTutorials && resolvedTutorials.stepTutorials[stepNo]
                  ? buildTutorialCallout(resolvedTutorials.stepTutorials[stepNo])
                  : null;
              return createEl("li", { dataset: { stepNumber: stepNo } }, [
                createEl("span", { className: "step-rule-text" }, st),
                stepTut
              ]);
            })
          ),
          createEl("div", { className: "ending-callout" }, "结束条件：" + act.endingCondition)
        ])
      );

      // 长局专属：两档时长分段核对 + 分队 + 默认展开第一轮的轮次卡 + 雨备 + 续玩
      if (act.kind === "long" && act.longSession) {
        const ls = act.longSession;
        const segmentsWrap = createEl("div", { className: "segments-bar" });
        const tierSwitchWrap = createEl("div", { className: "pill-group" });

        const renderTierSegments = function (tKey) {
          currentTierKey = tKey;
          clearNode(tierSwitchWrap);
          ["compact", "full"].forEach(function (k) {
            const tObj = ls.tiers[k];
            if (!tObj) return;
            const active = k === currentTierKey;
            tierSwitchWrap.appendChild(
              createEl(
                "button",
                {
                  type: "button",
                  className: "toggle-pill" + (active ? " is-selected" : ""),
                  "aria-pressed": active ? "true" : "false",
                  onClick: function () {
                    renderTierSegments(k);
                  }
                },
                tObj.label + " " + tObj.totalMinutes + " 分钟"
              )
            );
          });

          clearNode(segmentsWrap);
          const chosen = ls.tiers[currentTierKey];
          if (chosen) {
            segmentsWrap.appendChild(
              createEl("p", { className: "section-sub", style: "margin-bottom:6px" }, chosen.note)
            );
            let sum = 0;
            chosen.segments.forEach(function (seg) {
              sum += seg.minutes;
              segmentsWrap.appendChild(
                createEl("div", { className: "segment-row" }, [
                  createEl("span", null, seg.label),
                  createEl("strong", null, seg.minutes + " 分钟")
                ])
              );
            });
            segmentsWrap.appendChild(
              createEl(
                "div",
                { className: "section-sub", style: "text-align:right;margin-top:4px;font-weight:600" },
                "分段加总核验：共 " + sum + " 分钟"
              )
            );
          }
        };

        renderTierSegments(currentTierKey);

        els.detailBody.appendChild(
          createEl("div", { className: "long-tier-box" }, [
            createEl("div", { className: "tier-switch-bar" }, [
              createEl("strong", null, "场次时间分段表"),
              tierSwitchWrap
            ]),
            segmentsWrap
          ])
        );

        // 轮次变化：默认展开第一轮（纸卡全展开模式下全部展开）
        els.detailBody.appendChild(
          createEl("div", null, [
            createEl("h3", { style: "margin:0 0 8px;font-size:17px" }, "轮次与递进变化（默认展开第一轮）"),
            createEl(
              "div",
              { className: "rounds-stack" },
              ls.rounds.map(function (rd, idx) {
                const det = createEl("details", {
                  className: "round-accordion",
                  open: idx === 0 || uiState.detailPaperMode ? true : false
                });
                det.appendChild(createEl("summary", null, rd.title));
                det.appendChild(
                  createEl("div", { className: "round-accordion-body" }, [
                    createEl("p", { style: "margin:8px 0 4px;font-weight:600" }, "规则变化：" + rd.ruleChange),
                    createEl("p", { style: "margin:0;color:var(--ink-muted)" }, "带玩要点：" + rd.instruction)
                  ])
                );
                return det;
              })
            )
          ])
        );

        els.detailBody.appendChild(
          createEl("div", { className: "detail-info-grid" }, [
            createEl("div", { className: "info-tile" }, [
              createEl("h4", null, "分队与分工"),
              createEl("p", null, ls.teamSetup)
            ]),
            createEl("div", { className: "info-tile" }, [
              createEl("h4", null, "计分与平局"),
              createEl("p", null, ls.scoringAndTiebreak)
            ]),
            createEl("div", { className: "info-tile" }, [
              createEl("h4", null, "休息与控时"),
              createEl("p", null, ls.restPlan + "｜收场：" + ls.exitAndWrapup)
            ]),
            createEl("div", { className: "info-tile" }, [
              createEl("h4", null, "雨备与下次接着玩"),
              createEl("p", null, "雨备：" + ls.rainPlan + "｜续玩：" + ls.continueHint)
            ])
          ])
        );
      }

      // 准备清单、费用依据、收益短板、风险来源、备用玩法
      const prepItems =
        Array.isArray(act.prepChecklist) && act.prepChecklist.length > 0
          ? act.prepChecklist
          : ["无需专门准备器材"];
      const sourceNodes = (act.sources || []).map(function (src) {
        return createEl("p", { style: "margin-top:6px;font-size:12.5px" }, [
          "安全参考：",
          createEl(
            "a",
            { href: src.url, target: "_blank", rel: "noopener noreferrer" },
            src.title
          ),
          "（查阅于 " + src.checkedDate + "，" + (src.note || "以现场规定为准") + "）"
        ]);
      });

      els.detailBody.appendChild(
        createEl("div", { className: "detail-info-grid" }, [
          createEl("div", { className: "info-tile" }, [
            createEl("h4", null, "准备清单与整组费用（按 " + peopleForCost + " 人核算）"),
            createEl("p", { style: "font-weight:600;color:var(--ink);margin-bottom:4px" }, costInfo.formattedGroup + "（" + costInfo.formattedPerPerson + "）"),
            createEl("p", { style: "margin-bottom:6px" }, costInfo.basis),
            createEl(
              "ul",
              null,
              prepItems.map(function (pi) {
                return createEl("li", null, pi);
              })
            )
          ]),
          createEl("div", { className: "info-tile" }, [
            createEl("h4", null, "好处与短板"),
            createEl("p", { style: "margin-bottom:6px" }, "好处：" + act.benefits),
            createEl("p", null, "短板：" + act.drawbacks)
          ]),
          createEl("div", { className: "info-tile" }, [
            createEl("h4", null, "风险与随时退出条件"),
            createEl("p", null, act.risksAndExit),
            sourceNodes
          ]),
          createEl("div", { className: "info-tile" }, [
            createEl("h4", null, "没道具或冷场备用玩法"),
            createEl("p", null, act.fallback)
          ])
        ])
      );

      // 私人玩后记录与隐藏备注折叠区
      if (!uiState.detailIsSnapshot) {
        const snap = store.getStateSnapshot();
        const relatedLogs = snap.playLogs.filter(function (l) {
          return l.activityId === act.id;
        });

        const logRatingSelect = createEl("select", { "aria-label": "玩后感受" }, [
          createEl("option", { value: "想再玩" }, "想再玩"),
          createEl("option", { value: "还不错" }, "还不错"),
          createEl("option", { value: "开不了场" }, "开不了场（记下原因下次改）")
        ]);
        const logNoteInput = createEl("input", {
          type: "text",
          maxlength: "300",
          placeholder: "私人备注：下次怎么改？（复制邀请时自动隐藏）"
        });

        const privateHistoryWrap = createEl("div", { hidden: true, style: "margin-top:8px" });
        const rebuildPrivateHistory = function () {
          clearNode(privateHistoryWrap);
          const freshLogs = store.getStateSnapshot().playLogs.filter(function (l) {
            return l.activityId === act.id;
          });
          if (freshLogs.length === 0) {
            privateHistoryWrap.appendChild(createEl("p", { className: "section-sub" }, "暂无私人备注记录。"));
          } else {
            freshLogs.forEach(function (fl) {
              privateHistoryWrap.appendChild(
                createEl(
                  "p",
                  { className: "section-sub" },
                  "[" + fl.date + " · " + fl.rating + "] " + (fl.privateNote || "无备注")
                )
              );
            });
          }
        };
        rebuildPrivateHistory();

        const togglePrivateBtn = createEl(
          "button",
          {
            type: "button",
            className: "btn btn-ghost btn-sm",
            onClick: function () {
              privateHistoryWrap.hidden = !privateHistoryWrap.hidden;
              togglePrivateBtn.textContent = privateHistoryWrap.hidden
                ? "查看私人备注（" + store.getStateSnapshot().playLogs.filter(function (l) { return l.activityId === act.id; }).length + "）"
                : "隐藏私人备注";
            }
          },
          "查看私人备注（" + relatedLogs.length + "）"
        );

        els.detailBody.appendChild(
          createEl("div", { className: "info-tile" }, [
            createEl("h4", null, "记录玩过与私人备注（默认隐藏防窥屏）"),
            createEl("div", { className: "core-inputs-grid", style: "margin-bottom:8px" }, [
              logRatingSelect,
              logNoteInput
            ]),
            createEl("div", { className: "card-actions", style: "border:0;padding:0" }, [
              createEl(
                "button",
                {
                  type: "button",
                  className: "btn btn-secondary btn-sm",
                  onClick: function () {
                    store.addPlayLog({
                      activityId: act.id,
                      rating: logRatingSelect.value,
                      privateNote: logNoteInput.value
                    });
                    logNoteInput.value = "";
                    rebuildPrivateHistory();
                    togglePrivateBtn.textContent = privateHistoryWrap.hidden
                      ? "查看私人备注（" + store.getStateSnapshot().playLogs.filter(function (l) { return l.activityId === act.id; }).length + "）"
                      : "隐藏私人备注";
                    showToast("已记录玩过反馈（私人备注已本地保存）");
                    rerenderCurrentTab();
                  }
                },
                "记一次玩过"
              ),
              togglePrivateBtn,
              createEl(
                "button",
                {
                  type: "button",
                  className: "btn btn-ghost btn-sm",
                  onClick: function () {
                    const trigger = uiState.lastFocusedBeforeModal;
                    closeDetailModal(false);
                    openEditorModal("adapt", act, trigger);
                  }
                },
                "复制改编此规则"
              ),
              act.kind === "long" && act.longSession && act.longSession.featuredContinuation
                ? createEl(
                    "button",
                    {
                      type: "button",
                      className: "btn btn-primary btn-sm",
                      onClick: function () {
                        closeDetailModal(false);
                        startOrFocusFeaturedSession(act.id, currentTierKey);
                      }
                    },
                    "去记分 / 接着玩"
                  )
                : null
            ]),
            privateHistoryWrap
          ])
        );
      }
    }

    /**
     * 关闭带着玩详情模态框并还原键盘焦点。
     * @param {boolean} [restoreFocus=true] 是否还原焦点
     * @returns {void}
     */
    function closeDetailModal(restoreFocus) {
      els.detailBackdrop.hidden = true;
      uiState.detailActivity = null;
      if (restoreFocus !== false && uiState.lastFocusedBeforeModal && typeof uiState.lastFocusedBeforeModal.focus === "function") {
        uiState.lastFocusedBeforeModal.focus();
      }
    }

    // ==================== 改编 / 补全草稿 / 编辑模态框 ====================

    /**
     * 打开改编或编辑个人玩法模态框。
     * @param {"adapt"|"edit"} mode 模式
     * @param {Object} activity 源活动或待编辑草稿/自创活动
     * @param {HTMLElement|null} [trigger] 触发按钮
     * @returns {void}
     */
    function openEditorModal(mode, activity, trigger) {
      if (!activity) return;
      uiState.lastFocusedBeforeModal = trigger || document.activeElement;
      els.editModeField.value = mode;
      els.editTargetIdField.value = activity.id;
      els.editorErrorBox.hidden = true;

      if (mode === "adapt") {
        els.editorTitle.textContent = "复制改编：《" + activity.title + "》";
        els.editorLineageHint.textContent =
          "保存后将生成带独立 ID 的个人改编卡（parentId=" + activity.id + "），原内置卡保持只读不变。";
        document.getElementById("edit-title").value = activity.title + "（我的改编）";
      } else {
        els.editorTitle.textContent = activity.isDraft
          ? "补全草稿限制：《" + activity.title + "》"
          : "编辑个人玩法：《" + activity.title + "》（当前 v" + activity.version + "）";
        els.editorLineageHint.textContent = activity.isDraft
          ? "补全人数、年龄、场地、时长、步骤与费用限制后，即可正式参与推荐。"
          : "保存后规则版本号将自动升级，已开启的旧续玩场次仍保留原规则快照。";
        document.getElementById("edit-title").value = activity.title || "";
      }

      document.getElementById("edit-subtitle").value =
        activity.subtitle === "灵感草稿（补全限制后可参与推荐）" ? "" : activity.subtitle || "";
      document.getElementById("edit-primary-scene").value = activity.primaryScene || "friends";

      const compSet = new Set(activity.compatibleScenes || [activity.primaryScene || "friends"]);
      Array.from(document.querySelectorAll('#edit-compatible-scenes input[type="checkbox"]')).forEach(function (cb) {
        cb.checked = compSet.has(cb.value);
      });

      const venueSet = new Set(
        Array.isArray(activity.venues) && activity.venues.length > 0 ? activity.venues : ["flat_table", "home"]
      );
      Array.from(document.querySelectorAll('#edit-venues-checkboxes input[type="checkbox"]')).forEach(function (cb) {
        cb.checked = venueSet.has(cb.value);
      });

      document.getElementById("edit-min-players").value = String(
        activity.players && activity.players.min ? activity.players.min : 2
      );
      document.getElementById("edit-max-players").value = String(
        activity.players && activity.players.max ? activity.players.max : 6
      );
      document.getElementById("edit-min-age").value = String(activity.minAge || 6);
      document.getElementById("edit-prep-min").value = String(
        typeof activity.prepMinutes === "number" ? activity.prepMinutes : 0
      );
      document.getElementById("edit-min-play").value = String(
        activity.minPlayMinutes && activity.minPlayMinutes > 0 ? activity.minPlayMinutes : 10
      );
      document.getElementById("edit-reg-play").value = String(
        activity.regularPlayMinutes && activity.regularPlayMinutes > 0 ? activity.regularPlayMinutes : 15
      );

      let cMin = 0;
      let cMax = 0;
      let cUnknown = false;
      if (activity.cost) {
        const calc = YXCost.calculateGroupCost(activity, (activity.players && activity.players.min) || 2, {});
        cUnknown = calc.unknown;
        cMin = calc.min || 0;
        cMax = calc.max || 0;
      }
      document.getElementById("edit-cost-min").value = String(cMin);
      document.getElementById("edit-cost-max").value = String(cMax);
      document.getElementById("edit-cost-unknown").checked = cUnknown;
      document.getElementById("edit-noise").value = activity.noiseLevel || "normal";

      const reqSet = new Set(activity.requiredItems || []);
      Array.from(document.querySelectorAll('#edit-items-checkboxes input[type="checkbox"]')).forEach(function (cb) {
        cb.checked = reqSet.has(cb.value);
      });

      document.getElementById("edit-opening").value = activity.openingLine || "";
      const stepsArr =
        Array.isArray(activity.steps) && activity.steps.length >= 3
          ? activity.steps
          : [activity.openingLine || "第一步：约定范围与顺序", "第二步：轮流进行核心互动", "第三步：分享一句发现并收尾"];
      document.getElementById("edit-steps").value = stepsArr.join("\n");
      document.getElementById("edit-ending").value = activity.endingCondition || "玩满三轮或到达约定时间即停。";
      document.getElementById("edit-benefits").value = activity.benefits || "轻松开口互动，放下手机。";
      document.getElementById("edit-drawbacks").value = activity.drawbacks || "需先征得在场同伴同意。";
      document.getElementById("edit-risks").value = activity.risksAndExit || "允许随时旁观或跳过，注意周边环境安全。";
      document.getElementById("edit-fallback").value = activity.fallback || "条件受限时改为口头简版交流。";

      els.editorBackdrop.hidden = false;
      document.getElementById("edit-title").focus();
    }

    /**
     * 关闭改编/编辑模态框并还原焦点。
     * @returns {void}
     */
    function closeEditorModal() {
      els.editorBackdrop.hidden = true;
      if (uiState.lastFocusedBeforeModal && typeof uiState.lastFocusedBeforeModal.focus === "function") {
        uiState.lastFocusedBeforeModal.focus();
      }
    }

    /**
     * 初始化静态下拉框与多选框字典。
     * @returns {void}
     */
    function populateStaticOptions() {
      YXData.VENUES.forEach(function (v) {
        els.selectVenue.appendChild(createEl("option", { value: v.id }, v.label));
      });

      const makeCheckPill = function (name, val, label) {
        const cb = createEl("input", { type: "checkbox", name: name, value: val });
        return createEl("label", { className: "check-pill" }, [cb, createEl("span", null, label)]);
      };

      YXData.ITEMS.forEach(function (it) {
        const pill = makeCheckPill("filter-item", it.id, it.label);
        pill.querySelector("input").addEventListener("change", function () {
          uiState.batchIndex = 0;
          renderNowPanel();
        });
        els.customItemsCheckboxes.appendChild(pill);
      });

      const editScenesWrap = document.getElementById("edit-compatible-scenes");
      YXData.SCENES.forEach(function (sc) {
        editScenesWrap.appendChild(makeCheckPill("edit-scene", sc.id, sc.label));
      });

      const editVenuesWrap = document.getElementById("edit-venues-checkboxes");
      YXData.VENUES.forEach(function (v) {
        editVenuesWrap.appendChild(makeCheckPill("edit-venue", v.id, v.label));
      });

      const editItemsWrap = document.getElementById("edit-items-checkboxes");
      YXData.ITEMS.forEach(function (it) {
        editItemsWrap.appendChild(makeCheckPill("edit-item", it.id, it.label));
      });
    }

    /**
     * 绑定全部表单、按钮、快捷键与模态框焦点环。
     * @returns {void}
     */
    function bindEvents() {
      // 顶部 Tab 切换与左右方向键无障碍支持
      els.tabButtons.forEach(function (btn, idx) {
        btn.addEventListener("click", function () {
          switchTab(btn.dataset.tab);
        });
        btn.addEventListener("keydown", function (ev) {
          if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
            ev.preventDefault();
            const nextIdx =
              ev.key === "ArrowRight"
                ? (idx + 1) % els.tabButtons.length
                : (idx - 1 + els.tabButtons.length) % els.tabButtons.length;
            els.tabButtons[nextIdx].focus();
            switchTab(els.tabButtons[nextIdx].dataset.tab);
          }
        });
      });

      // 顶栏四张主打卡快捷直达
      Array.from(document.querySelectorAll("[data-quick-card]")).forEach(function (chip) {
        chip.addEventListener("click", function (ev) {
          const act = store.getActivityById(chip.dataset.quickCard);
          if (act) {
            openDetailModal(act, { trigger: ev.currentTarget });
          }
        });
      });

      // 首页筛选实时联动
      [
        els.inputPeople,
        els.inputMinutes,
        els.inputChildAge,
        els.selectVenue,
        els.inputBudget,
        els.selectNoise,
        els.selectPrep,
        els.checkVenueConfirmed,
        els.checkBookingConfirmed
      ].forEach(function (ctrl) {
        ctrl.addEventListener("input", function () {
          uiState.batchIndex = 0;
          renderNowPanel();
        });
        ctrl.addEventListener("change", function () {
          uiState.batchIndex = 0;
          renderNowPanel();
        });
      });

      els.selectItemMode.addEventListener("change", function () {
        els.customItemsCheckboxes.hidden = els.selectItemMode.value !== "custom";
        uiState.batchIndex = 0;
        renderNowPanel();
      });

      Array.from(document.querySelectorAll("[data-set-minutes]")).forEach(function (btn) {
        btn.addEventListener("click", function () {
          els.inputMinutes.value = btn.dataset.setMinutes;
          uiState.batchIndex = 0;
          renderNowPanel();
        });
      });

      els.btnResetFilters.addEventListener("click", function () {
        uiState.scene = "friends";
        uiState.playStyles = [];
        uiState.batchIndex = 0;
        uiState.showAllMatches = false;
        els.inputPeople.value = "4";
        els.inputMinutes.value = "15";
        els.inputChildAge.value = "";
        els.selectVenue.value = "any";
        els.inputBudget.value = "";
        els.selectNoise.value = "";
        els.selectPrep.value = "any";
        els.selectItemMode.value = "any";
        els.customItemsCheckboxes.hidden = true;
        Array.from(els.customItemsCheckboxes.querySelectorAll("input")).forEach(function (cb) {
          cb.checked = false;
        });
        els.checkVenueConfirmed.checked = false;
        els.checkBookingConfirmed.checked = false;
        renderSceneSelector();
        renderHomePlayStylePills();
        renderNowPanel();
        showToast("已恢复默认筛选条件");
      });

      els.btnNextBatch.addEventListener("click", function () {
        uiState.batchIndex += 1;
        renderNowPanel();
      });

      els.btnToggleAllMatches.addEventListener("click", function () {
        uiState.showAllMatches = !uiState.showAllMatches;
        renderNowPanel();
      });

      // 玩一下午场景筛选
      els.afternoonSceneSelect.addEventListener("change", function () {
        uiState.afternoonScene = els.afternoonSceneSelect.value;
        renderAfternoonPanel();
      });

      // 接着玩场次保存与快捷状态
      els.sessionEditorForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        saveActiveSessionForm(null);
      });
      document.getElementById("btn-session-mark-done").addEventListener("click", function () {
        saveActiveSessionForm("completed");
      });
      document.getElementById("btn-session-end-early").addEventListener("click", function () {
        saveActiveSessionForm("ended_early");
      });
      document.getElementById("btn-close-session-editor").addEventListener("click", function () {
        uiState.activeSessionId = null;
        renderContinuePanel();
      });
      document.getElementById("btn-session-view-snapshot").addEventListener("click", function (ev) {
        const sid = els.sessionIdField.value;
        const sess = store.getStateSnapshot().sessions.find(function (s) {
          return s.sessionId === sid;
        });
        if (sess && sess.ruleSnapshot) {
          openDetailModal(sess.ruleSnapshot, {
            trigger: ev.currentTarget,
            isSnapshot: true,
            preferredTier: sess.selectedTier
          });
        }
      });
      document.getElementById("btn-session-copy-invite").addEventListener("click", function () {
        const sid = els.sessionIdField.value;
        const sess = store.getStateSnapshot().sessions.find(function (s) {
          return s.sessionId === sid;
        });
        if (sess && sess.ruleSnapshot) {
          const invite = YXRecommend.buildInviteShareText(sess.ruleSnapshot, {
            tierKey: sess.selectedTier
          });
          copyTextSafe(invite).then(function () {
            showToast("已复制公开邀请（不含本场比分、参与者与私人备注）");
          });
        }
      });

      // 我的玩法：一句话灵感草稿
      els.draftForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        const res = store.createInspirationDraft({
          title: els.draftTitle.value,
          ideaNote: els.draftIdea.value,
          primaryScene: els.draftScene.value
        });
        if (!res.ok) {
          els.draftFormError.textContent = res.error || "请填写灵感标题与想法";
          els.draftFormError.hidden = false;
          return;
        }
        els.draftFormError.hidden = true;
        els.draftTitle.value = "";
        els.draftIdea.value = "";
        refreshNavBadges();
        renderMinePanel();
        showToast("灵感已存入草稿箱（补全限制后即可参与推荐）");
      });

      // JSON 备份导出与恢复
      const setBackupAlert = function (isOk, msg) {
        els.backupFeedback.className = "alert-box " + (isOk ? "alert-success" : "alert-error");
        els.backupFeedback.textContent = msg;
        els.backupFeedback.hidden = false;
      };

      els.btnExportBackup.addEventListener("click", function () {
        const json = store.exportBackupJson();
        els.backupTextarea.value = json;
        try {
          const blob = new Blob([json], { type: "application/json;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "游戏人间备份_" + new Date().toISOString().slice(0, 10) + ".json";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
          setBackupAlert(true, "已导出 JSON 备份文件，同时已将最新备份文本填入下方文本框。");
        } catch (_err) {
          setBackupAlert(true, "已在下方文本框生成完整备份 JSON，请全选复制保存。");
        }
      });

      els.btnFillExportText.addEventListener("click", function () {
        els.backupTextarea.value = store.exportBackupJson();
        setBackupAlert(true, "已生成最新备份 JSON 到文本框。");
      });

      const handleImportRaw = function (rawText) {
        const res = store.importBackupJson(rawText);
        if (!res.ok) {
          setBackupAlert(false, res.error || "备份校验未通过，原有数据已完整保留。");
          return;
        }
        const ad = res.added;
        refreshNavBadges();
        rerenderCurrentTab();
        setBackupAlert(
          true,
          "备份校验通过并去重合并完成：新增收藏 " +
            ad.favorites +
            " 项、个人玩法 " +
            ad.customActivities +
            " 项、玩过记录 " +
            ad.playLogs +
            " 条、续玩场次 " +
            ad.sessions +
            " 场。"
        );
      };

      els.btnImportFromText.addEventListener("click", function () {
        handleImportRaw(els.backupTextarea.value);
      });

      els.labelImportFile.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          els.inputImportFile.click();
        }
      });

      els.inputImportFile.addEventListener("change", function () {
        const file = els.inputImportFile.files && els.inputImportFile.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          const txt = typeof reader.result === "string" ? reader.result : "";
          els.backupTextarea.value = txt;
          handleImportRaw(txt);
          els.inputImportFile.value = "";
        };
        reader.onerror = function () {
          setBackupAlert(false, "读取备份文件失败，原有本地数据未受影响。");
        };
        reader.readAsText(file, "utf-8");
      });

      // 全部 48 项检索联动
      [els.libraryKeyword, els.libraryKindFilter, els.librarySceneFilter].forEach(function (ctrl) {
        ctrl.addEventListener("input", renderLibraryPanel);
        ctrl.addEventListener("change", renderLibraryPanel);
      });

      // 模态框关闭与纸卡展开切换
      els.btnCloseDetail.addEventListener("click", function () {
        closeDetailModal(true);
      });
      els.detailBackdrop.addEventListener("click", function (ev) {
        if (ev.target === els.detailBackdrop) {
          closeDetailModal(true);
        }
      });
      els.btnDetailPaperMode.addEventListener("click", function () {
        uiState.detailPaperMode = !uiState.detailPaperMode;
        els.detailModal.classList.toggle("is-paper-mode", uiState.detailPaperMode);
        els.btnDetailPaperMode.textContent = uiState.detailPaperMode ? "退出纸卡全展开" : "纸卡全展开模式";
        Array.from(els.detailBody.querySelectorAll("details.round-accordion")).forEach(function (d, idx) {
          d.open = uiState.detailPaperMode ? true : idx === 0;
        });
      });

      // 改编与编辑保存表单
      els.btnCloseEditor.addEventListener("click", closeEditorModal);
      els.btnCancelEditor.addEventListener("click", closeEditorModal);
      els.editorBackdrop.addEventListener("click", function (ev) {
        if (ev.target === els.editorBackdrop) {
          closeEditorModal();
        }
      });

      els.editorForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        const mode = els.editModeField.value;
        const targetId = els.editTargetIdField.value;

        const checkedScenes = Array.from(
          document.querySelectorAll('#edit-compatible-scenes input[type="checkbox"]:checked')
        ).map(function (c) { return c.value; });
        const checkedVenues = Array.from(
          document.querySelectorAll('#edit-venues-checkboxes input[type="checkbox"]:checked')
        ).map(function (c) { return c.value; });
        const checkedItems = Array.from(
          document.querySelectorAll('#edit-items-checkboxes input[type="checkbox"]:checked')
        ).map(function (c) { return c.value; });

        const stepsLines = document
          .getElementById("edit-steps")
          .value.split(/\r?\n/)
          .map(function (s) { return s.trim(); })
          .filter(Boolean);

        const minP = Number(document.getElementById("edit-min-players").value);
        const maxP = Number(document.getElementById("edit-max-players").value);

        const patch = {
          title: document.getElementById("edit-title").value,
          subtitle: document.getElementById("edit-subtitle").value,
          primaryScene: document.getElementById("edit-primary-scene").value,
          compatibleScenes: checkedScenes,
          venues: checkedVenues,
          players: { min: minP, max: maxP, optimal: [minP, maxP] },
          minAge: Number(document.getElementById("edit-min-age").value),
          prepMinutes: Number(document.getElementById("edit-prep-min").value),
          minPlayMinutes: Number(document.getElementById("edit-min-play").value),
          regularPlayMinutes: Number(document.getElementById("edit-reg-play").value),
          costMin: Number(document.getElementById("edit-cost-min").value),
          costMax: Number(document.getElementById("edit-cost-max").value),
          costUnknown: document.getElementById("edit-cost-unknown").checked,
          noiseLevel: document.getElementById("edit-noise").value,
          requiredItems: checkedItems,
          openingLine: document.getElementById("edit-opening").value,
          steps: stepsLines,
          endingCondition: document.getElementById("edit-ending").value,
          benefits: document.getElementById("edit-benefits").value,
          drawbacks: document.getElementById("edit-drawbacks").value,
          risksAndExit: document.getElementById("edit-risks").value,
          fallback: document.getElementById("edit-fallback").value
        };

        const res =
          mode === "adapt"
            ? store.adaptActivity(targetId, patch)
            : store.updateCustomActivity(targetId, patch, { publishDraft: true });

        if (!res.ok) {
          els.editorErrorBox.textContent = res.error || "校验未通过，请补全必填限制。";
          els.editorErrorBox.hidden = false;
          return;
        }

        els.editorErrorBox.hidden = true;
        closeEditorModal();
        refreshNavBadges();
        rerenderCurrentTab();
        showToast(
          mode === "adapt"
            ? "已保存改编卡《" + res.activity.title + "》（原卡保持不变）"
            : "已保存《" + res.activity.title + "》（v" + res.activity.version + "）"
        );
      });

      // 全局键盘快捷键：Escape 关闭弹窗 + Tab 焦点环保护
      document.addEventListener("keydown", function (ev) {
        const activeModal = !els.editorBackdrop.hidden
          ? els.editorModal
          : !els.detailBackdrop.hidden
            ? els.detailModal
            : null;
        if (!activeModal) return;

        if (ev.key === "Escape") {
          ev.preventDefault();
          if (!els.editorBackdrop.hidden) {
            closeEditorModal();
          } else {
            closeDetailModal(true);
          }
          return;
        }

        if (ev.key === "Tab") {
          const focusables = Array.from(
            activeModal.querySelectorAll(
              'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
            )
          ).filter(function (el) {
            return el.offsetParent !== null;
          });
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (ev.shiftKey && document.activeElement === first) {
            ev.preventDefault();
            last.focus();
          } else if (!ev.shiftKey && document.activeElement === last) {
            ev.preventDefault();
            first.focus();
          }
        }
      });

      // 支持 URL #roll / #postcard / #harbour / #letters 锚点直达四张主打卡
      const checkHashAnchor = function () {
        const mappedId = ANCHOR_TO_ID[window.location.hash];
        if (mappedId) {
          const act = store.getActivityById(mappedId);
          if (act) {
            openDetailModal(act, {});
          }
        }
      };
      window.addEventListener("hashchange", checkHashAnchor);
      checkHashAnchor();
    }

    populateStaticOptions();
    refreshStorageBanner();
    refreshNavBadges();
    renderSceneSelector();
    renderHomePlayStylePills();
    bindEvents();
    renderNowPanel();

    return {
      store: store,
      uiState: uiState,
      switchTab: switchTab,
      openDetailModal: openDetailModal,
      closeDetailModal: closeDetailModal,
      openEditorModal: openEditorModal,
      closeEditorModal: closeEditorModal
    };
  }

  if (typeof document !== "undefined") {
    const browserGlobal = typeof window !== "undefined" ? window : globalThis;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        browserGlobal.YXAppInstance = initBrowserApp();
      });
    } else {
      browserGlobal.YXAppInstance = initBrowserApp();
    }
  }

  return {
    createEl: createEl,
    clearNode: clearNode,
    copyTextSafe: copyTextSafe,
    buildTutorialCallout: buildTutorialCallout,
    initBrowserApp: initBrowserApp
  };
});
