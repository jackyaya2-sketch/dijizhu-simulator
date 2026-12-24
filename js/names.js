// 屋裡每一種擺設的名字：[模型函式, 圖示, 中文, 英文]。有名字的，沒有別的用途時就拿得起來（見 lift.js）
// 沒列在這裡的＝房子本體：牆、門窗、樓梯、樹、圍牆、路燈
export const ITEMS = [
  ['sofa', '🛋️', '沙發', 'sofa'], ['armchair', '🛋️', '單人沙發', 'armchair'], ['clubChair', '🛋️', '皮沙發', 'leather armchair'], ['coffeeTable', '🪵', '茶几', 'coffee table'], ['table', '🪵', '矮几', 'low table'],
  ['chair', '🪑', '椅子', 'chair'], ['stool', '🪑', '凳子', 'stool'], ['bench', '🪑', '長凳', 'bench'], ['pianoBench', '🪑', '琴椅', 'piano bench'], ['cabinet', '🗄️', '櫃子', 'cabinet'], ['drawers', '🗄️', '抽屜櫃', 'chest of drawers'],
  ['tvCabinet', '🗄️', '電視櫃', 'TV cabinet'], ['bookcase', '📚', '書架', 'bookshelf'], ['wardrobe', '🚪', '衣櫃', 'wardrobe'], ['nightstand', '🗄️', '床頭櫃', 'nightstand'], ['shoeCabinet', '👞', '鞋櫃', 'shoe cabinet'],
  ['floorLamp', '💡', '立燈', 'floor lamp'], ['tableLamp', '💡', '檯燈', 'table lamp'], ['deskLamp', '💡', '書桌燈', 'desk lamp'], ['wallLamp', '💡', '壁燈', 'wall lamp'], ['bed', '🛏️', '床', 'bed'], ['dresser', '💄', '梳妝櫃', 'dressing table'],
  ['deskSet', '🪵', '書桌', 'desk'], ['counter', '🍳', '流理台', 'kitchen counter'], ['hoodShelf', '🍳', '吊櫃', 'wall cupboard'], ['fridge', '🧊', '冰箱', 'fridge'], ['island', '🍳', '中島', 'kitchen island'], ['dishCabinet', '🍽️', '餐櫃', 'dish cabinet'],
  ['diningTable', '🍽️', '餐桌', 'dining table'], ['bathtub', '🛁', '浴缸', 'bathtub'], ['showerCurtain', '🚿', '浴簾', 'shower curtain'], ['vanity', '🚰', '洗手台', 'washbasin'], ['towelRack', '🧺', '毛巾架', 'towel rack'], ['basket', '🧺', '籃子', 'basket'],
  ['bucket', '🪣', '水桶', 'bucket'], ['paperHolder', '🧻', '衛生紙', 'toilet paper'], ['openBook', '📖', '攤開的書', 'open book'], ['hardback', '📕', '書', 'book'], ['teaTable', '🍵', '和室桌', 'tea table'], ['zabuton', '🟫', '坐墊', 'floor cushion'],
  ['zafu', '🟡', '蒲團', 'meditation cushion'], ['gramophone', '📻', '留聲機', 'gramophone'], ['carton', '📦', '紙箱', 'cardboard box'], ['cartonPile', '📦', '紙箱堆', 'pile of boxes'], ['storageShelf', '📦', '置物架', 'storage shelf'], ['oldFan', '🌀', '電風扇', 'electric fan'],
  ['ladder', '🪜', '梯子', 'ladder'], ['washer', '🧺', '洗衣機', 'washing machine'], ['dryRack', '👕', '曬衣架', 'drying rack'], ['broom', '🧹', '掃把', 'broom'], ['gasTank', '🛢️', '瓦斯桶', 'gas cylinder'], ['wateringCan', '🚿', '澆花壺', 'watering can'],
  ['sideTable', '🪵', '小茶几', 'side table'], ['squareTable', '🪵', '方桌', 'square table'], ['consoleTable', '🪵', '長几', 'console table'], ['cupProp', '🍵', '茶杯', 'teacup'], ['telephone', '☎️', '電話', 'telephone'], ['fishTankBody', '🐟', '魚缸', 'fish tank'],
  ['tvFrame', '📺', '電視', 'TV'], ['crt', '🖥️', '電腦', 'computer'], ['fusuma', '🚪', '壁櫥', 'closet'], ['piano', '🎹', '鋼琴', 'piano'], ['toilet', '🚽', '馬桶', 'toilet'], ['roundMirror', '🪞', '鏡子', 'mirror'], ['standMirror', '🪞', '鏡子', 'mirror'],
  ['altarTable', '🍗', '矮桌', 'altar table'], ['shrine', '🙏', '神明桌', 'shrine'], ['mahjongTable', '🀄', '麻將桌', 'mahjong table'], ['mailbox', '📮', '信箱', 'mailbox'], ['offerBox', '🪙', '賽錢箱', 'offering box'], ['noteBoard', '📋', '留言板', 'message board'],
  ['globe', '🌏', '地球儀', 'globe'], ['foldScreen', '🎴', '屏風', 'folding screen'], ['sewingMachine', '🧵', '縫紉機', 'sewing machine'], ['catCushion', '🐾', '貓墊', 'cat cushion'], ['bonsai', '🌳', '盆景', 'bonsai'], ['flowerStand', '🪵', '花架', 'flower stand'],
  ['roundTable', '🍽️', '大圓桌', 'round table'], ['waterVat', '🏺', '水缸', 'water vat'], ['coatStand', '🧥', '衣帽架', 'coat stand'], ['suitcases', '🧳', '行李箱', 'suitcases'], ['teaShelf', '🍵', '茶櫃', 'tea shelf'], ['bathShelf', '🧴', '浴室架子', 'bathroom shelf'],
  ['bicycle', '🚲', '腳踏車', 'bicycle'], ['waterCooler', '🚰', '開飲機', 'water dispenser'], ['splitAC', '❄️', '冷氣', 'air conditioner'], ['beanBag', '🟡', '懶骨頭', 'beanbag'], ['catTree', '🐈', '貓跳台', 'cat tree'], ['toys', '🧸', '玩具', 'toys'],
  ['robotVac', '🤖', '掃地機器人', 'robot vacuum'], ['parcels', '📦', '包裹', 'parcels'], ['ceilingFan', '🌀', '吊扇', 'ceiling fan'], ['fu', '🧧', '福字', 'fortune sign'], ['kumquat', '🍊', '桔子樹', 'kumquat tree'], ['hangingPlant', '🪴', '吊盆', 'hanging plant'],
  ['plantSteps', '🪴', '花架', 'flower stand'], ['laundryPole', '👕', '晾衣竿', 'laundry pole'], ['laundrySink', '🚰', '洗衣台', 'laundry sink'], ['oldTV', '📺', '老電視', 'old TV'], ['inkSet', '🖌️', '文房四寶', 'ink and brush set'], ['andon', '🏮', '紙燈', 'paper lamp'],
  ['hibachi', '🔥', '火缽', 'fire bowl'], ['roundWindow', '🪟', '圓窗', 'round window'], ['islandMap', '🗺️', '台灣地圖', 'map of Taiwan'], ['clayJars', '🏺', '陶甕', 'clay jars'], ['foodCupboard', '🥘', '菜櫥', 'food cupboard'], ['garlicBraid', '🧄', '蒜頭辣椒', 'garlic and chillies'],
  ['willowVase', '🏺', '大花瓶', 'big vase'], ['stoneTable', '🪨', '石桌', 'stone table'], ['monstera', '🪴', '龜背芋', 'monstera'], ['rubberPlant', '🪴', '橡皮樹', 'rubber plant'], ['fern', '🌿', '蕨類盆栽', 'potted fern'], ['snakePlant', '🪴', '虎尾蘭', 'snake plant'],
  ['bambooPlant', '🎋', '竹子盆栽', 'potted bamboo'], ['bloomPot', '🌺', '花盆', 'flower pot'], ['scooter', '🛵', '機車', 'scooter'], ['gardenBench', '🪑', '院子的長椅', 'garden bench'], ['redLantern', '🏮', '紅燈籠', 'red lantern'], ['picture', '🖼️', '畫', 'painting'],
  ['scroll', '📜', '掛軸', 'hanging scroll'], ['wallClock', '🕰️', '時鐘', 'clock'], ['coatHooks', '🧥', '掛衣鉤', 'coat hooks'], ['calendar', '📅', '月曆', 'calendar'], ['wallShelf', '📚', '層架', 'wall shelf'], ['umbrellaStand', '☂️', '傘桶', 'umbrella stand'],
  ['shoes', '👞', '鞋子', 'shoes'], ['radio', '📻', '收音機', 'radio'], ['router', '📶', '分享器', 'Wi-Fi router'], ['photoStand', '🖼️', '相框', 'photo frame'], ['vaseKit', '🏺', '花瓶', 'vase'],
  ['*towels', '🧺', '毛巾', 'towels'], ['*rug', '🟥', '地毯', 'rug'],
];
const NAME = new Map(ITEMS.map(([f, ic, zh]) => [f, `${ic} ${zh}`]));
export const labelOf = f => NAME.get(f);
export const ITEMS_EN = Object.fromEntries(ITEMS.flatMap(([, ic, zh, en]) => [[`${ic} ${zh}`, `${ic} ${en[0].toUpperCase()}${en.slice(1)}`], [zh, en]]));
// 把整組模型函式包起來：做出來的東西會記得自己叫什麼
export const named = M => Object.fromEntries(Object.entries(M).map(([k, f]) => [k, NAME.has(k) && typeof f === 'function' ? (...a) => { const r = f(...a); if (r?.p) r.tag = NAME.get(k); return r; } : f]));
