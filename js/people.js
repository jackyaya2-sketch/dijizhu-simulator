// 角色：共用的人形外觀（活人與靈體長得一樣）、身分資料、台詞、心願。
//   （強敵的 side 是 foe）
// 重點：外觀從共用池隨機抽，身分另外指定，所以不能靠衣服認人，只能看行為。
import { THREE, pick, state } from './core.js';
import { T, tr } from './i18n.js';

// 人物模型在 figures.js（外觀從共用池隨機抽）
export { randomLook, buildFigure, animateFigure, setFigureOpacity, restyle, buildCat } from './figures.js';

// ---------- 頭上的名牌 ----------
function drawLabel(canvas, text, color) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '900 44px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = Math.min(canvas.width - 8, ctx.measureText(text).width + 36);
  const x = (canvas.width - w) / 2;
  ctx.fillStyle = 'rgba(20,14,10,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, 6, w, 60, 14);
  ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, 38);
}
export function makeLabel(text, color = '#e5e7eb') {
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 72;
  drawLabel(canvas, tr(text), color);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(1.5, 0.34, 1);
  sprite.position.y = 1.96;
  sprite.userData = { canvas, texture, text };
  return sprite;
}
export function setLabel(sprite, text, color = '#e5e7eb') {
  text = tr(text);
  if (sprite.userData.text === text + color) return;
  sprite.userData.text = text + color;
  drawLabel(sprite.userData.canvas, text, color);
  sprite.userData.texture.needsUpdate = true;
}

