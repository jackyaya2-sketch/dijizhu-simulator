// 風雨前的三幅小景。圖案只用固定的色塊，讀檔時不將選項字串寫進 SVG。
const leg = `
  <path d="M24 25 12 34c-6-3-11 6-4 7 2 7 10 3 9-3l12-9" fill="#ffefc4"/>
  <path d="M18 26c1-8 5-18 16-20 16-3 22 14 11 23-6 5-13 5-20 5Z" fill="#ae4624"/>
  <path d="M20 25C25 3 42 4 46 13c4 9-10 17-23 16Z" fill="#e58935" stroke="none"/>
  <path d="M27 19q4-8 12-8m-14 13 1-1" stroke="#ffe08e" stroke-width="3"/>`;
const steam = '<path d="M17 15c5-5-5-6 1-11m9 9c5-5-5-6 1-11m9 13c5-5-5-6 1-11" stroke="#fff2bf" stroke-width="2" fill="none"/>';
const bowl = `
  <path d="M18 37v6h18v-6" fill="#396b69"/>
  <path d="M4 23q3 18 23 18t23-18" fill="#77b0a1"/>
  <path d="M9 30q18 9 36 0M16 35l-1-2m24 2 1-2" stroke="#2b585a" stroke-width="2"/>
  <ellipse cx="27" cy="23" rx="23" ry="6" fill="#fff1c1"/>`;
const lamp = `
  <path d="M27 1v9m0 26v9m-4-8-1 6m9-6 1 6"/>
  <path d="M18 7h18v31H18Z" fill="#80342a"/>
  <rect x="7" y="10" width="40" height="25" rx="12" fill="#df512b"/>
  <ellipse cx="27" cy="22.5" rx="13" ry="12.5" fill="#ff9733" stroke="none"/>
  <path d="M24 11q-9 10 0 23h6q9-11 0-23Z" fill="#ffed88" stroke="none"/>
  <path d="M13 16q14 3 28 0M13 29q14-3 28 0" stroke="#9e301c" opacity=".48" stroke-width="1.2"/>`;
const umbrella = `
  <path d="M27 3v36c0 8-10 7-10 1" stroke-width="3"/>
  <path d="M3 25q24-38 48 0-8-4-16 0-8-4-16 0-8-4-16 0Z" fill="#45918d"/>
  <path d="M19 24q1-12 8-18 7 6 8 18-8-4-16 0Z" fill="#9bc9aa"/>
  <path d="M9 7 6 12m41-6-3 5M10 31l-3 5m40-5-3 5" stroke="#387076"/>`;

export function parcelArt(item) {
  const soup = `${steam.replace('#fff2bf', '#ad5a31')}${bowl}
    <ellipse cx="27" cy="23" rx="19" ry="4" fill="#dc7b2e" stroke="none"/>
    <path d="m18 22 4 1m9 1 3-2" stroke="#30614f" stroke-width="3"/>`;
  const icon = item === 'leg' ? leg : item === 'soup' ? soup : item === 'umbrella' ? umbrella : lamp;
  return `<svg class="parcel-art" viewBox="0 0 54 48" aria-hidden="true" stroke="#552e22" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`;
}

const rice = `${bowl}<path d="M7 23q0-6 6-6 1-6 8-5 4-5 11-1 7-1 9 6 6 0 6 6-21 8-40 0" fill="#fff1c1"/>
  <path d="M17 18h2m10-3h2m6 6h2m-15 1h2" stroke="#dfae6b"/>`;

