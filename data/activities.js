/**
 * @fileoverview 游戏人间内置只读活动库（32 项日常活动 + 16 项长局活动 = 48 项）与 3 项现成带玩安排。
 * 采用 UMD 普通脚本加载，支持双击 file:// 直接运行（无需 fetch）及 Node CommonJS 测试加载。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.YXData = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /**
   * 递归冻结对象，确保内置只读活动库在运行期与改编操作中绝不被意外篡改。
   * @template T
   * @param {T} obj 待冻结对象
   * @returns {T} 深度冻结后的对象
   */
  function deepFreeze(obj) {
    if (obj && typeof obj === "object" && !Object.isFrozen(obj)) {
      Object.freeze(obj);
      Object.keys(obj).forEach(function (key) {
        deepFreeze(obj[key]);
      });
    }
    return obj;
  }

  /** 四大主场景元数据 */
  const SCENES = [
    { id: "solo", label: "独处", desc: "一个人换换脑子，散步或桌面静心", defaultPeople: 1 },
    { id: "family", label: "亲子", desc: "大人孩子都在场，兼顾年龄与安全", defaultPeople: 3 },
    { id: "friends", label: "朋友", desc: "三五好友聚会、等位或周末约玩", defaultPeople: 4 },
    { id: "business", label: "商务", desc: "会前破冰与团队热身，得体不尴尬", defaultPeople: 6 }
  ];

  /** 四类长局偏好元数据（玩一下午） */
  const PLAY_STYLES = [
    { id: "compete", label: "认真比一场", shortLabel: "对抗", desc: "有分队、有策略、有翻盘机会的友好较量" },
    { id: "explore", label: "边走边探索", shortLabel: "探索", desc: "在公园、街巷或绿道里慢步发现细节" },
    { id: "cocreate", label: "一起做件事", shortLabel: "共创", desc: "分工搭一座纸城、拍一段短片或共守码头" },
    { id: "serial", label: "下回接着玩", shortLabel: "连载", desc: "分四次或四季持续推进，留下共同纪念品" }
  ];

  /** 场地字典 */
  const VENUES = [
    { id: "dining_table", label: "餐桌 / 等菜位" },
    { id: "flat_table", label: "平桌 / 桌面" },
    { id: "home", label: "居家 / 客厅" },
    { id: "indoor", label: "室内公共空间" },
    { id: "meeting_room", label: "会议室 / 会前空间" },
    { id: "walkway", label: "白天步行道 / 街巷" },
    { id: "park", label: "公园 / 步行园区" },
    { id: "lawn", label: "空草地 / 获准空场" },
    { id: "outdoor", label: "户外开阔处" },
    { id: "park_water", label: "开放运营公园水域" },
    { id: "indoor_court", label: "球馆 / 室内场馆" },
    { id: "bowling_alley", label: "保龄球馆" },
    { id: "greenway", label: "许可骑行绿道" }
  ];

  /** 手边物品字典（含中文别名供灵活匹配） */
  const ITEMS = [
    { id: "poker", label: "扑克牌", aliases: ["扑克", "纸牌", "有牌", "牌"] },
    { id: "pen_paper", label: "纸笔", aliases: ["纸和笔", "本子", "画本", "笔"] },
    { id: "paper", label: "纸张 / A4废纸", aliases: ["纸", "折纸", "A4纸"] },
    { id: "phone_camera", label: "手机（拍照/计时）", aliases: ["手机", "相机"] },
    { id: "household", label: "家用小物 / 玩偶", aliases: ["玩偶", "手电", "家用物件", "家什"] },
    { id: "envelopes", label: "信封与文件夹", aliases: ["信封", "文件夹"] },
    { id: "craft_tape_toycar", label: "胶带与玩具小车", aliases: ["胶带", "玩具车", "小车"] },
    { id: "jigsaw", label: "盒装拼图", aliases: ["拼图"] },
    { id: "softball_cones", label: "软球与标志碟（或卷袜）", aliases: ["软球", "标志碟", "滚球", "卷袜"] },
    { id: "frisbee", label: "软飞盘", aliases: ["飞盘", "软盘"] },
    { id: "badminton", label: "羽毛球拍与球", aliases: ["羽毛球", "羽球拍"] },
    { id: "pingpong", label: "乒乓球拍与球", aliases: ["乒乓球", "乒乓拍"] },
    { id: "bicycle_helmet", label: "自行车与合身头盔", aliases: ["自行车", "单车", "头盔"] }
  ];

  /** 音量等级（从静到闹） */
  const NOISE_LEVELS = [
    { id: "silent", label: "静音（不说话可玩）", rank: 0 },
    { id: "quiet", label: "轻声（不影响邻桌）", rank: 1 },
    { id: "normal", label: "常规交谈", rank: 2 },
    { id: "lively", label: "热闹欢呼（户外/独立空间）", rank: 3 }
  ];

  /** 说明书 2.5 给带玩者的三个现成安排 */
  const FACILITATOR_SCHEDULES = [
    {
      id: "sched-two-families-park",
      agreement: "两家人，4 大 4 小，最小 7 岁，公园 2 小时",
      scene: "family",
      people: 8,
      minChildAge: 7,
      totalMinutes: 120,
      linkedActivityIds: ["long-missing-postcard"],
      transferNote: "同园区内定点集合，14:35 回集合点交换题卡并补水休息 10 分钟，无需跨场馆转场。",
      planSummary: "14:00 开始《失踪的明信片》完整场（120 分钟），14:35 交换题卡，15:20 回集合点核对与定格表演，16:00 带走六张手绘明信片纪念册。",
      timeline: [
        { time: "14:00–14:10", task: "划定步行园区清晰边界，分两队（每队 2 大 2 小，确保成人全程陪同），约定返回时间" },
        { time: "14:10–14:35", task: "各队找三处固定景物画局部图与谜面，另折好一句方位提示" },
        { time: "14:35–14:45", task: "回集合点交换题卡、喝水休息" },
        { time: "14:45–15:20", task: "步行寻访原址，补画周边细节" },
        { time: "15:20–15:45", task: "核对计分，续写百年后来信并演定格画面" },
        { time: "15:45–16:00", task: "选展览标题与封面，整理带走六张卡" }
      ],
      participation: "大人负责边界导航、时间把控与安全照看；孩子负责捕捉细节、画局部图与设计定格动作。",
      groupCostText: "纸笔自备 0 元；若临时添置纸笔整组估 2–10 元（免费开放公园，交通餐饮另计）。",
      costMin: 0,
      costMax: 10,
      billingCycle: "per_session",
      fallbackWhenChanged: "到场才发现园区太大或体力吃紧，就缩到一处视野清楚的庭院，改为每队出两题，切换 90 分钟精简场。"
    },
    {
      id: "sched-six-friends-saturday",
      agreement: "六个朋友，周六下午 3 小时，附近有室内桌位",
      scene: "friends",
      people: 6,
      minChildAge: null,
      totalMinutes: 180,
      linkedActivityIds: ["long-lawn-bowls-league", "long-tidal-harbour"],
      transferNote: "15:30–15:45 预留 15 分钟从户外草地步行转场至附近室内桌位，洗手补水后再开第二场。",
      planSummary: "14:00《草地滚球联赛》完整场（90 分钟），15:30 转场休息 15 分钟，15:45《潮汐码头》精简场（75 分钟），17:00 准时收尾。",
      timeline: [
        { time: "14:00–15:30", task: "户外空草地进行《草地滚球联赛》完整场（热身场、封港场、预言场三轮较量）" },
        { time: "15:30–15:45", task: "收拾器材，步行转场至附近室内平桌座位，休息补水 15 分钟" },
        { time: "15:45–17:00", task: "围桌进行《潮汐码头》精简场（75 分钟，三轮竞拍船货与合筑堤坝）" }
      ],
      participation: "上半场每人轮流贴地滚球并参与封港、押注落点；下半场每轮轮换出价代表与纸面记账员，无人闲置。",
      groupCostText: "器材自备 0 元；两项器材全买整组估 25–75 元（软球标志碟 20–60 元 + 扑克纸笔 5–15 元），室内茶水或桌位费另核。",
      costMin: 0,
      costMax: 75,
      billingCycle: "per_session",
      fallbackWhenChanged: "遇到下雨直接取消草地滚球，进室内玩 105 分钟《潮汐码头》完整场，余下 75 分钟复盘闲聊。"
    },
    {
      id: "sched-two-companions-weekly",
      agreement: "两位同伴带两个孩子，最小 5 岁，每周 1 小时（共四周）",
      scene: "family",
      people: 4,
      minChildAge: 5,
      totalMinutes: 240,
      perSessionMinutes: 60,
      sessionsCount: 4,
      linkedActivityIds: ["long-weekend-post-office"],
      transferNote: "每周固定同一熟悉小公园或家中客厅，单次无需跨区奔波；每次结束封存信封放入同一个文件夹。",
      planSummary: "《周末邮局》每次采用 60 分钟精简场，连续四周依次留下：求助信、住所图与路线、旅行目击记录、家庭小报。四次共 4 小时。",
      timeline: [
        { time: "第 1 周（60 分钟）", task: "第一封找怪事：找像别的东西的物件画下来，写求助信投进二号信封" },
        { time: "第 2 周（60 分钟）", task: "第二封造一个家：拆信搭住所，画下结构并寄出路线图" },
        { time: "第 3 周（60 分钟）", task: "第三封让它出门：按图散步或模拟旅行，加一个奇妙意外，寄出目击记录" },
        { time: "第 4 周（60 分钟）", task: "第四封出报纸：把四次画作与来信折成家庭小报，起名并在末页留新居民来信" }
      ],
      participation: "每次轮换邮差、画师和编辑；5 岁孩子可画图或口述故事走向，成人负责代写文字与户外陪同。",
      groupCostText: "纸笔信封自备 0 元；新购四个信封、纸笔与文件夹整季四次合计估 5–20 元（整季总上限 20 元，非单次叠加）。",
      costMin: 0,
      costMax: 20,
      billingCycle: "full_series",
      fallbackWhenChanged: "某周有人缺席就保留上一封的一句话摘要，顺延一周或由同伴代读上期来信；雨天改在客厅让玩具当居民。"
    }
  ];

  /**
   * 构造标准单次/整组费用对象辅助函数
   * @param {Object} partial 费用部分字段
   * @returns {Object} 完整规范化费用契约
   */
  function makeCost(partial) {
    return Object.assign(
      {
        groupFixed: { min: 0, max: 0, unknown: false },
        perPerson: { min: 0, max: 0, unknown: false },
        unitRental: {
          min: 0,
          max: 0,
          unknown: false,
          capacity: null,
          billingPeriodMinutes: null,
          periods: 1,
          unitLabel: ""
        },
        deposit: { min: 0, max: 0, unknown: false, note: "无押金" },
        purchase: { min: 0, max: 0, unknown: false, optionalWhenOwned: true, note: "无需购置器材" },
        billingCycle: "per_session",
        seriesTotalSessions: 1,
        basis: "按整组单次人民币设计估算，常用自备物品计 0 元，交通餐饮另计。"
      },
      partial
    );
  }

  /** 32 项日常活动（四大主场景各 8 项） */
  const DAILY_ACTIVITIES = [
    // ==================== 独处（8 项） ====================
    {
      id: "solo-one-color-walk",
      version: "1.0.0",
      kind: "daily",
      title: "一色散步",
      subtitle: "一个人也值得出门",
      categoryTag: "散步观察",
      primaryScene: "solo",
      compatibleScenes: ["solo", "friends"],
      venues: ["walkway", "park", "outdoor"],
      players: { min: 1, max: 2, optimal: [1, 1] },
      minAge: 10,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 15,
      regularPlayMinutes: 15,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: ["phone_camera"],
      venueChecks: [],
      cost: makeCost({
        basis: "公共步行道徒步观察 0 元，手机拍照可选，无需任何购置。"
      }),
      openingLine: "今天这条街上，哪三样东西是同一种蓝？",
      steps: [
        "选定一种今天想找的颜色（如松针绿、邮筒绿或砖红），沿熟悉的白天步行路线慢走五分钟。",
        "找到三样材质完全不同的同色物件（例如涂漆铁栏、落叶、帆布篷），停在人行道安全处再观察或记下。",
        "回程在心里给这三样物件取一个共同展览标题，时间到即收步结束。"
      ],
      endingCondition: "集齐三样同色异质物件并取好标题，或满 15 分钟即结束。",
      benefits: "走过上百遍的熟路也能立刻看出新层次，大脑从琐事切回感官。",
      drawbacks: "阴雨天或天黑后色彩辨识度下降，可选范围变少。",
      risksAndExit: "过马路与上下台阶时立即停止找物；避开他人正脸、车牌与私人住宅门牌；疲惫随时返程。",
      prepChecklist: ["穿舒适步行鞋，选择白天视线清楚的人行步道"],
      fallback: "下雨天不出门，改在家里找三种表面纹理完全不同的物件（如粗陶、磨砂玻璃、编织布）。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "solo-sound-map",
      version: "1.0.0",
      kind: "daily",
      title: "声音地图",
      subtitle: "闭眼五分钟重画四周",
      categoryTag: "感官记录",
      primaryScene: "solo",
      compatibleScenes: ["solo", "family"],
      venues: ["park", "home", "walkway", "outdoor"],
      players: { min: 1, max: 4, optimal: [1, 1] },
      minAge: 6,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 10,
      regularPlayMinutes: 15,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 6, unknown: false, optionalWhenOwned: true, note: "自备纸笔 0 元，临时买便签本与笔估 2–6 元" },
        basis: "自备便签纸笔 0 元，临时便利店购买纸笔整组估 2–6 元。"
      }),
      openingLine: "如果把眼睛先借给风，我周围五个方向正在发生什么？",
      steps: [
        "在安全的公园长椅或自家窗边坐稳，在纸正中画一个代表自己的小叉。",
        "安静听三分钟，按声音传来的方位在纸上用波浪、圆点或短线标出至少五种远近声响。",
        "给距离最远和最轻的两种声音各写一个拟声词，折好纸页收起。"
      ],
      endingCondition: "标满五种不同方位或质感的声音，或满 10–15 分钟即停。",
      benefits: "迅速平复焦躁思绪，练出对空间层次的敏锐听觉。",
      drawbacks: "紧邻主干道时低频车流声容易盖住细微自然声。",
      risksAndExit: "必须坐稳在远离车道与水岸的安全座位上再闭眼；绝不记录他人私人谈话内容。",
      prepChecklist: ["一张巴掌大的纸和一支笔", "一处稳妥不挡路的长椅或窗台"],
      fallback: "手边没纸笔时，改用双手十指计数，听满五种不同节奏的自然或环境声即通关。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "solo-ten-min-sketch",
      version: "1.0.0",
      kind: "daily",
      title: "十分钟速写",
      subtitle: "不带橡皮的一笔轮廓",
      categoryTag: "动静手账",
      primaryScene: "solo",
      compatibleScenes: ["solo", "friends"],
      venues: ["flat_table", "home", "park", "dining_table"],
      players: { min: 1, max: 4, optimal: [1, 2] },
      minAge: 7,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 1,
      minPlayMinutes: 10,
      regularPlayMinutes: 15,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 8, unknown: false, optionalWhenOwned: true, note: "自备纸笔 0 元，临时买笔本估 2–8 元" },
        basis: "自备纸笔 0 元，无需专业画材。"
      }),
      openingLine: "不用画得像，只把眼前这只杯子的折角和影子留下来。",
      steps: [
        "挑一件眼前三米内的静物（茶杯、钥匙串或盆栽一角），收起橡皮。",
        "前五分钟眼睛多看物件少看纸，用连续不断的线条勾出外轮廓。",
        "后五分钟只涂三块最暗的阴影面，写上日期和一句此刻心情。"
      ],
      endingCondition: "完成轮廓与三块阴影并签上日期，十分钟即收笔。",
      benefits: "彻底放下“画不好看”的包袱，十来分钟就有一张亲手留下的纪念页。",
      drawbacks: "站立无支撑时不好下笔，需要桌面或硬壳本垫底。",
      risksAndExit: "只画公共静物或自己的物品，不对着陌生人凝视写生以免引起不适。",
      prepChecklist: ["任意纸张或硬面本", "一支顺手的圆珠笔或水笔（无需橡皮）"],
      fallback: "不想画具象物品时，改画十条互不交叉但尽量贴近的慢速平行曲线。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "solo-wordless-photo-diary",
      version: "1.0.0",
      kind: "daily",
      title: "无字摄影日记",
      subtitle: "五张局部拼一段下午",
      categoryTag: "散步观察",
      primaryScene: "solo",
      compatibleScenes: ["solo"],
      venues: ["walkway", "park", "home", "outdoor"],
      players: { min: 1, max: 1, optimal: [1, 1] },
      minAge: 10,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 15,
      regularPlayMinutes: 25,
      advanceBookingRequired: false,
      requiredItems: ["phone_camera"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        basis: "使用随身自备手机拍摄 0 元，不冲印无额外支出。"
      }),
      openingLine: "不拍全景、不拍文字，只靠五张光影局部能讲完今天下午吗？",
      steps: [
        "定一个微小线索（如“阳光落下的边缘”或“圆弧形的东西”），只拍局部特写。",
        "散步途中停稳脚步拍满五张，主动避开任何文字招牌和人物面孔。",
        "在相册里把五张图按起承转合排好顺序，选一张设为今日收藏。"
      ],
      endingCondition: "拍满并排好五张无字局部照片即结束。",
      benefits: "把随手刷手机变成有主题的取景，留下干净耐看的私人视觉日记。",
      drawbacks: "手机电量不足或光线过暗时体验受限。",
      risksAndExit: "必须停在路侧安全区域再举手机取景，严禁边走边看屏幕；不拍他人肖像、车牌及禁拍场所。",
      prepChecklist: ["确保手机有余电与存储空间"],
      fallback: "手机没电时改做“眨眼快门”：选三处好看的光影凝视五秒，在脑海里记住构图。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "solo-solitaire",
      version: "1.0.0",
      kind: "daily",
      title: "纸牌接龙",
      subtitle: "一副牌的安静推演",
      categoryTag: "桌面推理",
      primaryScene: "solo",
      compatibleScenes: ["solo"],
      venues: ["flat_table", "home", "indoor"],
      players: { min: 1, max: 1, optimal: [1, 1] },
      minAge: 8,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 2,
      minPlayMinutes: 10,
      regularPlayMinutes: 20,
      advanceBookingRequired: false,
      requiredItems: ["poker"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 5, max: 15, unknown: false, optionalWhenOwned: true, note: "自备扑克 0 元，临时买一副估 5–15 元" },
        basis: "自备扑克 0 元；便利店临时购置标准扑克一副估 5–15 元。"
      }),
      openingLine: "洗匀这副牌，看看这一局能不能把四门花色都送回A位？",
      steps: [
        "去掉大小王，洗匀后从左到右发七列（第 1 列 1 张至第 7 列 7 张），每列仅最末一张翻面。",
        "按红黑交替、点数递减移动明牌，腾出的空列可放 K，A 至 K 按同花色收回上方四个归位区。",
        "余牌堆每次翻一张支援桌面，全部归位通关或余牌翻完两轮无路可走即收牌。"
      ],
      endingCondition: "四花色全部归位获胜，或余牌循环两遍仍无法移动时结算剩余明牌数。",
      benefits: "不看电子屏幕也能立刻进入专注心流，洗牌理牌手感解压。",
      drawbacks: "需要大约半张餐桌的平整台面，有风的户外不宜展开。",
      risksAndExit: "纯单人桌面益智，无赌注；桌面空间窄时可改玩五列精简排法，随时收拢即可停。",
      prepChecklist: ["一副去掉大小王的 52 张扑克牌", "一块约 60×40 厘米平整桌面"],
      fallback: "桌面太小摆不开七列时，只抽黑桃红桃两门花色共 26 张玩四列迷你接龙。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "solo-sudoku",
      version: "1.0.0",
      kind: "daily",
      title: "数独",
      subtitle: "在格子里把逻辑理顺",
      categoryTag: "桌面推理",
      primaryScene: "solo",
      compatibleScenes: ["solo"],
      venues: ["flat_table", "home", "dining_table", "indoor"],
      players: { min: 1, max: 1, optimal: [1, 1] },
      minAge: 8,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 1,
      minPlayMinutes: 10,
      regularPlayMinutes: 25,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 5, max: 15, unknown: false, optionalWhenOwned: true, note: "自备纸笔或题册 0 元，买数独小册估 5–15 元" },
        basis: "自备纸笔自绘六宫格或既有题册 0 元，书报亭购题册估 5–15 元。"
      }),
      openingLine: "先找只缺一两个数字的那一行，像抽线头一样把整张格解开。",
      steps: [
        "打开一页数独题（或手画 6×6 六宫格请同伴/自己按对称法留 12 个已知数）。",
        "先扫描已知数最多的行、列和宫，把唯一确定的数字填进去，候选数用小字记在格角。",
        "填满核对每行、每列、每宫均无重复，或到点折角留待下次续解。"
      ],
      endingCondition: "全格填满无冲突通关，或到达可用时长折角收起。",
      benefits: "推理链条清晰，解出卡点瞬间有踏实的成就感，随时可停可续。",
      drawbacks: "高难题型在嘈杂环境下容易记混候选数。",
      risksAndExit: "用眼连续二十分钟注意抬头远眺；卡住超过五分钟直接换入门题或休息。",
      prepChecklist: ["数独题纸或空白方格纸", "铅笔或水笔"],
      fallback: "没有现成数独题时，手画 4×4 四宫格，用 1–4 自拟 5 个初始数字玩五分钟速解版。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "solo-origami-mini-expo",
      version: "1.0.0",
      kind: "daily",
      title: "折纸小展",
      subtitle: "三张便签办一场桌面展",
      categoryTag: "动静手账",
      primaryScene: "solo",
      compatibleScenes: ["solo", "family"],
      venues: ["flat_table", "home", "dining_table", "indoor"],
      players: { min: 1, max: 4, optimal: [1, 2] },
      minAge: 5,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 1,
      minPlayMinutes: 12,
      regularPlayMinutes: 20,
      advanceBookingRequired: false,
      requiredItems: ["paper"],
      optionalItems: ["pen_paper"],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 10, unknown: false, optionalWhenOwned: true, note: "用废纸便签 0 元，买方形折纸估 2–10 元" },
        basis: "利用单面废纸、宣传单或便签纸 0 元；购买一包彩纸估 2–10 元。"
      }),
      openingLine: "这三张纸片今天不写备忘录，折成三只小东西排成一排吧。",
      steps: [
        "找三张同样大小的方形纸（长方纸可先对角折齐徒手撕掉多余边条）。",
        "依次折出三种简单立体的造型：例如小纸船、青蛙或立式小屏风，无需剪刀胶水。",
        "在桌面排成有前后远近的一组场景，撕一小条纸写上今日展名摆在前面。"
      ],
      endingCondition: "三件折纸摆好展位并立好展签即完成。",
      benefits: "手指折压纸棱非常安神，做完能直接留在书桌一角当小摆件。",
      drawbacks: "纸张过厚或受潮时折痕不易压平。",
      risksAndExit: "全程徒手折纸不用美工刀，注意纸边勿快速划过指腹；折坏一张可改捏成山石布景。",
      prepChecklist: ["三张方形或长方形废纸/便签纸"],
      fallback: "不会传统折纸造型时，只用折扇法、对折法做三座高低不同的几何纸屏风。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "solo-corner-type-hunt",
      version: "1.0.0",
      kind: "daily",
      title: "街角找字",
      subtitle: "用路牌拼一句今日寄语",
      categoryTag: "散步观察",
      primaryScene: "solo",
      compatibleScenes: ["solo", "friends"],
      venues: ["walkway", "outdoor", "park"],
      players: { min: 1, max: 3, optimal: [1, 2] },
      minAge: 8,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 15,
      regularPlayMinutes: 20,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: ["phone_camera"],
      venueChecks: [],
      cost: makeCost({
        basis: "沿街步行观察公共招牌字样 0 元，无需任何道具。"
      }),
      openingLine: "在走到下一个路口前，我能从不同招牌上集齐“春风得意”四个字吗？",
      steps: [
        "出发前先定一个四字词（如“山高水长”“今日好晴”或节气名）。",
        "沿人行道慢走，从不同店铺招牌、公交站牌或公园导览牌上按顺序找齐这四个字，每块牌最多取一字。",
        "集齐后记住每个字原本的字体风格，时间充裕可再倒序找一组两字词收尾。"
      ],
      endingCondition: "按序集齐四个字，或散步满 15–20 分钟即结束。",
      benefits: "原本平淡的通勤街巷立刻变成巨型字谜场，还能留意到有趣的招牌书法。",
      drawbacks: "纯住宅区或林荫道文字载体较少，需改选含导览牌的街段。",
      risksAndExit: "抬头看招牌前务必先停在人行道安全处，过街斑马线绝不分心找字；不拍私人住宅与路人。",
      prepChecklist: ["选择有公共导览牌或商铺的白天安全人行步道"],
      fallback: "周围汉字较少时，改为按顺序找齐数字 1 到 9（同样每块公共标牌只取一个数字）。",
      sources: [],
      parentId: null,
      isDraft: false
    },

    // ==================== 亲子（8 项） ====================
    {
      id: "family-color-detective",
      version: "1.0.0",
      kind: "daily",
      title: "颜色侦探",
      subtitle: "等菜时随时收",
      categoryTag: "餐桌猜谜",
      primaryScene: "family",
      compatibleScenes: ["family", "friends"],
      venues: ["dining_table", "home", "flat_table", "indoor"],
      players: { min: 2, max: 6, optimal: [2, 5] },
      minAge: 4,
      noiseLevel: "quiet",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 5,
      regularPlayMinutes: 10,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        basis: "零道具口头观察游戏，整组 0 元。"
      }),
      openingLine: "我看到一样黄色的东西，你们能用三个问题猜到吗？",
      steps: [
        "先约定观察范围（如只限本桌和头顶灯具），出题人默选一件大家坐着都能看到的东西并报出颜色。",
        "其他人轮流提问缩小范围（如“能吃吗？”“比杯子大吗？”），出题人只答“是”或“否”，第三问后一起猜。",
        "揭晓后立刻换孩子当出题人主持，玩满三轮或服务员上菜即停。"
      ],
      endingCondition: "玩满三轮，或菜品上桌即自然收场。",
      benefits: "四岁孩子也能轻松当主持人，不用掏手机就能稳住等位十分钟。",
      drawbacks: "大人孩子身高视角不同，需提前把视线盲区排除在外。",
      risksAndExit: "全程不离座、不伸手触碰热汤热盘与餐具刀叉，绝不把邻桌陌生人衣着当作猜谜目标。",
      prepChecklist: ["坐稳后先用手指划定大家都能看见的安全范围"],
      fallback: "颜色太容易猜中时，下一轮改为只报形状（“我看到一样圆圆的东西”）。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "family-plush-lost-found",
      version: "1.0.0",
      kind: "daily",
      title: "玩偶失物招领",
      subtitle: "凭三条特征领回小动物",
      categoryTag: "角色扮演",
      primaryScene: "family",
      compatibleScenes: ["family"],
      venues: ["home", "indoor"],
      players: { min: 2, max: 5, optimal: [2, 4] },
      minAge: 3,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 2,
      minPlayMinutes: 10,
      regularPlayMinutes: 15,
      advanceBookingRequired: false,
      requiredItems: ["household"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        basis: "使用家中现有玩偶或积木小物，整组 0 元。"
      }),
      openingLine: "叮咚，森林失物招领处开门啦！请问你弄丢的朋友长什么样？",
      steps: [
        "在沙发或地毯上摆开 5–8 件家里现有的玩偶或日常小玩具，一人当站长，一人当来认领的客人。",
        "客人不准用手指，必须说出三条外观或触感特征（如“软软的、长耳朵、系着蓝丝带”）和一个它爱去的地方。",
        "站长核对无误后郑重交还，互换角色再玩两轮。"
      ],
      endingCondition: "桌上玩偶被顺利认领完毕或互换两轮角色后结束。",
      benefits: "自然锻炼低龄孩子的形容词表达与观察力，互动温柔有仪式感。",
      drawbacks: "仅适合家中或带了随身小玩具的室内环境。",
      risksAndExit: "只选无尖角、无细小易吞咽零件的大件玩偶；孩子答不出三条时站长可主动提问引导。",
      prepChecklist: ["家中现有的 5–8 个安全毛绒玩偶或大块积木"],
      fallback: "手边没有玩偶时，改用沙发靠垫、水杯、绘本等五件客厅日用品开办“客厅招领处”。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "family-shadow-theater",
      version: "1.0.0",
      kind: "daily",
      title: "影子剧场",
      subtitle: "一束灯光把白墙变舞台",
      categoryTag: "光影共创",
      primaryScene: "family",
      compatibleScenes: ["family", "friends"],
      venues: ["home", "indoor"],
      players: { min: 2, max: 6, optimal: [2, 4] },
      minAge: 4,
      noiseLevel: "quiet",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 2,
      minPlayMinutes: 10,
      regularPlayMinutes: 20,
      advanceBookingRequired: false,
      requiredItems: ["household"],
      optionalItems: ["phone_camera"],
      venueChecks: [],
      cost: makeCost({
        basis: "利用家中台灯或随身手机手电筒加小物件，整组 0 元。"
      }),
      openingLine: "灯一关，墙上出现了一座大山——看看是谁走过来了？",
      steps: [
        "拉上窗帘或调暗顶灯，把台灯或手机电筒平放在桌面照向白墙，留一盏微弱背景灯防磕碰。",
        "先用手掌和漏勺、积木、梳子试出三个奇妙影子（如梳子变栅栏、漏勺变满天星）。",
        "合编一个“出发—遇雨—回家”的三幕一分钟小故事，演完鞠躬谢幕。"
      ],
      endingCondition: "三幕影子故事演完并开灯谢幕即结束。",
      benefits: "普通日用品在墙上放大后充满惊喜，睡前玩能让气氛迅速安静下来。",
      drawbacks: "白天光线太强且无窗帘的空间效果不佳。",
      risksAndExit: "严禁让孩子直视手电强光，光源固定在桌面由成人管控；地面提前收走杂物防绊倒。",
      prepChecklist: ["一面白墙", "固定放置的台灯或手机电筒", "两三样镂空安全日用品"],
      fallback: "光线没法调暗时，改在窗边阳光下用手指和纸片在白纸上投出迷你桌面小影子。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "family-paper-bridge",
      version: "1.0.0",
      kind: "daily",
      title: "纸桥承重",
      subtitle: "折几道褶就能托住一排硬币",
      categoryTag: "动手实验",
      primaryScene: "family",
      compatibleScenes: ["family", "friends", "business"],
      venues: ["flat_table", "home", "dining_table", "meeting_room"],
      players: { min: 2, max: 6, optimal: [2, 4] },
      minAge: 5,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 2,
      minPlayMinutes: 12,
      regularPlayMinutes: 20,
      advanceBookingRequired: false,
      requiredItems: ["paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 8, unknown: false, optionalWhenOwned: true, note: "用家中废纸与书本 0 元，买打印纸估 2–8 元" },
        basis: "使用两本旧书当桥墩、A4 废纸架桥、积木或硬币配重，自备 0 元。"
      }),
      openingLine: "平铺一张纸连橡皮都托不住，你们怎么折能让它稳稳托起十块积木？",
      steps: [
        "在桌上放两本同厚度的书当桥墩，间距约一拃（15 厘米），先平放一张纸试看放一物即塌。",
        "每人拿一张 A4 纸，只许折叠不许粘胶，试试折成波浪扇面、U 形槽或双层梁。",
        "轮流往纸桥中央轻放同款积木或橡皮计数，一起改版造出今天最稳的一座桥。"
      ],
      endingCondition: "试完至少两种桥面结构并测出最高承重纪录后收场。",
      benefits: "直观感受结构力学的神奇，大人孩子一起动手改方案毫无说教感。",
      drawbacks: "需要平整桌面和高度一致的两件支撑物。",
      risksAndExit: "若现场有 5 岁左右幼童，配重物改用大块积木或纸巾包，避免小硬币误放入口；不用玻璃杯压桥。",
      prepChecklist: ["2–4 张 A4 纸", "两本同厚度的书作桥墩", "十几个大块积木或同款橡皮"],
      fallback: "手边没有书本桥墩时，改用一张纸卷成纸筒立在桌面，比谁的纸柱顶住一本笔记本最稳。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "family-home-treasure-hunt",
      version: "1.0.0",
      kind: "daily",
      title: "家庭寻宝",
      subtitle: "三张草图找回客厅秘密",
      categoryTag: "室内探索",
      primaryScene: "family",
      compatibleScenes: ["family"],
      venues: ["home", "indoor"],
      players: { min: 2, max: 6, optimal: [2, 4] },
      minAge: 4,
      noiseLevel: "normal",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 3,
      minPlayMinutes: 12,
      regularPlayMinutes: 20,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: ["household"],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 6, unknown: false, optionalWhenOwned: true, note: "自备纸笔贴纸 0 元，买贴纸便签估 2–6 元" },
        basis: "使用家里便签纸笔与小贴纸/书签做宝藏，整组 0 元。"
      }),
      openingLine: "客厅里藏了三张连环地图，第一张就在你脚边两步远的地方！",
      steps: [
        "寻宝人先蒙眼数二十下；藏宝人在客厅安全低处藏好第 2、第 3 张线索纸和最终小贴纸，把第 1 张图交到寻宝人手里。",
        "每张线索只画家具形状局部（如抱枕角、书架底层），寻宝人按图索骥一路找到终点宝藏。",
        "第二轮换孩子当藏宝设计师画地图，大人按孩子的画去寻找。"
      ],
      endingCondition: "大人孩子各当一轮藏宝设计师并找回宝藏即完成。",
      benefits: "孩子画地图时会自动学会空间方位对应，在家就能跑动放电。",
      drawbacks: "房间杂物过多时容易翻乱，需事先划定仅限客厅明面低处。",
      risksAndExit: "严禁把线索藏在厨房、阳台窗台、浴室、高处柜顶、插座电器周边或沉重家具后；约定慢走不奔跑。",
      prepChecklist: ["6 张便签纸和一支笔", "一张小贴纸或自画奖章当宝藏"],
      fallback: "没纸笔时改玩“冷热导航”：藏好一件玩具，寻宝人走近喊“暖和了”，走远喊“变冷啦”。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "family-nature-bingo",
      version: "1.0.0",
      kind: "daily",
      title: "自然宾果",
      subtitle: "只看不摘的九宫格散步",
      categoryTag: "户外观察",
      primaryScene: "family",
      compatibleScenes: ["family", "friends"],
      venues: ["park", "lawn", "walkway", "outdoor"],
      players: { min: 2, max: 8, optimal: [2, 5] },
      minAge: 4,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 2,
      minPlayMinutes: 15,
      regularPlayMinutes: 30,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 8, unknown: false, optionalWhenOwned: true, note: "自备纸笔 0 元，临时买本笔估 2–8 元" },
        basis: "免费公园散步自绘九宫格 0 元，临时购纸笔估 2–8 元。"
      }),
      openingLine: "这张九宫格里藏着九种自然暗号，我们能先连成一条线吗？",
      steps: [
        "出发前在纸上画 3×3 九宫格，大家一起填九样季节常见景象（如分叉树枝、带洞落叶、白色小花、麻雀、圆形石子等）。",
        "边散步边找，谁先发现就叫大家停下一起确认，在格子里打勾并画个小记号，只观察不采摘。",
        "连成横竖斜任意一条三格线算小胜，精力足可挑战九格全满。"
      ],
      endingCondition: "连成一条宾果线或散步满约定时间即收队。",
      benefits: "孩子走路不再喊累，一路主动低头看树叶抬头找飞鸟。",
      drawbacks: "冬季北方户外物种较单一，需把题目换成树皮纹路、云朵形状等。",
      risksAndExit: "坚持“只看不摘不摸”：不碰不明野果蘑菇、不翻石头抓虫蜂、不偏离铺装步道去水边陡坡；成人全程看护。",
      prepChecklist: ["一张画好 3×3 格的纸与笔", "防晒帽或饮用水"],
      fallback: "没带纸笔时，约定“自然五指任务”：依次找到粗糙、光滑、弯曲、带斑点、随风动的五样自然物。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "family-park-boating",
      version: "1.0.0",
      kind: "daily",
      title: "公园划船",
      subtitle: "留出候场时间的水上慢聊",
      categoryTag: "水上慢游",
      primaryScene: "family",
      compatibleScenes: ["family", "friends"],
      venues: ["park_water"],
      players: { min: 2, max: 4, optimal: [2, 4] },
      minAge: 4,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: false,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: [],
      venueChecks: [
        "提前查清公园码头当日开放时间、天气风力及是否停航",
        "预估现场排队候场时长，核对场馆限龄与单船核载人数",
        "确认现场提供大人与儿童均合身且系扣完好的救生衣"
      ],
      cost: makeCost({
        unitRental: {
          min: 60,
          max: 150,
          unknown: false,
          capacity: 4,
          billingPeriodMinutes: 60,
          periods: 1,
          unitLabel: "船"
        },
        deposit: {
          min: null,
          max: null,
          unknown: true,
          note: "押金由公园码头另核（退船按规定退还），非南京或各地实时报价"
        },
        basis: "按开放运营公园水域一船一时段（假定核载 4 人）估算整组 60–150 元（4 人同行人均 15–37.5 元，不可将船费乘人数）；押金、交通、餐饮另计。"
      }),
      openingLine: "上岸后，我们各讲一个在岸上看不到的细节。",
      steps: [
        "到场先确认码头运营方安全要求，按核载人数登船，全员穿妥合身救生衣，每名儿童由成人专门照看。",
        "依工作人员指引在许可水域范围内慢行，操船人专心避让邻船，乘员全程坐稳，不站立、不追逐、不探身戏水。",
        "提前留足返航时间按指引靠岸，归还船只后在岸边长椅分享各自看到的岸柳、水鸟或桥洞细节。"
      ],
      endingCondition: "按租赁时段提前安全靠岸归还船只，分享完水面见闻即结束。",
      benefits: "水面视野开阔安静，非常适合一家人或挚友放下手机慢聊。",
      drawbacks: "节假日排队候场与押金费率不确定，受风力天气影响大，存在水上落水风险。",
      risksAndExit: "遇起风降雨、雷电预警、码头停航、无合身儿童救生衣或孩子怕水不适，立即取消登船，绝不勉强；条件未核实时只列入提前计划。",
      prepChecklist: [
        "核实当日天气风力与码头开放状态",
        "确认单船核载上限及儿童合身救生衣",
        "收好手机钥匙防落水，预留押金与排队余量"
      ],
      fallback: "遇到停航、排队过长或天气不佳时，取消乘船，改在湖畔亭子或室内一起在纸上画一条“想象中的岛屿航线”。",
      sources: [
        {
          title: "重庆市应急管理局《游船安全提示》",
          url: "https://yjj.cq.gov.cn/yjkp/scshaq/202406/t20240607_13279824.html",
          checkedDate: "2026-12-16",
          note: "乘船穿妥救生衣、严禁超载与途中站立追逐，具体以现场运营规定为准。"
        }
      ],
      parentId: null,
      isDraft: false
    },
    {
      id: "family-story-relay",
      version: "1.0.0",
      kind: "daily",
      title: "故事接龙",
      subtitle: "一人一句把怪词圆回来",
      categoryTag: "口头共创",
      primaryScene: "family",
      compatibleScenes: ["family", "friends"],
      venues: ["dining_table", "home", "flat_table", "walkway", "park"],
      players: { min: 2, max: 8, optimal: [3, 5] },
      minAge: 4,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 5,
      regularPlayMinutes: 15,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        basis: "纯口头互动零道具，整组 0 元。"
      }),
      openingLine: "从前有一只爱穿雨靴的小刺猬，它推开门发现——下一句归你，还要带上“汤勺”！",
      steps: [
        "第一人起一个童话或日常开头，并顺手指定一个眼前看得到的普通名词（如“汤勺”“红绿灯”）交给下家。",
        "下家接两句话推进剧情，必须自然用上刚才那个词，再抛一个新词给第三人。",
        "绕场两圈后，由最后一人用“原来如此，大家安心回家了”把所有线索收束成结局。"
      ],
      endingCondition: "接满两至三圈给故事收好结尾，或到站/上菜即随时收束。",
      benefits: "孩子天马行空的脑洞常常比大人更精彩，走路、等车、餐前都能秒开。",
      drawbacks: "有人想太久容易卡壳，约定五秒想不出可喊“求助”一起凑。",
      risksAndExit: "内容保持温和有趣，不讲吓人恐怖情节；任何人不想接词可说“一阵风吹过”直接顺延下家。",
      prepChecklist: ["无需准备，顺时针约定接话顺序即可"],
      fallback: "孩子太小不会抛词时，大人负责报眼前物品词，孩子只管决定主角拿这件物品去干什么。",
      sources: [],
      parentId: null,
      isDraft: false
    },

    // ==================== 朋友（8 项） ====================
    {
      id: "friends-poker-make-ten",
      version: "1.0.0",
      kind: "daily",
      title: "扑克凑十",
      subtitle: "一副牌共同闯关",
      categoryTag: "桌面合作",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family"],
      venues: ["flat_table", "home", "dining_table", "indoor"],
      players: { min: 2, max: 5, optimal: [3, 4] },
      minAge: 7,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 2,
      minPlayMinutes: 8,
      regularPlayMinutes: 13,
      advanceBookingRequired: false,
      requiredItems: ["poker"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 5, max: 15, unknown: false, optionalWhenOwned: true, note: "自备一副牌 0 元，临时购买估 5–15 元" },
        basis: "自备扑克牌 0 元；临时便利店购置一副扑克估 5–15 元，理牌准备约 2 分钟。"
      }),
      openingLine: "我们能一起把桌上的牌清空吗？",
      steps: [
        "从一副牌中只留 A 至 9 共 36 张（A 算 1），洗匀后在桌面摊开 3×3 九张明牌，余牌作牌堆。",
        "大家按顺时针轮流取走桌面上点数之和等于 10 的两张牌，并立刻从牌堆补足九张；若当前无配对就加翻一张明牌，直到能配或牌堆用尽。",
        "牌堆抽空后继续配完桌面余牌，全部清空算全员合作通关；到时间仍未清空则一起数剩牌张数立为下次目标。"
      ],
      endingCondition: "36 张牌全部配对清空成功，或无牌可配/到达限时统计剩余张数结束。",
      benefits: "全员同一阵营无对抗压力，几分钟就能热络起来一起出主意。",
      drawbacks: "心算快的人容易替别人抢答包办，需要守住轮流思考的节奏。",
      risksAndExit: "每轮先让当前当事人自己看五秒，主动开口才允许旁人提示；全程无赌注，绝不用输赢罚酒或罚表演。",
      prepChecklist: ["一副扑克牌（提前挑出 A–9 共 36 张，约需 2 分钟）", "一块可摆九宫格的平整桌面"],
      fallback: "手边没扑克牌时，改为口头接力“报数补十”：一人报 1–9 任意数字，下一人秒答凑成 10 的补数并报新数。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "friends-draw-and-guess",
      version: "1.0.0",
      kind: "daily",
      title: "你画我猜",
      subtitle: "灵魂简笔画比画功更好笑",
      categoryTag: "聚会破冰",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family"],
      venues: ["flat_table", "home", "indoor", "meeting_room"],
      players: { min: 3, max: 10, optimal: [4, 8] },
      minAge: 6,
      noiseLevel: "lively",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 1,
      minPlayMinutes: 10,
      regularPlayMinutes: 25,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 10, unknown: false, optionalWhenOwned: true, note: "自备纸笔 0 元，临时购买估 2–10 元" },
        basis: "自备白纸与粗水笔 0 元，临时购置纸笔整组估 2–10 元。"
      }),
      openingLine: "不准写汉字和字母，看我十秒钟画出这道家常菜！",
      steps: [
        "每人先在折好的小纸条上写两个日常词（一道菜、一种动物或一个动作），投入杯中混匀。",
        "轮流抽一张词条默看，60 秒内只画线条图形，不写字、不发声，其余人随时抢答。",
        "猜中者与画手各记一颗星，整杯词条抽完或每人画满一轮即收尾。"
      ],
      endingCondition: "每人轮流画完一至两轮后圆满收场，不设淘汰。",
      benefits: "画得越歪越欢乐，完全不需要美术基础就能笑成一团。",
      drawbacks: "抢答声容易偏大，安静餐厅里需压低音量。",
      risksAndExit: "词条限公共日常事物，不出冒犯他人的外号或隐私梗；不想上场画的人可改当计时员与裁判。",
      prepChecklist: ["几张白纸、撕好的小词条纸", "两支深色水笔"],
      fallback: "只有一支笔或纸太小时，改玩“空气比划我来猜”：不出声只用肢体动作演示日常家务或运动。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "friends-reverse-taboo",
      version: "1.0.0",
      kind: "daily",
      title: "反向猜词",
      subtitle: "全桌给你递暗号",
      categoryTag: "餐桌猜谜",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family", "business"],
      venues: ["dining_table", "flat_table", "home", "indoor"],
      players: { min: 3, max: 8, optimal: [4, 6] },
      minAge: 8,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 8,
      regularPlayMinutes: 20,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: ["pen_paper"],
      venueChecks: [],
      cost: makeCost({
        basis: "无需道具，闭眼指认或手写词条均可，整组 0 元。"
      }),
      openingLine: "你先闭眼五秒，我们商量好一个词，每人只给你一句不含原字的提示！",
      steps: [
        "一人当猜词人先闭眼（或转头），其余人无声敲定一件大家都熟的日常物品或地名（如“电饭煲”“玄武湖”）。",
        "猜词人睁眼，大家依次给一句简短提示，严禁说出谜底里的任何一个字或谐音。",
        "每听完一句提示可猜一次，一圈内猜中算全桌配合默契，随后顺时针换人猜。"
      ],
      endingCondition: "每人轮完一次猜词人，或餐品上齐即收。",
      benefits: "所有人都在帮猜词人搭梯子，既考验默契又不会让单人孤立出糗。",
      drawbacks: "谜底如果选了小众影视梗，不熟的人会没有参与感。",
      risksAndExit: "约定只选衣食住行常识词，不选圈内黑话；三句没猜出可要求“再给一句最直白用途提示”，随时可跳过。",
      prepChecklist: ["无需器材，围坐即可开局"],
      fallback: "3 个人玩嫌提示太少时，改成两名提示人交替连给三轮提示。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "friends-badminton-relay",
      version: "1.0.0",
      kind: "daily",
      title: "羽毛球接力",
      subtitle: "打完一拍就跑向对面换人",
      categoryTag: "轻运动合作",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family"],
      venues: ["outdoor", "indoor_court", "lawn"],
      players: { min: 3, max: 8, optimal: [4, 6] },
      minAge: 8,
      noiseLevel: "lively",
      energyLevel: "high",
      interruptible: true,
      prepMinutes: 3,
      minPlayMinutes: 15,
      regularPlayMinutes: 30,
      advanceBookingRequired: false,
      requiredItems: ["badminton"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 10, max: 35, unknown: false, optionalWhenOwned: true, note: "自备球拍与球 0 元，补买一筒耐打塑料球估 10–35 元" },
        basis: "利用免费获准空场与自备两支球拍 0 元；补买塑料防风球估 10–35 元（若租收费球馆场租另核）。"
      }),
      openingLine: "只有两支拍子四个人？正好！打完一球立刻把拍递给身后队友，看我们能连接多少拍！",
      steps: [
        "两边各站 2–4 人排成纵队，只需两支球拍（每边领头人持拍）和一颗羽毛球，先定目标连击 15 拍。",
        "发球后每次击球过网，持拍人立刻把球拍稳稳递给身后队友（或全员各持一拍击球后退到队尾），保持球不落地。",
        "每打破一次最高连击纪录就休息喝水一分钟，挑战三组刷出今日团队纪录。"
      ],
      endingCondition: "达成目标连击数或打满三组（15–30 分钟）即收拍。",
      benefits: "哪怕只有一副拍子也能让六个人同时跑起来，合作刷纪录比单挑杀球更护膝盖也更欢乐。",
      drawbacks: "户外风力超过三级时球路飘忽，宜改用防风尼龙球。",
      risksAndExit: "开打前先做两分钟手腕脚踝热身；递拍时球拍头朝下避免挥碰队友面部；选择平整无石子积水地面，气喘随时暂停。",
      prepChecklist: ["至少 2 支羽毛球拍和 2 颗羽毛球", "平坦防滑、远离行人的开阔空地", "饮用水"],
      fallback: "户外风太大接不住时，缩短站距改玩“定点高远球落圈挑战”，轮流发球看谁能落进三米外的地面圈。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "friends-lawn-frisbee",
      version: "1.0.0",
      kind: "daily",
      title: "草地飞盘",
      subtitle: "三角传盘加移动龙门",
      categoryTag: "轻运动合作",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family"],
      venues: ["lawn", "outdoor", "park"],
      players: { min: 2, max: 8, optimal: [3, 6] },
      minAge: 7,
      noiseLevel: "lively",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 2,
      minPlayMinutes: 15,
      regularPlayMinutes: 30,
      advanceBookingRequired: false,
      requiredItems: ["frisbee"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 20, max: 60, unknown: false, optionalWhenOwned: true, note: "自备软飞盘 0 元，添置一只软边飞盘估 20–60 元" },
        basis: "允许飞盘活动的开放草地 0 元，自备软盘 0 元，新购软质休闲盘估 20–60 元。"
      }),
      openingLine: "不用扑倒救盘，只要让飞盘穿过他们俩中间的“移动龙门”就算全队得分！",
      steps: [
        "选获准活动的开阔平坦草地，先站成间距 6–8 米的圆圈热身平传十次，优先用软边休闲飞盘。",
        "两人相距两步举手搭成“龙门”，其余人站在两侧尝试让飞盘稳稳穿过门洞并被对面同伴接住。",
        "每成功穿门三次就换一组人当移动龙门，累计达成 10 分收官。"
      ],
      endingCondition: "全队累计穿门接稳 10 次或活动满 25 分钟即休息收场。",
      benefits: "上手门槛低，不用剧烈身体冲撞也能享受草地奔跑与接盘手感。",
      drawbacks: "草地湿滑或游人密集时无法开展。",
      risksAndExit: "必须在允许飞盘的空旷草坪活动，远离婴幼儿推车、野餐垫、水塘与车道；只传胸前平稳球，飞偏出界不盲目倒退猛跑去救。",
      prepChecklist: ["1 只软质休闲飞盘", "确认草坪平坦无坑洞且允许传盘活动"],
      fallback: "园区游客变多不宜长传时，立刻收窄为两米距离坐姿抛接或停赛改做草地步测猜距离。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "friends-coop-jigsaw",
      version: "1.0.0",
      kind: "daily",
      title: "合作拼图",
      subtitle: "边拼边聊的无压力下午茶",
      categoryTag: "桌面合作",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family"],
      venues: ["flat_table", "home", "indoor"],
      players: { min: 2, max: 6, optimal: [2, 4] },
      minAge: 6,
      noiseLevel: "quiet",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 3,
      minPlayMinutes: 20,
      regularPlayMinutes: 45,
      advanceBookingRequired: false,
      requiredItems: ["jigsaw"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 20, max: 80, unknown: false, optionalWhenOwned: true, note: "自备拼图 0 元，购置 100–300 片盒装拼图估 20–80 元" },
        basis: "自备 100–300 片拼图 0 元；新购一盒中小规格拼图整组估 20–80 元。"
      }),
      openingLine: "我们一人包一块颜色，先把四条边框合拢，边拼边聊近况。",
      steps: [
        "把 100–200 片拼图全部翻成正面朝上，全员先一起挑出带直边的边框片围出外框。",
        "按画面三大主色块分工（如天空组、屋顶组、草地组），各自拼出小局部再往主框里合拢。",
        "扣下最后一片时一起拍照留念（不拍人脸只拍桌面成品），装盒收起。"
      ],
      endingCondition: "整幅合拢或到达约定时间将已拼板块平推入硬纸板留待下次。",
      benefits: "双手有事做反而能卸下干聊天的拘谨，沉默几分钟也不尴尬。",
      drawbacks: "500 片以上大拼图在短局内拼不完会有挫败感，短局务必选 100–200 片。",
      risksAndExit: "茶水饮料放桌面下风边缘防打翻浸湿纸片；有低龄幼儿在场时看护防误吞小拼片。",
      prepChecklist: ["一盒 100–200 片拼图", "光线充足的大平桌及一块垫底硬纸板"],
      fallback: "手边没有盒装拼图时，用一张旧宣传画或明信片剪成 16 块不规则几何片，交换限时复原。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "friends-billiards-rotation",
      version: "1.0.0",
      kind: "daily",
      title: "桌球轮换",
      subtitle: "一人一杆合作清台追号",
      categoryTag: "场馆休闲",
      primaryScene: "friends",
      compatibleScenes: ["friends"],
      venues: ["indoor_court"],
      players: { min: 3, max: 6, optimal: [3, 5] },
      minAge: 12,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 5,
      minPlayMinutes: 30,
      regularPlayMinutes: 55,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: [],
      venueChecks: ["确认桌球馆有空台、透明按时计费标准及无烟或通风良好区域"],
      cost: makeCost({
        unitRental: {
          min: 30,
          max: 80,
          unknown: false,
          capacity: 6,
          billingPeriodMinutes: 60,
          periods: 1,
          unitLabel: "球台"
        },
        basis: "按一台中式桌球台租赁 1 小时整组估 30–80 元（最多 6 人共用一台轮杆，不可按人数重复乘台费），饮品另计。"
      }),
      openingLine: "今天不分对手，我们四个人共用一根白球接力，看一小时能不能按顺序打完 1 到 15 号！",
      steps: [
        "开球后全员排定出杆顺序，无论上一杆进没进，每打一杆就换下一位朋友接手当前白球位置。",
        "桌面始终以当前最小号码彩球为第一目标球，打进记全队 1 分，母球落袋则由下家自由摆球救援。",
        "清完一局后复盘刚才最漂亮的一杆做球，时间将到即结账离场。"
      ],
      endingCondition: "合作清完 1–15 号球，或租赁时段满即结束。",
      benefits: "新手不用担心站在旁边干看高手连杆清台，每一杆都是给下家铺路。",
      drawbacks: "需要专门桌球台场地，高峰时段可能需等位。",
      risksAndExit: "退杆时留意身后同伴与邻台距离，球杆不横挥；选择禁烟或通风正规球房，全程不赌台费不劝酒。",
      prepChecklist: ["核实附近正规球房空台与小时费率"],
      fallback: "球房满台时，改找平桌用五枚硬币玩桌面弹指冰壶，轮流把硬币推向桌边得分线内。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "friends-blind-walk-route",
      version: "1.0.0",
      kind: "daily",
      title: "散步盲选路线",
      subtitle: "每个路口换一个人当向导",
      categoryTag: "散步观察",
      primaryScene: "friends",
      compatibleScenes: ["friends", "solo"],
      venues: ["walkway", "park", "outdoor"],
      players: { min: 2, max: 6, optimal: [2, 4] },
      minAge: 10,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 15,
      regularPlayMinutes: 30,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: ["phone_camera"],
      venueChecks: [],
      cost: makeCost({
        basis: "饭后或午后公共街区/公园散步 0 元。"
      }),
      openingLine: "先把导航揣回兜里，接下来五个路口，我们轮流决定往左还是往右！",
      steps: [
        "选白天治安良好、人行道连续的街区或大公园，记好出发地标并定好总时间的一半为折返点。",
        "每遇到一个安全人行岔路口，按顺序由当值向导挑一个大家平时没走过的方向（死胡同与施工区除外）。",
        "时间过半时停止盲选，全员凭沿途记住的店铺或大树地标不看地图合作找回起点。"
      ],
      endingCondition: "顺利走回出发地标或散步满约定分钟数即结束。",
      benefits: "零成本把饭后消食变成小小探险，常能撞见藏在隔壁街的有趣小店或老树。",
      drawbacks: "酷暑严寒或夜间照明不足的路段不适合开展。",
      risksAndExit: "只在白天开放的公共人行步道与公园内选路，严禁进入机动车道、封闭工地、偏僻暗巷或私人院落；迷路随时开手机地图返回。",
      prepChecklist: ["白天熟悉街区或大型开放公园", "带好手机以备随时核对返程时间"],
      fallback: "园区只有一条环湖单行道时，改为每走三分钟由当值向导指定一件路边景物讲一个冷知识或回忆。",
      sources: [],
      parentId: null,
      isDraft: false
    },

    // ==================== 商务（8 项） ====================
    {
      id: "business-table-curator",
      version: "1.0.0",
      kind: "daily",
      title: "桌上策展人",
      subtitle: "初次见面的六个人",
      categoryTag: "会前破冰",
      primaryScene: "business",
      compatibleScenes: ["business", "friends"],
      venues: ["meeting_room", "flat_table", "dining_table", "indoor"],
      players: { min: 3, max: 12, optimal: [4, 8] },
      minAge: 12,
      noiseLevel: "quiet",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 6,
      regularPlayMinutes: 10,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        basis: "借用会议桌或餐桌现有公共物件，零准备 0 元。"
      }),
      openingLine: "如果这张桌子是座微型博物馆，哪两件东西适合一起展出？",
      steps: [
        "就近两三人一组无需换座，从桌面公共物品里指认两件最普通的物件（如空白纸杯、会议牌、抽纸盒、挂钟）。",
        "用一分钟商量给它们起一个共同展览名，例如纸杯和墙上时钟叫《会前五分钟》。",
        "每组自愿派一人用二十秒介绍展名，主持人复述一个有趣细节后切入正题结束。"
      ],
      endingCondition: "各组自愿分享完二十秒展签，主持人串场收束即进入正式议程。",
      benefits: "借眼前中性物件自然开口，完全不用查户口式打听职级履历。",
      drawbacks: "气氛极为严肃的谈判或汇报场合可能不合时宜，须先征询在场意愿。",
      risksAndExit: "严格跳过私人包袋、手机屏幕和机密文件；不拍照、不打分排名、不劝酒；若冷场由主持人先示范一组，没人接话便礼貌结束。",
      prepChecklist: ["确认桌面有水杯、笔、台卡等三四样公共普通物件"],
      fallback: "桌面空无一物时，改指认窗外或房间里的两处建筑元素（如百叶窗和绿植）起一个空间展名。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "business-common-ground-trio",
      version: "1.0.0",
      kind: "daily",
      title: "共同点三选一",
      subtitle: "不聊履历也能找到同路人",
      categoryTag: "会前破冰",
      primaryScene: "business",
      compatibleScenes: ["business", "friends"],
      venues: ["meeting_room", "flat_table", "dining_table", "indoor"],
      players: { min: 3, max: 12, optimal: [4, 9] },
      minAge: 12,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 6,
      regularPlayMinutes: 10,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        basis: "零道具口头交流，整组 0 元。"
      }),
      openingLine: "不提公司、专业和老家，我们这桌能在三分钟内找出三个大家都点头的生活习惯吗？",
      steps: [
        "按座位三四人一组，规定话题只限日常中性偏好（如“喝茶还是喝咖啡”“出差必带的一样小物”“最喜欢的季节”）。",
        "三分钟内快速提议并筛出三条全组每个人都符合的具体共同点。",
        "每组挑最意想不到的一条分享给全场，看看别组有没有人也举手同款。"
      ],
      endingCondition: "各组找到三条公共生活共同点并分享其中一条即收场。",
      benefits: "三分钟迅速拉近陌生同行距离，边界清晰得体不越界。",
      drawbacks: "人数超过 12 人同桌大组讨论会嘈杂，需拆成邻座三人微组。",
      risksAndExit: "严禁追问婚育、收入、健康、住址等私人隐私；任何人对某提议摇头即直接换下一题无需解释原因。",
      prepChecklist: ["主持人准备两个中性示范话题（如早起喝温水、坐高铁爱选靠窗）"],
      fallback: "时间只剩三分钟时，改为全场举手快筛：“今天出门带了伞的请举手”“早饭吃了面食的请举手”连问三题收尾。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "business-silent-lineup",
      version: "1.0.0",
      kind: "daily",
      title: "无声排序",
      subtitle: "只打手势排成一条线",
      categoryTag: "团队热身",
      primaryScene: "business",
      compatibleScenes: ["business", "friends"],
      venues: ["meeting_room", "indoor", "outdoor"],
      players: { min: 4, max: 15, optimal: [6, 12] },
      minAge: 12,
      noiseLevel: "silent",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 5,
      regularPlayMinutes: 10,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        basis: "室内过道站立即可开展，零器材 0 元。"
      }),
      openingLine: "接下来两分钟大家先封住嘴巴，只用手势按“今天到场路上花的分钟数”从短到长站成一排！",
      steps: [
        "主持人宣布一个完全中性、可量化的排序维度（如今日通勤分钟数、最常去的城市纬度高低，绝不用年龄或职级）。",
        "计时两分钟，全员不发声、不写字、不看手机，仅靠手指比划数字与眼神手势站成一列。",
        "从队首到队尾依次报数验证顺序，误差在一处以内算全队默契过关。"
      ],
      endingCondition: "排好队列并从头到尾报数核验完毕即落座结束。",
      benefits: "久坐开会前站起来活动两分钟提神，静音规则对内向参与者非常友好。",
      drawbacks: "通道过于狭窄或穿着不便移动时不宜起身换位。",
      risksAndExit: "严禁以年龄、工龄、体重、薪资等敏感指标排序；行动不便者可留在原位当基准坐标点，大家围绕其站位，允许旁观。",
      prepChecklist: ["确保桌边留有一条可并排站立换位的平坦通道"],
      fallback: "空间不便起身换位时，改为围坐桌面“无声伸指”：只靠眼神默契让全桌同时伸出的手指数总和恰好等于总人数。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "business-one-sheet-tower",
      version: "1.0.0",
      kind: "daily",
      title: "一张纸造塔",
      subtitle: "徒手把一页纸立到最高",
      categoryTag: "团队协作",
      primaryScene: "business",
      compatibleScenes: ["business", "friends", "family"],
      venues: ["meeting_room", "flat_table", "indoor"],
      players: { min: 4, max: 16, optimal: [4, 12] },
      minAge: 10,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 1,
      minPlayMinutes: 8,
      regularPlayMinutes: 15,
      advanceBookingRequired: false,
      requiredItems: ["paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 1, max: 5, unknown: false, optionalWhenOwned: true, note: "使用会议室单面废纸 0 元，新购几张打印纸估 1–5 元" },
        basis: "每组仅用一张普通 A4 打印纸或单面废纸，自备 0 元。"
      }),
      openingLine: "不借胶带、剪刀和水杯，只靠徒手撕和折，八分钟能让一张 A4 纸在桌上站多高？",
      steps: [
        "两至四人一组各领一张 A4 纸（另给一张草稿纸供前两分钟试手），约定不能借助任何外物支撑。",
        "限时六分钟徒手撕条、开槽、折三角底座，搭出一座能脱离双手独立站稳的纸塔。",
        "全员撤手默数五秒不倒即为有效高度，各组互看结构巧思，用完废纸回收。"
      ],
      endingCondition: "撤手稳立五秒完成测量与结构分享即结束，不设惩罚。",
      benefits: "成本几乎为零却能瞬间激发工程巧思，迅速打破跨部门拘谨感。",
      drawbacks: "空调出风口直吹桌面时轻薄纸塔容易晃倒。",
      risksAndExit: "提前避开空调强风口；徒手慢撕纸条注意指腹勿被纸边快划；不设输赢奖惩，重在观察不同底座方案。",
      prepChecklist: ["每组 2 张普通 A4 纸（1 张试手、1 张正式）"],
      fallback: "连整张 A4 纸都没有时，改用每组三张名片或硬便签卡互搭人字屋顶比稳固。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "business-city-recommender",
      version: "1.0.0",
      kind: "daily",
      title: "城市推荐官",
      subtitle: "三十秒安利一处免费好去处",
      categoryTag: "会前破冰",
      primaryScene: "business",
      compatibleScenes: ["business", "friends"],
      venues: ["meeting_room", "flat_table", "dining_table", "indoor"],
      players: { min: 3, max: 12, optimal: [4, 8] },
      minAge: 12,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 6,
      regularPlayMinutes: 12,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: ["pen_paper"],
      venueChecks: [],
      cost: makeCost({
        basis: "纯口头经验交流 0 元。"
      }),
      openingLine: "如果下周有外地同事多出半天自由时间，你最想推荐哪一处不用花钱的街角或展馆？",
      steps: [
        "给大家三十秒回想一处自己走过、免费或公益开放的公共好去处（如某段林荫步道、博物馆常设厅、江边观景台）。",
        "按顺时针每人用不超过三十秒说清三个词：地名、最佳时段、一件最值得留意的小事。",
        "允许暂时没想到的人说“我先记大家的攻略”直接跳过，最后汇总成一份口头散步清单。"
      ],
      endingCondition: "绕桌一圈分享完各自推荐地（含自愿跳过者）即收尾。",
      benefits: "既得体又有真实实用价值，外地来访或跨团队聚餐尤其受欢迎。",
      drawbacks: "同城老同事过多时容易撞题，可限定“离办公楼三公里内的一处角落”。",
      risksAndExit: "不推荐高消费会所、不涉酒局应酬、不追问家庭住址附近细节；随时允许当听众不强制发言。",
      prepChecklist: ["主持人先备好一处本地公共公园或博物馆作为开场示范"],
      fallback: "大家多为线上或异地背景时，改推荐“高铁站或机场候车半小时最舒服的一个角落或简餐”。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "business-fictional-naming",
      version: "1.0.0",
      kind: "daily",
      title: "虚构产品命名",
      subtitle: "把两样不相干小物合成新发明",
      categoryTag: "创意热身",
      primaryScene: "business",
      compatibleScenes: ["business", "friends"],
      venues: ["meeting_room", "flat_table", "dining_table", "indoor"],
      players: { min: 3, max: 12, optimal: [4, 9] },
      minAge: 12,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 8,
      regularPlayMinutes: 15,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: ["pen_paper"],
      venueChecks: [],
      cost: makeCost({
        basis: "口头脑暴零器材，整组 0 元。"
      }),
      openingLine: "左手是“折叠伞”，右手是“书签”——把它们合成一件新产品，你们组准备叫它什么？",
      steps: [
        "主持人报出三对毫无关联的日常物件组合（如“保温杯+日历”“行李牌+风铃”“闹钟+绿植”），每组认领一对。",
        "小组用三分钟商量这件虚构发明解决什么小烦恼，起一个四字以内的产品名并配一句十个字的介绍语。",
        "各组派代表像新品发布一样念出名字与一句话介绍，全场鼓掌不评优劣。"
      ],
      endingCondition: "各组念完一句话新品发布即切换进入正式脑暴议程。",
      benefits: "在正式头脑风暴前帮大家卸下“怕提蠢主意”的心理防线。",
      drawbacks: "若同公司当前真实业务撞题反而会拘谨，选词越生活化越轻松。",
      risksAndExit: "不强制单人上台表演叫卖，坐着平实读出即可；不拿在场同事或客户开玩笑。",
      prepChecklist: ["提前想好 3–4 组日常中性物品词对"],
      fallback: "人数少于 4 人时不分小组，合作为同一对物品接力想出三个不同风格的名字（实用风、古雅风、冷幽默风）。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "business-back-to-back-draw",
      version: "1.0.0",
      kind: "daily",
      title: "双人背靠背画图",
      subtitle: "只靠口述能还原几分几何图",
      categoryTag: "沟通协作",
      primaryScene: "business",
      compatibleScenes: ["business", "friends"],
      venues: ["meeting_room", "flat_table", "indoor"],
      players: { min: 4, max: 12, optimal: [4, 8] },
      minAge: 10,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 1,
      minPlayMinutes: 8,
      regularPlayMinutes: 15,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 8, unknown: false, optionalWhenOwned: true, note: "使用会议便签纸笔 0 元，添置估 2–8 元" },
        basis: "使用会议室现有便签纸与笔 0 元。"
      }),
      openingLine: "描述人只能说线条和方位，不能说它像小房子——看看三分钟后两张纸能有多像？",
      steps: [
        "两人一组错开视线坐（或背靠背），描述人领一张由三个基本几何图形拼成的简单线稿（如圆切正方形加斜线）。",
        "限时三分钟，描述人只准用几何名词、尺寸比例与方位词口述，不准打比方、不准看对方画纸；画手可追问确认。",
        "到点并排亮出原图与复刻图，一笑之后用一分钟聊聊哪句指令最清楚、哪句产生了歧义。"
      ],
      endingCondition: "亮图核对并交流一句沟通体会后即结束。",
      benefits: "生动呈现“我以为我说清楚了”的沟通落差，复盘自然不生硬。",
      drawbacks: "多组同时口述时互相能听到答案，多组同场宜用统一公共原图由一名描述人向全场广播。",
      risksAndExit: "对画得不像的结果严禁嘲笑或追责，重点放在指令措辞本身；单数人员可担任计时与观察员。",
      prepChecklist: ["每人一张白纸与笔", "主持人预先画好 1–2 张三元素简单几何组合图"],
      fallback: "多组坐得很近怕串题时，改为一名主持人口述同一张几何图，所有人各自盲画，最后看同一句话能画出几种版本。",
      sources: [],
      parentId: null,
      isDraft: false
    },
    {
      id: "business-one-line-roundtable",
      version: "1.0.0",
      kind: "daily",
      title: "一句话圆桌",
      subtitle: "不超时、可跳过的清爽开场",
      categoryTag: "会前破冰",
      primaryScene: "business",
      compatibleScenes: ["business", "friends"],
      venues: ["meeting_room", "flat_table", "dining_table", "indoor"],
      players: { min: 3, max: 15, optimal: [5, 10] },
      minAge: 12,
      noiseLevel: "quiet",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 0,
      minPlayMinutes: 5,
      regularPlayMinutes: 10,
      advanceBookingRequired: false,
      requiredItems: [],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        basis: "零准备口头轻互动，整组 0 元。"
      }),
      openingLine: "每人只用一句话回答同一个小问题，随时可以说“先跳过我”——最近哪件五分钟内的小事让你觉得挺顺心？",
      steps: [
        "主持人从三个温和公共题里选一题（如“最近读过或路过的一个好名字”“今天出门前看到的一处天气细节”“近期觉得省心的一件小工具”）。",
        "主持人先用一句话做十五秒示范，定下简短不展开的基调，随后按座位顺时针传递。",
        "每人只说一句话不追问、不点评，说“我先听大家说”即自然顺延，一圈走完准时开会。"
      ],
      endingCondition: "顺时针走完一圈（在五至十分钟内）即准时收束。",
      benefits: "让在场每个人的声音先在房间里响起一次，后续讨论发言意愿明显提高。",
      drawbacks: "若主持人不先示范句长，第一位发言人容易讲成三分钟长篇。",
      risksAndExit: "坚决执行不追问、不评判、不要求自我揭露隐私、允许无条件跳过；绝不用于变相催促表态或劝酒。",
      prepChecklist: ["主持人备好一句 15 秒以内的自身平实示范"],
      fallback: "时间只剩三分钟时，把一句话再缩成“三个字形容你希望今天这场会开完后的状态”（如“早点完”“有结论”）。",
      sources: [],
      parentId: null,
      isDraft: false
    }
  ];

  /** 16 项长局活动（四类“今天想怎么玩”各 4 项，含 4 张直接试玩与续玩主打卡） */
  const LONG_ACTIVITIES = [
    // ==================== 认真比一场 · 对抗（4 项） ====================
    {
      id: "long-lawn-bowls-league",
      anchorId: "roll",
      version: "1.0.0",
      kind: "long",
      title: "草地滚球联赛",
      subtitle: "同一块草地换三种胜负心机",
      categoryTag: "户外对抗",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family", "business"],
      venues: ["lawn", "outdoor"],
      players: { min: 4, max: 8, optimal: [4, 8] },
      minAge: 6,
      noiseLevel: "lively",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: false,
      requiredItems: ["softball_cones", "pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: {
          min: 20,
          max: 60,
          unknown: false,
          optionalWhenOwned: true,
          note: "自备软球与标志碟（或干净卷袜替代）0 元，新购两色软球与标志碟整组估 20–60 元"
        },
        basis: "免费允许活动的空草地 0 元；器材自备或卷袜替代 0 元，全套新购整组估 20–60 元。"
      }),
      openingLine: "最后一球，你是稳拿一分，还是去抢中间的三分区？",
      steps: [
        "准备与划区：选平坦、允许活动的空草地，分两队（每队 2–4 人，两色软球各 4 个）。用标志碟在起线前约 3 米处并排围出左、中、右三区：左右各宽两步、中间宽一步，纵深均两步。",
        "三场递进赛：依次进行热身场（左右 1 分、中间 3 分）、封港场（落后队每小局封一个边区变 0 分、另一边升 2 分）与预言场（开球前秘密押一个区，留满两球额外加 3 分）。",
        "结算与颁奖：每小局两队各贴地滚 4 球，全部停稳后按球心所在区计分（压线取低分，允许把先前的球挤走），三场累计总分高者夺冠，同分共享冠军。"
      ],
      endingCondition: "三场赛程打满（完整场每场最多 4 小局，精简场每场最多 2 小局）或限时将到不再开新小局、保证两队球数相同后结算。",
      benefits: "力气小的孩子也能靠封港选区与预言押注翻盘赢球，同一片草地连玩一小时不腻。",
      drawbacks: "草地坑洼或坡度明显会影响滚球公平性，须双方共用同一条起投线。",
      risksAndExit: "有人或宠物进入球道立即停手；每支有孩子的队须有成人陪同看护，绝不追跑滚出边界外的球；任何人累了可随时轮休由队友代投。",
      prepChecklist: [
        "两色软球各 4 个（借不到可用深浅两色干净厚袜卷成球代替）",
        "8–10 个标志碟（或水瓶/纸牌压石定界）",
        "一张记分纸与笔，提前测试草地平整度"
      ],
      fallback: "遇到下雨或草地湿滑，立刻转入室内走廊或客厅地垫，用两色卷袜把投掷距离缩短到 2 米照常开赛。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "compete",
        playStyleLabel: "认真比一场",
        shortStyleLabel: "对抗",
        whyReplay: "同一场地换三种决策，最后一轮要提前押中落点",
        teamSetup: "4–8 人分 A、B 两队，每队 2–4 人轮流投球；若两队有孩子参与，每队均安排成人陪同看护并协助丈量压线球。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "每场 10 分钟、最多 2 小局，适合一小时整块空闲。",
            segments: [
              { label: "开场步测划区与试滚", minutes: 10, type: "setup" },
              { label: "第一场：热身场（最多2小局）", minutes: 10, type: "round" },
              { label: "第一次喝水休息", minutes: 5, type: "rest" },
              { label: "第二场：封港场（最多2小局）", minutes: 10, type: "round" },
              { label: "第二次喝水休息", minutes: 5, type: "rest" },
              { label: "第三场：预言场（最多2小局）", minutes: 10, type: "round" },
              { label: "总分颁奖与收拾器材", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 90,
            note: "每场 20 分钟、最多 4 小局，策略博弈充分展开。",
            segments: [
              { label: "开场步测划区与试滚", minutes: 10, type: "setup" },
              { label: "第一场：热身场（最多4小局）", minutes: 20, type: "round" },
              { label: "第一次喝水休息", minutes: 5, type: "rest" },
              { label: "第二场：封港场（最多4小局）", minutes: 20, type: "round" },
              { label: "第二次喝水休息", minutes: 5, type: "rest" },
              { label: "第三场：预言场（最多4小局）", minutes: 20, type: "round" },
              { label: "总分颁奖与收拾器材", minutes: 10, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一场 · 热身场",
            ruleChange: "基础分值：左区 1 分、中区 3 分、右区 1 分、出界 0 分。",
            instruction: "猜拳定首局先手，此后每小局交换先手。两队交替贴地手滚共 8 球，允许撞走先前的球，全部停稳再捡球计分。"
          },
          {
            roundNumber: 2,
            title: "第二场 · 封港场",
            ruleChange: "每小局开球前，上一小局得分低的队指定关闭一个边区（变 0 分），另一边区升为 2 分，中间仍 3 分。",
            instruction: "本场首局或平局由后手队指定封区。先观察对手站位与封区，再决定正面挤球还是走 2 分稳妥路线。"
          },
          {
            roundNumber: 3,
            title: "第三场 · 预言场",
            ruleChange: "恢复 1 / 3 / 1 原分值；开球前两队各秘密写下一个目标区并同时亮牌，结算时本队至少两球留在该区额外 +3 分。",
            instruction: "先手要防对方撞散己方聚落，后手最后一球往往能一锤定音逆转整场。"
          }
        ],
        scoringAndTiebreak: "球心恰压在区界线上按较低分计；三场所有小局得分累加，总分高者胜，同分不加赛直接共享冠军。",
        restPlan: "每打完一场固定休息 5 分钟补水换边，限时将满时不再新开小局。",
        exitAndWrapup: "局中若需提前收场，只要补齐当前小局使两队投球数相同即可当场结算，保留已有比分下次续赛。",
        rainPlan: "下雨改在室内平整地板，用卷袜代替软球，起投线缩至 2 米，规则与三场变化完全通用。",
        continueHint: "记下两队总分和今天最常落空的区；下回见面由落后队设计一块异形新球场，先让双方各试滚两次再开赛。",
        featuredContinuation: true,
        maxStages: 3,
        stageUnitLabel: "场",
        continuationFields: [
          { key: "teamAScore", label: "A队当前累计分（如第三场前分数）", type: "number", defaultValue: 0 },
          { key: "teamBScore", label: "B队当前累计分（如第三场前分数）", type: "number", defaultValue: 0 },
          { key: "mostMissedZone", label: "最常落空的区", type: "text", placeholder: "如：中间三分区 / 右边区" },
          { key: "predictionNotes", label: "封港与预言局势摘要", type: "text", placeholder: "如：前两场 11:9，待打第三场预言场" }
        ],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场三轮" }
      }
    },
    {
      id: "long-doubles-partner-swap",
      version: "1.0.0",
      kind: "long",
      title: "双打换搭档",
      subtitle: "四个人把三种队友组合都试一遍",
      categoryTag: "球馆轮转",
      primaryScene: "friends",
      compatibleScenes: ["friends", "business"],
      venues: ["indoor_court", "outdoor"],
      players: { min: 4, max: 4, optimal: [4, 4] },
      minAge: 10,
      noiseLevel: "lively",
      energyLevel: "high",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: true,
      requiredItems: ["badminton", "pen_paper"],
      optionalItems: [],
      venueChecks: ["确认羽毛球场预约时段、防滑地胶完好与层高照明正常"],
      cost: makeCost({
        groupFixed: { min: 40, max: 180, unknown: false },
        basis: "羽毛球拍自备 0 元；室内场租 1–1.5 小时连一筒球按城市常见球馆整组估 40–180 元（具体场馆价格需另核）。"
      }),
      openingLine: "今天没有固定队友——三轮打完，每个人都和另外三个人各搭档过一次！",
      steps: [
        "四人抽签编号 A、B、C、D，在记分纸上列好固定三轮对阵表：第一轮 AB 对 CD，第二轮 AC 对 BD，第三轮 AD 对 BC。",
        "每轮采用每球得分制（精简场打 15 分一局，完整场打 21 分或三局两胜 11 分制），胜负分同时记入搭档两人各自的个人积分栏。",
        "每轮间歇充分补水休息，三轮结束后统计个人累计净胜局分与默契最佳回合。"
      ],
      endingCondition: "三轮互换搭档赛全部完成或场地预约到点结算个人累计局分。",
      benefits: "彻底消除“强弱分队一边倒”的尴尬，四个人实力略有差距也能打得有来有回。",
      drawbacks: "严格需要恰好 4 名能上场挥拍的同伴，多一人需改五人轮转制。",
      risksAndExit: "开赛前必须做足肩腕膝踝动态热身；双打前后站位提前喊话防撞拍；感到心率过高或膝踝不适立即停赛切为拉球放松。",
      prepChecklist: ["4 支自备羽毛球拍、3–6 颗耐打羽毛球", "已预约好的羽毛球场", "运动鞋、毛巾、足量饮水与记分纸笔"],
      fallback: "遇到户外大风或未订到标准球场，改在空地用两支拍子打“四人走马灯围圈颠球不落地”合作挑战。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "compete",
        playStyleLabel: "认真比一场",
        shortStyleLabel: "对抗",
        whyReplay: "每人和其余三人各搭一次，记录个人累计局分",
        teamSetup: "固定 4 人（编号 A/B/C/D），无需固定队伍，按 AB-CD、AC-BD、AD-BC 三轮自动平衡全部搭档组合。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "1 小时场地，每轮一局 15 分封顶。",
            segments: [
              { label: "热身拉球与抽签编号", minutes: 10, type: "setup" },
              { label: "第一轮：AB 对阵 CD", minutes: 12, type: "round" },
              { label: "换边补水休息", minutes: 4, type: "rest" },
              { label: "第二轮：AC 对阵 BD", minutes: 12, type: "round" },
              { label: "换边补水休息", minutes: 4, type: "rest" },
              { label: "第三轮：AD 对阵 BC", minutes: 12, type: "round" },
              { label: "汇总个人局分与拉伸收拍", minutes: 6, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 90,
            note: "1.5 小时场地，每轮打满两小局 15 分制直接累加小分。",
            segments: [
              { label: "热身拉球与抽签编号", minutes: 10, type: "setup" },
              { label: "第一轮：AB 对阵 CD（两小局）", minutes: 20, type: "round" },
              { label: "第一次补水休息", minutes: 5, type: "rest" },
              { label: "第二轮：AC 对阵 BD（两小局）", minutes: 20, type: "round" },
              { label: "第二次补水休息", minutes: 5, type: "rest" },
              { label: "第三轮：AD 对阵 BC（两小局）", minutes: 20, type: "round" },
              { label: "汇总个人总分与全身拉伸", minutes: 10, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一轮 · AB 对阵 CD",
            ruleChange: "标准双打发接发，摸清彼此前后场习惯。",
            instruction: "打完本轮将双方所得小分分别加到 A、B 与 C、D 名下。"
          },
          {
            roundNumber: 2,
            title: "第二轮 · AC 对阵 BD",
            ruleChange: "拆散首轮搭档重组，刚才的对手变成队友。",
            instruction: "开局前一分钟快速约定谁主封网、谁主后场高远过渡。"
          },
          {
            roundNumber: 3,
            title: "第三轮 · AD 对阵 BC",
            ruleChange: "最后一组全新搭档，决出今日百搭球友。",
            instruction: "重点拼防守耐心与多拍衔接，禁止为救险球鱼跃扑地。"
          }
        ],
        scoringAndTiebreak: "每人累计三轮所得局分（或小分），最高者获称“今日百搭王”；总分相同时并列获胜，不加赛消耗体力。",
        restPlan: "每轮打完强制场边坐休 4–5 分钟小口补水，避免连续高强度扣杀。",
        exitAndWrapup: "任一人腿脚疲劳可随时把剩余轮次改为半场定点平抽快挡趣味练习，以全员零伤痛离场为收尾。",
        rainPlan: "若原定露天球场遇雨，改订室内羽毛球馆或改期，不在湿滑水泥地勉强开打。",
        continueHint: "留好四人累计小分表，下次按今天排名 1+4 先搭对阵 2+3 开启复仇首轮。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "轮",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场三轮" }
      }
    },
    {
      id: "long-frisbee-nine-holes",
      version: "1.0.0",
      kind: "long",
      title: "飞盘九洞赛",
      subtitle: "每人亲手设计一洞目标线",
      categoryTag: "户外对抗",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family"],
      venues: ["lawn", "outdoor", "park"],
      players: { min: 2, max: 6, optimal: [3, 5] },
      minAge: 7,
      noiseLevel: "normal",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 110,
      advanceBookingRequired: false,
      requiredItems: ["frisbee", "pen_paper"],
      optionalItems: ["softball_cones"],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 20, max: 80, unknown: false, optionalWhenOwned: true, note: "自备软盘与目标圈 0 元，新购软飞盘及标志圈整组估 20–80 元" },
        basis: "只在获准活动的免费空场开展 0 元；器材自备 0 元，新购软盘与目标圈估 20–80 元。"
      }),
      openingLine: "前面那只帆布包就是第一洞球框，看谁能用最少投数让飞盘轻轻落进去！",
      steps: [
        "在获准活动的开阔空草地上，用标志圈、空背包或折好的外套当作移动“目标洞”，确保投掷走廊视野通透无路人。",
        "每洞大家从同一起点依次投出软盘，下一投以飞盘落点为新起点，直到盘面擦中或停进目标圈，记下本洞投数。",
        "前几洞打直线定距，中段加绕行路线，最后几洞由在场每人轮流设计起点与目标位置，累计总投数最少者胜。"
      ],
      endingCondition: "打满九洞（精简场可打精选六洞）统计个人或小队总投数即结束。",
      benefits: "融合高尔夫策略与散步节奏，不用冲刺抢盘，老少都能同场竞技。",
      drawbacks: "需要较为宽敞且游人稀少的获准草坪，大风天盘路偏差大。",
      risksAndExit: "严禁把树木枝干、花坛花卉、园区雕塑或长椅旁行人方向设为目标洞；前方 15 米内有人经过必须停投礼让；儿童须由成人陪同。",
      prepChecklist: ["1–3 只软质安全飞盘", "1 个醒目目标圈或空帆布袋", "记分卡与笔"],
      fallback: "空地面积偏小摆不开长距离球道时，改成同一目标圈围成六个不同角度短距起点打定点切盘赛。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "compete",
        playStyleLabel: "认真比一场",
        shortStyleLabel: "对抗",
        whyReplay: "只在获准空场，九种起点比总投数，每人设计一洞",
        teamSetup: "2–4 人可个人计杆，5–6 人分两组双人交替投盘（上一投队友投，下一投换搭档接力）；有儿童参与时每组配成人陪同。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "精选六洞（2 洞定距 + 2 洞绕弯 + 2 洞自设），紧凑好玩。",
            segments: [
              { label: "踏勘安全边界与试投定标", minutes: 10, type: "setup" },
              { label: "第 1–2 洞：直线定距热身", minutes: 15, type: "round" },
              { label: "补水休息", minutes: 5, type: "rest" },
              { label: "第 3–4 洞：弧线绕标挑战", minutes: 15, type: "round" },
              { label: "第 5–6 洞：玩家自设决胜洞", minutes: 10, type: "round" },
              { label: "核算总投数与清点场地", minutes: 5, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 120,
            note: "完整九洞巡回，每人都能亲手设计一洞考倒同伴。",
            segments: [
              { label: "踏勘安全边界与试投定标", minutes: 15, type: "setup" },
              { label: "第 1–3 洞：短中长直线热身", minutes: 25, type: "round" },
              { label: "第一次树荫补水休息", minutes: 10, type: "rest" },
              { label: "第 4–6 洞：指定左右侧绕行门", minutes: 25, type: "round" },
              { label: "第二次休息与构思自设洞", minutes: 10, type: "rest" },
              { label: "第 7–9 洞：每人设计一洞挑战", minutes: 25, type: "round" },
              { label: "核算九洞总杆数与收拾离场", minutes: 10, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一阶段 · 直线定距洞",
            ruleChange: "目标圈摆在正前 10–18 米平坦处，每洞封顶 6 投防卡关。",
            instruction: "离目标最远的人先投，确保所有人站在投掷者身后安全侧。"
          },
          {
            roundNumber: 2,
            title: "第二阶段 · 绕标门洞",
            ruleChange: "中途放一只标志物，飞盘必须从标志物指定一侧绕过才算有效进洞。",
            instruction: "练习正反手弧线控盘，落入禁区（如积水边）退回上一落点不罚分重投。"
          },
          {
            roundNumber: 3,
            title: "第三阶段 · 设计师签名洞",
            ruleChange: "由当前总投数落后者优先指定新起点与目标圈位置（限安全草坪内 25 米内）。",
            instruction: "设计师本人先做第一投开路，总投数最低者获胜，平手共享优胜。"
          }
        ],
        scoringAndTiebreak: "每洞按实际投数记杆（6 投未进记 6 杆直接收盘进下一洞），累计总杆数越低越优，同杆并列第一。",
        restPlan: "每打完三洞固定停下喝水休息 5–10 分钟，观察场地周边是否有新增游客需要避让。",
        exitAndWrapup: "若游客增多或天气转阴，打完当前洞即按已完成洞数结算成绩，带走所有标志物不留痕迹。",
        rainPlan: "遇雨改在室内用叠好的纸飞机或软布包投向三个不同距离的纸篓，同样打九洞计总投数。",
        continueHint: "记下本次九洞标准杆纪录，下次同场地尝试把全队平均杆数降低两杆。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "阶段",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场九洞" }
      }
    },
    {
      id: "long-bowling-chase-night",
      version: "1.0.0",
      kind: "long",
      title: "保龄球追分夜",
      subtitle: "不比绝对高分，只比谁比第一局进步大",
      categoryTag: "场馆对抗",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family", "business"],
      venues: ["bowling_alley", "indoor_court"],
      players: { min: 4, max: 8, optimal: [4, 6] },
      minAge: 8,
      noiseLevel: "lively",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 80,
      regularPlayMinutes: 110,
      advanceBookingRequired: true,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: ["确认保龄球馆球道开放、鞋租尺码齐全、轻磅球（6–8磅）及儿童防洗沟护栏可用"],
      cost: makeCost({
        groupFixed: { min: 160, max: 600, unknown: false },
        basis: "按 4–8 人在球馆打 2–3 局连专用鞋租整组粗估 160–600 元（依城市、平日周末与按局/按时套餐差异大，须提前核价）。"
      }),
      openingLine: "第一局随便扔不用怕洗沟——因为第二局我们只比哪一队比自己的第一局进步更多！",
      steps: [
        "换好专用防滑球鞋，按手指孔合手且手腕不吃力原则挑选合适磅数的球，全员先打第一局记下各自的“个人基线分”。",
        "中场休息时按第一局分数高低蛇形交叉分出总分相近的两队（第1+第4名对第2+第3名）。",
        "第二局正式追分赛：每人用第二局得分减去自己第一局基线分得到“个人进步值”，按队比较全队平均进步幅度决胜。"
      ],
      endingCondition: "完成基线局与团队追分局（完整场加赛一局双人交替补中挑战）退鞋结算即完成。",
      benefits: "老手基线高想再涨分不易，新手稍微找准节奏就能狂涨三十分成为全队功臣。",
      drawbacks: "场馆消费相对较高，需前往营业保龄球馆。",
      risksAndExit: "严禁穿普通鞋踏过犯规线（球道涂油极滑）；必须待回球机停稳再单手侧托取球防夹手；儿童选最轻磅球并由成人看护，手腕酸痛立即停投。",
      prepChecklist: ["提前电话核实球馆空道与计费方式", "穿干净棉袜方便换专用球鞋", "一张记基线与进步差值的纸笔"],
      fallback: "球馆满道等位太久时，改在平桌或走廊用六个空矿泉水瓶摆三角阵，用软球玩桌面/走廊迷你保龄追分赛。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "compete",
        playStyleLabel: "认真比一场",
        shortStyleLabel: "对抗",
        whyReplay: "第一局立个人基线，第二局按队比较平均进步幅度",
        teamSetup: "4–8 人先各自打完基线局，再按基线排名蛇形均分为两队（有孩子参与时两队均配成人协助选轻球与看护取球安全）。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 90,
            note: "经典两局制：第一局立基线 + 第二局团队进步追分。",
            segments: [
              { label: "换鞋选合适磅数球与规则说明", minutes: 10, type: "setup" },
              { label: "第一局：个人基线局（10格）", minutes: 30, type: "round" },
              { label: "中场休息与按基线蛇形分队", minutes: 10, type: "rest" },
              { label: "第二局：团队进步追分局（10格）", minutes: 30, type: "round" },
              { label: "核算两队平均进步分与退鞋收尾", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 120,
            note: "三局尽兴制：两局追分赛后加一场双人接力补中赛。",
            segments: [
              { label: "换鞋选合适磅数球与试投道热身", minutes: 15, type: "setup" },
              { label: "第一局：个人基线局（10格）", minutes: 30, type: "round" },
              { label: "第一次休息与蛇形分队", minutes: 10, type: "rest" },
              { label: "第二局：团队进步追分局（10格）", minutes: 30, type: "round" },
              { label: "第二次喝水休息", minutes: 5, type: "rest" },
              { label: "第三局：双人合作交替补中赛", minutes: 20, type: "round" },
              { label: "颁发进步王与默契补中奖、退鞋", minutes: 10, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一局 · 个人基线局",
            ruleChange: "不计团队输赢，每人打满 10 格建立今日初始基准线（儿童可统一开启护栏且第二局保持一致）。",
            instruction: "重点试准助走三步节奏，不发猛力甩腕。"
          },
          {
            roundNumber: 2,
            title: "第二局 · 团队进步追分局",
            ruleChange: "每人得分减去首局基线分 = 个人进步分（可正可负），比拼两队人均进步分。",
            instruction: "队友互相提醒站位瞄准箭头，每打出一次补中全队击掌。"
          },
          {
            roundNumber: 3,
            title: "第三局 · 合作补中加赛（完整场）",
            ruleChange: "每格第一球由队员甲投，留下的残瓶由队员乙负责第二球补中。",
            instruction: "彻底变成两人合打一格，体验替队友收尾清瓶的高光时刻。"
          }
        ],
        scoringAndTiebreak: "以两队人均进步分（精确到小数点后一位）定胜负；若完全持平则看第二局哪队合计补中（Spare）次数多，仍平则共享优胜。",
        restPlan: "两局之间坐休 10 分钟活动手指手腕并补水，不急于连投。",
        exitAndWrapup: "手臂疲劳者可在后半程改打双人合投一格减少一半投球量，按时归还球鞋与公用球。",
        rainPlan: "本身即为全天候室内场馆项目，风雨无阻；注意雨天进馆换鞋前擦干鞋底防带水入助走区。",
        continueHint: "记下每人本次两局平均分作为下次长期基线，看看下个月谁能刷新个人最高单局。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "局",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场两至三局" }
      }
    },

    // ==================== 边走边探索 · 探索（4 项） ====================
    {
      id: "long-missing-postcard",
      anchorId: "postcard",
      version: "1.0.0",
      kind: "long",
      title: "失踪的明信片",
      subtitle: "半张手绘线索与一百年后的定格来信",
      categoryTag: "公园探索",
      primaryScene: "family",
      compatibleScenes: ["family", "friends", "business"],
      venues: ["park", "outdoor"],
      players: { min: 4, max: 12, optimal: [4, 10] },
      minAge: 7,
      noiseLevel: "normal",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 80,
      regularPlayMinutes: 110,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: ["phone_camera"],
      venueChecks: [],
      cost: makeCost({
        purchase: {
          min: 2,
          max: 10,
          unknown: false,
          optionalWhenOwned: true,
          note: "纸笔自备 0 元，临时购买卡纸与笔整组估 2–10 元"
        },
        basis: "白天免费开放步行园区 0 元；每队三张卡纸与答题纸笔自备 0 元，添置整组估 2–10 元。"
      }),
      openingLine: "一百年后的游客只寄回半张明信片。你们能找到他当年站的地方吗？",
      steps: [
        "写半张卡：在白天开放、边界清楚的步行园区约定集合点与返回时间，分两队（每支有孩子的队均须有成人全程同行）。各选三处固定景物（精简场两处），画局部图、写一句不标地名的谜面，另折好一句方位提示，回集合点交换题卡（答案留本队手里）。",
        "找回原址：各队一起慢步寻找对方题卡原址，在卡上补画周边景物和一个题面没写的新细节；每题可拆开折好的方位提示一次。按时返回核对计分。",
        "未来来信：交换一张已找回的卡，续写一百年后这里发生的小故事，另一队用静止定格动作还原最后一幕；合起来选出展览标题与封面带走留念。"
      ],
      endingCondition: "完成核对计分、定格还原表演并将全部手绘明信片整理成册即圆满收场。",
      benefits: "大人负责安全导航，孩子往往最先发现大人忽略的雕花、木纹或石阶细节，还能带走一套独一无二的手绘旅行纪念册。",
      drawbacks: "谜面若写得过于抽象会卡住寻址，出题时务必同步写好那句折起来的方位提示。",
      risksAndExit: "每支有孩子的队伍必须有成人全程陪同看护；严格避开水岸边缘、机动车道、陡坡与施工区；不拍陌生人、不在园区藏放实物、全程步行绝不比拼奔跑速度。",
      prepChecklist: [
        "每队 3 张空白卡纸（A6 或裁半 A4 纸）+ 1 张答题记分纸",
        "每队 2 支好写的水笔与硬垫板，手机设好返回集合闹钟"
      ],
      fallback: "遇到下雨天，改在博物馆公共门厅、商场连廊或自家大客厅，以建筑装饰局部和公共展陈细节出题寻访。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "explore",
        playStyleLabel: "边走边探索",
        shortStyleLabel: "探索",
        whyReplay: "两队互出线索，最后把对方写的结尾演成定格画面",
        teamSetup: "4–12 人分两队，每队 2–6 人结伴同行不拆单；若有儿童参加，两支队伍均必须配备成人全程陪同导航与安全看护。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 90,
            note: "每队出 2 张半卡，缩在单座庭院或半片园区内从容完成。",
            segments: [
              { label: "划定园区边界、分队与约定集合时间", minutes: 10, type: "setup" },
              { label: "第一幕：写半张卡（每队2张+折方位提示）", minutes: 15, type: "round" },
              { label: "回集合点交换题卡与补水休息", minutes: 10, type: "rest" },
              { label: "第二幕：步行找回原址与补画细节", minutes: 25, type: "round" },
              { label: "第三幕：核对计分、百年来信与定格表演", minutes: 25, type: "round" },
              { label: "选定封面标题并整理成册", minutes: 5, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 120,
            note: "每队出满 3 张半卡，两小时收获六张完整故事明信片。",
            segments: [
              { label: "划定园区边界、分队与约定集合时间", minutes: 10, type: "setup" },
              { label: "第一幕：写半张卡（每队3张+折方位提示）", minutes: 25, type: "round" },
              { label: "回集合点交换题卡与补水休息", minutes: 10, type: "rest" },
              { label: "第二幕：步行找回原址与补画细节", minutes: 35, type: "round" },
              { label: "第三幕：核对计分、百年来信与定格表演", minutes: 25, type: "round" },
              { label: "选定展览标题与封面、整理装册", minutes: 15, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一幕 · 写半张卡",
            ruleChange: "只选固定不动景物（长椅木纹、亭角、路灯底座），不选移动车辆行人，不写地名。",
            instruction: "正面留一半空白给对方补画，背面折角藏一句具体方位提示（如“在紫藤廊架往南二十步”）。"
          },
          {
            roundNumber: 2,
            title: "第二幕 · 找回原址",
            ruleChange: "每张不用提示答对得 2 分，拆开提示后答对得 1 分，补画的新细节经核实再 +1 分。",
            instruction: "若园区里恰有两处景物都完全符合题面特征，找到任意一处均算答对得分，到点无论找完几张都准时回集合点。"
          },
          {
            roundNumber: 3,
            title: "第三幕 · 未来来信",
            ruleChange: "互挑一张已完成卡续写百年后故事，对方全队摆出三秒静止定格画面还原结局。",
            instruction: "寻址得分高者负责定整套卡的展览标题，另一队负责选哪张当封面；同分则互换提案后一起敲定。"
          }
        ],
        scoringAndTiebreak: "每卡最高 3 分（直答 2 分 / 用提示 1 分 + 核实细节 1 分）；得分仅决定选标题还是选封面的分工，同分互换提案共选。",
        restPlan: "出题结束回集合点固定坐休 10 分钟喝水清点人数，寻址后坐定在阴凉亭廊完成核对与续写。",
        exitAndWrapup: "中途起风变天或孩子走累时，立即回集合点就已找回的题卡直接进入“未来来信”收尾，未找完的题卡留作下期悬念。",
        rainPlan: "下雨改用室内公共文化场馆门厅、有顶连廊或居家房间装饰细节，无需淋雨照常互出局部图。",
        continueHint: "专门留出今天最难猜的一张题卡，下次换一座新公园，先找一个居然也能用同一句谜面解释得通的新答案。",
        featuredContinuation: true,
        maxStages: 3,
        stageUnitLabel: "幕",
        continuationFields: [
          { key: "teamASolved", label: "一队已解题数", type: "number", defaultValue: 0 },
          { key: "teamBSolved", label: "二队已解题数", type: "number", defaultValue: 0 },
          { key: "solvedSummary", label: "已解题与补画细节记录", type: "text", placeholder: "如：已找回木长椅与石桥两张，补画了桥栏莲花刻纹" },
          { key: "hardestClue", label: "留待下次换园重解的最难谜面", type: "text", placeholder: "如：我有四条腿，每天送走几百个人" }
        ],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场三幕" }
      }
    },
    {
      id: "long-park-orienteering-relay",
      version: "1.0.0",
      kind: "long",
      title: "公园定向接力",
      subtitle: "同一张图自己排路线，步行不拼快慢",
      categoryTag: "公园探索",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family", "business"],
      venues: ["park", "outdoor"],
      players: { min: 4, max: 12, optimal: [4, 10] },
      minAge: 7,
      noiseLevel: "normal",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 10, unknown: false, optionalWhenOwned: true, note: "纸笔自备 0 元，临时购置纸笔整组估 2–10 元" },
        basis: "照公园入口免费导览牌手绘简图 0 元，纸笔自备 0 元，添置估 2–10 元。"
      }),
      openingLine: "地图上标了六个亭子和碑刻，远的分高近的分低——不准跑，看哪队路线规划最聪明！",
      steps: [
        "在公园导览牌前用十分钟手绘两份相同简图，标出 6–8 处清晰公共地标，按远近标上 10、20、30 分值。",
        "分两队（有孩子时每队均配成人同行），各队用三分钟商量先去哪、放弃哪，规定全程只能常速步行，到地标处抄下牌上一句指定字样作凭证。",
        "中场回中心点可换领一次“双倍加分目标”，准时在截止分钟前回到终点（超时每分钟扣 5 分），复盘路线取舍。"
      ],
      endingCondition: "截止时间全员回到集合点核对地标凭证并对比两队手绘轨迹图即结束。",
      benefits: "比拼的是路线规划与时间估算而非体能冲刺，散步聊天两不误。",
      drawbacks: "需要园区内部有清晰的指示牌与环状步道网络。",
      risksAndExit: "严禁奔跑抢时间或翻越绿化带抄近道；远离亲水无护栏岸线；儿童所在队伍须成人全程带队；迟到只扣游戏虚拟分绝不催促猛跑。",
      prepChecklist: ["空白硬卡纸或笔记本、两支笔", "在公园入口导览图前统一对表定截止时间"],
      fallback: "园区导览牌不清晰时，改以中央广场为圆心，在视线可及的东南西北四角各定两处醒目景物做微缩定向。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "explore",
        playStyleLabel: "边走边探索",
        shortStyleLabel: "探索",
        whyReplay: "各队自行排序找地标，同样的路分值不同，步行不拼速度",
        teamSetup: "4–12 人分 2–3 支小队，每队 2–4 人整队同进退；凡有儿童参与的小队均须有成人全程陪同把控安全与时间。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "6 个近中距地标，两段式寻访适合一小时轻探索。",
            segments: [
              { label: "对着导览牌手绘6点草图与标分", minutes: 10, type: "setup" },
              { label: "第一段：自选路线步行寻访前3点", minutes: 15, type: "round" },
              { label: "回中心亭补水与领取加分卡", minutes: 5, type: "rest" },
              { label: "第二段：差额取舍冲刺目标点并返程", minutes: 20, type: "round" },
              { label: "核对地标抄词与路线轨迹对比", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 90,
            note: "8 个远中近地标，路线取舍空间更大。",
            segments: [
              { label: "对着导览牌手绘8点草图与标分", minutes: 15, type: "setup" },
              { label: "第一段：首轮路径规划与寻访", minutes: 20, type: "round" },
              { label: "中心点集合休息与互设1个必经点", minutes: 10, type: "rest" },
              { label: "第二段：带必经点二次规划寻访返程", minutes: 30, type: "round" },
              { label: "核对凭证、画出两队路线并分享最优解", minutes: 15, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一轮 · 读图排序",
            ruleChange: "拿到同款 6–8 点分值图，出发前先在纸背写下计划顺序。",
            instruction: "严格按常速散步前进，在每个地标记下说明牌第 1 个词即可，不留任何垃圾或涂画。"
          },
          {
            roundNumber: 2,
            title: "第二轮 · 变数加权",
            ruleChange: "中场休息时对手队可指定一个你们下半程若顺路经过可获双倍分数的地标。",
            instruction: "根据剩余分钟果断砍掉偏远点，优先保证准点回集合点不被扣超时分。"
          },
          {
            roundNumber: 3,
            title: "第三轮 · 轨迹叠图复盘",
            ruleChange: "两队用不同线型把实际走过的路画到同一张总图上。",
            instruction: "常常会发现少走三分之一冤枉路的一队反而得分更高。"
          }
        ],
        scoringAndTiebreak: "实得地标分减去超时扣分（每超 1 分钟扣 5 分，超 5 分钟以上最多扣 25 分）；同分时以步行总折返弯路更少者并列优胜。",
        restPlan: "上下半程之间在中心亭固定坐休 5–10 分钟喝水清点队员。",
        exitAndWrapup: "体力不足或天气变化时提前返回中心亭，按已抵达点结算并直接进入轨迹复盘。",
        rainPlan: "遇雨改在大型博物馆或图书馆公共导览层，用楼层展厅平面图做静音步行寻展牌挑战。",
        continueHint: "收好手绘公园草图，下次反向以终点为起点，试试看能不能走出一条不重复今天路段的新满分解。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "轮",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场两段" }
      }
    },
    {
      id: "long-city-sound-detective",
      version: "1.0.0",
      kind: "long",
      title: "城市声音侦探",
      subtitle: "只写拟声词与节拍，交换本子找声源",
      categoryTag: "感官探索",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family", "solo"],
      venues: ["park", "walkway", "outdoor"],
      players: { min: 2, max: 8, optimal: [2, 6] },
      minAge: 6,
      noiseLevel: "quiet",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 2, max: 10, unknown: false, optionalWhenOwned: true, note: "本子与笔自备 0 元，临时购买估 2–10 元" },
        basis: "公共街园步行采集环境声谱 0 元，纸笔自备 0 元，添置估 2–10 元。"
      }),
      openingLine: "“沙—沙—嗒、嗒、叮！”不录音只写节奏，你们能循着这张纸找到刚才是哪棵树下发出的声音吗？",
      steps: [
        "约定一片安静清晰的公园或步行街区范围，统一节奏记号（长音画横线、短促音画圆点、配汉字拟声词），不录音、绝不记人声谈话。",
        "分两组（2 人时各自走二十步内视线可及范围；有孩子须成人同行）采集三段有辨识度的固定环境声（如竹林风声、喷泉落水、风铃、石桥脚步回音）。",
        "回长椅交换笔记本，凭拟声词与快慢节拍去把这三处声源找出来，最后用拍桌弹舌把整张声谱合奏一遍。"
      ],
      endingCondition: "找回声源并合奏完今日城市声景小谱即收场。",
      benefits: "不依赖任何电子录音设备，把耳朵重新打开，连风吹不同树叶的差别都能听出来。",
      drawbacks: "施工路段或广场音响旁环境噪音过大无法辨析细声。",
      risksAndExit: "严禁贴近偷听或记录任何路人私人交谈；严禁靠近机动车道听车流或探身水岸听水声；儿童全程由成人牵护在视线内。",
      prepChecklist: ["每组一本巴掌大便签本与笔", "选择远离大马路与大喇叭的园林或安静街巷"],
      fallback: "户外突遇大雨时，退入亭廊或室内窗边，改采“雨滴打在屋檐、伞面、树叶、石阶四种材质上的不同节奏谱”。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "explore",
        playStyleLabel: "边走边探索",
        shortStyleLabel: "探索",
        whyReplay: "只写拟声词和节奏，交换后寻找声源，避开私人谈话",
        teamSetup: "2–3 人时可单人视线内互换声谱，4–8 人分两支采声小队；有儿童参与时每队均须成人陪同。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "每组采 2 段特色环境声谱，一小时轻松走完。",
            segments: [
              { label: "定界与约定拟声节拍记号", minutes: 10, type: "setup" },
              { label: "第一轮：分组采声手写 2 段节奏谱", minutes: 15, type: "round" },
              { label: "回长椅交换本子与喝水休息", minutes: 5, type: "rest" },
              { label: "第二轮：按谱寻源与现场听辨验证", minutes: 20, type: "round" },
              { label: "第三轮：拍手拟声合奏今日声景", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 90,
            note: "每组采 3 段高低频不同声谱，含四声部合奏编排。",
            segments: [
              { label: "定界与试写一段示范声谱", minutes: 10, type: "setup" },
              { label: "第一轮：分组采声手写 3 段节奏谱", minutes: 25, type: "round" },
              { label: "回长椅交换本子与休息", minutes: 10, type: "rest" },
              { label: "第二轮：按谱寻源并补记一条新和声", minutes: 30, type: "round" },
              { label: "第三轮：分声部口技合奏与命名留存", minutes: 15, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一轮 · 采声记谱",
            ruleChange: "只准写拟声词、高低起伏线和快慢拍点，不准直接写“喷泉”“秋千”等物体名。",
            instruction: "优先找持续重复出现的稳定环境声，另在页脚折角写一个大方位的兜底提示。"
          },
          {
            roundNumber: 2,
            title: "第二轮 · 换谱寻源",
            ruleChange: "先边轻念对方写的“嗒—哗啦—嗒”边慢走对照，听出同款节奏即得分。",
            instruction: "哪怕找到的不是出题那棵树，只要节奏质感完全吻合也算侦破成功。"
          },
          {
            roundNumber: 3,
            title: "第三轮 · 城市声景合奏",
            ruleChange: "每人认领本子里的一行拟声词，由一人打拍子叠入四个声部。",
            instruction: "三十秒就能用嘴巴和指尖还原整座公园的午后白噪音。"
          }
        ],
        scoringAndTiebreak: "每成功寻回一段声源记 2 分、折开方位提示寻回记 1 分；重在最后合奏成曲，不分败者。",
        restPlan: "采声与寻源之间在集合长椅静坐休息 5–10 分钟喝水护嗓。",
        exitAndWrapup: "随时可在长椅收队，将写满拟声词的纸页签上日期与公园名折成纪念书签。",
        rainPlan: "雨天在走廊或自家阳台听雨落不同器皿、翻书页、烧水壶鸣响，做成《雨天室内声谱》。",
        continueHint: "保留这页早春或秋日声谱，换个季节再来同一处长椅核对哪些声音消失了、哪些新声音登场了。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "轮",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场三轮" }
      }
    },
    {
      id: "long-cycling-puzzle-day",
      version: "1.0.0",
      kind: "long",
      title: "骑行拼图日",
      subtitle: "绿道停稳取景，回程拼成一幅长卷",
      categoryTag: "绿道探索",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family"],
      venues: ["greenway", "outdoor"],
      players: { min: 2, max: 6, optimal: [2, 4] },
      minAge: 12,
      noiseLevel: "normal",
      energyLevel: "high",
      interruptible: true,
      prepMinutes: 15,
      minPlayMinutes: 105,
      regularPlayMinutes: 165,
      advanceBookingRequired: false,
      requiredItems: ["bicycle_helmet", "pen_paper"],
      optionalItems: ["phone_camera"],
      venueChecks: ["确认所选路段为合法开放的非机动专用骑行绿道、天气晴朗无大风积水、全员头盔合身且车闸胎压完好"],
      cost: makeCost({
        groupFixed: { min: 0, max: 90, unknown: false },
        basis: "自备自行车及合身头盔 0 元；免费绿道通行 0 元，中途饮水与简餐能量补给按 2–6 人整组估 0–90 元（若租公共单车费用另核）。"
      }),
      openingLine: "今天我们不刷均速——每骑二十分钟在观景台停稳车，每人速写一截地平线，回来拼成三米长卷！",
      steps: [
        "出发前严格检查前后刹车、车铃与胎压，全员戴妥合身头盔（须满足法定上路骑行年龄且有成人全程同行），只在专用骑行绿道慢骑。",
        "去程与返程共选 4–6 处绿道正规休息驿站，必须把车完全停稳架好走入休息区后，才拿出折页纸或手机，让左边缘接上一张的右边缘画/拍一段风景。",
        "回到终点茶歇处，把所有人的分段画面首尾拼接成一幅连续的《绿道横卷》，标上风向与里程。"
      ],
      endingCondition: "平安返回起点/终点驿站，把各段取景拼成长卷并命名收好即结束。",
      benefits: "彻底告别埋头猛蹬的枯燥拉练，每次停靠都有期待，拼合长卷那一刻极具仪式感。",
      drawbacks: "受天气、风力及专用绿道条件限制严格，准备与往返耗时较长。",
      risksAndExit: "严禁在骑行移动中单手掏手机拍照、看表或并排闲聊占道；必须满 12 周岁且成人同行方可骑行公共绿道；遇逆风体力透支、机械异响或变天立即在最近驿站收队返程。",
      prepChecklist: [
        "每人一辆车况完好的自行车与合身骑行头盔（必戴）",
        "折成风琴折的长条画纸与笔（或手机）",
        "充足饮用水、防晒用品与简易补给"
      ],
      fallback: "遇到降雨、大风或车辆故障取消骑行，改为沿滨水步道徒步三公里完成同样首尾相连的四折页速写长卷。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "explore",
        playStyleLabel: "边走边探索",
        shortStyleLabel: "探索",
        whyReplay: "成人在许可骑行绿道同行，停稳后才取景，回程排成一幅长卷",
        teamSetup: "2–6 人单列纵队保持安全车距骑行，指定领骑控速（不超 15km/h 休闲配速）与收尾照应；未成年满 12 岁参与者须成人全程护航。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 120,
            note: "约 8–12 公里短环线，4 个驿站停靠拼成四联画卷。",
            segments: [
              { label: "检车试刹、戴妥头盔与确认4处停靠点", minutes: 15, type: "setup" },
              { label: "去程绿道休闲骑行与前2站停稳取景", minutes: 35, type: "round" },
              { label: "折返驿站补水休整与核对画纸衔接线", minutes: 15, type: "rest" },
              { label: "返程绿道骑行与后2站停稳补景", minutes: 35, type: "round" },
              { label: "终点拼合四联长卷、题名与拉伸", minutes: 20, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 180,
            note: "约 15–20 公里风景绿道，6 站停靠完成完整风琴折长卷。",
            segments: [
              { label: "检车试刹、戴妥头盔与分配长卷接口高线", minutes: 20, type: "setup" },
              { label: "第一段：顺风绿道骑行与3站停稳取景", minutes: 50, type: "round" },
              { label: "中途大驿站补给饮水与休息", minutes: 20, type: "rest" },
              { label: "第二段：返程补齐3段过渡视野镜头", minutes: 55, type: "round" },
              { label: "终点茶歇拼接六联长卷与沿途故事串讲", minutes: 35, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一段 · 定高线去程采风",
            ruleChange: "在纸条左右边缘中心各点一个衔接圆点，保证每站地平线在同高度接得上。",
            instruction: "骑行时不找景，只在抵达正规观景驿站架稳车辆后才动笔或按快门。"
          },
          {
            roundNumber: 2,
            title: "第二段 · 折返补缺桥梁",
            ruleChange: "返程专门挑两段风景差异最大的过渡点（如树林转开阔水面）做衔接帧。",
            instruction: "下坡路段提前轻点双刹减速，不追逐超车。"
          },
          {
            roundNumber: 3,
            title: "第三段 · 长卷合龙",
            ruleChange: "把各人画页按非地理顺序试排一次，再按真实骑行顺序排一次。",
            instruction: "标出每站停靠时刻与风吹方向，折成一册可放入口袋的风琴画本。"
          }
        ],
        scoringAndTiebreak: "合作共创项目不计竞争输赢，以全员安全完赛且长卷地平线首尾严丝合缝为满分。",
        restPlan: "每骑行 20–25 分钟必进驿站停休 5–10 分钟喝水，中途大休 15–20 分钟补充碳水与水分。",
        exitAndWrapup: "任何队员腿酸或遇逆风降温即在当前点折返，按已绘页数收拢为精品短卷。",
        rainPlan: "遇雨或路面湿滑坚决不骑车，改在室内把上次旅行照片或窗外街景手绘拼成桌面风琴折长卷。",
        continueHint: "下次选另一条方向的绿道，让新长卷的第一页接在今天最后一页的右边，一年拼成城市四方环卷。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "段",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场三段" }
      }
    },

    // ==================== 一起做件事 · 共创（4 项） ====================
    {
      id: "long-tidal-harbour",
      anchorId: "harbour",
      version: "1.0.0",
      kind: "long",
      title: "潮汐码头",
      subtitle: "两队抢船货却共用一道堤坝，算太狠会一起输",
      categoryTag: "室内策略",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family", "business"],
      venues: ["flat_table", "home", "indoor", "meeting_room"],
      players: { min: 4, max: 8, optimal: [4, 8] },
      minAge: 9,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 15,
      minPlayMinutes: 60,
      regularPlayMinutes: 90,
      advanceBookingRequired: false,
      requiredItems: ["poker", "pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: {
          min: 5,
          max: 15,
          unknown: false,
          optionalWhenOwned: true,
          note: "自备扑克与纸笔 0 元，临时买一副扑克整组估 5–15 元"
        },
        basis: "室内桌面进行，自备扑克纸笔 0 元；买牌估 5–15 元。全程用纸笔记虚拟币，绝不用真钱或奖罚。"
      }),
      openingLine: "这批货你们尽管拿。可堤坝还差两块木板，你们打算留几枚币？",
      steps: [
        "看潮位：两队围桌，一副扑克只留 A 至 9（A 算 1）。每轮两队各有 10 枚纸面虚拟币（不跨轮结转），翻开三张牌作三批船货；公开本轮修堤需求：第一轮两队合计需 4 币，第二轮 6 币，第三轮 8 币。",
        "拍三次：讨论一分钟后从左往右逐张暗标竞拍，各写一个不超过当前余额的非负整数同时亮出；高价方扣币得货值，低价方不扣，平价流拍双方不扣（第三轮最后一批货值翻倍）。",
        "守住码头：三批拍完后，两队秘密写下愿投入修堤的剩余币同时亮出扣除；合计达标则本轮货值正式入账，否则决堤两队本轮均得 0 分！三轮至少守住两轮港口才存续，再按累计货值定冠军，否则两队共同落败。"
      ],
      endingCondition: "三轮潮汐竞拍与守堤全部结算完毕（先判定是否守满两轮保住港口，再比拼累计船货总分）。",
      benefits: "既有竞拍心理战又有唇亡齿寒的公共合作，谈判、试探与让步戏剧张力拉满。",
      drawbacks: "善于心算的人容易主导全队报价，需要严格执行轮值发言人与记账员制度。",
      risksAndExit: "每轮强制轮换记账员和出价代表，允许公开商量但严禁针对个人指责评价；算账吃力就全程公开双方余额，出价不小心超额当场重写即可；全程零真钱零赌注。",
      prepChecklist: [
        "一副扑克（挑出 A–9 共 36 张，或手写 1–9 数字纸条）",
        "两队的暗标小纸片、总账表与两支笔"
      ],
      fallback: "手边没有扑克牌时，直接撕九张纸条写上数字 1 到 9，每轮抽三张记录货值后放回重洗即可。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "cocreate",
        playStyleLabel: "一起做件事",
        shortStyleLabel: "共创",
        whyReplay: "两队竞拍船货，共用堤坝，可能一起输",
        teamSetup: "4–8 人均分两队围桌而坐，每队 2–4 人；每轮开始前各队先指定本轮的记账员与亮牌发言人（有 9 岁以上儿童参与时由成人陪同搭档，让孩子体验一次亮牌代表）。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 75,
            note: "每轮限时 15 分钟快节奏谈判，适合晚饭后或转场第二局。",
            segments: [
              { label: "讲清规则与不计分试拍一轮", minutes: 15, type: "setup" },
              { label: "第一轮：小潮期（堤坝需求 4 币）", minutes: 15, type: "round" },
              { label: "第一次喝水休息与换发言人", minutes: 5, type: "rest" },
              { label: "第二轮：中潮期（堤坝需求 6 币）", minutes: 15, type: "round" },
              { label: "第二次喝水休息与换发言人", minutes: 5, type: "rest" },
              { label: "第三轮：大潮期（堤坝需求 8 币，末货翻倍）", minutes: 15, type: "round" },
              { label: "复盘港口存续与累计货值结算", minutes: 5, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 105,
            note: "每轮 25 分钟，留足队内密商与跨队修堤谈判空间。",
            segments: [
              { label: "讲清规则与不计分试拍一轮", minutes: 15, type: "setup" },
              { label: "第一轮：小潮期（堤坝需求 4 币）", minutes: 25, type: "round" },
              { label: "第一次喝水休息与换发言人", minutes: 5, type: "rest" },
              { label: "第二轮：中潮期（堤坝需求 6 币）", minutes: 25, type: "round" },
              { label: "第二次喝水休息与换发言人", minutes: 5, type: "rest" },
              { label: "第三轮：大潮期（堤坝需求 8 币，末货翻倍）", minutes: 25, type: "round" },
              { label: "复盘三轮博弈转折点与记录牌序", minutes: 5, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一轮 · 小潮期（修堤需合计 4 币）",
            ruleChange: "双方各领 10 虚拟币，翻三张货牌；修堤门槛仅 4 币，余币较宽裕。",
            instruction: "拍完三货后秘密投币修堤，合计 ≥4 币则各自所拍货值入账，否则双双归零。"
          },
          {
            roundNumber: 2,
            title: "第二轮 · 中潮期（修堤需合计 6 币）",
            ruleChange: "余额重置为各 10 币（上轮余币作废），修堤门槛升至 6 币。",
            instruction: "竞拍花掉超过 14 币就会导致双方总余币不足 6 币铁定决堤，出价前必须盯紧两队总消耗。"
          },
          {
            roundNumber: 3,
            title: "第三轮 · 大潮期（修堤需合计 8 币 · 末货翻倍）",
            ruleChange: "余额重置为各 10 币，第三批货牌点数翻倍，修堤门槛高达 8 币！",
            instruction: "例：若拍完后双方只剩 3 币和 4 币，即使全投也凑不够 8 币；若前两轮曾决堤一次，本轮必须携手守住否则全港皆输。"
          }
        ],
        scoringAndTiebreak: "先验港口存续：三轮中至少守住两轮堤坝才算港口存续，再由累计入账货值高者夺冠（同分共享冠军）；若决堤两轮及以上则两队共同落败。",
        restPlan: "每轮结算后固定休息 5 分钟，顺便把记账纸与出价笔交给下一位轮值队友。",
        exitAndWrapup: "需提前结束时可记下当前轮次、已守堤次数与三轮牌序存档，下次原班人马十分钟即可续完第三轮。",
        rainPlan: "全室内平桌项目，本身即是户外运动遇雨时的头号王牌雨备方案。",
        continueHint: "在纸上保存今天三轮翻出的 9 张货牌顺序，下次两队交换席位重玩完全相同的一组货，比较这回能不能保住全部三轮堤坝。",
        featuredContinuation: true,
        maxStages: 3,
        stageUnitLabel: "轮",
        continuationFields: [
          { key: "dykeSuccessCount", label: "已成功守堤次数（0–3）", type: "number", defaultValue: 0 },
          { key: "teamACargoScore", label: "甲队累计入账货值分", type: "number", defaultValue: 0 },
          { key: "teamBCargoScore", label: "乙队累计入账货值分", type: "number", defaultValue: 0 },
          { key: "cardOrderRecord", label: "三轮货牌顺序记录（供重玩对照）", type: "text", placeholder: "如：R1[3,7,5] R2[8,2,6] R3待翻" }
        ],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场三轮" }
      }
    },
    {
      id: "long-one-take-film-fest",
      version: "1.0.0",
      kind: "long",
      title: "一镜到底电影节",
      subtitle: "同三张签换位导演重拍一版神反转",
      categoryTag: "影像共创",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family", "business"],
      venues: ["home", "indoor", "park"],
      players: { min: 3, max: 10, optimal: [4, 8] },
      minAge: 8,
      noiseLevel: "normal",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 15,
      minPlayMinutes: 75,
      regularPlayMinutes: 135,
      advanceBookingRequired: false,
      requiredItems: ["phone_camera", "pen_paper"],
      optionalItems: ["household"],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 0, max: 10, unknown: false, optionalWhenOwned: true, note: "使用自备手机与便签纸 0 元，添置便签笔估 0–10 元" },
        basis: "使用自备手机录制不剪辑 0 元，纸条道具自备 0 元，添置文具上限 10 元。"
      }),
      openingLine: "地点是走廊尽头、道具是一把雨伞、最后一句台词必须是“原来钥匙在你这儿”——不剪辑一镜拍完！",
      steps: [
        "准备三叠签纸分别写：一个现场可用角落、一件手边普通道具、一句指定收尾台词；随机各抽一张组成今日命题。",
        "第一轮推选导演与摄影师，排练走位后用手机连续录制 60–90 秒不按暂停的一镜到底短片。",
        "中场回放笑过一轮后，保留完全相同的三张命题签，换一位新导演把刚才的悬疑风改成喜剧或默片风重拍第二版，最后办迷你首映礼互颁趣味奖。"
      ],
      endingCondition: "两版同命题不同风格的短片完成本地首映与口头颁奖即落幕。",
      benefits: "不剪辑省去了枯燥后期，换导演重拍同一命题能撞出意想不到的喜剧效果。",
      drawbacks: "公共场所拍摄容易拘谨或框入路人，优先在自家客厅或安静庭院角落开展。",
      risksAndExit: "摄影师倒退跟拍时身旁必须专设一名“安全领航员”看路防绊倒撞墙；绝不做攀爬高处或危险特技动作；不拍路人，视频仅现场回放未经全员同意绝不上传公网；不想出镜者可专任编剧、场记打板或画外旁白。",
      prepChecklist: ["一部有电量的自备手机", "9 张抽签小纸条与笔", "两三件日常安全小道具（雨伞、帽子、书本等）"],
      fallback: "大家都不想真人出镜时，改拍“桌面手指木偶与水杯道具的一镜到底定格小剧场”，只拍桌面和手部。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "cocreate",
        playStyleLabel: "一起做件事",
        shortStyleLabel: "共创",
        whyReplay: "抽地点、道具、最后一句台词，换导演重拍同一故事",
        teamSetup: "3–6 人合组剧组轮岗（导演/摄影/领航/场记/演员），7–10 人可分两剧组抽同一组三要素签同题竞拍；有儿童参与时由成人担任摄影安全领航员。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 90,
            note: "90 分钟拍出同题正反两版各一分钟一镜短片。",
            segments: [
              { label: "写签抽三要素与分镜讨论", minutes: 15, type: "setup" },
              { label: "第一版：走位排练与一镜首拍（限3条内过）", minutes: 25, type: "round" },
              { label: "茶歇看首版回放与换导演", minutes: 10, type: "rest" },
              { label: "第二版：改换体裁风格重拍同一命题", minutes: 25, type: "round" },
              { label: "双片连映与互颁最佳走位/最佳救场奖", minutes: 15, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 150,
            note: "两半小时充裕排演，增加手绘电影海报与导演映后谈。",
            segments: [
              { label: "写签抽三要素、选景与手绘分镜卡", minutes: 20, type: "setup" },
              { label: "第一版：彩排走位与正式一镜实拍", minutes: 40, type: "round" },
              { label: "中场茶点休息", minutes: 15, type: "rest" },
              { label: "第二版：换导演改写人物关系一镜重拍", minutes: 45, type: "round" },
              { label: "手绘纸质海报、首映礼与花絮颁奖", minutes: 30, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一轮 · 首任导演版",
            ruleChange: "从开机打板到念出指定末句台词一气呵成不剪辑，最多重拍 3 条取最顺一条。",
            instruction: "哪怕忘词笑场也顺着演下去，往往现挂救场最出彩。"
          },
          {
            roundNumber: 2,
            title: "第二轮 · 换帅颠覆版",
            ruleChange: "地点、道具、末句台词三要素只字不改，新导演必须换一种完全不同的情绪或反转解释。",
            instruction: "刚才当演员的人这轮轮换掌镜或做场外音效制造。"
          },
          {
            roundNumber: 3,
            title: "第三轮 · 客厅金棕榈映后谈",
            ruleChange: "不评谁拍得差，每人必须提名一个“全场最神细节奖”（如最稳跟焦、最佳道具妙用）。",
            instruction: "确认视频仅本地留存或当场按意愿清理，带走手绘场记单留念。"
          }
        ],
        scoringAndTiebreak: "共创展映无输赢淘汰，全员各有专属趣味奖项（最佳场记、神来之笔台词、最稳移动机位等）。",
        restPlan: "两版拍摄之间固定坐休 10–15 分钟喝水，让掌镜与走位人员充分放松。",
        exitAndWrapup: "时间不够拍第二版时，改为第二任导演用现场即兴画外音给第一版画面静音配一段完全颠覆的新解说词，十分钟欢乐收官。",
        rainPlan: "户外遇雨即刻切回室内窗边、玄关与餐桌三个微景别，雨声本身就是极佳天然配乐。",
        continueHint: "把今天抽剩的地点和台词签装进信封，下次聚会抽出一张作为续集开头。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "轮",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场双片" }
      }
    },
    {
      id: "long-paper-city-traffic",
      version: "1.0.0",
      kind: "long",
      title: "纸城通车日",
      subtitle: "各造一片街区，合拢修路让小车跑通全城",
      categoryTag: "手工共创",
      primaryScene: "family",
      compatibleScenes: ["family", "friends", "business"],
      venues: ["flat_table", "home", "indoor", "meeting_room"],
      players: { min: 4, max: 12, optimal: [4, 8] },
      minAge: 5,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: false,
      requiredItems: ["paper", "craft_tape_toycar"],
      optionalItems: ["pen_paper"],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 10, max: 40, unknown: false, optionalWhenOwned: true, note: "旧纸盒纸张玩具车自备 0 元，新购卡纸纸胶带与回力小车整组估 10–40 元" },
        basis: "利用家中废纸张快递盒与现有玩具小车 0 元；新购一包卡纸、易撕和纸胶带与一只小玩具车估 10–40 元。"
      }),
      openingLine: "你们组造车站区，我们组造海港公园——半小时后两张桌子拼拢，小汽车能不能一路不卡住开过去？",
      steps: [
        "统一车道宽度（如三指宽）与边缘接口位置，分 2–3 组各领底板纸张，分头折出各自城区的道路、纸拱桥、隧道和一座标志建筑。",
        "第一次桌面合拢试车！往往会发现路没对齐、桥坡太陡或隧道太矮，各组联合成立“市政抢修队”加铺引桥、拓宽转弯角。",
        "正式通车典礼：轻推玩具小车（或滚一颗乒乓球）从一号城区起点出发，经过所有小组修补的接驳路顺畅驶抵终点站。"
      ],
      endingCondition: "小车顺利贯穿全城所有分区并由各组导览介绍完地标建筑后收场。",
      benefits: "从各自埋头搞创作自然过渡到跨组工程对接，5 岁孩子画斑马线、大人折承重拱桥配合无间。",
      drawbacks: "桌面或地垫拼合需要约一平方米平整空间，收场后需分类回收纸材。",
      risksAndExit: "优先使用手撕和纸胶带或圆头儿童安全剪刀（有幼童时由成人看护裁剪与收好小零件防误吞）；不站在椅子上俯拍。",
      prepChecklist: ["8–15 张厚卡纸或拆开的干净废纸盒", "一卷易撕纸胶带、彩笔", "1–2 辆惯性小玩具车（或乒乓球代替）"],
      fallback: "没有玩具小车时，用折纸做一条“纸折地铁列车”或滚一颗纸团球验证全城轨道畅通。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "cocreate",
        playStyleLabel: "一起做件事",
        shortStyleLabel: "共创",
        whyReplay: "分组造城区，首次合拢后补修道路，让小车贯穿全城",
        teamSetup: "4–12 人分 2–3 个城区建设组，每组 2–4 人；有低龄儿童时每组配成人协助折立体底座与使用胶带。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "一小时双区合拢通车，专注主干道与一座跨区纸桥。",
            segments: [
              { label: "约定三指路宽与边界接驳口位置", minutes: 10, type: "setup" },
              { label: "第一阶段：分组折建各自城区与1座地标", minutes: 20, type: "round" },
              { label: "合拢桌面与喝水观察错位处", minutes: 5, type: "rest" },
              { label: "第二阶段：联合补修接驳斜坡与加高隧道", minutes: 15, type: "round" },
              { label: "第三阶段：全城通车试跑与纸材回收", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 90,
            note: "90 分钟升级环城路网、立交坡道与市民故事导览。",
            segments: [
              { label: "规划城市分区主题与统一路宽接口", minutes: 10, type: "setup" },
              { label: "第一阶段：分组搭建街区、桥梁与特色地标", minutes: 30, type: "round" },
              { label: "首次合拢试车诊断与茶歇", minutes: 10, type: "rest" },
              { label: "第二阶段：跨组联合改造环线、护栏与会车湾", minutes: 25, type: "round" },
              { label: "第三阶段：正式通车巡游、导览与折叠留存", minutes: 15, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一阶段 · 分片建城",
            ruleChange: "每块底板必须至少含一段转弯路、一处供小车钻过的立体结构。",
            instruction: "先别偷看邻组进度，只按事先约定的边缘刻度留好出入口。"
          },
          {
            roundNumber: 2,
            title: "第二阶段 · 合拢抢修",
            ruleChange: "底板拼拢试推第一遍车，哪里卡壳就在哪里架设跨组连接桥或缓坡。",
            instruction: "最欢乐的时刻往往正是发现两边路差了半掌宽、大家一起折S弯接通的十分钟。"
          },
          {
            roundNumber: 3,
            title: "第三阶段 · 通车典礼",
            ruleChange: "小车每驶入一个新区，由该区设计师用两句话播报站名与特色。",
            instruction: "结束后可挑最精巧的一座纸地标压平收藏，其余废纸整齐回收。"
          }
        ],
        scoringAndTiebreak: "全员合作工程无竞争扣分，小车从起点一路贯通至终点不脱轨即为全城建设圆满成功。",
        restPlan: "首次合拢前全员洗手喝水休息 5–10 分钟，换个视角绕桌欣赏别组作品。",
        exitAndWrapup: "需提前结束时可把两块已完工街区直接用直纸条搭成快通浮桥完成试车，易撕纸胶带揭除不伤桌面。",
        rainPlan: "纯室内温暖手工项目，非常适合周末雨天全家或朋友围桌共创。",
        continueHint: "留下一张画着今天城市路网缩略图的“交通图”，下次加造港口码头或机场支线。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "阶段",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场三阶段" }
      }
    },
    {
      id: "long-living-room-radio-drama",
      version: "1.0.0",
      kind: "long",
      title: "客厅广播剧",
      subtitle: "抖塑料袋当大雨，一组拟音一组盲配台词",
      categoryTag: "声音共创",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family"],
      venues: ["home", "indoor", "flat_table"],
      players: { min: 3, max: 9, optimal: [4, 7] },
      minAge: 6,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 110,
      advanceBookingRequired: false,
      requiredItems: ["household", "pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 0, max: 10, unknown: false, optionalWhenOwned: true, note: "全用家中现成物件与纸笔 0 元，添置纸笔估 0–10 元" },
        basis: "使用家中书本、米盒、钥匙串、玻璃杯水等现成安全物件拟音 0 元。"
      }),
      openingLine: "请听众闭上眼——（搓塑料袋声、敲木桌三下、钥匙叮当）配音组请接词，刚才是谁冒雨敲门？",
      steps: [
        "搜集五六样安全的家用发声物件（如翻厚书模拟飞鸟扑翅、摇半盒米模拟海浪、敲空纸盒模拟马蹄、揉玻璃纸模拟篝火），试出一套“客厅音效库”。",
        "分“拟音师组”和“即兴配音组”（3 人时 1 拟音 + 2 配音）：拟音组按暗写的三幕声效单依次制造声音，配音组背对他们听声即兴接出台词与剧情。",
        "第二轮双方互换岗位，用同一批物件把刚才故事的结局改写成完全意想不到的温暖或幽默收尾。"
      ],
      endingCondition: "两组互换完成上下半场广播剧演出并选出“今日最像神级音效”后收归物品结束。",
      benefits: "完全不用背台词，闭眼听日常杂物变成电影大片音效充满惊喜，社恐也能躲在拟音台后大展身手。",
      drawbacks: "隔音较差的公寓夜间太晚玩需控制敲击音量。",
      risksAndExit: "严禁拿易碎薄玻璃器皿、刀具、滚烫热水壶或重物敲击做音效；有幼童在场时米豆装入拧紧的透明塑料瓶摇晃防洒漏误吸；邻里休息时段改做轻声细雨主题。",
      prepChecklist: ["5–6 件安全日常发声小物（厚书、塑料袋、拧紧的装米瓶、钥匙串、纸筒）", "写三幕提示纲要的纸和笔"],
      fallback: "手边没有任何日用杂物时，改用纯人声与手部“口技拟音台”（搓手掌当风声、弹舌当水滴、拍大腿当脚步）。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "cocreate",
        playStyleLabel: "一起做件事",
        shortStyleLabel: "共创",
        whyReplay: "一组只做音效，另一组即兴配词，再交换角色改结局",
        teamSetup: "3–9 人拆为拟音组与配音组（或外加 1 名闭眼听众当电台点播员），上下半场全员对调角色；有儿童时成人协助看管发声物件安全。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "一小时双幕互换，笑点密集不拖沓。",
            segments: [
              { label: "搜集家什试做5种招牌音效", minutes: 10, type: "setup" },
              { label: "第一幕：A组拟音、B组听声即兴配词首演", minutes: 15, type: "round" },
              { label: "喝水润嗓与两组互换岗位", minutes: 5, type: "rest" },
              { label: "第二幕：B组加新音效、A组接词改写结局", minutes: 20, type: "round" },
              { label: "揭秘幕后发声道具与归位收拾", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 120,
            note: "两小时电台专场，含音效盲猜赛、正剧互换与番外彩蛋。",
            segments: [
              { label: "搜集家什建10种音效库与闭眼盲猜热身", minutes: 15, type: "setup" },
              { label: "第一幕：三场连续剧首演（出发—奇遇—悬念）", minutes: 30, type: "round" },
              { label: "中场茶点润嗓休息", minutes: 10, type: "rest" },
              { label: "第二幕：全员换岗演绎平行时空新结局", minutes: 35, type: "round" },
              { label: "第三幕：全员合奏一分钟无台词纯声音故事", minutes: 15, type: "round" },
              { label: "评选今日神级拟音师与物品归还原处", minutes: 15, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一幕 · 听声编戏",
            ruleChange: "拟音组每隔十秒抛出一个全新声音，配音组必须把这声音合理圆进剧情里。",
            instruction: "哪怕拟音组本想做火车声、被配音组听成打呼噜，也顺水推舟演下去！"
          },
          {
            roundNumber: 2,
            title: "第二幕 · 换岗改结局",
            ruleChange: "两组互换座位，新拟音组保留前作主角，用三个新声效把结局拐向新方向。",
            instruction: "体会既当“声音出题人”又当“即兴接招人”的双重乐趣。"
          },
          {
            roundNumber: 3,
            title: "第三幕 · 幕后揭秘",
            ruleChange: "请刚才闭眼听戏的人猜猜“篝火噼啪声”究竟是用什么捏出来的。",
            instruction: "把借来的客厅厨房小物逐一清点擦净放回原位。"
          }
        ],
        scoringAndTiebreak: "纯共创欢笑局不计分排名，全员鼓掌通过今日最佳音效发明。",
        restPlan: "每演完一幕停休 5–10 分钟喝温水护嗓。",
        exitAndWrapup: "随时可在当前一幕收尾字幕声（如敲一下杯沿清脆叮声）中落幕，将三幕故事梗概记在纸上留念。",
        rainPlan: "天然室内客厅活动，窗外真雨声可直接引为广播剧背景第一声效。",
        continueHint: "记下今天诞生的两位广播剧主角名字，下次聚会直接开播《第二集》。",
        featuredContinuation: false,
        maxStages: 3,
        stageUnitLabel: "幕",
        continuationFields: [],
        seriesInfo: { isSerial: false, totalEpisodes: null, cycleLabel: "单场三幕" }
      }
    },

    // ==================== 下回接着玩 · 连载（4 项） ====================
    {
      id: "long-weekend-post-office",
      anchorId: "letters",
      version: "1.0.0",
      kind: "long",
      title: "周末邮局",
      subtitle: "寄给下个星期六的四封信，集成一本家庭小报",
      categoryTag: "四次共创连载",
      primaryScene: "family",
      compatibleScenes: ["family", "friends"],
      venues: ["home", "park", "indoor", "flat_table"],
      players: { min: 2, max: 8, optimal: [2, 6] },
      minAge: 5,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: false,
      requiredItems: ["envelopes", "pen_paper"],
      optionalItems: ["household"],
      venueChecks: [],
      cost: makeCost({
        purchase: {
          min: 5,
          max: 20,
          unknown: false,
          optionalWhenOwned: true,
          note: "信封纸笔文件夹自备 0 元；新购整季四次合计估 5–20 元（整季总报价，绝不按 4 次重复乘为 80 元）"
        },
        billingCycle: "full_series",
        seriesTotalSessions: 4,
        basis: "家中或免费熟悉公园开展；四个信封、纸笔与一个文件夹自备 0 元，新购整季四次合计估 5–20 元（按整季一次备齐核算）。"
      }),
      openingLine: "这里有一封寄给下个星期六的信。收件人写着，那个最会发现奇怪东西的人。",
      steps: [
        "第一封找怪事：准备编号 1–4 的四个信封、纸笔和文件夹，每次轮换邮差、画师和编辑（两人可兼任，孩子可画或口述由成人代写）。每人找一件看起来像别的东西的物件画下来，写一封求助信（如“一只长得像鲸鱼的云，想找不怕下雨的家”），投进二号信封约好下次开信时间。",
        "第二封造一个家，第三封让它出门：第二次拆二号信封，用手边物品搭一处住所，画好后把路线图寄入三号信封；第三次照路线图在约定安全范围内散步或模拟旅行，途中加一个奇妙意外（如“所有门都变小了”），寄出一份目击记录入四号信封。",
        "第四封出报纸：第四次把前三次与本次的画、信和路线折成一份家庭/同伴小报，轮流读出自己最想保存的一句，给故事起名并在末页留下一个新居民的来信，作品完成即全员通关。"
      ],
      endingCondition: "单次以封存好寄往下一期的信封为收尾；整季四次集齐折成小报并起好报头即圆满通关，不排名。",
      benefits: "孩子能亲手决定连续四周的故事走向，每周都会惦记着下一次开信，四次下来自然留下一册珍贵手绘小报。",
      drawbacks: "连续四次约齐原班人马有一定时间协调难度，需用一句话摘要衔接缺席同伴。",
      risksAndExit: "有儿童参与时全程须有成人陪同，户外寻物严格避开机动车道、施工区与水域岸线；信封与小报上绝不写真实家庭住址、电话或学校信息，不公开孩子照片；若只玩一次也可当场拆开首封信画出回信直接愉快收尾。",
      prepChecklist: [
        "四个写好 1–4 编号的信封与一个收纳文件夹",
        "画纸、彩笔与装入一号信封的开场白纸条"
      ],
      fallback: "遇到雨天或不便出门时，直接在家中客厅地毯上让积木与毛绒玩具当小镇新居民，照常拆信搭窝、画室内旅行路线。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "serial",
        playStyleLabel: "下回接着玩",
        shortStyleLabel: "连载",
        whyReplay: "给未来的自己派任务，四次集成一本家庭小报",
        teamSetup: "2–8 人共创不设对抗分队，每次开场轮换分配“邮差（保管拆封信封）”“画师（主笔插画地图）”“编辑（记录口述金句）”三个角色；凡有儿童在场均须成人陪同守护。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "每次 60 分钟（探索减 20 分钟、画写减 10 分钟），适合每周固定一小时陪伴。",
            segments: [
              { label: "拆封上期来信与轮换邮差/画师/编辑分工", minutes: 10, type: "setup" },
              { label: "本期找怪事 / 手边物搭家 / 按图微旅行", minutes: 15, type: "round" },
              { label: "喝水点心休息与构思回信情节", minutes: 10, type: "rest" },
              { label: "合作画图、口述代写本期信件或小报排版", minutes: 15, type: "round" },
              { label: "盖章封入下一号信封并记下三件续玩摘要", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 90,
            note: "每次 90 分钟，从容探索户外角落并细画跨页彩图。",
            segments: [
              { label: "拆封上期来信与轮换邮差/画师/编辑分工", minutes: 10, type: "setup" },
              { label: "本期找怪事 / 搭建住所 / 照图散步加意外", minutes: 35, type: "round" },
              { label: "喝水点心休息", minutes: 10, type: "rest" },
              { label: "细致手绘插图、写回信或折制家庭小报", minutes: 25, type: "round" },
              { label: "封存进下一号信封、约定开信日与登记摘要", minutes: 10, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一期 · 第一封找怪事",
            ruleChange: "找一件“长得像别的东西”的日常或自然物件画下，替它写求助信投进二号信封。",
            instruction: "孩子只管天马行空口述，大人原样记下童言金句不改写成大人腔。"
          },
          {
            roundNumber: 2,
            title: "第二期 · 第二封造一个家",
            ruleChange: "拆开二号信封响应求助，用手边纸盒靠垫或落叶树枝给它搭住所，寄出路线图入三号信封。",
            instruction: "有人上次缺席也没关系，邮差先读上一封一句话摘要立刻就能接上。"
          },
          {
            roundNumber: 3,
            title: "第三期 · 第三封让它出门",
            ruleChange: "按三号信封路线图在安全范围内走一趟，途中共同编入一个奇妙意外并画下目击记录。",
            instruction: "将目击记录连同前三期原件一并收好装进四号总编信封。"
          },
          {
            roundNumber: 4,
            title: "第四期 · 第四封出报纸",
            ruleChange: "汇总四期画作信件折成对开小报，轮流朗读最想留存的一句，在末页留新居民来信预告下一季。",
            instruction: "写上报纸创刊名与日期（不写私密地址），作品装入文件夹珍藏。"
          }
        ],
        scoringAndTiebreak: "温暖共创连载不计分、不排名，每封存一封信记完成一期，四期合订成小报即全员通关。",
        restPlan: "每次探索搭建与动笔画写之间固定留出 10 分钟洗手、吃点心喝水。",
        exitAndWrapup: "若计划变动不再续期，任何一期都可当场拆信补画一格“圆满回信”独立成篇收尾。",
        rainPlan: "雨天全流程在客厅餐桌与地毯进行，让家里的杯子、玩偶与盆栽化身为来信居民。",
        continueHint: "每次收尾只记三件事：上一封发生了什么、下个信封编号（1–4）、下次轮到谁当邮差；第四次存好报纸标题可自愿开第二季。",
        featuredContinuation: true,
        maxStages: 4,
        stageUnitLabel: "期",
        continuationFields: [
          { key: "lastEnvelopeSummary", label: "上一封发生了什么（本期摘要）", type: "text", placeholder: "如：第二封用靠垫和纸盒给鲸鱼云搭了不怕雨的阁楼并寄出路线图" },
          { key: "nextEnvelopeNumber", label: "下个待开信封编号（1–4）", type: "number", defaultValue: 2 },
          { key: "nextPostmanRole", label: "下次轮到谁当邮差（填代号勿填隐私）", type: "text", placeholder: "如：小宝 / 二号同伴" },
          { key: "zineTitle", label: "家庭小报标题（第四期填或暂拟）", type: "text", placeholder: "如：《星期六怪事邮报》" }
        ],
        seriesInfo: { isSerial: true, totalEpisodes: 4, cycleLabel: "共四期 · 整季合计预算" }
      }
    },
    {
      id: "long-four-week-pingpong",
      version: "1.0.0",
      kind: "long",
      title: "四周乒乓擂台",
      subtitle: "按上周名次配近邻对手，另刷合作连击榜",
      categoryTag: "运动连载",
      primaryScene: "friends",
      compatibleScenes: ["friends", "family", "business"],
      venues: ["indoor_court", "outdoor"],
      players: { min: 4, max: 8, optimal: [4, 6] },
      minAge: 8,
      noiseLevel: "lively",
      energyLevel: "medium",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: false,
      requiredItems: ["pingpong", "pen_paper"],
      optionalItems: [],
      venueChecks: [],
      cost: makeCost({
        groupFixed: { min: 0, max: 120, unknown: false },
        billingCycle: "per_session",
        seriesTotalSessions: 4,
        basis: "自备球拍与乒乓球 0 元；社区免费球台 0 元，若租商业室内乒乓球台按 1–2 张台单次整组估 0–120 元/次（按每次发生核算）。"
      }),
      openingLine: "今天先一起把全队合作不掉球纪录刷过 40 拍，再按上周积分榜找你隔壁名次的老对手过招！",
      steps: [
        "双榜单开局：准备一张连续记四周的折页榜，左栏记“全员合作最长连续回合纪录”，右栏记“个人瑞士轮近邻擂台分”。",
        "前十五分钟全员不扣杀，双人或绕台轮换推挡，专心挑战打破上周的合作连击最高拍数。",
        "随后按上周累计积分从高到低排位，相邻名次两两配对（1对2、3对4……）打 11 分制近邻对决，实力相当球球激烈，最后加一场跨档混双趣味让分赛收拍。"
      ],
      endingCondition: "单次登记好本周新合作连击纪录与个人积分排位；满四周颁出“连击基石奖”与“四周进步擂主”。",
      benefits: "近邻配对让高手有强敌、新手也只和水平相近的同伴切磋，合作连击榜更让全员凝成一股绳。",
      drawbacks: "户外社区水泥球台遇大风会影响球路，需备微重防风室外球或转室内台。",
      risksAndExit: "绕台跑动时把场边球包水瓶全部收至两米外防踩踏崴脚；儿童参与时由成人看护球台死角防撞桌角；出汗及时擦干地面汗渍防滑。",
      prepChecklist: ["每人自备或共用至少 4 支乒乓球拍、6 颗乒乓球", "一张四周连载积分卡与笔", "运动鞋与毛巾饮水"],
      fallback: "球台满员等位时，用两支拍子在空地玩“三米距离颠球传接不落地”先刷今日合作连击榜。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "serial",
        playStyleLabel: "下回接着玩",
        shortStyleLabel: "连载",
        whyReplay: "每周按上次成绩配近邻对手，另设最长合作回合纪录",
        teamSetup: "4–8 人同场（1–2 张球台），个人积分榜独立记分 + 全队共用一个合作连击榜；若有儿童参与配成人同台照应。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "每次 60 分钟，合作刷榜 + 两轮近邻 11 分单局。",
            segments: [
              { label: "关节热身与按上周榜单公布今日近邻对阵", minutes: 10, type: "setup" },
              { label: "上半场：全员温和推挡冲刺合作最长连击纪录", minutes: 15, type: "round" },
              { label: "擦汗补水休息", minutes: 5, type: "rest" },
              { label: "下半场：近邻名次配对 11 分擂台赛（两轮）", minutes: 20, type: "round" },
              { label: "更新双榜单名次与拉伸收拍", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 90,
            note: "每次 90 分钟，三局两胜近邻战加首尾搭档混双趣味局。",
            segments: [
              { label: "关节热身与按上周榜单公布近邻对阵", minutes: 10, type: "setup" },
              { label: "第一阶段：双人/绕台冲刺合作最长连击纪录", minutes: 20, type: "round" },
              { label: "第一次补水休息", minutes: 5, type: "rest" },
              { label: "第二阶段：近邻配对三局两胜 11 分擂台赛", minutes: 30, type: "round" },
              { label: "第二次补水休息", minutes: 5, type: "rest" },
              { label: "第三阶段：榜首搭榜尾双打趣味交流局", minutes: 10, type: "round" },
              { label: "更新四周双榜单、定下周守擂线与拉伸", minutes: 10, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一阶段 · 合作连击破纪录",
            ruleChange: "只计连续过网回合数，失误不怪人直接清零重数，刷新四周纪录全员记星。",
            instruction: "帮全员热开脚步并找回球感。"
          },
          {
            roundNumber: 2,
            title: "第二阶段 · 近邻瑞士轮单打",
            ruleChange: "首周抽签，第 2–4 周严格按上周总积分 1对2、3对4、5对6 配对，胜记 3 分、惜败也记 1 参与分。",
            instruction: "有人某周缺席保留原分，到场者按当日实际在场顺序顺延近邻配对。"
          },
          {
            roundNumber: 3,
            title: "第三阶段 · 首尾携双打（收官彩蛋）",
            ruleChange: "今日第 1 名与最后 1 名组队，挑战中间名次组合。",
            instruction: "在欢笑声中消除单打胜负火药味。"
          }
        ],
        scoringAndTiebreak: "四周累计积分与单周进步名次双轨表扬；积分相同时以参与创造过最高合作连击纪录者并列。",
        restPlan: "每 20 分钟固定停拍补水 5 分钟，轮空人员在场边担任裁判报分兼休息。",
        exitAndWrapup: "单次提前收拍时只要记下当日最高合作拍数与已完成场次即可，不影响下周续排。",
        rainPlan: "户外球台遇雨转入社区活动中心或商业室内乒乓馆，或在家餐桌摆一排书本做球网打“坐姿迷你推挡连击”。",
        continueHint: "每周把双榜单最高连击数字圈出来，第四周对比第一周往往能翻两三倍。",
        featuredContinuation: false,
        maxStages: 4,
        stageUnitLabel: "周",
        continuationFields: [],
        seriesInfo: { isSerial: true, totalEpisodes: 4, cycleLabel: "共四期 · 按单次核算场租" }
      }
    },
    {
      id: "long-four-seasons-one-tree",
      version: "1.0.0",
      kind: "long",
      title: "同一棵树的四季",
      subtitle: "先盲猜变化再去树下核对，攒成一本物候日历",
      categoryTag: "自然连载",
      primaryScene: "family",
      compatibleScenes: ["solo", "family", "friends"],
      venues: ["park", "walkway", "outdoor"],
      players: { min: 1, max: 6, optimal: [1, 4] },
      minAge: 4,
      noiseLevel: "quiet",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 10,
      minPlayMinutes: 50,
      regularPlayMinutes: 80,
      advanceBookingRequired: false,
      requiredItems: ["pen_paper"],
      optionalItems: ["phone_camera"],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 0, max: 20, unknown: false, optionalWhenOwned: true, note: "自备画本彩笔 0 元，添置写生本或胶水彩笔单次估 0–20 元" },
        billingCycle: "per_session",
        seriesTotalSessions: 4,
        basis: "家门口或免费公园认领观察树 0 元；画本纸笔自备 0 元，按需补买彩笔贴纸单次估 0–20 元/次。"
      }),
      openingLine: "还没走到那棵老银杏跟前——大家先猜三条它今天和三个月前不一样的地方，再去树下揭晓答案！",
      steps: [
        "首期在家附近安全步道或常去的公园选定一棵形态鲜明的“我们的观察树”，记下站立观察基准点（如树南侧第三块方砖）。",
        "第 2–4 期在走到树前五十米时先停步，翻看上一季画页，每人盲猜三条今天树冠、树皮裂缝或树根草地发生的变化，再走近逐一核对。",
        "用半小时分“抬头树冠、平视树干、低头落物”三层写生或捡一片自然脱落的干叶夹入（不折鲜枝），四期满一年装订成自家的《一棵树日历》。"
      ],
      endingCondition: "单次完成“盲猜—核对—三层观察页—留给下季的一问”即归档；集满春夏秋冬四页装订成册通关。",
      benefits: "一个人独处静心或带孩子认识时间流逝都极美，让家门口一棵普通的树变成全家一整年的老朋友。",
      drawbacks: "跨度长达四季（也可缩为立春到谷雨四个节气每两周一次），需妥善保管同一本画册。",
      risksAndExit: "绝不攀爬树干、不摇晃树枝、不剥树皮、不摘活叶鲜花，仅可拾取已掉落在安全步道上的干净干落叶（捡拾后洗手）；避开雷雨天大树下停留；儿童须由成人全程陪同。",
      prepChecklist: ["一本专用的 A5 硬壳空白画本与彩笔", "湿纸巾（拾取地面干落叶对比后清洁双手）"],
      fallback: "遇到大雨或严寒不便在户外久留写生时，在安全距离观察五分钟并拍一张同机位树影，回温暖室内对照完成本季画页。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "serial",
        playStyleLabel: "下回接着玩",
        shortStyleLabel: "连载",
        whyReplay: "每季回同一观察点，先猜变化再核对，最后装订日历",
        teamSetup: "1 人可作独处自然手账；2–6 人可分担“树冠观察员”“树干纹理师”“地面寻叶员”（有儿童参与时成人全程陪护安全）。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 60,
            note: "每次 60 分钟，适合节气周末顺路散步完成一页。",
            segments: [
              { label: "途中翻看上期页并写下3条变化盲猜", minutes: 10, type: "setup" },
              { label: "到固定机位逐条核对树冠/树皮/地面变化", minutes: 20, type: "round" },
              { label: "树旁长椅喝水歇脚", minutes: 5, type: "rest" },
              { label: "速写或铅笔拓印一小块本季观察页", minutes: 15, type: "round" },
              { label: "写下留给下一季的猜想问题并收册", minutes: 10, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 90,
            note: "每次 90 分钟，绘制双页跨版自然档案加周边鸟虫声记录。",
            segments: [
              { label: "回顾历期档案并每人写3条本季盲猜", minutes: 10, type: "setup" },
              { label: "同机位三层立体细致观察与测量影子步长", minutes: 30, type: "round" },
              { label: "树下长椅茶歇闲聊", minutes: 10, type: "rest" },
              { label: "合作绘制双页彩色物候档案与落叶轮廓描边", minutes: 25, type: "round" },
              { label: "标注当日气温风向、留给下季一问并归档", minutes: 15, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一步 · 未见先猜",
            ruleChange: "没看到树之前先凭季节常识和上期留问盲猜三条变化（如“新芽鼓包了”“树影变短了两步”）。",
            instruction: "带着猜想走过去，揭晓瞬间大人孩子都会格外专注。"
          },
          {
            roundNumber: 2,
            title: "第二步 · 三层立体核对",
            ruleChange: "固定站在同一块基准砖上，按抬头看冠、平视看皮、低头看根三层找新细节。",
            instruction: "可以数同一根分枝上长出了几片新叶，或量正午树影有几步长。"
          },
          {
            roundNumber: 3,
            title: "第三步 · 四季合订",
            ruleChange: "每页同一位置画树冠轮廓，第四期快速翻页就像看一段手绘延时动画。",
            instruction: "若等不及一年，也可用“初春至盛夏每三周一次”连看四次抽芽展叶全过程。"
          }
        ],
        scoringAndTiebreak: "非对抗观察连载，盲猜命中多者封为“本季物候预言家”，集齐四页即为满分纪念礼。",
        restPlan: "站立观察二十分钟后到就近长椅坐定休息喝水，再稳稳垫本画图。",
        exitAndWrapup: "天气突变时在五分钟内记下三条口头观察关键词，回家再补画插图同样算数。",
        rainPlan: "小雨天隔着自家窗户或亭廊远观“雨中的同一棵树”树皮变深色的模样，雷雨大风天绝对改期远离树下。",
        continueHint: "在日历或本工具里记下下次约定回访的节气日与固定站立坐标（如“南侧第三块砖”）。",
        featuredContinuation: false,
        maxStages: 4,
        stageUnitLabel: "季",
        continuationFields: [],
        seriesInfo: { isSerial: true, totalEpisodes: 4, cycleLabel: "共四期（四季或四节气） · 按单次核算" }
      }
    },
    {
      id: "long-serial-mystery-tea",
      version: "1.0.0",
      kind: "long",
      title: "连载谜案茶会",
      subtitle: "每期破解一桩生活温情小谜题，轮值留下新证物",
      categoryTag: "推理连载",
      primaryScene: "friends",
      compatibleScenes: ["friends", "business", "family"],
      venues: ["home", "flat_table", "indoor", "meeting_room"],
      players: { min: 4, max: 10, optimal: [4, 8] },
      minAge: 10,
      noiseLevel: "normal",
      energyLevel: "low",
      interruptible: true,
      prepMinutes: 15,
      minPlayMinutes: 75,
      regularPlayMinutes: 105,
      advanceBookingRequired: false,
      requiredItems: ["envelopes", "pen_paper"],
      optionalItems: ["household"],
      venueChecks: [],
      cost: makeCost({
        purchase: { min: 0, max: 15, unknown: false, optionalWhenOwned: true, note: "信封纸笔自备 0 元，买牛皮纸信封与卡片单次估 0–15 元" },
        billingCycle: "per_session",
        seriesTotalSessions: 4,
        basis: "居家或茶室桌面自拟日常推理卡 0 元；牛皮信封与线索卡纸自备 0 元，添置单次估 0–15 元/次（茶水自理另计）。"
      }),
      openingLine: "拆开上周留下的火漆信封——老茶馆账本上多出了一笔“半壶桂花雨”，只有三个线索能找出那位神秘常客！",
      steps: [
        "围绕同一虚构街区（如“梧桐巷茶馆”），每期由一名轮值出题人用上期留下的那件“预告证物”（一张车票画卡、半页菜单）编写一桩无血腥、纯生活巧合的温情谜题。",
        "侦探团通过两轮公开线索卡与定向提问（每轮限问五个开放或是非问题），拼出人物时间线与背后暖心原委。",
        "揭晓复盘后，接棒下一期的轮值出题人当场往空信封里塞入一件新日常小物或手绘证物卡，立下下期悬念。"
      ],
      endingCondition: "单期还原生活谜底并封好下一期预告证物信封；连办四期串成完整的《梧桐巷四桩奇事录》。",
      benefits: "全无恐怖惊悚元素，比买现成剧本杀省钱百倍，更因为每期接上期伏笔而充满追剧感。",
      drawbacks: "当值出题人需提前花十五分钟构思一个逻辑自洽的三线索生活小反转。",
      risksAndExit: "题材严格限定为寻物、误会巧合、老街趣闻等健康阳光内容，不编造血腥暴力或映射在场同伴真实隐私的桥段；卡关时出题人主动给茶馆老板场外提示不硬熬。",
      prepChecklist: ["1–2 个牛皮纸证物信封", "空白线索卡纸 6 张与笔", "清茶或温水点心"],
      fallback: "本期无人提前备题时，现场用“集体倒推造谜法”：先抽三张随机物品词当作遗留现场，全桌合作倒推出一个合理解释故事。",
      sources: [],
      parentId: null,
      isDraft: false,
      longSession: {
        playStyle: "serial",
        playStyleLabel: "下回接着玩",
        shortStyleLabel: "连载",
        whyReplay: "每期解一个生活谜题，轮值出题人留下下一期的证物",
        teamSetup: "4–10 人围桌，每期 1 人任轮值茶馆掌柜（出题主持），其余人组成合作侦探团（人多可分两桌竞猜谁先拼全三要素）。",
        tiers: {
          compact: {
            key: "compact",
            label: "精简场",
            totalMinutes: 90,
            note: "每次 90 分钟，两轮紧凑线索问答揭开谜底。",
            segments: [
              { label: "泡茶回顾前情与拆封本期证物信封", minutes: 15, type: "setup" },
              { label: "第一幕：展示3张初始现场卡与首轮5问", minutes: 25, type: "round" },
              { label: "茶点休息与侦探团梳理时间线草图", minutes: 10, type: "rest" },
              { label: "第二幕：解锁进阶线索卡与终轮锁定真相", minutes: 25, type: "round" },
              { label: "掌柜揭晓完整故事与下任封存新证物", minutes: 15, type: "wrapup" }
            ]
          },
          full: {
            key: "full",
            label: "完整场",
            totalMinutes: 120,
            note: "每次 120 分钟，增加排除干扰线索与现场还原小剧场。",
            segments: [
              { label: "泡茶回顾梧桐巷人物谱与拆封证物", minutes: 15, type: "setup" },
              { label: "第一幕：现场陈述、首波线索与交叉提问", minutes: 30, type: "round" },
              { label: "茶歇讨论与提出中期假设", minutes: 10, type: "rest" },
              { label: "第二幕：辨别1条烟雾弹伪证与锁定核心动机", minutes: 35, type: "round" },
              { label: "第三幕：两分钟真相还原微剧场揭秘", minutes: 15, type: "round" },
              { label: "记入巷口档案册与下任掌柜封入新悬念", minutes: 15, type: "wrapup" }
            ]
          }
        },
        rounds: [
          {
            roundNumber: 1,
            title: "第一幕 · 拆封证物",
            ruleChange: "上期留下的那件随手证物必须成为本期谜案的关键钥匙。",
            instruction: "哪怕上期留的只是一枚回形针，本期掌柜也要把它圆进故事里。"
          },
          {
            roundNumber: 2,
            title: "第二幕 · 定向追问",
            ruleChange: "侦探团每讨论五分钟统一提一个关键问题，避免七嘴八舌乱猜。",
            instruction: "拼齐“是谁、做了什么、为了什么善意初衷”三块拼图即算破案。"
          },
          {
            roundNumber: 3,
            title: "第三幕 · 悬念交棒",
            ruleChange: "指定下期掌柜从口袋或桌面挑一件不起眼的小画片封入信封只写一句话预告。",
            instruction: "把本期破解的人物写进共用的《老街人物谱》，下期可返场客串。"
          }
        ],
        scoringAndTiebreak: "合作破案制：在两轮问答内还原三要素记“金牌茶侦探”，超时靠掌柜提示还原记“温情结案”，全员共赢。",
        restPlan: "两轮推理之间续水吃茶点休息 10 分钟，让大脑换气往往立刻灵光一闪。",
        exitAndWrapup: "需要提前散场时掌柜提前亮出最后一张关键时间卡加速收束，绝不留未揭晓的憋闷烂尾。",
        rainPlan: "室内围桌茶叙游戏，窗外风雨声反而让推理茶馆氛围感加倍。",
        continueHint: "保管好写着已登场街坊名字的人物卡和那只贴封条的下期证物信封。",
        featuredContinuation: false,
        maxStages: 4,
        stageUnitLabel: "期",
        continuationFields: [],
        seriesInfo: { isSerial: true, totalEpisodes: 4, cycleLabel: "共四期 · 按单次核算纸品" }
      }
    }
  ];

  const BUILTIN_ACTIVITIES = DAILY_ACTIVITIES.concat(LONG_ACTIVITIES);

  return deepFreeze({
    SCENES: SCENES,
    PLAY_STYLES: PLAY_STYLES,
    VENUES: VENUES,
    ITEMS: ITEMS,
    NOISE_LEVELS: NOISE_LEVELS,
    FACILITATOR_SCHEDULES: FACILITATOR_SCHEDULES,
    DAILY_ACTIVITIES: DAILY_ACTIVITIES,
    LONG_ACTIVITIES: LONG_ACTIVITIES,
    BUILTIN_ACTIVITIES: BUILTIN_ACTIVITIES
  });
});