// ====================================================================
// 身分資料
//   cls：human / spirit    side：good / pass / bad / deity / wander / evil / flag
//   look：外觀傾向（不是保證）  barks：頭頂泡泡短句（偷聽線索）
// ====================================================================
export const IDENT = {
  friend: {
    cls: 'human', side: 'good', name: '來訪親友', icon: '🍊', speed: 1.9, nerve: 50,
    look: () => pick([{ carry: 'gift' }, { carry: 'gift', old: true }, {}]),
    tells: '會按門鈴、喊人；主人在家就坐下聊天，不在就放下伴手禮離開。',
    barks: { enter: ['有人在家嗎？', '我帶了水果來'], chat: ['最近身體好嗎', '孩子都大了吧', '有空來我家坐'], alone: ['不在啊…', '東西放門口好了'] },
  },
  medium: {
    cls: 'human', side: 'good', name: '陰陽眼朋友', icon: '🔮', speed: 1.8, nerve: 90, seesYou: true,
    look: () => pick([{ shirt: '紫衣' }, {}, { hairStyle: 'long' }]),
    tells: '是活人，卻會轉頭看你。對她互動，她會告訴你屋裡誰不是人。',
    barks: { enter: ['打擾了～', '這屋子…有人守著'], chat: ['你家氣場不錯', '神桌要常擦喔'], alone: ['…你好啊', '辛苦了'] },
  },
  delivery: {
    cls: 'human', side: 'pass', name: '外送員', icon: '🛵', speed: 2.3, nerve: 60,
    look: () => pick([{ hat: 'helmet', carry: 'box' }, { hat: 'helmet', carry: 'box' }, { hat: 'cap', carry: 'box' }]),
    tells: '快步走到玄關，放下東西就走，不會往屋裡去。',
    barks: { enter: ['外送喔！', '餐點放門口囉'], leave: ['趕下一單', '謝謝～'] },
  },
  repair: {
    cls: 'human', side: 'pass', name: '水電師傅', icon: '🔧', speed: 1.9, nerve: 70,
    look: () => pick([{ carry: 'toolbox', hat: 'cap' }, { carry: 'toolbox' }]),
    tells: '直接走去浴室或廚房修東西，修完就離開。',
    barks: { enter: ['屋主叫我來修的', '水管在哪邊？'], work: ['這條有點漏', '鎖緊就好了', '墊片老化了'], leave: ['修好了喔'] },
  },
  neighbor: {
    cls: 'human', side: 'pass', name: '鄰居阿姨', icon: '🧐', speed: 1.6, nerve: 35,
    look: () => pick([{ hairStyle: 'bun', old: true }, { hairStyle: 'bun' }, { hairStyle: 'long' }]),
    tells: '探頭探腦但不碰東西，看一圈就走。嚇到她會四處去講。',
    barks: { enter: ['門怎麼沒關？', '有人在嗎～'], work: ['這沙發新買的？', '神桌擦得真亮', '聽說這家怪怪的'], leave: ['改天再來'] },
  },
  thief: {
    cls: 'human', side: 'bad', name: '小偷', icon: '🥷', speed: 1.25, nerve: 60,
    look: () => pick([{}, { carry: 'toolbox', hat: 'cap' }, { carry: 'bag' }, { hat: 'cap' }, { hat: 'helmet', carry: 'box' }]),
    tells: '只挑主人不在或睡著時來。不按門鈴、放輕腳步、東張西望，直奔臥室或書房的櫃子。',
    barks: { enter: ['…沒人吧', '（躡手躡腳）'], work: ['值錢的在哪…', '快、快', '這抽屜鎖著'], leave: ['得手了'] },
  },
  scammer: {
    cls: 'human', side: 'bad', name: '詐騙推銷', icon: '💼', speed: 1.9, nerve: 100,
    look: () => pick([{ carry: 'case', shirt: '白衣' }, { carry: 'case' }, { carry: 'bag' }]),
    tells: '挑主人在家時上門，纏著主人講話。靠近偷聽，滿口保證獲利、今天簽約。',
    barks: { enter: ['您好，打擾一下', '有個好消息'], chat: ['保證獲利', '今天簽有優惠', '只剩最後名額', '先匯訂金就好'], alone: ['沒人在？', '嘖'] },
  },
  charlatan: {
    cls: 'human', side: 'bad', name: '神棍', icon: '🪬', speed: 1.8, nerve: 60,
    look: () => ({ shirt: '黃衣', hat: 'tao', carry: 'sword' }),
    tells: '穿著道袍，卻不是主人打電話請來的。他看不見你，腳下也沒有視野範圍；纏著主人說印堂發黑、要花錢改運。',
    barks: { enter: ['施主，貧道路過', '這屋子煞氣很重啊'], chat: ['你印堂發黑', '改運只要三萬六', '符水先喝一口', '不處理會出大事'], alone: ['沒人？', '嘖，白跑一趟'] },
  },
  streamer: {
    cls: 'human', side: 'pass', name: '靈異直播主', icon: '📱', speed: 1.7, nerve: 999,
    look: () => ({ carry: 'phone', hat: pick(['cap', null]) }),
    tells: '鬧鬼值 40 以上才會來。舉著手機到處拍，對空氣喊話。他在場時什麼怪事都別做，被拍到一次鬧鬼 +12；什麼都沒拍到他就掃興離開。',
    barks: { enter: ['各位觀眾，這就是傳說中的鬼屋', '有人在嗎～'], work: ['出來打聲招呼嘛', '按讚訂閱開啟小鈴鐺', '聊天室說這裡很陰', '給點反應啊'], leave: ['什麼都沒有，下播'], caught: ['拍到了，這支會紅！', '快回去剪片！'] },
  },
  kid: {
    cls: 'human', side: 'good', name: '親戚的小孩', icon: '🧒', speed: 2.2, nerve: 90, seesYou: true,
    look: () => ({ scale: 0.62, hairStyle: pick(['short', 'bun']) }),
    tells: '小孩子看得見你，會跟著你跑、指著你說話。對他行禮逗他笑。',
    barks: { enter: ['阿伯好～', '我來玩了'], chat: ['那裡有小小的地基主', '等等我嘛', '你的帽子好好笑', '嘻嘻'], leave: ['小地基主掰掰'] },
  },
  insurance: {
    cls: 'human', side: 'pass', name: '保險業務', icon: '📋', speed: 1.9, nerve: 100,
    look: () => pick([{ carry: 'case', shirt: '白衣' }, { carry: 'case' }, { carry: 'bag' }]),
    tells: '外表和詐騙推銷一模一樣，但他說的是「不勉強」「您參考看看」，主人不要他就走。別嚇他；主人擲筊問你時，聖筊陰筊都不會出事。',
    barks: { enter: ['您好，打擾一下', '耽誤您兩分鐘'], chat: ['不勉強的', '您參考看看', '資料留給您', '有需要再聯絡'], alone: ['不在家啊', '改天再來'], leave: ['謝謝，打擾了'] },
  },
  drunk: {
    cls: 'human', side: 'pass', name: '走錯門的醉漢', icon: '🍺', speed: 1.0, nerve: 999,
    look: () => ({ carry: 'bag' }),
    tells: '走路搖搖晃晃，進門就倒在沙發上睡。關掉電視等它自己打開、開關客廳的燈、丟東西都能吵醒他，他會自己道歉離開。也可以找橘子：等他睡著，對貓按互動，牠會撲上去把他抓跑。千萬別顯靈，他會尖叫到整條街都聽見。',
    barks: { enter: ['嗝…我回來了', '老婆…開門…'], sleep: ['Zzz…', '再來一杯…', '呼嚕…'] },
  },
  hexer: {
    cls: 'human', side: 'bad', name: '下符的仇家', icon: '🧧', speed: 1.7, nerve: 60,
    look: () => pick([{ carry: 'bag' }, { carry: 'bag', hat: 'cap' }]),
    tells: '趁主人睡著時溜進來，卻不翻值錢的東西，直接走到主臥床邊蹲下。他在床底塞符包；沒嚇走他，就要把符包拿到屋外丟掉，否則惡靈會一直來。',
    barks: { enter: ['…就是這間', '噓…'], work: ['看你還睡不睡得著', '塞深一點', '七七四十九天…'], leave: ['成了。'] },
  },
  deity: {
    cls: 'spirit', side: 'deity', name: '土地公', icon: '🧓', speed: 1.3, hp: 75,
    look: () => ({ old: true, hairStyle: pick(['thin', 'short']) }),
    tells: '微服出巡，看起來像普通老人。貓會趴下呼嚕，孤魂會鞠躬，惡靈會閃避。對他行禮。',
    barks: { idle: ['嗯…', '香火還行', '這家不錯', '呵呵'] },
  },
  wander: {
    cls: 'spirit', side: 'wander', name: '孤魂野鬼', icon: '🕯️', speed: 1.4, hp: 50,
    look: () => pick([{}, {}, { old: true }, { hat: 'helmet', carry: 'box' }, { carry: 'bag' }, { carry: 'toolbox' }]),
    tells: '無害，只是有心願未了。對他互動，聽他說心願，幫他完成，他才會安心離開。',
    barks: { idle: ['……', '唉…'] },
  },
  evil: {
    cls: 'spirit', side: 'evil', name: '惡靈', icon: '👹', speed: 1.6, hp: 100,
    look: () => pick([{}, {}, { old: true }, { carry: 'bag' }, { hairStyle: 'long' }]),
    tells: '他待的房間電燈會閃，貓會哈氣。會往主人身邊靠，一互動就會被攻擊。先下手為強。',
    barks: { idle: ['……', '嘻…', '…好香的陽氣'] },
  },
  water: {
    cls: 'spirit', side: 'water', name: '水鬼', icon: '💧', speed: 1.2, hp: 70,
    look: () => ({ hairStyle: 'long', shirt: '白衣' }),
    tells: '只待在浴室，走過的地方留下濕腳印，貓會哈氣。主人晚上會去洗澡，拖太久就會在浴室被他纏上。別跟他說話，直接揮拳。',
    barks: { idle: ['滴…答…', '好冷…', '下來…陪我…'] },
  },
  hungry: {
    cls: 'spirit', side: 'hungry', name: '搶供品的餓鬼', icon: '🥢', speed: 1.5, hp: 50,
    look: () => ({ scale: 0.9, hairStyle: 'thin' }),
    tells: '穿過牆就直奔你的矮桌，盯著供品流口水。對他行禮＝分他一口，他會道謝離開；不理他，供品和香火會被吃掉。',
    barks: { idle: ['好餓…', '聞到雞腿了…', '分我一口…'] },
  },
  peer: {
    cls: 'spirit', side: 'peer', name: '隔壁的地基主', icon: '🏠', speed: 1.4, hp: 60,
    look: () => ({ scale: 0.6, old: true, hat: 'cap' }),
    tells: '跟你一樣矮，進門會對你揮手。跟他互動，他會告訴你屋裡誰不是人；打他，土地公會來訓話。',
    barks: { idle: ['厝邊，來串門子', '你們家香火不錯', '最近不太平靜啊'] },
  },
  fake: {
    cls: 'spirit', side: 'fake', name: '冒牌神明', icon: '🎭', speed: 1.3, hp: 80,
    look: () => ({ old: true, hairStyle: pick(['thin', 'short']) }),
    tells: '外表和土地公一樣是老人家，卻主動叫你跪拜、開口要香火。貓對他哈氣而不是呼嚕，孤魂不會對他鞠躬。對他行禮香火會被吸走，揮拳揭穿他。',
    barks: { idle: ['見了本神還不跪？', '香火拿來', '本神餓了'] },
  },
  flag: {
    cls: 'spirit', side: 'flag', name: '黑令旗', icon: '🏴', speed: 1.7, hp: 100,
    look: () => pick([{}, {}, { old: true }, { hairStyle: 'long' }, { carry: 'bag' }]),
    tells: '外表像孤魂，卻緊跟著某個人不放。令旗平常藏著，被打才會亮出來，而且會反擊。查出他跟的是誰再處理。',
    barks: { idle: ['……', '…欠我的', '跑不掉的'] },
  },
  ancestor: {
    cls: 'spirit', side: 'ancestor', name: '祖先（公媽）', icon: '🪦', speed: 1.3, hp: 60,
    look: () => ({ old: true, hairStyle: pick(['bun', 'thin', 'short']) }),
    tells: '這家的祖先回來看子孫。穿過牆直接走到客廳神桌前，坐在蒲團上看著家裡。對他行禮；打他會大扣香火。',
    barks: { idle: ['都長這麼大了', '神桌擦得很乾淨', '好、好', '家裡平安就好'] },
  },
  reaper: {
    cls: 'spirit', side: 'reaper', name: '鬼差（七爺八爺）', icon: '⛓️', speed: 1.5, hp: 999,
    look: o => (o.mate ? { shirt: '黑衣', hat: 'tall', hatColor: 0x111111, scale: 0.8 } : { shirt: '白衣', hat: 'tall', hatColor: 0xf8fafc, scale: 1.2 }),
    tells: '一高一矮一起來，隔著牆也筆直走向屋裡的孤魂或惡靈，要把他帶走。對他行禮；孤魂的心願還沒完成時，行禮可以求寬限 60 秒。對他揮拳或拿東西砸他會被重罰。',
    barks: { idle: ['公務在身', '時辰快到了', '……'] },
  },
  imp: {
    cls: 'spirit', side: 'imp', name: '小鬼', icon: '👶', speed: 3.2, hp: 40,
    look: () => ({ scale: 0.55, hairStyle: 'short' }),
    tells: '跟你一樣矮，嘻嘻笑著到處推倒東西。他弄出的聲響，主人都算在鬧鬼值上。跑得很快，用疾行追上去揮拳。',
    barks: { idle: ['嘻嘻', '嘿嘿嘿', '來抓我呀'] },
  },
  // ---- 強敵：剛開始正面打幾乎打不贏（行為在 foes.js） ----
  fierce: {
    cls: 'spirit', side: 'foe', name: '紅衣厲鬼', icon: '🩸', speed: 1.6, hp: 460, glow: 0xff2412,
    fight: { sp: 3.3, dmg: 13, cd: 1.4 }, shout: '是紅衣厲鬼！', advice: '正面打不贏就逃。引她到客廳的神明桌旁，她會變弱',
    chaseText: '🩸 厲鬼追來了！引她到神明桌，或找地方躲',
    look: () => pick([{}, { hairStyle: 'long' }, { hairStyle: 'bob' }, { old: true }]),
    tells: '強敵。半夜直接走進主臥室，站在床邊伸著手，主人會被鬼壓床。你站太近太久，她會轉過頭來。引到神明桌旁，她被紅光燙著，傷害變三倍、走得也慢。躲進藏身處能甩掉她。',
    barks: { idle: ['……', '好冷的床…', '還我命來…'] },
  },
  tiger: {
    cls: 'spirit', side: 'foe', name: '虎姑婆', icon: '🐯', speed: 1.5, hp: 520, glow: 0xffa020,
    fight: { sp: 4.5, dmg: 11, cd: 1.1 }, shout: '是虎姑婆！', advice: '她專抓小孩，跑得比你快。拿茶壺或茶具丟她，她最怕燙',
    chaseText: '🐯 虎姑婆追來了！拿茶壺丟她，或逃出屋外',
    look: () => ({ old: true, hairStyle: pick(['bun', 'perm']) }),
    tells: '強敵。看起來是和氣的老太太，卻一進門就跟著你走，問你手指頭好不好吃，過一會兒就翻臉。活人看不見你，會跟著你問東問西的老人家都不對勁。她怕燙：客廳的茶壺、和室的茶具丟過去最痛。',
    barks: { idle: ['好香的小孩味…'], chat: ['小朋友，一個人在家嗎？', '阿婆有糖果喔', '手指頭借阿婆看看', '怎麼這麼瘦，多吃一點'] },
  },
  // ---- 主線人物（行為在 story.js） ----
  sister: {
    cls: 'spirit', side: 'sister', icon: '🏴', speed: 1.15, hp: 640, chaseText: '🏴 她衝著你來了！', fight: { sp: 3.7, dmg: 12, cd: 1.25 },
    get name() { return state.story.ch > 4 ? '阿蘭' : '拿黑旗的女人'; },   // 第四章才知道她是誰
    look: () => ({ fix: { shirt: 0x3a5a86, shirtName: '藍衣', top: 'dress', prop: 1, pants: 0x27364f, legs: 'bare', shoes: 'slipper', skin: 0xdde3ea, hair: 0x14121a, hairStyle: 'long', eyes: 'dot', hat: null, carry: null, scale: 0.98, old: false, glasses: false, girth: 0.95, beard: false } }),
    tells: '拿著黑令旗，找了一百年的人。閻王准她討命，神明不能插手。',
    barks: { idle: ['……', '我找了好久…'] },
  },
  guest: {   // 隨機故事的客人（tales.js）
    cls: 'spirit', side: 'guest', name: '來問事的客人', icon: '🍃', speed: 1.4, hp: 50,
    look: o => o.look || {},
    tells: '站在玄關等你，請你替他找東西、評評理。說的話不一定是真的：到兩個房間找線索，再決定怎麼回答他。',
    barks: { idle: ['有人在嗎？'] },
  },
  moshin: {
    cls: 'spirit', side: 'foe', name: '魔神仔', icon: '🍄', speed: 2.2, hp: 200, glow: 0x9dff5a,
    fight: { sp: 0, dmg: 0, cd: 9 }, shout: '是魔神仔！', advice: '打不到他。弄出大聲響，把主人吵醒就贏了',
    look: () => ({ scale: 0.58, hairStyle: 'short' }),
    tells: '強敵。矮矮的，半夜溜進主臥室，牽著睡著的主人往大門外走。拳頭會穿過去，打不到。他怕吵：在主人附近打開電視、彈鋼琴、洗麻將、沖馬桶、摔東西，主人一醒他就逃了。',
    barks: { idle: ['嘻…', '來玩嘛…'], lead: ['來嘛，那邊好好玩…', '這邊、這邊…', '有好多好吃的喔…', '噓…'] },
  },
};

