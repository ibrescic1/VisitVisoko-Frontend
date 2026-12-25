/* Gradnja piramida: temelji, redovi kamena, rampe, graditelji i oprema.
   Koristi motor iz scena.js (Scena._). Sve su mjere u metrima svijeta: x istok, z jug, y visina (vidi Scena.Y). */
(function () {
'use strict';
const Gradnja = window.Gradnja = { spremna: false, podzemno: false };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const hs = (a, b) => { const s = Math.sin(a * 127.1 + (b || 0) * 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------- piramide: redovi, radna ploha, dvorište, rampe ---------- */
const PJED = `
uniform float uGr[5]; uniform float uObl[5]; uniform float uRam[5]; uniform vec4 uPG[5]; uniform vec4 uPH[5];`;
const KAMEN = PJED + `
// uPG: centar x, z, osnova y, polusirina; uPH: visina, broj redova, visina reda, dvoriste
vec3 blok(vec2 q, float du, float vi, float sj, float ud, out vec2 nag, out float fuga){ // zid od blokova: q u metrima, du = duzina bloka, vi = visina reda
  float r=floor(q.y/vi); float d=du*mix(.8,1.25,h21(vec2(r,sj))); float x=q.x/d+h21(vec2(r*1.7,sj+3.)); float b=floor(x); vec2 id=vec2(b,r+sj*17.); vec2 f=vec2(fract(x)*d,fract(q.y/vi)*vi);
  float dx=min(f.x,d-f.x), dy=min(f.y,vi-f.y); float fw=max(fwidth(q.x),fwidth(q.y))*.9; float w=.045+.05*h21(id+9.); fuga=(1.-smoothstep(w,w+max(fw,.03),min(dx,dy)))*clamp(.30/max(fw,.05),0.,1.);
  float h=h21(id), g=h21(id+31.); vec3 c=mix(vec3(.262,.215,.150),vec3(.400,.345,.258),h); c=mix(c,vec3(.33,.262,.175),step(.72,g)*.7); c=mix(c,vec3(.30,.285,.25),step(.86,h)*.8);
  nag=(vec2(h21(id+5.),h21(id+13.))-.5)*.20; float rub=smoothstep(.22,.02,min(dx,dy))*exp(-ud/60.); nag+=vec2((f.x<d-f.x?-1.:1.)*step(dx,dy),(f.y<vi-f.y?-1.:1.)*step(dy,dx))*rub*.55;
  vec4 n=texture(tN,q/5.3+id*.13), m=texture(tN,q/1.35+id*.31); float bz=exp(-ud/55.); c*=.74+.52*n.r; c*=mix(1.,.60+.80*m.b,bz); c=mix(c,vec3(.155,.125,.088),smoothstep(.62,.85,n.g)*.45); c*=mix(1.,.82+.36*texture(tN,q/61.).g,.8); nag+=(texture(tD,q/1.35+id*.31).rg*2.-1.)*.22*bz; float av=smoothstep(.35,1.8,fw); c=mix(c,vec3(.305,.255,.182)*(.80+.40*texture(tN,q/61.).g)*(.86+.28*texture(tN,q/173.).r),av); nag*=1.-av; return c; }`;
const PIR_VS = `in vec3 aV,aNo; in vec4 aP4; out vec3 vP,vN; out vec4 vI; out float vG;
void main(){ int k=int(aP4.x+.5); vec4 G=uPG[k], Q=uPH[k]; float g=uGr[k]; int tip=int(aP4.z+.5); vP=vec3(0.); vN=aNo; vI=aP4; vG=0.; vec4 van=vec4(2.,2.,2.,1.);
  if(g<=0.){ gl_Position=van; return; } float L=max(0.,(g-.015)/.985)*Q.y, cj=min(floor(L+1e-4),Q.y), hc=Q.z; vec3 p; float ys=ss1(0.,.015,g);
  if(tip==0||tip==1){ float j=aP4.y; if(j>=cj){ gl_Position=van; return; } p=aV; float yt=(j+1.)/Q.y; float ob=step(uObl[k],yt)*step(uObl[k],.999); float ud=length(vec3(G.x,G.z,G.y)+p-cameraPosition); float mo=max(smoothstep(380.,1050.,ud),ob); if(aP4.w>.5) p.y-=hc*mo; if(tip==1) vN=normalize(mix(aNo,vec3(aNo.x,1.,aNo.z)*0.+normalize(vec3(sign(aV.x)*step(abs(aV.z),abs(aV.x)),G.w/Q.x,sign(aV.z)*step(abs(aV.x),abs(aV.z)))),mo)); if(ob>.5) p+=normalize(vec3(p.x,0.,p.z))*.0+vec3(0.,.35,0.); vG=mo; vI.w=ob; }
  else if(tip==2){ if(cj>=Q.y){ gl_Position=van; return; } float r=G.w*(1.-cj/Q.y); p=vec3(aV.x*r,cj*hc,aV.z*r); }
  else if(tip==3){ if(cj>=Q.y-1.){ gl_Position=van; return; } float r=G.w*(1.-cj/Q.y), f=fract(L), s=aP4.w; float h=fract(aP4.y+cj*.618034); float xf=clamp(f*1.16-.16*h,0.,1.)*2.*r; xf=floor(xf/2.6)*2.6; if(xf<1.){ gl_Position=van; return; } p=vec3(-r+aV.x*xf,cj*hc+aV.y*hc,aV.z*r); }
  else { float st=aP4.y; float R=G.w+Q.w; if(aP4.w<.5) p=vec3(aV.x*(R+st*4.5),mix(-70.,0.,ys)-st*9.+(aV.y<0.?-9.:0.),aV.z*(R+st*4.5)); else p=vec3(aV.x*(R+(st+aV.y)*4.5),mix(-70.,0.,ys)-(st+1.)*9.,aV.z*(R+(st+aV.y)*4.5)); }
  vP=vec3(G.x,G.z,G.y)+p; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const PIR_FS = `in vec3 vP,vN; in vec4 vI; in float vG; out vec4 fC; uniform float uKame;
void main(){ int k=int(vI.x+.5), tip=int(vI.z+.5); vec4 G=uPG[k], Q=uPH[k]; vec3 N=normalize(vN); float ud=length(vP-cameraPosition), bz=exp(-ud/70.); vec2 ng; float fu; vec3 a; vec3 loc=vP-vec3(G.x,G.z,G.y); bool xs=abs(N.x)>abs(N.z); float ao=1.;
  if(tip==0||(tip==1&&vG>.02)){ vec2 q=vec2(xs?loc.z:loc.x,loc.y); a=blok(q,2.7,Q.z,float(k)+(xs?.3:.6)+sign(xs?N.x:N.z)*.1,ud,ng,fu); a=mix(a,a*.30,fu); vec3 t=xs?vec3(0.,0.,1.):vec3(1.,0.,0.); N=normalize(N+t*ng.x*(1.-vI.w)+vec3(0.,ng.y*(1.-vI.w),0.)); ao=mix(.62+.38*smoothstep(0.,.7,fract(loc.y/Q.z)),.9,vG);
    if(tip==1) a*=mix(1.,.93,vG);
    if(vI.w>.5){ float h=h21(floor(vec2(q.x/3.1+floor(q.y/Q.z)*.5,q.y/Q.z))+float(k)); a=mix(vec3(.455,.400,.305),vec3(.540,.485,.380),mix(h,.5,smoothstep(.4,2.,max(fwidth(q.x),fwidth(q.y))))); vec4 n=texture(tN,q/47.); a*=.80+.40*n.r; a*=.92+.16*texture(tN,q/6.3).g; a*=.90+.20*texture(tN,vec2(q.x/19.,q.y/160.)).g; a=mix(a,a*.60,fu*.8); float da=smoothstep(250.,1100.,ud); a*=mix(1.,(.80+.40*texture(tN,vec2(q.x/260.,q.y/90.)+.3).r)*(1.-.20*smoothstep(.10,.0,abs(fract(loc.y/22.)-.5)-.40+.40*(1.-da)))*(.90+.20*texture(tN,vec2(q.x/70.,q.y/600.)+.6).g),da); a*=.90; ao=mix(.78,1.,smoothstep(0.,30.,loc.y)); } }
  else { vec2 q=loc.xz; if(tip==4&&vN.y<.5){ a=blok(vec2(xs?loc.z:loc.x,loc.y),3.4,2.25,9.+float(k),ud,ng,fu)*.80; a=mix(a,vec3(.085,.095,.045)*(.7+.6*texture(tN,q/9.).r),smoothstep(.55,.8,texture(tN,vec2(loc.x+loc.z,loc.y*.4)/37.).g)*.55); ao=.70+.30*fract(loc.y/9.); a=mix(a,a*.3,fu); vec3 t=xs?vec3(0.,0.,1.):vec3(1.,0.,0.); N=normalize(N+t*ng.x+vec3(0.,ng.y,0.)); }
    else if(tip==4){ vec4 n1=texture(tN,q/43.), n0=texture(tN,q/11.), nn=texture(tN,q/2.7); float bz2=exp(-ud/16.); vec4 n9=texture(tN,q/.83); a=mix(vec3(.128,.098,.066),vec3(.215,.176,.126),n1.r*.6+n0.g*.4)*(.66+.68*n0.b)*mix(1.,.60+.8*nn.b,bz)*mix(1.,.58+.84*n9.b,bz2); a=mix(a,vec3(.245,.212,.165)*(.7+.6*nn.b),smoothstep(.60,.78,n0.r)*.45); float ka=smoothstep(.74,.80,n9.b+(nn.r-.5)*.25)*bz2; a=mix(a,vec3(.30,.27,.22)*(.6+.8*nn.r),ka*.7); N=normalize(N+vec3(texture(tD,q/.83).r*2.-1.,0.,texture(tD,q/.83).g*2.-1.)*.20*bz2); N=normalize(N+vec3(texture(tD,q/2.7).r*2.-1.,0.,texture(tD,q/2.7).g*2.-1.)*.24*bz+vec3(texture(tD,q/11.).r*2.-1.,0.,texture(tD,q/11.).g*2.-1.)*.14); float d=max(abs(q.x),abs(q.y))-G.w; ao=.60+.40*smoothstep(-1.,9.,d); if(vI.w>.5||vI.y>.5) a=mix(a,vec3(.10,.115,.05),.5); }
    else { a=blok(tip==3&&abs(N.y)<.5?vec2(xs?q.y:q.x,loc.y):q,2.7,tip==3&&abs(N.y)<.5?Q.z:2.2,21.+float(k),ud,ng,fu); a=mix(a,a*.36,fu); vec4 n1=texture(tN,q/31.), n0=texture(tN,q/7.); a=mix(a,vec3(.30,.262,.200)*(.7+.6*n0.b),smoothstep(.40,.75,n1.g*.6+n0.r*.4)*.62*N.y); if(N.y>.5) N=normalize(N+vec3(ng.x,0.,ng.y)); ao=tip==2?.93:1.; } }
  float sj=1.; if(tip==4){ sj=N.y>.5||vN.y>.5?texture(tL,(vP.xz-ORIG)/SIZE).b:1.; }
  vec3 L=osv(vP,N,sj)*1.; vec3 col=a*(L*ao+vec3(.10,.085,.06)*uSunCol*(1.-N.y)*.45*ao);
  if(vI.w>.5&&tip<2){ vec3 V=normalize(cameraPosition-vP), H=normalize(V+uSun); col+=uSunCol*pow(max(dot(N,H),0.),60.)*.10; }
  fC=vec4(ton(zrak(col,vP)),1.); }`;
const RAM_VS = `in vec3 aV,aNo; in vec4 aP4; out vec3 vP,vN; out vec4 vI; void main(){ int k=int(aP4.x+.5); if(uGr[k]<=.015||uRam[k]<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; } vP=aV; vN=aNo; vI=aP4; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const RAM_FS = `in vec3 vP,vN; in vec4 vI; out vec4 fC; void main(){ int k=int(vI.x+.5); vec4 G=uPG[k],Q=uPH[k]; float L=floor(max(0.,(uGr[k]-.015)/.985)*Q.y+1e-4)*Q.z; float y=vI.y-G.z; float gr=min(L,uRam[k]*Q.x*1.02); float zub=(texture(tN,vP.xz/9.).r-.5)*2.; if(y>gr+.35+zub*step(uRam[k],.99)) discard;
  float ud=length(vP-cameraPosition), bz=exp(-ud/70.); vec3 N=normalize(vN); vec2 q=vI.z<.5?vP.xz:vec2(abs(N.x)>abs(N.z)?vP.z:vP.x,vP.y); vec4 n1=texture(tN,q/43.), n0=texture(tN,q/9.), nn=texture(tN,q/2.3); vec3 a; float ao=1.;
  if(vI.z<.5){ a=mix(vec3(.205,.160,.110),vec3(.290,.245,.180),n1.r*.5+n0.g*.5)*(.68+.62*n0.b)*mix(1.,.62+.76*nn.b,bz); float s=vI.w; float ko=max(exp(-pow((abs(s-.36)-.0)*9.,2.)),0.); a=mix(a,vec3(.120,.092,.062)*(.7+.6*nn.r),ko*.55); float gr1=abs(fract(vP.x*.42+vP.z*.42)-.5); a=mix(a,vec3(.20,.135,.080),ko*smoothstep(.30,.42,gr1)*.65*bz); N=normalize(N+vec3(texture(tD,q/2.3).r*2.-1.,0.,texture(tD,q/2.3).g*2.-1.)*.22*bz); ao=.72+.28*smoothstep(0.,.25,s); }
  else { vec2 ng; float fu; a=blok(q,1.5,.8,41.+float(k),ud,ng,fu)*vec3(.80,.74,.66); a=mix(a,a*.35,fu); a=mix(a,vec3(.19,.148,.100)*(.7+.6*n0.b),smoothstep(.35,.7,n1.r)*.55); vec3 t=abs(N.x)>abs(N.z)?vec3(0.,0.,1.):vec3(1.,0.,0.); N=normalize(N+t*ng.x+vec3(0.,ng.y,0.)); }
  vec3 col=a*osv(vP,N,1.)*ao; fC=vec4(ton(zrak(col,vP)),1.); }`;

Gradnja.init = async function (R) {
  const { GL, U, mat, dod, T, BA, IBA, sc, kam, N, CELL, ORX, ORZ, SIZE, VE, danas, pir, PIRA, glatko, sluc, kv, sjena } = R;
  const Y = Scena.Y, SS = `float ss1(float a,float b,float x){ return smoothstep(a,b,x); }`;
  /* podaci o piramidama u metrima svijeta */
  const PI = Gradnja.PI = PIRA.map(p => { const H = (p.v - p.o) * VE, w = (p.v - p.o) / p.t, n = Math.round(H / 1.6); return { x: p.e, z: -p.n, y: Y(p.o), H, w, n, hc: H / n, m: p.m, tg: H / w }; });
  const v4 = f => ({ value: PI.map(f) });
  Object.assign(U, { uObl: { value: new Float32Array(5).fill(1) }, uRam: { value: new Float32Array(5).fill(1) }, uPG: v4(p => new THREE.Vector4(p.x, p.z, p.y, p.w)), uPH: v4(p => new THREE.Vector4(p.H, p.n, p.hc, p.m)), uKame: { value: 0 }, uObris: { value: 0 } });
  const red = Gradnja.red = (k, g) => { const p = PI[k]; return Math.floor(Math.max(0, (g - .015) / .985) * p.n + 1e-4); }; // broj dovršenih redova
  /* mreža redova */
  { const V = [], NO = [], A = [], ix = []; const quad = (p, no, a, w) => { const b = V.length / 3; p.forEach((v, i) => { V.push(...v); NO.push(...no); A.push(...a, w ? w[i] : 0); }); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    const S4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    PI.forEach((p, k) => {
      for (let j = 0; j < p.n; j++) { const r = p.w * (1 - j / p.n), r1 = p.w * (1 - (j + 1) / p.n), y0 = j * p.hc, y1 = y0 + p.hc;
        for (const [sx, sz] of S4) { const P2 = (r, u, y) => [sx * r + (sx ? 0 : u), y, sz * r + (sz ? 0 : u)]; quad([P2(r, -r, y0), P2(r, r, y0), P2(r, r, y1), P2(r, -r, y1)], [sx, 0, sz], [k, j, 0], [0, 0, 1, 1]); quad([P2(r, -r, y1), P2(r, r, y1), P2(r1, r1, y1), P2(r1, -r1, y1)], [0, 1, 0], [k, j, 1], [1, 1, 0, 0]); } }
      quad([[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]], [0, 1, 0], [k, 0, 2]);
      const K = 60, TR = Gradnja.TRAKE = Gradnja.TRAKE || [...Array(K)].map((_, i) => hs(i, 5.5)); for (let s = 0; s < K; s++) { const a = -1 + 2 * s / K, b = -1 + 2 * (s + 1) / K, w = [s, s, s, s]; quad([[0, 1, a], [1, 1, a], [1, 1, b], [0, 1, b]], [0, 1, 0], [k, TR[s], 3], w); quad([[1, 0, a], [1, 0, b], [1, 1, b], [1, 1, a]], [1, 0, 0], [k, TR[s], 3], w); quad([[0, 0, a], [0, 0, b], [0, 1, b], [0, 1, a]], [-1, 0, 0], [k, TR[s], 3], w); quad([[0, 0, a], [1, 0, a], [1, 1, a], [0, 1, a]], [0, 0, -1], [k, TR[s], 3], w); quad([[0, 0, b], [1, 0, b], [1, 1, b], [0, 1, b]], [0, 0, 1], [k, TR[s], 3], w); }
      quad([[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]], [0, 1, 0], [k, 0, 4]); for (let q = 0; q < 10; q++) for (const [sx, sz] of S4) { quad([[sx || -1, -1, sz || -1], [sx || 1, -1, sz || 1], [sx || 1, 0, sz || 1], [sx || -1, 0, sz || -1]], [sx, 0, sz], [k, q, 4]); quad([[sx || -1, 0, sz || -1], [sx || 1, 0, sz || 1], [sx || 1, 1, sz || 1], [sx || -1, 1, sz || -1]], [0, 1, 0], [k, q, 4], [1, 1, 1, 1]); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('aV', new BA(new Float32Array(V), 3)); g.setAttribute('aNo', new BA(new Float32Array(NO), 3)); g.setAttribute('aP4', new BA(new Float32Array(A), 4)); g.setIndex(new BA(new Uint32Array(ix), 1));
    Gradnja.mreza = dod(g, mat(GL + SS + PJED + PIR_VS, GL + KAMEN + PIR_FS, { side: THREE.DoubleSide }), 0); }
  /* spiralne rampe: jugozapadni ugao, pa zapad, sjever, istok, jug ... */
  { const V = [], NO = [], A = [], ix = []; const v = (p, no, a) => { V.push(...p); NO.push(...no); A.push(...a); return V.length / 3 - 1; };
    const ST = [[-1, 0, 0, -1], [0, -1, 1, 0], [1, 0, 0, 1], [0, 1, -1, 0]]; // normala (x,z), smjer kretanja (x,z)
    PI.forEach((p, k) => { const put = p.put = []; let y = 0, W0 = k ? 11 : 15, nag = k ? .105 : .095; const rp = y => p.w - y / p.tg; let q = 0;
      while (true) { const W = Math.max(6, W0 * (1 - .5 * y / p.H)), r0 = rp(y); if (r0 < 13) break; const [nx, nz, tx, tz] = ST[q % 4]; const L = 2 * r0 / (1 + nag / p.tg), y1 = Math.min(p.H - 7, y + L * nag), r1 = rp(y1), W1 = Math.max(6, W0 * (1 - .5 * y1 / p.H)); const kom = 26;
        const T3 = (r, u, h) => [p.x + nx * r + tx * u, p.y + h, p.z + nz * r + tz * u]; let pr = null;
        // odmorište na uglu
        const ug = (h, r, w, sgn) => { const a = v(T3(r - 1.5, sgn * (r - 1.5), h), [0, 1, 0], [k, p.y + h, 0, 0]), b = v(T3(r + w, sgn * (r - 1.5), h), [0, 1, 0], [k, p.y + h, 0, 1]), c = v(T3(r + w, sgn * (r + w), h), [0, 1, 0], [k, p.y + h, 0, 1]), d = v(T3(r - 1.5, sgn * (r + w), h), [0, 1, 0], [k, p.y + h, 0, 1]); ix.push(a, b, c, a, c, d);
          const dn = Math.min(h, w * p.tg * 1.55 + 1), bt = 1.6; const zid = (P0, P1, no, o) => { const e = v(P0, no, [k, p.y + h, 1, 0]), f = v(P1, no, [k, p.y + h, 1, 0]), g = v([P1[0] + no[0] * bt, P1[1] - dn, P1[2] + no[2] * bt], no, [k, p.y + h, 1, 1]), i = v([P0[0] + no[0] * bt, P0[1] - dn, P0[2] + no[2] * bt], no, [k, p.y + h, 1, 1]); ix.push(e, f, g, e, g, i); };
          zid(T3(r + w, sgn * (r - 1.5), h), T3(r + w, sgn * (r + w), h), [nx, 0, nz]); zid(T3(r - 1.5, sgn * (r + w), h), T3(r + w, sgn * (r + w), h), [tx * sgn, 0, tz * sgn]); };
        ug(y, r0, W, -1);
        for (let i = 0; i <= kom; i++) { const f = i / kom, h = mix(y, y1, f), r = rp(h), u = mix(-r0, r1, f), w = mix(W, W1, f), dn = Math.min(h, w * p.tg * 1.35 + .6); const no = [0, 1, 0], zn = [nx, .12, nz];
          const a = v(T3(r - 1.5, u, h), no, [k, p.y + h, 0, 0]), b = v(T3(r + w, u, h), no, [k, p.y + h, 0, 1]), c = v(T3(r + w, u, h), zn, [k, p.y + h, 1, 0]), d = v(T3(r + w + 1.6, u, h - dn), zn, [k, p.y + h, 1, 1]); if (pr) { ix.push(pr[0], pr[1], b, pr[0], b, a, pr[2], pr[3], d, pr[2], d, c); } pr = [a, b, c, d]; put.push([...T3(r + w * .36, u, h), nx, nz, w]); }
        y = y1; q++; if (y >= p.H - 7.01 || q > 40) break; }
      const du = p.putD = [0]; for (let i = 1; i < put.length; i++) du.push(du[i - 1] + Math.hypot(put[i][0] - put[i - 1][0], put[i][1] - put[i - 1][1], put[i][2] - put[i - 1][2])); });
    const g = new THREE.BufferGeometry(); g.setAttribute('aV', new BA(new Float32Array(V), 3)); g.setAttribute('aNo', new BA(new Float32Array(NO), 3)); g.setAttribute('aP4', new BA(new Float32Array(A), 4)); g.setIndex(new BA(new Uint32Array(ix), 1));
    Gradnja.rampe = dod(g, mat(GL + SS + PJED + RAM_VS, GL + KAMEN + RAM_FS, { side: THREE.DoubleSide }), 0); }

  /* humka u Vratnici: zemljana kupola koja raste do visine uHum */
  { const HU = Gradnja.HU = { x: 3485, z: -2110, a: 98, b: 80, H: 31 }; U.uHum = { value: 0 }; const V = [], ix = [], NA = 72, NR = 26; for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const t = i / NA * 6.28319, r = j / NR; V.push(Math.cos(t) * r, Math.sin(t) * r); if (i < NA && j < NR) { const k = j * (NA + 1) + i; ix.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1); } }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('aQ', new BA(new Float32Array(V), 2)); gg.setIndex(ix);
    const vs = `in vec2 aQ; uniform float uHum; uniform vec4 uHu; uniform float uHuH; out vec3 vP,vN; out vec2 vQ; float hh(vec2 q){ float r=min(length(q),1.); float n=(texture(tN,q*.37+.2).r-.5)*.10*smoothstep(1.,.6,r); float k=pow(max(0.,1.-r*r),1.15); return uHuH*min(k+n*k,uHum+.012*(texture(tN,q*1.3).b-.5)); } void main(){ if(uHum<.004){ gl_Position=vec4(2.,2.,2.,1.); return; } vec2 p=uHu.xy+aQ*uHu.zw; vQ=aQ; float y=hh(aQ), e=.03; vec2 gr=vec2(hh(aQ+vec2(e,0.))-hh(aQ-vec2(e,0.)),hh(aQ+vec2(0.,e))-hh(aQ-vec2(0.,e)))/(2.*e*uHu.zw); vN=normalize(vec3(-gr.x,1.,-gr.y)); vP=vec3(p.x,visina(p)+y-.6*step(.999,length(aQ)),p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
    const fs = `in vec3 vP,vN; in vec2 vQ; uniform float uHum; out vec4 fC; void main(){ vec2 p=vP.xz; float ud=length(vP-cameraPosition), bz=exp(-ud/60.); vec4 n1=texture(tN,p/43.), n0=texture(tN,p/11.), nn=texture(tN,p/2.7), n9=texture(tN,p/.83); vec3 a=mix(vec3(.118,.080,.048),vec3(.215,.158,.102),n1.r*.5+n0.g*.5)*(.66+.68*n0.b)*mix(1.,.58+.84*nn.b,bz)*mix(1.,.6+.8*n9.b,exp(-ud/16.)); vec3 tr=mix(vec3(.084,.108,.036),vec3(.140,.156,.060),n1.g)*(.75+.5*n0.b); a=mix(a,tr,smoothstep(.985,1.,uHum)); vec3 N=normalize(vN+vec3(texture(tD,p/11.).r*2.-1.,0.,texture(tD,p/11.).g*2.-1.)*.22+vec3(texture(tD,p/2.7).r*2.-1.,0.,texture(tD,p/2.7).g*2.-1.)*.20*bz); vec3 c=a*(osv(vP,N,1.)*.94); fC=vec4(ton(zrak(c,vP)),1.); }`;
    U.uHu = { value: new THREE.Vector4(HU.x, HU.z, HU.a, HU.b) }; U.uHuH = { value: HU.H }; Gradnja.humka = dod(gg, mat(GL + vs, GL + fs, { side: THREE.DoubleSide }), 0);
    Gradnja.humY = (x, z) => { const q = Math.hypot((x - HU.x) / HU.a, (z - HU.z) / HU.b); return Scena.visina(x, -z) + (q < 1 ? HU.H * Math.min(Math.pow(1 - q * q, 1.15), U.uHum.value) : 0); }; }
  /* maska gradilišta tC: r = raskrčeno i putevi, g = blato na vučnoj stazi, b = sjaj vatri noću */
  const CG = kv > 0 ? 2048 : 1024, cd = new Uint8Array(CG * CG * 4), px = SIZE / CG;
  const boji = (e0, e1, n0, n1, f, c) => { const x0 = Math.max(0, Math.floor((e0 - ORX) / px)), x1 = Math.min(CG - 1, Math.ceil((e1 - ORX) / px)), y0 = Math.max(0, Math.floor((-n1 - ORZ) / px)), y1 = Math.min(CG - 1, Math.ceil((-n0 - ORZ) / px)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const v = f(ORX + (x + .5) * px, -(ORZ + (y + .5) * px)), i = (y * CG + x) * 4 + c; if (v > 0) { const q = 255 * clamp(v, 0, 1); if (q > cd[i]) cd[i] = q; } } };
  const linija = (l, w, mek, jak, c) => { for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], dx = b[0] - a[0], dn = b[1] - a[1], q = dx * dx + dn * dn || 1, R = w + mek; boji(Math.min(a[0], b[0]) - R, Math.max(a[0], b[0]) + R, Math.min(a[1], b[1]) - R, Math.max(a[1], b[1]) + R, (e, n) => { const t = clamp(((e - a[0]) * dx + (n - a[1]) * dn) / q, 0, 1); return jak * (1 - ss(w, R, Math.hypot(e - a[0] - t * dx, n - a[1] - t * dn))); }, c); } };
  Gradnja.boji = boji; Gradnja.linija = linija;
  const PUT = Gradnja.PUT = { // istok, sjever
    vuca: [[486, 905], [400, 965], [250, 935], [60, 850], [-130, 770], [-300, 690], [-405, 590], [-446, 480], [-440, 380], [-402, 250], [-399, 0], [-399, -380]],
    dolina: [[470, 900], [512, 720], [560, 520], [700, 370], [870, 270], [1040, 110], [1045, -80], [1015, -270], [930, -480], [760, -650], [610, -780], [560, -900], [575, -1100], [565, -1290], [500, -1420], [420, -1560], [330, -1700], [330, -1960], [342, -2130]],
    mjesec: [[1015, -270], [1140, -330], [1300, -380], [1480, -440], [1590, -480]], ljubav: [[930, -480], [800, -500], [700, -490]], zemlja: [[565, -1290], [680, -1350], [800, -1392]],
    dolazak: [[2400, 1850], [1900, 1880], [1450, 1800], [1100, 1690], [760, 1660], [430, 1560], [250, 1380], [230, 1150], [250, 935]], kamp: [[250, 935], [330, 1080], [300, 1230], [180, 1330]] };
  for (const k in PUT) { PUT[k] = glatko(PUT[k]); linija(PUT[k], k === 'vuca' ? 9 : k === 'dolazak' ? 3 : 6, 9, k === 'dolazak' ? .75 : 1, 0); } linija(PUT.vuca, 1, 7, 1, 1);
  const sumC = R.perlin(77), rub = (e, n) => sumC(e / 46, n / 46) * 26 + sumC(e / 13, n / 13) * 7;
  for (const p of PIRA) { const w = (p.v - p.o) / p.t + p.m; boji(p.e - w - 90, p.e + w + 90, p.n - w - 90, p.n + w + 90, (e, n) => 1 - ss(14, 46, Math.max(Math.abs(e - p.e), Math.abs(n - p.n)) - w + rub(e, n)), 0); }
  boji(-760, -380, -270, 310, (e, n) => 1 - ss(0, 40, Math.max(-690 - e, n - 200, -160 - n, e + 400) + rub(e, n)), 0); // kamenolom
  boji(40, 520, 880, 1330, (e, n) => .92 * (1 - ss(105, 165, Math.hypot((e - 270) * .85, n - 1110) + rub(e, n) * 1.2)), 0); // tabor
  boji(3300, 3670, 1950, 2270, (e, n) => 1 - ss(1.22, 1.62, Math.hypot((e - 3485) / 98, (n - 2110) / 80) + rub(e, n) * .006), 0); // Vratnica
  boji(400, 560, 820, 990, (e, n) => 1 - ss(24, 52, Math.hypot(e - 478, n - 905) + rub(e, n) * .5), 0); // pristanište
  const tC = Gradnja.tC = T(cd, CG, CG, THREE.RGBAFormat, THREE.UnsignedByteType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); tC.needsUpdate = true; U.tC.value = tC;

  Ljudi.init(R); Gradnja.R = R; Gradnja.PJED = PJED; if (window.Radovi) Radovi.init(); if (window.Tunel) Tunel.init(R);
  Gradnja.crtajPodzemno = () => Tunel.crtaj();
  Gradnja.kadar = (S, vr) => { Gradnja.podzemno = S.podz > .5 && S.gradnja > .5; Ljudi.pocni(); if (Gradnja.podzemno) { Ljudi.zum = Math.tan(kam.fov * Math.PI / 360) / Math.tan(20 * Math.PI / 180); Tunel.kadar(S, vr); Ljudi.zavrsi(); return; } const f = Gradnja.proba || (window.Radovi && Radovi.kadar); if (S.gradnja > .5 && f) f(S, vr); Ljudi.zavrsi(); };
  /* najviša podloga na mjestu (x, z): tlo, dvorište, piramida do sadašnje visine, humka */
  Gradnja.podloga = (x, z) => { let y = Gradnja.humY(x, z); for (let k = 0; k < 5; k++) { const g = U.uGr.value[k]; if (g <= .015) continue; const p = PI[k], m = Math.max(Math.abs(x - p.x), Math.abs(z - p.z)); if (m < p.w + p.m) y = Math.max(y, p.y); if (m < p.w + 14) y = Math.max(y, p.y + Math.min(red(k, g) * p.hc, Math.max(0, (p.w - m) * p.tg + p.hc))); } return y; };
  Gradnja.postavi = (S, vr) => { for (let k = 0; k < 5; k++) { U.uObl.value[k] = S['ob' + k] === undefined ? 1 : S['ob' + k]; U.uRam.value[k] = S['r' + k] === undefined ? 1 : S['r' + k]; } const v = S.gradnja > .5; U.uHum.value = v ? S.hum || 0 : 0; Gradnja.humka.visible = v && S.hum > .004; Gradnja.mreza.visible = Gradnja.rampe.visible = v; if (!v && Ljudi.gom) for (const m of Ljudi.gom) m.visible = false; };
  Gradnja.spremna = true;
};
})();
