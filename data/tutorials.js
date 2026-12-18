/**
 * @fileoverview 游戏人间 48 项内置玩法教学视频精选静态索引（只读冻结，UMD 普通脚本加载，兼容 file:// 双击与静态服务）。
 * 核验基准：2026-12-16 逐项在桌面 Chrome 与 390px 移动模拟视口实测 HTML5 播放器起播并抽帧核对正片内容、时间码与适用步骤（物理手机标“真机未测”）。
 * 仅 status === "approved"（实测可播且正片教学内容匹配）的记录会在对应步骤展示可点击片名；其余未找到可直接观看匹配片源的项目保持隐藏，退回纯文字规则。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.YXTutorialsData = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /**
   * 深度冻结静态配置对象，防止运行期意外篡改只读教学索引。
   * @param {unknown} obj 待冻结对象
   * @returns {unknown} 已递归冻结的对象
   */
  function deepFreeze(obj) {
    if (!obj || typeof obj !== "object" || Object.isFrozen(obj)) {
      return obj;
    }
    Object.freeze(obj);
    Object.keys(obj).forEach(function (key) {
      deepFreeze(obj[key]);
    });
    return obj;
  }

  const TUTORIAL_RECORDS = [
    // ==================== 01–08 独处日常（8 项） ====================
    {
      activityId: "solo-one-color-walk",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原 YouTube 候选请求登录；国内公开检索结果均为幼儿室内玩具寻宝或户外旅居生活记录，与单人步行寻找三件同色异材物件无直接操作对应，保留纯文字规则。"
    },
    {
      activityId: "solo-sound-map",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原英文 YouTube 候选请求登录；国内公开视频多为语文课文朗读、音乐采风或艺术展览纪录片，缺乏纸面方位标记声音地图的操作教学，保留纯文字规则。"
    },
    {
      activityId: "solo-ten-min-sketch",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "轮廓线、线稿，怎样画才画得好呢？｜速写入门系列",
      url: "https://www.bilibili.com/video/BV1XtmiYjE4q/",
      source: "哔哩哔哩",
      publisher: "野望绘画",
      language: "中文讲解（配中文字幕）",
      usage: "学用连续线条勾勒静物外轮廓与空间层次（参考 01:05–03:30）；十分钟限时与收起橡皮按本卡第 1、2 步执行。",
      timecode: "01:05–03:30",
      durationSeconds: 382,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "solo-wordless-photo-diary",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "画家陈家泠和朱迅分享摄影构图的小技巧",
      url: "https://tv.cctv.com/2023/05/25/VIDEcYJxuXNGu4LbepnSFQ7Z230525.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解（配中文字幕）",
      usage: "借手机局部取景构图技巧拍摄自然景物细节；五张一组主题及避开文字招牌、人物面孔按本卡规则执行。",
      timecode: "",
      durationSeconds: 64.44,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "solo-solitaire",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原英文 YouTube 候选请求登录；复核国内公开视频，4 条实测可播候选分别为四叠发牌变体、带魔法棒道具的手机游戏、十列蜘蛛纸牌与三峰远古纸牌，无干净实体扑克七列克朗代克接龙教学，不以变体或手游广告填数。"
    },
    {
      activityId: "solo-sudoku",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "六宫格数独快速入门",
      url: "https://www.bilibili.com/video/BV1qW4y14717/",
      source: "哔哩哔哩",
      publisher: "数独郝老师",
      language: "中文讲解（配中文字幕）",
      usage: "看标准六宫格数独如何扫描行、列与六格宫的唯一确定数字，对应本卡第 2 步排除推理技巧。",
      timecode: "",
      durationSeconds: 236,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "solo-origami-mini-expo",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "【折纸教程】折一只会跳的青蛙，跳跳蛙折纸教学，折纸青蛙",
      url: "https://www.bilibili.com/video/BV1XV41127RA/",
      source: "哔哩哔哩",
      publisher: "做手工的小蜜蜂",
      language: "直观手部演示（无口播门槛）",
      usage: "跟着折出立体小青蛙，作为本卡第 2 步“小纸船、青蛙或立式小屏风”三件桌面展品之一。",
      timecode: "",
      durationSeconds: 226,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "solo-corner-type-hunt",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原 YouTube 候选请求登录；国内公开视频多为平面设计字体排版讲座或城市街拍混剪，无按预定四字词顺序在街角招牌逐字搜集的操作示范，保留纯文字规则。"
    },

    // ==================== 09–16 亲子日常（8 项） ====================
    {
      activityId: "family-color-detective",
      ruleVersion: "1.0.0",
      scope: "demo_clip",
      step: 2,
      title: "没带玩具还要陪娃等车？这个游戏救了我的命",
      url: "https://www.bilibili.com/video/BV1zEet6YEMB/",
      source: "哔哩哔哩",
      publisher: "豆芽她爸真会玩",
      language: "中文讲解（配中文字幕）",
      usage: "参考等候间隙家长与孩子用“是或否”提问逐步缩小猜测范围的互动节奏；三问后猜物与桌面范围约定按本卡执行。",
      timecode: "",
      durationSeconds: 61,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "family-plush-lost-found",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原 YouTube 候选请求登录；国内两条实测可播的《猜猜我是谁》候选均依赖专用双人塑料翻板桌游教具，与本卡利用家中现有毛绒玩偶口述三条外观触感特征的无道具玩法不符，予以弃用。"
    },
    {
      activityId: "family-shadow-theater",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "猫头鹰的手影教程来了，快来试试",
      url: "https://www.bilibili.com/video/BV1Fn4y1X75u/",
      source: "哔哩哔哩",
      publisher: "疯狂的手影",
      language: "直观手部演示（无口播门槛）",
      usage: "学双手交叠在白墙投出猫头鹰手影，作为第 2 步试影造型参考；切勿直视电筒或台灯光源按本卡执行。",
      timecode: "",
      durationSeconds: 62,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "family-paper-bridge",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "[是真的吗]一张纸能撑起装满水的玻璃杯？",
      url: "https://tv.cctv.com/2016/03/12/VIDEKMycKk9I4iPN9srgS1BB160312.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解",
      usage: "看《真假·实验室》将单张纸反复折叠成波浪扇面大幅提升承重力的实验演示（02:20–04:30）；现场测试改放橡皮或积木计数，不放玻璃水杯。",
      timecode: "02:20–04:30",
      durationSeconds: 767.56,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "family-home-treasure-hunt",
      ruleVersion: "1.0.0",
      scope: "demo_clip",
      step: 2,
      title: "5岁萌娃挑战家庭寻宝，4大线索困难重重，最后隐藏关卡太绝了！",
      url: "https://www.bilibili.com/video/BV1v34y1s7qG/",
      source: "哔哩哔哩",
      publisher: "馨馨别闹了",
      language: "中文讲解（配中文字幕）",
      usage: "参考在客厅用纸条画家具线索、引导孩子按图索骥的家庭寻宝示范（00:15–02:40）；藏宝只选安全低处、第二轮换孩子画地图按本卡执行。",
      timecode: "00:15–02:40",
      durationSeconds: 288,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "family-nature-bingo",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原英文 YouTube 候选请求登录；国内实测户外亲子短视频分别为草地体能追逐与冰面手工竹签企鹅，未见手绘 3×3 自然九宫格散步核对连线教学，保留纯文字规则。"
    },
    {
      activityId: "family-park-boating",
      ruleVersion: "1.0.0",
      scope: "safety_tip",
      step: 1,
      title: "[新闻直播间]新型水上运动安全指南 玩桨板选安全水域 正确穿戴救生衣",
      url: "https://tv.cctv.com/2026/06/01/VIDE3iF7s0mRh5s4hK9gxnvC260601.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解（配中文字幕）",
      usage: "仅参考合身救生衣正确系扣与贴身检查提示（00:25–01:06）；公园游船核载、限龄与许可水域必须严格服从现场码头运营方规定。",
      timecode: "00:25–01:06",
      durationSeconds: 66.28,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "family-story-relay",
      ruleVersion: "1.0.0",
      scope: "demo_clip",
      step: 2,
      title: "《七巧板》 20260502 100个好玩的亲子游戏",
      url: "https://tv.cctv.com/2026/05/02/VIDEEIb63OXvVL4Hbx5fZs0a260502.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解",
      usage: "看节目中第 97 号亲子游戏“故事接龙”一家人围坐轮流续编情节的实拍示范（04:30–06:20）；抛接眼前普通物件词与两圈收尾按本卡执行。",
      timecode: "04:30–06:20",
      durationSeconds: 2880.52,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },

    // ==================== 17–24 朋友日常（8 项） ====================
    {
      activityId: "friends-poker-make-ten",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原 YouTube 候选请求登录；国内实测扑克启蒙视频分别使用专用数字教具牌、24 点四则凑数或幼儿颜色分类测量，未找到“只留 A–9 摊开九张合作凑十清空”的匹配演示，保留纯文字规则。"
    },
    {
      activityId: "friends-draw-and-guess",
      ruleVersion: "1.0.0",
      scope: "demo_clip",
      step: 2,
      title: "刘心悦、杨旭和金晨玩“你画我猜” 谁是“游戏黑洞”？",
      url: "https://tv.cctv.com/2025/01/28/VIDElnCHAyfRoRg3jLf7GFeS250128.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解（配中文字幕）",
      usage: "参考限时作画与同伴联想抢答的现场互动气氛（00:15–02:30）；注意本卡第 2 步严格要求只画线条图形，禁止像综艺里那样在纸上写数字或汉字。",
      timecode: "00:15–02:30",
      durationSeconds: 187.8,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "friends-reverse-taboo",
      ruleVersion: "1.0.0",
      scope: "demo_clip",
      step: 2,
      title: "【桌游】谁能秒懂你的《独家暗语》Just One | 不一样的猜词游戏",
      url: "https://www.bilibili.com/video/BV1o3411L7kw/",
      source: "哔哩哔哩",
      publisher: "模玩扛把子",
      language: "中文讲解（配中文字幕）",
      usage: "参考“一人闭眼猜词、其余同伴各自给出不触碰谜底字提示”的合作猜词机制（00:30–04:30）；现场无需桌游牌具，按本卡轮流口述一句简短提示即可。",
      timecode: "00:30–04:30",
      durationSeconds: 767,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "friends-badminton-relay",
      ruleVersion: "1.0.0",
      scope: "demo_clip",
      step: 2,
      title: "一人一拍的羽毛球趣味接力赛，快安利给和你一起打球的小伙伴",
      url: "https://www.bilibili.com/video/BV1Y14y1t7yt/",
      source: "哔哩哔哩",
      publisher: "咩野美羊羊",
      language: "直观实拍演示（配中文标题）",
      usage: "看多人排成纵队、每击一球过网立刻向侧后方撤出轮转的接力走位示范（00:10–02:30）；仅用两支球拍时按本卡稳妥递拍、严禁抛拍。",
      timecode: "00:10–02:30",
      durationSeconds: 369,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "friends-lawn-frisbee",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "【飞盘】帅气又稳定的接盘，帮你走出新手村",
      url: "https://www.bilibili.com/video/BV1Kg411Q73K/",
      source: "哔哩哔哩",
      publisher: "飞盘职业选手Dog",
      language: "中文讲解（配中文字幕）",
      usage: "学习双手上下夹接（鳄鱼口接盘）与迎盘缓冲动作，用于第 1 步圆圈热身互传，避免手指硬戳受伤。",
      timecode: "",
      durationSeconds: 72,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "friends-coop-jigsaw",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "拼图攻略|新手入门必须会的拼图方法",
      url: "https://www.bilibili.com/video/BV1Gu411D7t2/",
      source: "哔哩哔哩",
      publisher: "TOI图益",
      language: "中文讲解（配中文字幕）",
      usage: "掌握先将拼图全部翻正、优先挑出平直边框片围出外框并按色块分区的合作起步技巧（00:15–02:10）。",
      timecode: "00:15–02:10",
      durationSeconds: 216.87,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "friends-billiards-rotation",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "九球摆放教学！",
      url: "https://www.bilibili.com/video/BV191421Z71a/",
      source: "哔哩哔哩",
      publisher: "慢生活户外club",
      language: "中文讲解",
      usage: "开球前快速看清 1 号球置顶、9 号球居中的菱形摆球规范；开球后按本卡每人轮流打一杆合作清台计团队分（已剔除另一条夹带电话卡广告的视频）。",
      timecode: "",
      durationSeconds: 19.3,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "friends-blind-walk-route",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原英文 YouTube 候选请求登录；国内公开城市漫步视频多为固定网红路线打卡 Vlog，无“岔路口轮流盲选方向、半程凭记忆地标返航”的规则演示，保留纯文字规则。"
    },

    // ==================== 25–32 商务日常（8 项） ====================
    {
      activityId: "business-table-curator",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "复核央视少儿《[看我72变]创意游戏三 三图鼎力》正片，实为儿童舞台看三张图编故事才艺赛，与商务会前就坐指认桌面两件公共物品起共同展览名的破冰规则差异较大，不勉强挂接。"
    },
    {
      activityId: "business-common-ground-trio",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原英文 YouTube 候选请求登录；抽帧核验 B 站《户外团建破冰游戏》候选实为露营空镜配空泛旁白，无“小组三分钟筛三条中性共同点”的具体操作步骤，予以弃用。"
    },
    {
      activityId: "business-silent-lineup",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原英文 YouTube 候选请求登录；国内公开团建视频多为商业拓展机构宣传混剪，缺少清晰讲解“不发声不写字按通勤或月份手势排序”的独立免登录教学短片，保留纯文字规则。"
    },
    {
      activityId: "business-one-sheet-tower",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "一张A4纸塔的做法",
      url: "https://www.bilibili.com/video/BV1XP4y1N7gk/",
      source: "哔哩哔哩",
      publisher: "创意纸结构",
      language: "中文讲解（配中文字幕）",
      usage: "借鉴单张 A4 纸不用胶水、靠折痕与三角支撑立起高塔的结构思路（00:20–04:10）；本卡会前破冰不借剪刀尺子，改为限时六分钟徒手撕条开槽。",
      timecode: "00:20–04:10",
      durationSeconds: 277,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "business-city-recommender",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "抽帧复核央视《[国家宝藏第四季]小小讲解员介绍新干大洋洲遗址的丰富文物》正片，内容为儿童讲解商代青铜兵器文物，与“每人 30 秒按地名+时段+提醒推荐一处免费公共去处”无操作关联，予以弃用。"
    },
    {
      activityId: "business-fictional-naming",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "六种创意方法：把熟悉的东西重新组合",
      url: "https://www.bilibili.com/video/BV1wxnb6rE7J/",
      source: "哔哩哔哩",
      publisher: "通往AGI之路",
      language: "中文讲解（配中文字幕）",
      usage: "参考把两件熟悉日常物品的功能与场景重新组合的发散方法（00:15–02:30），辅助第 2 步小组快速构思虚构发明卖点与四字新品名。",
      timecode: "00:15–02:30",
      durationSeconds: 241,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "business-back-to-back-draw",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原英文 YouTube 候选请求登录；国内实测候选分别为手指在后背画画传话筒或无关游戏录屏，与“一人用几何方位词口述、另一人不见原图作画复刻”规则不符，保留纯文字规则。"
    },
    {
      activityId: "business-one-line-roundtable",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "原英文 YouTube 候选请求登录；本玩法核心在于主持人十五秒一句话示范与允许随时说“我先听大家说”自然顺延，文字步骤本身已足够清晰，暂无匹配的国内免登录短片。"
    },

    // ==================== 33–48 玩一下午长局（16 项） ====================
    {
      activityId: "long-lawn-bowls-league",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "【运动教室 101】第三十五集： 草地滚球 ( I )",
      url: "https://www.bilibili.com/video/BV1xEaLeZEvY/",
      source: "哔哩哔哩",
      publisher: "康文101",
      language: "粤语讲解（配繁体中文与英文字幕）",
      usage: "参考屈膝贴地平稳送球与控制落点距离的基础动作（01:30–04:30）；休闲软球器材及热身场、封港场、预言场三轮计分规则以本卡为准。",
      timecode: "01:30–04:30",
      durationSeconds: 336,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-doubles-partner-swap",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "[健身动起来]魏轶力带来羽毛球基础教学-双打发后场球",
      url: "https://tv.cctv.com/2025/08/11/VIDEfEJNCWVhG1OT3JZIYfgo250811.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解",
      usage: "学习羽毛球双打发球站位与发后场球动作要领（00:30–03:30）；四人抽签三轮互换搭档对阵表与个人累计净胜分按本卡执行。",
      timecode: "00:30–03:30",
      durationSeconds: 539.4,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-frisbee-nine-holes",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "[运动一起赢]什么是飞盘高尔夫",
      url: "https://tv.cctv.com/2025/06/27/VIDE4LjIi2cP9GVHHuVS4PDp250627.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解（配中文字幕）",
      usage: "快速了解以上一投飞盘落点为下一投新起点、累计最少投数进洞的核心规则（00:20–03:10）；公园草地休闲局按本卡用标志圈或空背包代替金属目标筐。",
      timecode: "00:20–03:10",
      durationSeconds: 320.32,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-bowling-chase-night",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "[运动一起赢]现场体育课：保龄球动作技巧教学",
      url: "https://tv.cctv.com/2025/12/09/VIDEH5tzHQeztazBNS47fHYX251209.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解（配中文字幕）",
      usage: "学习持球握孔、助走节奏与平稳送球姿势（00:25–04:15），用于第 1 步热身立基线；第二局蛇形交叉分队比拼团队平均进步幅度按本卡执行。",
      timecode: "00:25–04:15",
      durationSeconds: 644.52,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-missing-postcard",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "本玩法为项目原创三段式公园探索卡（手绘局部半张明信片互换寻址 + 续写百年后来信定格表演），原 YouTube 城市寻宝线索亦请求登录，国内无匹配的免登录公开教学，保留本卡完整文字步骤。"
    },
    {
      activityId: "long-park-orienteering-relay",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "定向越野基础教学",
      url: "https://www.bilibili.com/video/BV1BT4y1A7Jw/",
      source: "哔哩哔哩",
      publisher: "CC爱定向",
      language: "中文讲解（配中文字幕）",
      usage: "学习标定地图正北方位与对照实地明显地标的基础识图方法（第 1 集 00:20–03:40）；公园休闲版按本卡手绘简图选线，全程步行不拼奔跑速度。",
      timecode: "00:20–03:40",
      durationSeconds: 300,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-city-sound-detective",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "抽帧复核央视《小小智慧树 20261103》候选实为低幼卡通动物认知节目，与“记录三处环境声拟声词与快慢节拍、交换笔记本按谱寻声”的长局规则不符，予以弃用。"
    },
    {
      activityId: "long-cycling-puzzle-day",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "抽帧核验 B 站《手机相册里的照片如何拼接成一张图片呢》候选发现正片引导跳转第三方微信小程序工具推广，违反无商业引流与纯净教学原则，予以剔除并保留纯文字规则。"
    },
    {
      activityId: "long-tidal-harbour",
      ruleVersion: "1.0.0",
      checkedAt: "2026-12-16",
      status: "not_found",
      reason: "本玩法为项目自拟的扑克暗标竞拍加合作修堤双赢/共败策略长局；抽帧复核 B 站《现代艺术》拍卖桌游教学依赖商业画作卡牌与五种拍卖机制，易混淆本卡规则，保留纯文字步骤。"
    },
    {
      activityId: "long-one-take-film-fest",
      ruleVersion: "1.0.0",
      scope: "demo_clip",
      step: 2,
      title: "[我的艺术清单]电影《公民凯恩》一镜到底的短片拍摄尝试",
      url: "https://tv.cctv.com/2021/11/25/VIDE4zZJLe19I5JYvMyOZvzq211125.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解（配中文字幕）",
      usage: "看演员走位配合镜头不切机连续跟拍的现场调度示范（00:35–03:10）；抽三张命题签用手机拍 60–90 秒及次轮换导演重拍按本卡执行。",
      timecode: "00:35–03:10",
      durationSeconds: 240.44,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-paper-city-traffic",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "【幼儿折纸课】小房子",
      url: "https://www.bilibili.com/video/BV177411H7qT/",
      source: "哔哩哔哩",
      publisher: "-是花生",
      language: "直观手部演示（配背景音乐）",
      usage: "跟着折出可稳立桌面的纸小房子点缀各组城区（00:10–03:15）；统一三指宽车道与板块边缘道路接口对齐按本卡第 1、2 步执行。",
      timecode: "00:10–03:15",
      durationSeconds: 204,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-living-room-radio-drama",
      ruleVersion: "1.0.0",
      scope: "demo_clip",
      step: 1,
      title: "[越战越勇]生活中的各种物品在拟音师的手上都是最好的道具",
      url: "https://tv.cctv.com/2019/09/11/VIDE2h2lj7APiAskVai9OGsg190911.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解",
      usage: "看拟音师如何用日常物品模拟丰富生活声响（00:15–02:30），启发第 1 步在家搜集五六样安全的发声道具。",
      timecode: "00:15–02:30",
      durationSeconds: 162,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-weekend-post-office",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "折纸信封| 如何用一张纸折爱心信封",
      url: "https://www.bilibili.com/video/BV1Fa411j7sU/",
      source: "哔哩哔哩",
      publisher: "小鱼手工屋",
      language: "直观手部演示（无口播门槛）",
      usage: "手边没有现成信封时，用一张方形纸或裁齐的彩纸折出投递信封（00:10–02:35），用于封存寄给下周的求助信与路线图。",
      timecode: "00:10–02:35",
      durationSeconds: 160,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-four-week-pingpong",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 2,
      title: "[健身动起来]刘国正带来乒乓球反手技术教学",
      url: "https://tv.cctv.com/2026/03/09/VIDEMCTOoSjq16pewkv4UNyx260309.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解",
      usage: "掌握稳定的反手拨球与推挡控球要领（00:30–04:10），帮助第 2 步前十五分钟全员温和推挡刷新合作最长连击纪录。",
      timecode: "00:30–04:10",
      durationSeconds: 355,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-four-seasons-one-tree",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 3,
      title: "《读书》 20261124 芮东莉 《自然笔记》 自然观察手记",
      url: "https://tv.cctv.com/2026/11/24/VIDEVznfMxwervU7mrJZperD261124.shtml",
      source: "央视网",
      publisher: "央视网",
      language: "中文讲解（配中文字幕）",
      usage: "参考自然笔记用线条与简短批注记录枝叶纹理、季节变化的观察方法（01:30–06:30），辅助第 3 步三层写生记录。",
      timecode: "01:30–06:30",
      durationSeconds: 599.72,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    },
    {
      activityId: "long-serial-mystery-tea",
      ruleVersion: "1.0.0",
      scope: "step_tip",
      step: 1,
      title: "【海龟汤】入门基础班教学课程|额外小Tips！",
      url: "https://www.bilibili.com/video/BV17T4y1D74q/",
      source: "哔哩哔哩",
      publisher: "程硕写作课堂",
      language: "中文讲解（配中文字幕）",
      usage: "参考如何利用日常信息视角差设计逻辑自洽、健康非恐怖的情境谜面，辅助第 1 步轮值出题人编写街区生活谜题。",
      timecode: "",
      durationSeconds: 112.9,
      checkedAt: "2026-12-16",
      playbackVerified: true,
      contentMatched: true,
      status: "approved"
    }
  ];

  return deepFreeze({
    CATALOG_VERSION: "1.0.0",
    VERIFIED_DATE: "2026-12-16",
    PHYSICAL_PHONE_STATUS: "真机未测",
    TUTORIAL_RECORDS: TUTORIAL_RECORDS
  });
});