export const GUIDE = [
  '所有訪客外表都像普通人，<b>衣服不代表身分</b>，要看行為。',
  '<b>活人</b>有影子、有腳步聲，而且看不見你。他們一定走門，<b>絕對穿不過牆</b>。',
  '活人看不見你，卻<b>看得見東西自己動</b>：拿著東西、開電器、翻書、推吸塵器被看到，好人和路人會當場嚇跑，壞人要嚇到膽子用完才跑。',
  '<b>靈體</b>沒有影子、沒有聲音，還會轉頭看你。所有靈體都能<b>直接穿過牆壁和關著的門</b>。',
  '家貓橘子看得見靈體：盯著看是有東西，<b>哈氣</b>是惡靈，<b>呼嚕</b>是神明。',
  '訪客頭上<b>沒有名字</b>，只能看他做什麼、聽他說什麼。互動、行禮、揮拳都是試探，試錯了有代價。',
  '揮拳和丟東西打得到靈體，每揮一拳神力 −3，沒打中也算；<b>拳頭會直接穿過活人</b>，完全沒有作用。惡靈、小鬼、水鬼、冒牌神明<b>該打</b>；孤魂、餓鬼、土地公、黑令旗打走只有功德 +1，好好化解才多；打到祖先或隔壁的地基主會<b>倒扣</b>；鬼差打不走，還會還手。',
  '活人聽不見也看不見你，對他互動<b>不會有任何反應</b>。',
  '家裡的怪事，要主人醒著又在家才會讓<b>鬧鬼</b>上升。但是把人嚇跑、被直播主拍到，會傳出去，他不在也算。',
];

