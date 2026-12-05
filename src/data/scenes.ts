export interface BuiltinScene {
  id: string;
  src: string;
  title_zh: string;
  alt_zh: string;
}

/**
 * 内置故事场景。图片放在 public/scenes/，由 Vite 直接作为静态资源提供。
 * 这里只保留 UI 需要的字段：id、图片地址、标题、无障碍描述。
 */
export const BUILTIN_SCENES: BuiltinScene[] = [
  {
    id: 'bus-stop',
    src: '/scenes/公交站.png',
    title_zh: '雨天的公交站',
    alt_zh: '雨天公交站，三个人撑着伞等车，一辆公交车正在进站。',
  },
  {
    id: 'hospital',
    src: '/scenes/医院.png',
    title_zh: '医院候诊区',
    alt_zh: '医院候诊区，一位穿蓝色制服的护士正弯腰和坐在椅子上的老人说话。',
  },
  {
    id: 'kitchen',
    src: '/scenes/厨房.png',
    title_zh: '厨房的早晨',
    alt_zh: '阳光照进厨房，一位年轻女性在灶台前炒鸡蛋，窗台上趴着一只猫。',
  },
  {
    id: 'library',
    src: '/scenes/图书馆.png',
    title_zh: '图书馆讨论',
    alt_zh: '图书馆里，三位年轻人围坐在桌旁讨论，桌上放着笔记本电脑和书。',
  },
  {
    id: 'subway',
    src: '/scenes/地铁.png',
    title_zh: '地铁问路',
    alt_zh: '地铁站里，一位拿着地图和手机的女士正在向穿制服的工作人员问路。',
  },
  {
    id: 'family-fun',
    src: '/scenes/家庭娱乐.png',
    title_zh: '客厅的枕头大战',
    alt_zh: '一家人在客厅地毯上玩枕头，旁边有一只金毛犬。',
  },
  {
    id: 'meeting',
    src: '/scenes/开会.png',
    title_zh: '会议室汇报',
    alt_zh: '会议室里，一位女士站在白板前做汇报，其他人围坐在桌旁听。',
  },
  {
    id: 'morning-run',
    src: '/scenes/晨跑.png',
    title_zh: '湖边晨跑',
    alt_zh: '清晨湖边的小路上，一对年轻男女在跑步，一只金毛犬跟在旁边。',
  },
  {
    id: 'tree-planting',
    src: '/scenes/植树.webp',
    title_zh: '公园植树',
    alt_zh: '公园里，两位穿绿色马甲的成年人和两个孩子一起种树、浇水。',
  },
  {
    id: 'beach',
    src: '/scenes/沙滩.png',
    title_zh: '沙滩堆沙堡',
    alt_zh: '海边沙滩上，一个孩子蹲着堆沙堡，父母在旁边拍照，海鸥在天空飞。',
  },
  {
    id: 'ordering',
    src: '/scenes/点菜.png',
    title_zh: '餐厅点菜',
    alt_zh: '餐厅里，一位服务员拿着小本子站在桌旁，一对男女正在看菜单。',
  },
  {
    id: 'birthday',
    src: '/scenes/生日派对.png',
    title_zh: '生日许愿',
    alt_zh: '生日派对上，一位戴皇冠的年轻女性闭眼许愿，朋友们鼓掌，桌上有蛋糕和礼物。',
  },
  {
    id: 'shopping',
    src: '/scenes/购物.png',
    title_zh: '试衣间',
    alt_zh: '服装店里，一位女性穿着浅紫色外套照镜子，朋友在旁边给建议。',
  },
  {
    id: 'crossing',
    src: '/scenes/过马路.webp',
    title_zh: '路口等红灯',
    alt_zh: '城市路口，一位背着双肩包的年轻女性骑着黄色共享单车停在斑马线前，红灯亮着。',
  },
  {
    id: 'sports-day',
    src: '/scenes/运动会.png',
    title_zh: '接力赛',
    alt_zh: '运动场跑道上，一名男生正把接力棒递给前面的女生，旁边同学在欢呼。',
  },
  {
    id: 'hotel-checkin',
    src: '/scenes/酒店入住.png',
    title_zh: '酒店前台',
    alt_zh: '酒店前台，一位拖着行李箱的女士正在办理入住，前台工作人员递给她房卡。',
  },
];

export function getBuiltinScene(id: string): BuiltinScene | undefined {
  return BUILTIN_SCENES.find((scene) => scene.id === id);
}