function kitchen() {
  return `
  <path fill="#513134" d="M0 0h320v102H0Z"/>
  <path fill="#355265" d="M12 0h88v56H12Z"/>
  <circle cx="71" cy="20" r="12" fill="#ffedb1"/>
  <path fill="#202838" d="m12 35 12-11 19 15 17-10 21 11 19-15v36H12Z"/>
  <path stroke="#b36c45" stroke-width="3" d="M10 0v54h92V0M10 37h92M38 0v54M88 0v54"/>
  <path fill="#ac512e" d="M110 0h119v63H110Z"/>
  <path fill="#e3863f" d="M128 0h78l25 62H96Z"/>
  <path stroke="#703029" opacity=".47" d="M110 15h120m-120 17h120m-120 17h120M135 0v15m58-15v15m-28 0v17m-30 0v17m58-17v17"/>
  <path fill="#251e28" d="M238 0h82v8h-82zm11 6h3v22q5 13-7 11-9-5 4-13Zm51 1h4v18h-4Z"/>
  <circle cx="299" cy="38" r="17" fill="#261f29" stroke="#a76543" stroke-width="2"/>
  <path fill="#84412c" d="M0 57h320v45H0Z"/>
  <path fill="#ce7238" d="M106 57h117l70 45H38Z"/>
  <path d="M0 66h320M0 87h320M12 97h58m176-3h61" stroke="#56232a" opacity=".48"/>
  <g fill="#222532" stroke="#593732" stroke-width="2">
    <path d="M21 52h59l-5 23q-23 8-49 0ZM20 52q29-23 61 0ZM44 41v-6h12v6"/>
    <path d="M12 58h12m54 0h12" stroke="#282031" stroke-width="6"/>
    <path d="M28 50q12-9 28-7" stroke="#e98948" fill="none"/>
  </g>
  <ellipse cx="167" cy="83" rx="84" ry="9" fill="#77332a"/>
  <g stroke="#542624" stroke-width="1.8" fill="none">
    <g transform="translate(180 32) scale(1.25)">${rice}</g>
    <g transform="translate(98 33) scale(1.36)">${rice}</g>
    <g transform="translate(101 17) scale(1.08)">${leg}</g>
    <g transform="translate(186 15)">${steam}</g>
    <g transform="translate(118 2) scale(.85)">${steam}</g>
  </g>
  <path stroke="#ffcd77" stroke-width="2" d="m239 88 55-17m-52 21 53-17"/>`;
}

// 兩雙大小不一的草鞋，畫在信紙上。
const pair = `<g fill="#c07a41" stroke="#713b2a" stroke-width="2">
  <rect x="0" y="0" width="16" height="31" rx="8" transform="rotate(-8 8 15)"/>
  <rect x="22" y="0" width="16" height="31" rx="8" transform="rotate(8 30 15)"/>
  <path d="M1 20 7 10l9 9m-9-9L6 5m16 14 9-9 6 10m-6-10 1-5" stroke="#ffe1a2" stroke-width="3" fill="none"/></g>`;

function letter() {
  return `
  <path d="M0 0h320v102H0Z" fill="#733528"/>
  <path d="M0 14h320M0 48h320M0 87h320M11 93h85m128-33h74" stroke="#4d2824" stroke-width="2"/>
  <path d="M0 0h320L210 102H34Z" fill="#eca449" opacity=".32"/>
  <g transform="rotate(11 30 39)">
    <path d="M-12 6h82v81h-82z" fill="#272531"/>
    <path d="M-12 0h82v81h-82z" fill="#345356" stroke="#cf9c62" stroke-width="2"/>
    <path d="M-4 10h64v57H-4" fill="none" stroke="#83a185" stroke-width="2"/>
    <path d="M9 0v80m-6-65h13M3 39h13M3 64h13" stroke="#eac584" stroke-width="2"/>
  </g>
  <g transform="rotate(-5 147 52)">
    <path d="M67 18h159v76H67Z" fill="#3e2827" opacity=".8"/>
    <path d="M64 10h144l14 13v65H64Z" fill="#ffdfa1" stroke="#a2633a" stroke-width="2"/>
    <path d="M208 10v15h14M143 10v78" fill="#cd8d4a" stroke="#cb9255"/>
    <path d="M75 66V18h56v48M74 69h60m20 0h53" fill="none" stroke="#bd753c" stroke-width="3"/>
    <path d="M79 62V22l20 7v33Zm49 0V22l-20 7v33Z" fill="#ab4b2f"/>
    <g transform="translate(87 47) scale(.8)">${pair}</g>
    <g transform="translate(159 37) scale(1.15)">${pair}</g>
    <path d="M199 72h15v11h-15Z" fill="#bd4129"/>
    <path d="M202 75h9v5h-9Z" fill="none" stroke="#ffe29c"/>
  </g>
  <ellipse cx="280" cy="32" rx="28" ry="20" fill="#382532"/>
  <ellipse cx="280" cy="28" rx="27" ry="17" fill="#2b4b4c" stroke="#ad8050" stroke-width="2"/>
  <ellipse cx="280" cy="28" rx="19" ry="10" fill="#231e2b"/>
  <path d="M221 91 309 29" stroke="#34202a" stroke-width="8"/>
  <path d="M242 75 307 29" stroke="#f2b452" stroke-width="5"/>
  <path d="m224 84-15 16 19-10Z" fill="#241f26"/>`;
}