// ====================================================================
// 孤魂野鬼的心願（完成才有功德）
// ====================================================================
export const WISHES = {
  rice: {
    hints: ['好餓…', '…飯香'],
    ask: ['我……餓了好久。', '能給我一口飯嗎？'],
    remind: ['一口飯就好……'],
    task: () => '🍚 把餐桌上的白飯拿給他',
    done: ['好香……謝謝你。', '我可以走了。'],
  },
  lost: {
    hints: ['在哪裡…', '我的錶…'],
    ask: ['我的懷錶掉在這屋裡。', '找不到它，我走不了。'],
    remind: ['我的懷錶……'],
    task: room => T`🕰️ 到${room}找懷錶拿給他`,
    done: ['就是它。', '多謝，後會無期。'],
  },
  home: {
    hints: ['門在哪…', '走不出去…'],
    ask: ['我迷路很久了。', '能帶我走到大門外嗎？'],
    remind: ['帶我出去吧……'],
    task: () => '🚪 帶他走到院子大門外',
    done: ['原來路在這裡。', '多謝你帶路。'],
  },
  tv: {
    hints: ['一個人看好無聊…', '以前全家一起看'],
    ask: ['以前，我最愛看電視。', '能坐下來陪我看一會兒嗎？'],
    remind: ['陪我看電視……'],
    task: () => '📺 到客廳沙發陪他看 12 秒電視',
    done: ['有人陪，就是比較好看。', '心願已了。'],
  },
  mahjong: {
    hints: ['三缺一…', '好想摸一圈'],
    ask: ['以前每晚都要摸八圈。', '陪我打最後一圈吧？'],
    remind: ['我在麻將桌等你……'],
    task: () => '🀄 到客廳麻將桌陪他打一圈',
    done: ['自摸！哈哈哈。', '痛快，我走了。'],
  },
  read: {
    hints: ['字好小…', '看不清楚…'],
    ask: ['那本書，我只差最後一章。', '眼睛花了，唸給我聽好嗎？'],
    remind: ['書在書房桌上……'],
    task: () => '📖 到書房書桌唸書給他聽',
    done: ['原來結局是這樣。', '沒有遺憾了。'],
  },
  clean: {
    hints: ['好髒…', '怎麼沒人掃'],
    ask: ['我以前天天打掃這裡。', '看到這麼亂，我走不開。'],
    remind: ['還沒掃乾淨……'],
    task: n => T`🧹 拿後陽台的吸塵器掃乾淨（剩 ${n} 處）`,
    done: ['這樣才像個家。', '交給你了。'],
  },
  pc: {
    hints: ['孫子都在電腦裡…', '那個怎麼開'],
    ask: ['孫子的照片都在電腦裡。', '幫我打開，讓我再看一眼。'],
    remind: ['書房的電腦……'],
    task: () => '🖥️ 打開書房的電腦',
    done: ['長這麼大了啊。', '看到就安心了。'],
  },
};

