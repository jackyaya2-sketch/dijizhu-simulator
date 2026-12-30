// 在門墊右邊留一份。沿用屋內的動態材質，不變更烘焙的房子或角色動線。
import { Kit, P, mt, tube, cyl, lathe } from './kit.js';
import { redLantern } from './build.js';

export function doorstepGift({ meal, gift }) {
  const k = new Kit(), paint = meal === 'soup' ? mt(0x237674) : P.redDeep;
  const wood = mt(0x63331e), trim = mt(0xffc968, .4, {e:.12});
  k.on(.76, .046, .54, wood, 0, 0, 0, {r:.02});
  k.on(.71, .018, .49, trim, 0, .046);
  // 兩層提盒與竹提把
  for (const y of [.064,.207]) {
    k.on(.42, .143, .33, paint, -.105, y, .016, {r:.025});
    k.on(.43, .016, .34, trim, -.105, y+.12, .016);
  }
  k.on(.45, .043, .36, paint, -.105, .35, .016, {r:.015});
  k.add(tube([[-.34,.23,.016],[-.34,.51,.016],[-.3,.55,.016],[.09,.55,.016],[.13,.51,.016],[.13,.23,.016]],.016), P.honey);
  k.box(.074,.074,.012,trim,-.105,.207,.19,{rz:Math.PI/4});
  k.add(cyl(.075,.047,.14),wood,.24,.064,-.1);
  const lamp = gift === 'lamp';
  k.add(cyl(.017,.017,lamp ? 1.05 : .86),P.honey,.24,.15,-.1);
  if (lamp) {
    k.add(tube([[.24,1.17,-.1],[-.065,1.17,-.1]],.016),wood);
    k.put(redLantern(),-.065,.83,-.1);
  } else {
    const ribs = 12;
    for (let i=0; i<ribs; i++) {
      const a = 2*Math.PI*i/ribs;
      k.add(lathe([[.56,.68],[.38,.85],[.18,.94],[0,.98]],1,2*Math.PI/ribs,a),
        i%2 ? P.celadon : mt(0x358c87),.24,0,-.1);
      k.add(tube([[0,.98,0],[0,.94,.18],[0,.85,.38],[0,.68,.56]],.008,4),wood,.24,0,-.1,{ry:a});
    }
    k.add(cyl(.043,.036,.06),wood,.24,.965,-.1);
  }
  return k.geometry();
}
