// 普通孤魂的心願。上層先判斷主線與救援；這裡只指出下一步，不自動互動。
import { THREE, state, player, dist2 } from './core.js';
import { grabbables, interactables, dirts, POI } from './world.js';
import { T } from './i18n.js';

const worldPos = new THREE.Vector3();
const distance = (a, b) => dist2(a.x, a.z, b.x, b.z);
const item = tag => grabbables.find(p => p.tag === tag);
const target = kind => interactables.find(e => e.kind === kind);
function action(entry, ic, to, act, allowHeld = false) {
  if (!entry || entry.prop?.state === 'flying' || entry.prop?.state === 'gone') return null;
  const { x, y, z } = entry.obj.getWorldPosition(worldPos);
  return { x, z, y: entry.visitor ? 2 : y + 0.45, ic, to, act, entry, allowHeld, radius: entry.r };
}
const waitAt = (point, ic, to, nearText, radius = 1.35) => ({
  x: point.x, z: point.z, y: 1.1, ic, to, nearText, radius, noAction: true, allowHeld: true,
});

export function wishGoal() {
  if (state.intro || state.lockIn || state.story.scene || state.movingOut || state.hiding ||
      state.tao.active || state.tao.pending || state.lore.oracle || state.visitors.some(v => v.aggro > 0)) return null;
  // 有好幾張委託時，手裡的任務道具優先，再依照任務欄的順序。
  const held = state.heldName && grabbables.find(p => p.state === 'held')?.tag;
  let v;
  for (const { v: who } of state.quests) {
    if (who?.type !== 'wander' || !who.questOn || who.firstGuest || who.gone || who.expelled || who.saved) continue;
    if (!v) v = who;
    if (held && (who.needTag === held || (held === 'vacuum' && who.wish === 'clean'))) {
      v = who;
      if (held !== 'watch' || v.lostProp?.state === 'held') break;
    }
  }
  if (!v) return null;
  const pos = v.mesh.position;
  switch (v.wish) {
    case 'rice':
    case 'lost':
      if (held && held === v.needTag) return action(v.entry, '🤲', '等你的孤魂', '遞給他', true);
      return v.wish === 'rice' ? action(item('rice')?.entry, '🍚', '餐桌上的白飯', '拿起')
        : action(v.lostProp?.entry, '🕰️', '遺失的懷錶', '拿起');
    case 'home':
      if (v.going) return null;
      return waitAt({ x: POI.gateIn.x, z: -18.5 }, '🚪', '院子大門外', '🚪 等他走近，他就認得路了。', 1);
    case 'clean': {
      if (held !== 'vacuum') return action(item('vacuum')?.entry, '🌀', '後陽台的吸塵器', '拿起');
      const pile = dirts.reduce((best, d) => !best || distance(player, d.spot) < distance(player, best.spot) ? d : best, null);
      return action(pile?.entry, '🧹', '地上的髒亂', '吸乾淨', true);
    }
    case 'tv': {
      if (state.blackout) return null;
      if (!state.tvOn) return action(target('tv'), '📺', '電視', '開電視');
      const seated = distance(pos, POI.sofaSide) < 1.2;
      return waitAt(POI.sofaSide, '📺', '客廳沙發旁', seated
        ? T`📺 陪他看電視（剩 ${Math.ceil(12 - (v.watchT || 0))} 秒）` : '📺 在沙發旁等他過來。');
    }
    case 'pc':
      if (v.going || state.pcOn) return waitAt(POI.deskSide, '🖥️', '書房的電腦', '🖥️ 讓他看完照片就好。');
      return state.blackout ? null : action(target('pc'), '🖥️', '書房的電腦', '開電腦 5');
    case 'read':
      if (distance(pos, POI.desk) >= 3.6) return waitAt(POI.deskSide, '📖', '書桌上的書', '📖 他還沒走到書桌旁');
      return action(target('book'), '📖', '書桌上的書', T`看書 ${state.readLeft}`);
    case 'mahjong':
      if (distance(pos, POI.mahjong) >= 2.6) return waitAt(POI.mahjongSeat, '🀄', '客廳的麻將桌', '🀄 他還沒走到桌邊，等他坐好');
      return action(target('mahjong'), '🀄', '客廳的麻將桌', '洗牌 5');
    default: return null;
  }
}