// 身世：主線裡找到的四件舊物。at＝[x, z]
export const MEMORIES = [
  { name: '📷 泛黃的全家福', at: [-29.3, 6.0], gist: '颱風過後第三天，門口多了一雙小孩的草鞋。',
    lines: ['一張全家福，壓在儲藏室的箱子底下。', '一家人站在這間屋子門口，沒有一個人笑。', '照片背面寫著：「颱風過後第三天。」', '門檻邊有一雙很小的草鞋。沒有人說是誰的。'] },
  { name: '📓 阿嬤的日記', at: [-27.1, 6.1], gist: '「別開，颱風夜敲門的，不是人。」',
    lines: ['字很抖，寫的人好像一直在哭。', '「夜裡有人敲門，聲音小小的。」', '「我說別開，颱風夜敲門的，不是人。」', '「天亮開門一看，是個孩子。鞋子排得好整齊。」', '「從那天起，有人敲門，我就不敢睡。」'] },
  { name: '👡 小小的草鞋', at: [8.1, -7.5], gist: '那個敲門的孩子，就是你。',
    lines: ['大門口，有一雙排得整整齊齊的草鞋。', '你把腳伸進去。剛剛好。', '難怪你的手青青的，怎麼都暖不起來。', '那個敲門的孩子，就是你。'] },
  { name: '🏴 掉在地上的令旗', at: [-5.2, -5.4], gist: '「為弟阿福申冤。討命者，阿姊阿蘭。」',
    lines: ['旗子背面，繡著兩行小字。', '「為弟阿福申冤。」', '「討命者，阿姊阿蘭。」', '阿福。原來你叫阿福。'] },
];

