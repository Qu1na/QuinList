// Generates the HyperFrames project files for the QuinList Short.
const fs = require('fs');
const path = require('path');
const DIR = process.argv[2];
fs.mkdirSync(path.join(DIR, 'compositions'), { recursive: true });
const W = 1080, H = 1920;

const CURSOR = `<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#101214" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

const baseCss = `
  #root { position:absolute; inset:0; overflow:hidden; font-family:'Inter',sans-serif; }
  .ground { position:absolute; inset:0; background: radial-gradient(120% 60% at 50% 0%, #1e5fd8 0%, #0b2f73 45%, rgba(6,20,48,0) 100%), radial-gradient(90% 40% at 50% 100%, #12408f 0%, #061430 70%); }
  .cap { position:absolute; left:110px; right:110px; top:300px; height:220px; display:flex; align-items:center; justify-content:center; text-align:center; color:#fff; font-weight:900; font-size:74px; line-height:1.05; letter-spacing:-0.02em; }
  .cap em { font-style:normal; color:#4fe3b0; }
  .vp { position:absolute; left:90px; top:560px; width:900px; height:680px; border-radius:30px; overflow:hidden; background:#f4f5f7; box-shadow:0 40px 90px -30px rgba(0,0,0,.65), 0 0 0 2px rgba(255,255,255,.12); }
  .cam { position:absolute; left:0; top:0; width:1440px; height:900px; transform-origin:0 0; }
  .cam > img { position:absolute; left:0; top:0; width:1440px; height:900px; }
  .ring { position:absolute; border:5px solid #22c58b; border-radius:16px; box-shadow:0 0 0 8px rgba(34,197,139,.25); }
  .cursor { position:absolute; width:40px; height:40px; filter: drop-shadow(0 4px 6px rgba(0,0,0,.35)); }
`;

// camera focus: center (cx,cy) of the 1440x900 screenshot at scale s inside the 900x680 viewport
const focusJs = `const F=(cx,cy,s)=>({x:450-cx*s,y:340-cy*s,scale:s});`;

function scene(id, dur, body, js, extraCss = '') {
  return `<template>
  <style>${baseCss}${extraCss}</style>
  <div id="root" data-composition-id="${id}" data-width="${W}" data-height="${H}">
${body}
  </div>
  <script>
    ${focusJs}
    const tl = gsap.timeline({ paused: true });
${js}
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}

// caption helper: [id, text, start, end]
const caps = (list) => list.map(([id, html, s, e]) =>
  `    <div id="${id}" class="cap clip" data-start="${s}" data-duration="${(e - s).toFixed(2)}" data-track-index="2"><span id="${id}-t">${html}</span></div>`).join('\n');
const capJs = (list) => list.map(([id, , s]) =>
  `    tl.fromTo("#${id}-t",{opacity:0,y:28},{opacity:1,y:0,duration:0.35,ease:"power3.out"},${s});`).join('\n');

const scenes = [];

// ---------- 1. Caos (0–6)
scenes.push({ id: 'caos', start: 0, dur: 6, html: scene('caos', 6, `
    <div class="paper"></div>
    <div id="caos-hook" class="cap dark clip" data-start="0" data-duration="2" data-track-index="2"><span id="caos-hook-t">¿Cuál es la<br><em>versión buena?</em></span></div>
    <div id="caos-c1" class="cap dark clip" data-start="2" data-duration="2" data-track-index="2"><span id="caos-c1-t">Tu proyecto no<br>está perdido.</span></div>
    <div id="caos-c2" class="cap dark big clip" data-start="4" data-duration="2" data-track-index="2"><span id="caos-c2-t">Está <em>regado.</em></span></div>
    <div id="caos-f1" class="chip xls" style="left:140px;top:620px;--r:-3deg"><b data-layout-ignore>XLSX</b>Cronograma_final_v3_AHORA_SI.xlsx</div>
    <div id="caos-f2" class="chip xls" style="left:200px;top:800px;--r:2deg"><b data-layout-ignore>XLSX</b>Presupuesto (copia) (2).xlsx</div>
    <div id="caos-w1" class="chip wa" style="left:120px;top:980px;--r:-2deg"><b data-layout-ignore>CHAT</b>47 mensajes sin leer en “Obra Sur”</div>
    <div id="caos-n1" class="chip note" style="left:330px;top:1100px;--r:3deg"><b data-layout-ignore>NOTA</b>Cuaderno: “pagar a proveedor ??”</div>
    <div id="caos-d1" class="chip drive" style="left:110px;top:560px;--r:2deg"><b data-layout-ignore>DRIVE</b>Drive / Proyectos / Viejos / NO BORRAR</div>
    <div id="caos-w2" class="chip wa" style="left:260px;top:1190px;--r:-3deg"><b data-layout-ignore>CHAT</b>“¿Quién quedó con lo del cliente?”</div>
    <div id="caos-cur" class="cursor" style="left:0;top:0;width:64px;height:64px">${CURSOR}</div>
`, `
    tl.fromTo("#caos-f1",{rotation:-3,scale:1},{scale:1,rotation:-3,duration:0.01},0);
    tl.fromTo("#caos-f2",{rotation:2},{rotation:2,duration:0.01},0);
    tl.fromTo("#caos-cur",{x:820,y:700},{x:620,y:660,duration:0.6,ease:"power2.inOut"},0);
    tl.to("#caos-f1",{scale:1.06,duration:0.25,ease:"power2.out"},0.45);
    tl.to("#caos-f1",{scale:1,duration:0.2},0.75);
    tl.to("#caos-cur",{x:560,y:845,duration:0.5,ease:"power2.inOut"},0.75);
    tl.to("#caos-f2",{scale:1.1,duration:0.25,ease:"power2.out"},1.2);
    tl.to("#caos-f2",{scale:1.0,duration:0.25},1.7);
    tl.fromTo("#caos-c1-t",{opacity:0,y:28},{opacity:1,y:0,duration:0.3,ease:"power3.out"},2);
    tl.fromTo("#caos-c2-t",{opacity:0,scale:0.8},{opacity:1,scale:1,duration:0.35,ease:"back.out(2)"},4);
    [["#caos-w1",2.2,-2],["#caos-n1",2.6,3],["#caos-d1",3.0,2],["#caos-w2",3.4,-3]].forEach(([s,t,r])=>{
      tl.fromTo(s,{opacity:0,scale:0.6,rotation:r*3},{opacity:1,scale:1,rotation:r,duration:0.3,ease:"back.out(2.2)"},t);
    });
    tl.to("#caos-cur",{x:1150,y:1500,duration:0.5,ease:"power2.in"},2.1);
    // jitter of the mess while "Está regado" lands
    ["#caos-f1","#caos-f2","#caos-w1","#caos-n1","#caos-d1","#caos-w2"].forEach((s,i)=>{
      tl.to(s,{x:(i%2?14:-14),y:(i%3?-10:10),duration:0.9,ease:"sine.inOut"},4+i*0.05);
      tl.to(s,{x:0,y:0,duration:0.9,ease:"sine.inOut"},4.95+i*0.05);
    });
`, `
  .paper { position:absolute; inset:0; background:#f3efe6; }
  .cap.dark { color:#101214; }
  .cap.dark em { color:#d64545; }
  .cap.big { font-size:112px; }
  .chip { position:absolute; display:flex; align-items:center; gap:16px; padding:22px 26px; border-radius:20px; font-size:32px; font-weight:700; max-width:820px; box-shadow:0 14px 30px -14px rgba(23,43,77,.5); white-space:nowrap; }
  .chip b { font-size:20px; font-weight:900; padding:8px 10px; border-radius:8px; color:#fff; letter-spacing:.04em; }
  .chip.xls { background:#e8f7ee; color:#14532d; } .chip.xls b { background:#1d7a46; }
  .chip.wa { background:#e7f9ee; color:#14532d; } .chip.wa b { background:#25a35a; }
  .chip.note { background:#fff8db; color:#713f12; } .chip.note b { background:#b7791f; }
  .chip.drive { background:#fff4e0; color:#7a4a00; } .chip.drive b { background:#d98a00; }
`) });

// ---------- 2. Reveal (6–8)
scenes.push({ id: 'reveal', start: 6, dur: 2, html: scene('reveal', 2, `
    <div class="ground"></div>
    ${['XLSX', 'CHAT', 'NOTA', 'DRIVE', 'XLSX', 'CHAT'].map((t, i) => `<div id="rv-b${i}" class="bit" style="left:${[150, 700, 180, 690, 420, 300][i]}px;top:${[620, 700, 1050, 1120, 1230, 860][i]}px">${t}</div>`).join('\n    ')}
    <div id="rv-logo" style="position:absolute;left:360px;top:600px;width:360px;height:360px;"><div style="position:absolute;left:6%;top:6%;width:88%;height:88%;border-radius:20%;background:#fff"></div><img src="assets/brand/logo-app.png" alt="QuinList" style="position:absolute;inset:0;width:100%;height:100%"></div>
    <div id="rv-cap" class="cap clip" data-start="0.45" data-duration="1.55" data-track-index="2" style="top:1010px"><span id="rv-cap-t">Todo en un<br><em>solo lugar.</em></span></div>
`, `
    for (let i=0;i<6;i++){
      tl.fromTo("#rv-b"+i,{opacity:1,scale:1,x:0,y:0},{opacity:0,scale:0.2,x:(540-[150,700,180,690,420,300][i]-60),y:(780-[620,700,1050,1120,1230,860][i]-25),duration:0.45,ease:"power3.in"},0.02*i);
    }
    tl.fromTo("#rv-logo",{scale:0.3,opacity:0,rotation:-12},{scale:1,opacity:1,rotation:0,duration:0.55,ease:"back.out(1.8)"},0.35);
    tl.fromTo("#rv-cap-t",{opacity:0,y:28},{opacity:1,y:0,duration:0.35,ease:"power3.out"},0.5);
    tl.to("#rv-logo",{scale:1.06,duration:0.9,ease:"sine.inOut"},0.95);
`, `
  .bit { position:absolute; padding:14px 20px; border-radius:14px; background:#fff; color:#0b2f73; font-weight:900; font-size:28px; }
`) });

// ---------- full-bleed product scene helper (v2)
// The screenshot fills the whole 1080x1920 frame; the camera moves over it.
// F2(cx,cy,s,iw,ih): put screenshot point (cx,cy) at frame (540,760), clamped so the image always covers the frame.
const F2JS = `const F2=(cx,cy,s,iw,ih)=>{const cl=(v,a,b)=>Math.min(b,Math.max(a,v));return {x:cl(540-cx*s,1080-iw*s,0),y:cl(620-cy*s,1920-ih*s,0),scale:s};};`;
const pcss = `
  .full { position:absolute; inset:0; overflow:hidden; background:#f4f5f7; }
  .pcam { position:absolute; left:0; top:0; transform-origin:0 0; }
  .pcam > img.shot { position:absolute; left:0; top:0; width:100%; height:100%; }
  .band { position:absolute; left:70px; right:70px; top:1030px; height:230px; display:flex; align-items:center; justify-content:center; }
  .band > span { display:inline-block; text-align:center; color:#fff; font-weight:900; font-size:66px; line-height:1.06; letter-spacing:-0.02em; padding:26px 38px; border-radius:30px; background:rgba(6,20,48,.88); box-shadow:0 24px 50px -18px rgba(0,0,0,.6); }
  .band em { font-style:normal; color:#4fe3b0; }
`;
const bands = (list) => list.map(([id, html, s, e]) =>
  `    <div id="${id}" class="band clip" data-start="${s}" data-duration="${(e - s).toFixed(2)}" data-track-index="2"><span id="${id}-t">${html}</span></div>`).join('\n');
const bandJs = (list) => list.map(([id, , s]) =>
  `    tl.fromTo("#${id}-t",{opacity:0,y:30,scale:0.94},{opacity:1,y:0,scale:1,duration:0.32,ease:"back.out(1.8)"},${s});`).join('\n');

// layers: [{id, img, iw, ih, extra}] — several shots in one scene (cuts inside the scene)
function full({ id, start, dur, layers, capsList, js, bandTop }) {
  const body = layers.map((L) => `    <div id="${L.id}" class="full"><div id="${L.id}-cam" class="pcam" style="width:${L.iw}px;height:${L.ih}px"><img class="shot" src="assets/screens2/${L.img}.jpg" alt="">${L.extra || ''}</div></div>`).join('\n');
  return { id, start, dur, html: scene(id, dur, `
${body}
${bandTop ? bands(capsList).replace(/class="band clip"/g, `class="band clip" style="top:${bandTop}px"`) : bands(capsList)}
`, `
    ${F2JS}
${bandJs(capsList)}
${js}
`, pcss) };
}
const P = [864, 1536];   // portrait capture, css px
const N = [640, 1138];   // narrow board capture

// ---------- Kanban (8–12.5)
scenes.push(full({
  id: 'kanban', start: 8, dur: 4.5,
  layers: [{ id: 'kb-l', img: 'n-board-nocard', iw: N[0], ih: N[1], extra: `<div id="kb-card" style="position:absolute;left:32.19px;top:176px;width:256px;height:78.06px;overflow:hidden;border-radius:8px;"><img src="assets/screens2/n-board.jpg" alt="" style="position:absolute;left:-32.19px;top:-176px;width:${N[0]}px;height:${N[1]}px;"></div>
      <div id="kb-cur" class="cursor" style="left:0;top:0;width:36px;height:36px">${CURSOR}</div>` }],
  capsList: [['kb-c1', 'Arrastras la tarea…', 0.15, 2.3], ['kb-c2', '…y el equipo<br><em>ve en qué va.</em>', 2.3, 4.5]],
  js: `
    tl.fromTo("#kb-l-cam",F2(320,569,1.6875,${N}),{...F2(300,215,1.85,${N}),duration:0.6,ease:"power3.inOut"},0.05);
    tl.fromTo("#kb-cur",{x:560,y:470,opacity:0},{x:560,y:470,opacity:0,duration:0.01},0);
    tl.to("#kb-cur",{opacity:1,duration:0.1},0.8);
    tl.to("#kb-cur",{x:170,y:205,duration:0.6,ease:"power3.out"},0.8);
    tl.to("#kb-card",{scale:1.05,rotation:3,boxShadow:"0 24px 40px -12px rgba(9,30,66,.55)",duration:0.15,ease:"power2.out"},1.5);
    tl.to("#kb-card",{x:285.6,y:0,duration:0.75,ease:"power2.inOut"},1.7);
    tl.to("#kb-cur",{x:455,y:205,duration:0.75,ease:"power2.inOut"},1.7);
    tl.to("#kb-card",{scale:1,rotation:0,boxShadow:"0 1px 2px rgba(9,30,66,.2)",duration:0.2,ease:"power2.out"},2.5);
    tl.to("#kb-cur",{x:600,y:420,opacity:0,duration:0.5,ease:"power2.in"},2.9);
    tl.to("#kb-l-cam",{...F2(450,215,2.1,${N}),duration:1.6,ease:"sine.inOut"},2.8);
`,
}));

// ---------- Chat (12.5–16)
scenes.push(full({
  id: 'chat', start: 12.5, dur: 3.5,
  layers: [{ id: 'ch-l', img: 'p-chat', iw: P[0], ih: P[1] }],
  capsList: [['ch-c1', 'Tu equipo conversa<br><em>dentro del tablero.</em>', 0.15, 3.5]],
  js: `
    tl.fromTo("#ch-l-cam",F2(432,768,1.25,${P}),{...F2(540,300,1.75,${P}),duration:0.6,ease:"power3.inOut"},0.05);
    tl.to("#ch-l-cam",{...F2(560,360,1.95,${P}),duration:2.6,ease:"sine.inOut"},0.8);
`,
}));

// ---------- Gantt (16–19.5)
scenes.push(full({
  id: 'gantt', start: 16, dur: 3.5,
  layers: [{ id: 'gt-l', img: 'p-gantt', iw: P[0], ih: P[1] }],
  capsList: [['gt-c1', 'El cronograma,<br><em>con hitos.</em>', 0.15, 3.5]],
  js: `
    tl.fromTo("#gt-l-cam",F2(432,768,1.25,${P}),{...F2(590,560,1.75,${P}),duration:0.6,ease:"power3.inOut"},0.05);
    tl.to("#gt-l-cam",{...F2(600,700,1.85,${P}),duration:2.6,ease:"sine.inOut"},0.8);
`,
}));

// ---------- Finanzas (19.5–26)
scenes.push(full({
  id: 'fin', start: 19.5, dur: 6.5,
  layers: [{ id: 'fn-l', img: 'p-finance', iw: P[0], ih: P[1], extra: `<div id="fn-ring" class="ring" style="left:582px;top:690px;width:257px;height:132px;opacity:0"></div>` }],
  capsList: [['fn-c1', 'Lo que Trello<br><em>no te muestra:</em>', 0.15, 2.2], ['fn-c2', 'Cuánto entró y<br><em>cuánto salió.</em>', 2.2, 4.0], ['fn-c3', '¿Este proyecto<br><em>te deja plata?</em>', 4.0, 6.5]],
  js: `
    tl.fromTo("#fn-l-cam",F2(432,768,1.25,${P}),{...F2(581,390,2.0,${P}),duration:0.6,ease:"power3.inOut"},0.05);
    tl.to("#fn-l-cam",{...F2(581,594,2.0,${P}),duration:0.55,ease:"power3.inOut"},2.2);
    tl.to("#fn-l-cam",{...F2(710,756,2.5,${P}),duration:0.6,ease:"power3.inOut"},4.0);
    tl.fromTo("#fn-ring",{opacity:0,scale:1.25},{opacity:1,scale:1,duration:0.3,ease:"back.out(2)"},4.65);
`,
}));

// ---------- Equipo (26–29.5)
scenes.push(full({
  id: 'team', start: 26, dur: 3.5, bandTop: 290,
  layers: [{ id: 'tm-l', img: 'p-team', iw: P[0], ih: P[1] }],
  capsList: [['tm-c1', 'Quién lleva qué,<br><em>de un vistazo.</em>', 0.15, 3.5]],
  js: `
    tl.fromTo("#tm-l-cam",F2(432,768,1.25,${P}),{...F2(581,930,1.9,${P}),duration:0.6,ease:"power3.inOut"},0.05);
    tl.to("#tm-l-cam",{...F2(581,1200,1.9,${P}),duration:2.4,ease:"sine.inOut"},1.0);
`,
}));

// ---------- Actividad (29.5–33)
scenes.push(full({
  id: 'act', start: 29.5, dur: 3.5,
  layers: [{ id: 'ac-l', img: 'p-activity', iw: P[0], ih: P[1] }],
  capsList: [['ac-c1', 'Y quién hizo qué,<br><em>con historial.</em>', 0.15, 3.5]],
  js: `
    tl.fromTo("#ac-l-cam",F2(432,768,1.25,${P}),{...F2(581,420,1.9,${P}),duration:0.6,ease:"power3.inOut"},0.05);
    tl.to("#ac-l-cam",{...F2(581,700,1.9,${P}),duration:2.4,ease:"sine.inOut"},1.0);
`,
}));

// ---------- Documentos (33–36.5): explorer, double click, editor opens
scenes.push(full({
  id: 'docs', start: 33, dur: 3.5,
  layers: [
    { id: 'dc-l', img: 'p-documents', iw: P[0], ih: P[1], extra: `<div id="dc-cur" class="cursor" style="left:0;top:0;width:34px;height:34px">${CURSOR}</div>` },
    { id: 'de-l', img: 'p-doc-editor', iw: P[0], ih: P[1] },
  ],
  capsList: [['dc-c1', 'Documentos tipo Word,<br><em>dentro del proyecto.</em>', 0.15, 3.5]],
  js: `
    tl.fromTo("#dc-l-cam",F2(432,768,1.25,${P}),{...F2(590,520,1.9,${P}),duration:0.55,ease:"power3.inOut"},0.05);
    tl.fromTo("#dc-cur",{x:820,y:760,opacity:0},{x:820,y:760,opacity:0,duration:0.01},0);
    tl.to("#dc-cur",{opacity:1,duration:0.1},0.6);
    tl.to("#dc-cur",{x:700,y:560,duration:0.5,ease:"power3.out"},0.6);
    tl.to("#dc-cur",{scale:0.85,duration:0.06,yoyo:true,repeat:3},1.12);
    tl.fromTo("#de-l",{opacity:0},{opacity:1,duration:0.15,ease:"none"},1.3);
    tl.fromTo("#de-l-cam",F2(420,540,1.3,${P}),{...F2(400,600,1.55,${P}),duration:2.0,ease:"sine.inOut"},1.3);
`,
}));

// ---------- Riesgos (36.5–40)
scenes.push(full({
  id: 'risk', start: 36.5, dur: 3.5,
  layers: [{ id: 'rk-l', img: 'p-risks', iw: P[0], ih: P[1], extra: `<div id="rk-ring" class="ring" style="left:588px;top:548px;width:236px;height:346px;opacity:0"></div>` }],
  capsList: [['rk-c1', 'Si una tarea se vence,<br><em>la marca como riesgo.</em>', 0.15, 3.5]],
  js: `
    tl.fromTo("#rk-l-cam",F2(432,768,1.25,${P}),{...F2(640,700,2.1,${P}),duration:0.6,ease:"power3.inOut"},0.05);
    tl.fromTo("#rk-ring",{opacity:0,scale:1.15},{opacity:1,scale:1,duration:0.3,ease:"back.out(2)"},1.0);
    tl.to("#rk-l-cam",{...F2(680,690,2.25,${P}),duration:2.2,ease:"sine.inOut"},1.2);
`,
}));

// ---------- Salud (40–43.5)
scenes.push(full({
  id: 'salud', start: 40, dur: 3.5,
  layers: [{ id: 'sd-l', img: 'p-dashboard', iw: P[0], ih: P[1], extra: `<div id="sd-ring" class="ring" style="left:722px;top:308px;width:100px;height:104px;border-radius:52px;opacity:0"></div>` }],
  capsList: [['sd-c1', 'Y la salud del proyecto,<br><em>en un número.</em>', 0.15, 3.5]],
  js: `
    tl.fromTo("#sd-l-cam",F2(432,768,1.25,${P}),{...F2(581,340,1.9,${P}),duration:0.6,ease:"power3.inOut"},0.05);
    tl.fromTo("#sd-ring",{opacity:0,scale:1.4},{opacity:1,scale:1,duration:0.3,ease:"back.out(2)"},1.3);
    tl.to("#sd-l-cam",{...F2(640,360,2.2,${P}),duration:2.2,ease:"sine.inOut"},1.2);
`,
}));

// ---------- 8. CTA (31–38)
scenes.push({ id: 'cta', start: 43.5, dur: 7, html: scene('cta', 7, `
    <div class="ground"></div>
    <div id="cta-mark" style="position:absolute;left:390px;top:330px;width:300px;height:300px;"><div style="position:absolute;left:6%;top:6%;width:88%;height:88%;border-radius:20%;background:#fff"></div><img src="assets/brand/logo-app.png" alt="QuinList" style="position:absolute;inset:0;width:100%;height:100%"></div>
    <div id="cta-h1" class="line" style="top:690px;font-size:84px">Gratis <em>para siempre.</em></div>
    <div id="cta-h2" class="line" style="top:800px;font-size:60px;color:#c9d8f5">Sin tarjeta. En español.</div>
    <div id="cta-btn" style="position:absolute;left:150px;width:780px;top:930px;height:120px;border-radius:60px;background:#22c58b;color:#062a1c;font-weight:900;font-size:44px;display:flex;align-items:center;justify-content:center;box-shadow:0 20px 40px -14px rgba(34,197,139,.7)">quinlist.matubyte.com</div>
    <div id="cta-feat" class="line" style="top:1100px;font-size:34px;font-weight:700;color:#9fb6e0">Kanban · Chat · Gantt · Finanzas<br>Equipo · Documentos · Riesgos<br>VIP 7 USD/mes con asistente de IA</div>
    <div id="cta-cur" class="cursor" style="left:0;top:0;width:64px;height:64px">${CURSOR}</div>
`, `
    tl.fromTo("#cta-mark",{scale:0.2,opacity:0,rotation:-20},{scale:1,opacity:1,rotation:0,duration:0.6,ease:"back.out(1.7)"},0.1);
    tl.fromTo("#cta-h1",{opacity:0,y:30},{opacity:1,y:0,duration:0.4,ease:"power3.out"},0.6);
    tl.fromTo("#cta-h2",{opacity:0,y:30},{opacity:1,y:0,duration:0.4,ease:"power3.out"},1.0);
    tl.fromTo("#cta-btn",{opacity:0,scale:0.8},{opacity:1,scale:1,duration:0.45,ease:"back.out(2)"},1.5);
    tl.fromTo("#cta-cur",{x:1000,y:1500,opacity:0},{x:1000,y:1500,opacity:0,duration:0.01},0);
    tl.to("#cta-cur",{opacity:1,duration:0.1},2.2);
    tl.to("#cta-cur",{x:620,y:1000,duration:0.7,ease:"power3.out"},2.2);
    tl.to("#cta-btn",{scale:0.95,duration:0.08,ease:"power2.out"},3.0);
    tl.to("#cta-btn",{scale:1,duration:0.25,ease:"back.out(3)"},3.08);
    tl.to("#cta-cur",{x:960,y:1250,duration:0.5,ease:"power2.inOut"},3.4);
    tl.fromTo("#cta-feat",{opacity:0,y:20},{opacity:1,y:0,duration:0.4,ease:"power3.out"},3.4);
    tl.to("#cta-mark",{y:-10,duration:1.6,ease:"sine.inOut"},4.4);
`, `
  .line { position:absolute; left:110px; right:110px; text-align:center; color:#fff; font-weight:900; letter-spacing:-0.02em; line-height:1.15; }
  .line em { font-style:normal; color:#4fe3b0; }
`) });

for (const s of scenes) fs.writeFileSync(path.join(DIR, 'compositions', `${s.id}.html`), s.html);

// ---------- audio cues: [id, file, pictureTime, peak, volume]
const sfx = [["sfx-click1","click-soft",0.45,0.073,0.7],["sfx-click2","click-soft",1.2,0.073,0.7],["sfx-notif","notification",2.2,0.229,0.6],["sfx-pop1","pop",2.6,0.12,0.7],["sfx-pop2","pop",3,0.12,0.6],["sfx-pop3","pop",3.4,0.12,0.7],["sfx-whoosh0","whoosh",5.95,0.162,0.8],["sfx-impact","impact-bass-1",6.4,0.073,0.9],["sfx-cut0","whoosh-short",8,0.162,0.55],["sfx-cut1","whoosh",12.5,0.162,0.55],["sfx-cut2","whoosh-short",16,0.162,0.55],["sfx-cut3","whoosh",19.5,0.162,0.55],["sfx-cut4","whoosh-short",26,0.162,0.55],["sfx-cut5","whoosh",29.5,0.162,0.55],["sfx-cut6","whoosh-short",33,0.162,0.55],["sfx-cut7","whoosh",36.5,0.162,0.55],["sfx-cut8","whoosh-short",40,0.162,0.55],["sfx-cut9","whoosh",43.5,0.162,0.55],["sfx-kbgrab","click",9.5,0.073,0.8],["sfx-kbdrop","pop",10.5,0.12,0.8],["sfx-finring","pop",24.15,0.12,0.9],["sfx-dc1","click",34.15,0.073,0.8],["sfx-dc2","click-soft",34.27,0.073,0.8],["sfx-rkring","pop",37.5,0.12,0.8],["sfx-sdring","pop",41.3,0.12,0.8],["sfx-ctaclick","click",46.5,0.073,0.9]];
const DUR={"click-soft":0.37,click:0.37,"impact-bass-1":2.12,notification:2.46,pop:0.72,whoosh:0.57,"whoosh-short":0.57};
const sfxHtml = sfx.map(([id, f, t, pk, v], i) => {
  const st = Math.max(0, t - pk + 1 / 30).toFixed(3);
  return `      <audio id="${id}" src="assets/sfx/${f}.mp3" data-start="${st}" data-duration="${DUR[f]}" data-volume="${v}" data-track-index="${11 + (i % 2)}"></audio>`;
}).join('\n');

const hosts = scenes.map((s) => `      <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html" data-start="${s.start}" data-duration="${s.dur}" data-track-index="1" data-track-kind="graphics" data-width="${W}" data-height="${H}"></div>`).join('\n');

const index = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin:0; padding:0; box-sizing:border-box; }
      html, body { margin:0; width:${W}px; height:${H}px; overflow:hidden; background:#061430; }
      #root { position:relative; width:100%; height:100%; font-family:'Inter',sans-serif; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="50.5" data-width="${W}" data-height="${H}">
${hosts}
      <audio id="bgm" src="assets/bgm/bed.wav" data-start="2" data-duration="48.5" data-volume="0.8" data-fade-in="0.3" data-track-index="10"></audio>
${sfxHtml}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
fs.writeFileSync(path.join(DIR, 'index.html'), index);
console.log('ok', scenes.length, 'scenes');