function doorstep(meal, keepsake) {
  const box = meal === 'soup' ? '#3d7771' : '#a43922';
  const rain = Array.from({length: 30}, (_, i) => `M${94 + i * 41 % 152} ${i * 17 % 59}l-5 10`).join('');
  return `
  <path d="M0 0h320v102H0Z" fill="#37222b"/>
  <path d="M76 0h183v76H76Z" fill="#456679"/>
  <path d="m76 56 38-24 41 19 32-23 43 13 29-16v52H76Z" fill="#29404a"/>
  <path d="M137 47h45v23h-45z" fill="#182b3a"/>
  <path d="M128 49 159 35l32 14Z" fill="#142434"/>
  <path d="M145 54h8v7h-8zm16 0h13v7h-13z" fill="#f1bd72"/>
  <path d="${rain}" fill="none" stroke="#b7d7ce" opacity=".64"/>
  <path d="M0 72h320v30H0Z" fill="#874731"/>
  <path d="M92 72h153l48 30H38Z" fill="#ca7946"/>
  <path d="M4 79h310M0 94h320" stroke="#4f2725" opacity=".6"/>
  <path d="M86 0v73M249 0v73" stroke="#ac5830" stroke-width="9"/>
  <path d="M11 0v69h56V0m194 0v69h47V0" fill="#622b29" stroke="#a45832" stroke-width="2"/>
  <path d="M0 0h320v8H0Z" fill="#291e25"/>
  <circle cx="68" cy="36" r="44" fill="#f58731" opacity=".15"/>
  <circle cx="68" cy="36" r="32" fill="#ffb32d" opacity=".27"/>
  <g transform="translate(36 8) scale(1.2)" stroke="#572d23" fill="none" stroke-width="2">${lamp}</g>
  <ellipse cx="152" cy="88" rx="53" ry="6" fill="#5b3029"/>
  <path d="M126 55V43q0-10 9-10h34q9 0 9 10v12" stroke="#e49b51" stroke-width="5" fill="none"/>
  <rect x="116" y="57" width="72" height="30" rx="5" fill="${box}" stroke="#481e1e" stroke-width="2"/>
  <path d="M113 51h78v9h-78z" fill="#bd6632" stroke="#4a2422" stroke-width="2"/>
  <path d="M116 71h72m-72 12h72m-59-31v31m46-31v31" stroke="#f8bc5a" stroke-width="2"/>
  <path d="m152 62 8 7-8 8-8-8z" fill="#ffe0a3"/>
  ${keepsake === 'umbrella' ? `<g transform="translate(202 23) scale(1.5)" stroke="#321f20" fill="none" stroke-width="2">${umbrella}</g>`
    : '<path d="M206 80h41m-19 5h36M26 87h42m-13 5h39" stroke="#ffc26d" opacity=".8" stroke-width="2"/>'}`;
}

export function porchArt(step, meal = '', keepsake = '') {
  const scene = step === 0 ? kitchen() : step === 1 ? letter() : doorstep(meal, keepsake);
  return `<svg class="porch-art" viewBox="0 0 320 102" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${scene}</svg>`;
}