// 手札裡的民俗說明
export const LORE_GUIDE = [
  '<b>擲筊</b>：主人拿不定主意時會擲筊問你，10 秒內回答。聖筊＝可以，陰筊＝不行，不答＝笑筊（主人自己決定）。推銷的人上門時給陰筊，不加鬧鬼就能擋掉詐騙和神棍；香火低於 30 主人就不問你了。',
  '<b>吃飽了嗎</b>：主人會到矮桌前問你能不能收供品。吃過了給聖筊，香火 +3；還沒吃就給聖筊，供品會被收走。陰筊兩次，供品擺太久會引來餓鬼。',
  '<b>供品</b>：雞腿便當最補；白飯青菜和切塊的雞腿只有一半左右，節日的三牲大供品多六成。',
  '<b>托夢</b>：主人睡著時點他，選一句話：降鬧鬼、加香火，或讓明天壞人少一半。一天一次，神力 15。',
  '<b>節日</b>：每三天一個，依序是清明（祖先多）、端午（邪祟少）、中元（好兄弟和餓鬼大批上門）、中秋（親友多、香火 +5）、除夕（貼春聯，三天內邪祟減半）。',
  '<b>朝門外拜</b>：拜地基主要朝屋內。主人偶爾拜錯方向，那天孤魂和餓鬼特別多。',
  '<b>動工要先拜</b>：工人來敲牆而主人忘了拜時，開關<b>別間房</b>的電燈，或關掉電視等它自己打開來提醒他，那一次不算鬧鬼，主人補拜香火 +12。',
  '<b>符包</b>：被仇家塞在主臥床邊。拿起來走到屋外丟出去才算清掉；留著的話惡靈變三倍，每天鬧鬼 +5、香火 −2。',
  '<b>灶神</b>：貼在瓦斯爐上方。問祂可以知道今天的功過，和屋裡現在有幾位不是人，一天三次。每天的結算就是祂的功過簿。',
  '<b>換屋主</b>：主人搬走後會有新住戶入厝，作息和膽量都不同。第三任屋主也搬走，這裡就成了凶宅。',
];

// 手札裡的家裡說明
export const HOME_GUIDE = [
  '<b>格局</b>：客廳、餐廳廚房、玄關是連在一起的大空間，中間沒有牆，站在哪裡都容易被看到。有門的房間在兩側。',
  '<b>感應</b>：這是你的家。屋裡每位訪客在哪個方向，畫面邊緣的「？」會指給你看，但不會告訴你他是誰；道士是紅色的「！」。人還在院子裡時感應不到。',
  '<b>坐下休息</b>：沙發、椅子、床、蒲團都能坐或躺。坐著每 2 秒神力 +1，躺著或打坐每秒 +1。推搖桿就起身。',
  '<b>陪主人</b>：坐在醒著的主人旁邊 8 秒，他會覺得家裡很安心，香火 +3、功德 +1，一天一次。',
  '<b>鏡子</b>：玄關和浴室的鏡子只照得出活人。比一比附近站著幾位、鏡子裡有幾個人影，就知道有沒有靈體。',
  '<b>神明桌</b>：每天可以請安一次，神力 +10、功德 +1。',
  '<b>連續沒看走眼</b>：趕對壞人、送對靈體，連續第 3 次起每次多得功德 +1、香火 +1；嚇錯好人就從頭算。',
  '<b>馬桶、鋼琴、搖椅</b>：自己沖水、自己響、自己搖都會嚇到活人，主人醒著在家也會算鬧鬼。沖水聲和琴聲還能把巡視的道士引過去。',
  '<b>信箱、電話、電腦</b>：玄關牆上的紅信箱、矮櫃上的電話、書房的電腦，都可以用 LINE 把遊戲分享給好友。',
  '<b>電視</b>：平常一直開著。關掉要神力 5，過 5 秒會發生靈騷，它自己又打開，嚇到客廳裡的活人；主人醒著在家鬧鬼 +6。',
];

// 手札裡的道士說明
export const TAO_GUIDE = [
  '鬧鬼值到 <b>20、50、80</b>，主人會打電話請道士，約 30 秒後上門。同一級一天最多來一次。他一進門，每個空間靠戶外的牆上都會貼滿<b>符紙</b>，離開時才撤掉。',
  '道士<b>看得見你</b>，會把你當成鬼。地上的扇形是他的視野，牆會擋住；關燈的房間裡他只看得到一半遠。',
  '被他看到約 1 秒就會被追，被桃木劍打到神力 −20。<b>離開他的視線 4 秒</b>才甩得掉。你打不到他，顯靈也嚇不走他。<b>趴著爬的時候也會被他打，一下就再死一次</b>，又從別的地板冒出來；可以先爬進藏身處躲。',
  '<b>藏身處</b>：衣櫃、鞋櫃、浴缸、冰箱、洗衣機、書櫃、壁櫥、紙箱堆。點一下躲進去，再點一下出來；手上的東西會自動放回原位。他正看著你時躲不了。',
  '丟東西的聲音會把他引過去；在他附近疾行會被聽到。',
  '<b>20 巡視</b>：一個道士走遍每個房間，門上貼封門符，你出不了屋子。全程沒被發現鬧鬼 −10，被發現 +8。',
  '<b>50 淨宅煙霧</b>：他在玄關唸咒 10 秒後放煙，持續 40 秒。從後門或穿牆到屋外等；待在煙裡每秒神力 −8，歸零會被逼出屋外、香火 −5。屋裡的孤魂、惡靈、小鬼也會被燻走。順利避開鬧鬼 −20。',
  '<b>80 三人搜索</b>：師父帶兩個徒弟搜 90 秒，還會打開藏身處。師父會丟符定身，持鈴的搖鈴時 4 公尺內隔牆也會察覺，持鏡的看得遠但視野窄。全程沒被發現鬧鬼 −25、功德 +5。',
  '道士對土地公、祖先、鬼差會<b>行禮</b>，對黑令旗會說「這我管不了」，遇到孤魂和惡靈會直接趕走。屋裡每個人他都會搭話，<b>聽他們怎麼回答</b>，也能分辨誰有問題。',
  '陰陽眼朋友在場時會替你說話；升到護宅正神後，第一級的道士會認得你。',
];

// 手札：怎麼降低鬧鬼
export const CALM_GUIDE = [
  '<b>邀請好友</b>：快要請道士時會跳出視窗，傳訊息給好友，鬧鬼值直接歸零。整場遊戲只能用一次。',
  '<b>鎮煞最快</b>：到地基主的矮桌旁按綠色的「鎮煞」，−10，花 30 神力，一天 3 次。快到 20 時先做一次，道士就不會來。',
  '<b>托夢</b>：主人睡著時到床邊，選「別怕，是我在顧家。」，−8，花 15 神力，一天 1 次。',
  '<b>等它消退</b>：每 30 秒 −1。',
  '<b>躲過道士</b>：巡視沒被發現 −10；淨宅時躲到屋外 −20；三人搜索沒被發現 −25。',
  '<b>先趕走惡靈</b>：他一靠近醒著的主人，鬧鬼就一直漲，是漲最快的原因。',
  '<b>主人醒著在家時少動東西</b>：顯靈、丟東西、開關燈和電視，等他出門或睡著再做。',
  '<b>別嚇到好人</b>：嚇跑鄰居 +22、路人 +10，主人不在家也算。',
  '<b>選新能力時可以挑「安家」</b>：鬧鬼漲得比較慢，每級約少兩成。',
];

// 手札裡的數值說明
export const STAT_GUIDE = [
  ['⚡ 神力', '所有法術的消耗。自然回復，站在矮桌旁會自動吸香火（隔著牆吸不到），享用供品也能一次補一大口；<b>香火越旺回得越多</b>。'],
  ['🕯️ 香火', '這個家對你的信仰，歸零就沒人拜你。<b>增加</b>：親友來訪 +4、完成心願 +3、化解黑令旗 +5、打倒惡靈 +5、土地公加持 +6、用吸塵器打掃 +2（吸塵器在後陽台）、主人起床後到矮桌上香 +5（租屋學生只有 +2；鬧鬼低於 40 才有，快轉跳過的清晨不算）。<b>減少</b>：嚇跑好人或路人 −8、小偷得手 −12、詐騙或神棍得逞 −10、餓鬼吃掉供品 −5、拜到冒牌神明 −10、惡靈留在屋裡持續流失。'],
  ['👻 鬧鬼', '主人的恐懼和街坊的傳聞，滿 100 他就搬走。<b>主人醒著又在家才會漲</b>：看到你顯靈 +20、看到東西浮在空中 +8、電燈自己開或關 +4、東西摔落 +6、電視或電腦自己開 +6、麻將自己洗牌 +5、書自己翻 +4、吸塵器自己動 +3、小鬼搗蛋 +4、醉漢被發現 +10、水鬼纏上他 +15、惡靈或黑令旗跟著他。<b>他不在也會漲</b>：嚇跑好人或路人 +10、嚇跑鄰居 +22、被直播主拍到 +12、顯靈嚇到醉漢 +15、符包留在床底每天 +5。到 20、50、80 主人會請道士，降低的方法寫在「怎麼降低鬧鬼」。小家庭膽子小漲得快，租屋學生漲得慢。'],
  ['📿 功德', '滿了就升位階；比這一階的門檻少 20 點以上會<b>降階</b>，神力上限和揮拳跟著變弱。完成心願 +11、化解黑令旗 +15、趕走壞人 +6、打倒惡靈 +9、向神明行禮 +6、看書 +1、把孤魂、餓鬼、土地公、黑令旗打出家門只有 +1；看走眼會倒扣。<b>被打倒</b>：功德 −20、神力 −30，從家裡隨便一處地板冒出來，只能用爬的，<b>爬到地基主的矮桌旁才會恢復</b>（畫面上的 🍗 會指路）；這段時間靈體不會再打你，<b>但道士會</b>；也不能揮拳、顯靈、穿牆、疾行。'],
];
