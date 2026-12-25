/* Visočka dolina u 3D.
   Zavisi od THREE (r149, UMD) i window.PODACI (podaci.js).
   Koordinate: x = metri istočno od vrha Visočice, z = metri južno, y = (visina - 400) * VE.
   Stanje scene je čista funkcija jednog objekta S (vidi prica.js), pa se vrijeme može vrtjeti naprijed i nazad. */
(function () {
'use strict';
const VE = 1.25, N = 640, CELL = 20, ORX = -6400, ORZ = -7600, SIZE = 12800, GMAX = 3;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const Y = a => (a - 400) * VE;

/* ---------- pomoćno: raspakivanje, slučajni brojevi, šum ---------- */
async function raspakuj(b64) {
  const s = atob(b64), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const r = new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate')));
  return new Uint8Array(await r.arrayBuffer());
}
function sluc(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function perlin(seed) {
  const r = sluc(seed), P = new Uint8Array(512), G = new Float32Array(512);
  const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * 6.2832; G[i * 2] = Math.cos(a); G[i * 2 + 1] = Math.sin(a); }
  return (x, y, per) => {
    let X = Math.floor(x), Y0 = Math.floor(y); const u = x - X, v = y - Y0; let X1 = X + 1, Y1 = Y0 + 1;
    if (per) { X = ((X % per) + per) % per; X1 = ((X1 % per) + per) % per; Y0 = ((Y0 % per) + per) % per; Y1 = ((Y1 % per) + per) % per; }
    X &= 255; X1 &= 255; Y0 &= 255; Y1 &= 255;
    const a = P[P[X] + Y0] * 2, b = P[P[X1] + Y0] * 2, c = P[P[X] + Y1] * 2, d = P[P[X1] + Y1] * 2;
    const s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10);
    const n0 = G[a] * u + G[a + 1] * v, n1 = G[b] * (u - 1) + G[b + 1] * v, n2 = G[c] * u + G[c + 1] * (v - 1), n3 = G[d] * (u - 1) + G[d + 1] * (v - 1);
    return (n0 + (n1 - n0) * s + (n2 + (n3 - n2) * s - n0 - (n1 - n0) * s) * t) * 1.5;
  };
}

/* ---------- računanje visina, sjena i osvijetljenosti (radi i u Workeru) ---------- */
function racunaj(S, P, H, L) {
  const n = S.n, M = n * n, VE = S.VE, W = 0.6, danas = S.danas, ploca = S.ploca, tau = S.tau, jez = S.jez, sprud = S.sprud, pir = S.pir, rez = S.rez;
  const us = P.us, nab = P.nab, nan = P.nan, hip = P.hip, cut = P.cut;
  for (let i = 0; i < M; i++) {
    let h = danas[i];
    if (us < 1) { let r = (us * (1 + W) - tau[i]) / W; r = r < 0 ? 0 : r > 1 ? 1 : r; r = r * r * (3 - 2 * r); const e = ploca[i]; h = e + (h - e) * r; }
    if (nab < 1) { let d = jez[i]; if (d < sprud[i]) d += (sprud[i] - d) * nan; h = d + (h - d) * nab; }
    if (hip > 0 && pir[i] < h) h += (pir[i] - h) * hip;
    if (cut > 0 && rez[i] > 0 && h > 402) h += (402 - h) * cut;
    H[i] = (h - 400) * VE;
  }
  let G = H; // G = teren + piramide do trenutne visine (samo za sjene)
  if (P.lev) { G = S.hs || (S.hs = new Float32Array(M)); const pid = S.pid, pal = S.pal; for (let i = 0; i < M; i++) { let y = H[i]; const k = pid[i]; if (k) { const l = P.lev[k - 1], a = pal[i] < l ? pal[i] : l, b = (a - 400) * VE; if (b > y) y = b; } G[i] = y; } }
  // zamućene visine za ambijentalno zasjenjenje, na pola rezolucije
  const m = n >> 1; if (!S.b0) { S.b0 = new Float32Array(m * m); S.b1 = new Float32Array(m * m); S.sh = new Float32Array(M); }
  const b0 = S.b0, b1 = S.b1;
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) b0[y * m + x] = G[y * 2 * n + x * 2];
  const R = 6, w = 1 / (2 * R + 1);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < m; y++) { const o = y * m; let s = 0; for (let k = -R; k <= R; k++) s += b0[o + (k < 0 ? 0 : k)]; for (let x = 0; x < m; x++) { b1[o + x] = s * w; const a = x + R + 1, b = x - R; s += b0[o + (a >= m ? m - 1 : a)] - b0[o + (b < 0 ? 0 : b)]; } }
    for (let x = 0; x < m; x++) { let s = 0; for (let k = -R; k <= R; k++) s += b1[(k < 0 ? 0 : k) * m + x]; for (let y = 0; y < m; y++) { b0[y * m + x] = s * w; const a = y + R + 1, b = y - R; s += b1[(a >= m ? m - 1 : a) * m + x] - b1[(b < 0 ? 0 : b) * m + x]; } }
  }
  // sjene: jedan prolaz niz smjer sunca
  const sh = S.sh, sx = P.sx, sz = P.sz, hx = Math.abs(sx) >= Math.abs(sz), ho = Math.hypot(sx, sz) || 1e-4, tg = P.sy / ho;
  if (hx) {
    const d = sx > 0 ? 1 : -1, off = sz / Math.abs(sx), st = S.cell * Math.sqrt(1 + off * off) * tg;
    for (let c = 0; c < n; c++) { const x = d > 0 ? n - 1 - c : c;
      for (let y = 0; y < n; y++) { const i = y * n + x; if (c === 0) { sh[i] = -1e6; continue; }
        const q = y + off, q0 = Math.floor(q), f = q - q0, a = q0 < 0 ? 0 : q0 >= n ? n - 1 : q0, b = q0 + 1 < 0 ? 0 : q0 + 1 >= n ? n - 1 : q0 + 1, X = x + d;
        const A = a * n + X, B = b * n + X; const v = G[A] + (G[B] - G[A]) * f, u = sh[A] + (sh[B] - sh[A]) * f; sh[i] = (v > u ? v : u) - st; } }
  } else {
    const d = sz > 0 ? 1 : -1, off = sx / Math.abs(sz), st = S.cell * Math.sqrt(1 + off * off) * tg;
    for (let c = 0; c < n; c++) { const y = d > 0 ? n - 1 - c : c, o = y * n, p = (y + d) * n;
      for (let x = 0; x < n; x++) { const i = o + x; if (c === 0) { sh[i] = -1e6; continue; }
        const q = x + off, q0 = Math.floor(q), f = q - q0, a = q0 < 0 ? 0 : q0 >= n ? n - 1 : q0, b = q0 + 1 < 0 ? 0 : q0 + 1 >= n ? n - 1 : q0 + 1;
        const v = G[p + a] + (G[p + b] - G[p + a]) * f, u = sh[p + a] + (sh[p + b] - sh[p + a]) * f; sh[i] = (v > u ? v : u) - st; } }
  }
  const k = 1 / (2 * S.cell);
  for (let y = 0; y < n; y++) { const yu = y > 0 ? y - 1 : 0, yd = y < n - 1 ? y + 1 : y;
    for (let x = 0; x < n; x++) { const i = y * n + x, xl = x > 0 ? x - 1 : 0, xr = x < n - 1 ? x + 1 : x;
      let gx = (H[y * n + xr] - H[y * n + xl]) * k / 3, gz = (H[yd * n + x] - H[yu * n + x]) * k / 3;
      gx = gx > 1 ? 1 : gx < -1 ? -1 : gx; gz = gz > 1 ? 1 : gz < -1 ? -1 : gz;
      const j = i * 4; L[j] = 127.5 + 127.5 * (gx < 0 ? -Math.sqrt(-gx) : Math.sqrt(gx)); L[j + 1] = 127.5 + 127.5 * (gz < 0 ? -Math.sqrt(-gz) : Math.sqrt(gz));
      let s = 1 - (sh[i] - H[i] + 3) / 9; s = s < 0 ? 0 : s > 1 ? 1 : s; L[j + 2] = 255 * s;
      const X = x * .5, Yy = y * .5, x0 = X | 0, y0 = Yy | 0, fx = X - x0, fy = Yy - y0, x1 = x0 + 1 < m ? x0 + 1 : x0, y1 = y0 + 1 < m ? y0 + 1 : y0;
      const b = (b0[y0 * m + x0] * (1 - fx) + b0[y0 * m + x1] * fx) * (1 - fy) + (b0[y1 * m + x0] * (1 - fx) + b0[y1 * m + x1] * fx) * fy;
      let a = 0.86 - (b - H[i]) * 0.0062; a = a < .38 ? .38 : a > 1 ? 1 : a; L[j + 3] = 255 * a; } }
}

/* ---------- zajednički GLSL ---------- */
const GL = `
precision highp float; precision highp int; precision highp sampler2D;
const vec2 ORIG=vec2(${ORX}.,${ORZ}.); const float SIZE=${SIZE}., CELL=${CELL}., VE=${VE}; const int NN=${N};
uniform mat4 viewMatrix,projectionMatrix,modelMatrix; uniform vec3 cameraPosition;
uniform float uPodz; uniform float uT,uMagla,uMaglaH,uOblaci,uEkspo,uLin; uniform vec3 uSun,uSunCol,uZenit,uHor,uAmb;
uniform sampler2D tH,tL,tA,tB,tN,tD;
uniform float uSuma,uDivlje,uCrn,uTropi,uStepa,uSnijeg,uGolo,uPolja,uGrad,uXray,uHip,uRez,uIskop,uGodina,uNabor,uUsjek;
uniform float uVodaY,uKlip,uVodaA,uRijeka;
uniform vec4 uSonde[10]; uniform float uSondeA[10];
uniform sampler2D tC; uniform float uKrc,uNoc; uniform vec2 uSjj; uniform vec4 uBak[8];
float visina(vec2 p){ vec2 g=(p-ORIG)/CELL-.5; g=clamp(g,vec2(0.),vec2(float(NN)-1.001)); ivec2 i=ivec2(g); vec2 f=g-vec2(i);
  float a=texelFetch(tH,i,0).r,b=texelFetch(tH,i+ivec2(1,0),0).r,c=texelFetch(tH,i+ivec2(0,1),0).r,d=texelFetch(tH,i+ivec2(1,1),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
vec3 nebo(vec3 d){ float h=max(d.y,0.); vec3 c=mix(uHor,uZenit,1.-exp(-h*4.2)); float s=max(dot(d,uSun),0.); float n=exp(-h*6.);
  return c+uSunCol*(pow(s,6.)*.055*(.35+n)+pow(s,70.)*.10); }
vec3 zrak(vec3 c,vec3 p){ vec3 v=p-cameraPosition; float d=length(v); if(uPodz>.5) return c*exp(-d*.030)+vec3(.011,.0065,.0035)*(1.-exp(-d*.05)); vec3 r=v/d; float k=r.y*uMaglaH; float I=abs(k*d)<1e-3?d:(1.-exp(-k*d))/k;
  float f=uMagla*exp(-max(cameraPosition.y,0.)*uMaglaH)*I; vec3 e=exp(-f*vec3(.72,1.,1.32)); return c*e+nebo(normalize(vec3(r.x,max(r.y,0.)+.035,r.z)))*(1.-e); }
vec3 ton(vec3 x){ if(uLin>.5) return sqrt(clamp(x*.25,0.,1.)); x*=uEkspo; x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); x=pow(x,vec3(1./2.2)); return x; }
float oblakSj(vec2 p){ float n=texture(tN,p/8600.+uT*vec2(.0011,.0004)).g; return 1.-uOblaci*.6*smoothstep(.5,.66,n); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 osv(vec3 P,vec3 N,float sj){ if(uPodz>.5){ vec3 s=vec3(.010,.0085,.008); for(int i=0;i<8;i++){ vec3 d=uBak[i].xyz-P; float r=dot(d,d); s+=vec3(1.,.50,.19)*uBak[i].w*max(dot(N,d)/sqrt(r)*.80+.20,0.)/(.55+r*.42); } return s; }
  vec3 c=uSunCol*max(dot(N,uSun),0.)*sj*oblakSj(P.xz)+uAmb*(.62+.38*N.y); if(uNoc>.01){ float g=dot(texture(tC,(P.xz-ORIG)/SIZE).ab,uSjj); c+=vec3(1.,.47,.16)*uNoc*g*(1.1+.25*sin(uT*7.+P.x*.7)*sin(uT*5.3+P.z*.9))*(.55+.45*max(N.y,-.2)+.25*abs(N.x)); } return c; }
float krci(vec2 p){ float d=length(p-vec2(60.,-118.))/62.; return uKrc>.97?1.:uKrc+.75*exp(-d*d); }
float rezQ(vec2 p){ return min(p.x-30.,2700.-abs(-p.y-150.)); }
uniform float uGradR;
float gradski(float g,vec2 p){ return g*(1.-smoothstep(uGradR-130.,uGradR+130.,length(p-vec2(230.,-1330.)))); }
float gustina(float suma,float ravan,float grad,float rj,vec2 p){ float n=texture(tN,p/690.).g, m=texture(tN,p/210.+.4).r; float gaj=smoothstep(.50,.60,n*.7+m*.3); float f=mix(suma,mix(1.,.05+.95*gaj,ravan),uDivlje); f=max(f,smoothstep(8.,15.,rj)*(1.-smoothstep(22.,46.,rj))*smoothstep(.40,.55,m)*.85*(1.-uStepa)*(1.-uGolo)); f=max(f,((1.-.6*ravan)*.62*smoothstep(.585,.64,m)*smoothstep(.36,.5,n)+.022)*(1.-uGolo)); f*=uSuma; f=max(f,.17*smoothstep(.02,.16,grad)*step(1400.,uGodina)); f*=1.-smoothstep(.22,.7,grad)*uGrad*.55; f*=1.-smoothstep(.955,.985,grad)*uGrad; if(uRez>.01) f*=1.-smoothstep(0.,.16,uRez)*step(-25.,rezQ(p)); return f; }
`;

/* ---------- teren ---------- */
const TER_VS = GL + `in vec2 aXZ; out vec3 vP; void main(){ vec2 p=aXZ+modelMatrix[3].xz; vP=vec3(p.x,visina(p),p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const TLO = `
uniform vec3 uPodB; uniform sampler2D tF; uniform float uPutevi,uPruga,uKrajDet,uObris; uniform vec4 uPG[5];
float P2(vec3 P){ return P.z+P.x*.9; }
vec3 slojevi(vec3 P,float nz,vec4 n1,vec4 n2,out float sjaj){ // stijene na presjeku i u strmim odsjecima
  float alt=P.y/VE+400., n=-P.z; float a=max(n+140.,0.), b=max(-140.-n,0.);
  float Z=-250.*(1.-exp(-a*.33/250.))-150.*(1.-exp(-b*.17/150.))-70.*(1.-exp(-max(P.x-60.,0.)*.3/70.));
  float s=alt-(130.+Z)*uNabor+(n1.r-.5)*3.+(n2.r-.5)*12.; vec3 c; sjaj=0.;
  if(s>430.){ float bed=(s+7.*sin(s*.061)+4.*sin(s*.143+1.))/21.; float l=mix(1.,smoothstep(.0,.12,fract(bed)),.35+.65*smoothstep(.40,.62,n2.g)); float k=h21(vec2(floor(bed),3.));
    vec2 q=vec2(P.z+P.x*.3,s)/9.; float ob=texture(tN,q).b, ob2=texture(tN,q*.37+.3).b; c=mix(vec3(.165,.135,.098),vec3(.275,.232,.170),k*.75+.1); c*=.66+.40*l; c=mix(c,vec3(.33,.30,.245),smoothstep(.58,.74,ob)*.6); c=mix(c,vec3(.085,.070,.053),smoothstep(.44,.28,ob2)*.6); c*=.84+.32*n1.r; }
  else if(s>345.){ float bed=s/6.; float l=smoothstep(0.,.18,fract(bed)); float k=h21(vec2(floor(bed),9.)); c=mix(vec3(.150,.104,.056),vec3(.235,.172,.098),k); c*=.62+.42*l; }
  else { float bed=s/2.6; float k=h21(vec2(floor(bed),5.)); c=mix(vec3(.046,.054,.054),vec3(.098,.107,.102),k); c*=.86+.2*step(.3,fract(bed)); }
  c*=.82+.36*n2.g; return c; }
`;
const TER_FS = GL + TLO + `in vec3 vP; out vec4 fC;
void main(){
  if(uKlip>.5&&vP.y<uVodaY) discard;
  vec2 p=vP.xz, uv=(p-ORIG)/SIZE; vec4 L=texture(tL,uv); vec2 e=L.rg*2.-1.; vec2 g=sign(e)*e*e*3.; float sj=L.b, ao=L.a;
  vec4 A=texture(tA,uv), B=texture(tB,uv); float alt=vP.y/VE+400., nag=length(g)/VE; float ud=length(vP-cameraPosition);
  vec4 n0=texture(tN,p/11.), n1=texture(tN,p/43.), n2=texture(tN,p/171.), n3=texture(tN,p/1240.); vec4 d0=texture(tD,p/11.)*2.-1., d1=texture(tD,p/43.)*2.-1., d2=texture(tD,p/171.)*2.-1.;
  if(uKrc>.01){ float sm=smoothstep(.42,.80,nag); vec2 a1=vec2(p.y,vP.y), a2=vec2(p.x,vP.y); float wx=g.x*g.x/(g.x*g.x+g.y*g.y+1e-5); n0=mix(n0,mix(texture(tN,a2/11.),texture(tN,a1/11.),wx),sm); n1=mix(n1,mix(texture(tN,a2/vec2(61.,37.)),texture(tN,a1/vec2(61.,37.)),wx),sm); n2=mix(n2,mix(texture(tN,a2/171.),texture(tN,a1/171.),wx),sm); d0*=1.-.7*sm; }
  float bl=exp(-ud/900.), bs=exp(-ud/3600.);
  float gr0=gradski(B.g,p), grad=gr0*uGrad, ravan=B.a; float rj=A.r*127.5-20.-uRijeka; float f=gustina(A.a,ravan,gr0,rj,p); float sum=smoothstep(.34,.62,f+(n1.r-.5)*.55+(n2.r-.5)*.5);
  // trava i livade
  vec3 tr=mix(vec3(.084,.108,.036),vec3(.140,.156,.060),n2.r); tr=mix(tr,vec3(.200,.180,.088),smoothstep(.48,.74,n3.g+(n1.g-.5)*.3)*.55); tr*=.78+.44*n1.r; tr*=mix(1.,.72+.56*n0.b,bl);
  tr=mix(tr,vec3(.085,.130,.036)*(.7+.6*n1.r),uTropi*.6);
  vec3 st=mix(vec3(.128,.118,.060),vec3(.195,.172,.098),n2.g); st*=.75+.5*n1.r; tr=mix(tr,st,uStepa);
  vec3 alb=tr; vec2 dn=d1.rg*.16*bs+d0.rg*.14*bl;
  // oranice i parcele
  float wp=B.b*uPolja*(1.-sum); if(wp>.02){ vec4 F=texture(tF,p/1600.); vec3 c=F.r<.14?vec3(.128,.096,.062):F.r<.30?vec3(.196,.176,.085):F.r<.55?vec3(.086,.112,.036):F.r<.84?vec3(.118,.136,.050):vec3(.212,.196,.104); c=mix(tr,c,.72); c*=.86+.28*F.a; c*=.93+.14*F.b*bl+.07*n1.r; c=mix(vec3(.060,.085,.030),c,mix(1.,smoothstep(.0,.055,F.g),.35+.65*bs)); alb=mix(alb,c,smoothstep(.25,.6,wp)); }
  // šumsko tlo i krošnje u daljini
  vec3 su=mix(vec3(.020,.032,.012),vec3(.044,.058,.020),n1.r*.6+n2.g*.4); su=mix(su,vec3(.016,.029,.017),uCrn*.7); su=mix(su,vec3(.030,.054,.016),uTropi*.7); su*=mix(1.,.62,bs*(1.-smoothstep(2500.,5200.,ud))); alb=mix(alb,su,sum); dn+=sum*(d1.ba*.55*bs+d2.ba*.30); float kr=1.-sum*.30*(1.-smoothstep(.35,.7,n1.a));
  // goli nanos i šljunak
  vec3 go=mix(vec3(.170,.148,.112),vec3(.275,.245,.195),n1.r); go=mix(go,vec3(.140,.130,.106),smoothstep(.35,.75,n2.g)*.8); go*=.72+.56*mix(.5,n0.b,bl); go=mix(go,vec3(.070,.090,.032)*(.7+.6*n1.r),smoothstep(.52,.66,n2.r*.6+n3.r*.4)*.8*step(.3,uVodaA)); float wg=uGolo*smoothstep(.25,.75,1.1-f*.7+(n2.r-.5)*.8); alb=mix(alb,go,clamp(wg,0.,1.));
  // stijena na strmini
  float sg; vec3 stj=slojevi(vP,0.,n1,n2,sg); float ws=smoothstep(.62,.92,nag+(n1.r-.5)*.35+uStepa*.10)*(1.-sum*.55); alb=mix(alb,stj*.92,ws);
  // rijeke
  float aw=max(fwidth(rj),.7);
  float obala=1.-smoothstep(1.,9.+uRijeka*4.2,rj+(n1.r-.5)*(12.+uRijeka*1.5)); vec3 sljunak=mix(vec3(.19,.172,.138),vec3(.30,.278,.23),n0.b); alb=mix(alb,sljunak,obala*mix(.22,.95,clamp(uGolo+uStepa,0.,1.))); if(uRijeka>1.) sum*=1.-obala;
  // naselje, putevi, pruga
  vec3 gt=mix(vec3(.150,.128,.095),vec3(.215,.190,.150),n1.r); gt=mix(gt,vec3(.168,.160,.146)*(.8+.4*n1.r),step(1950.,uGodina)*.7); alb=mix(alb,gt,smoothstep(.16,.62,grad+(n1.g-.5)*.34)*.66*(1.-smoothstep(.16,.34,nag)));
  float rd=A.g*127.5-20., aw2=max(fwidth(rd),.6); alb=mix(alb,vec3(.125,.125,.13),(1.-smoothstep(-aw2,aw2,rd))*uPutevi*.92);
  float rp=A.b*127.5-20., aw3=max(fwidth(rp),.6); alb=mix(alb,vec3(.235,.21,.175)*(.8+.4*n0.b),(1.-smoothstep(-aw3,aw3,rp-1.2))*uPruga*.9); alb=mix(alb,vec3(.05,.04,.035),(1.-smoothstep(-aw3*.6,aw3*.6,rp+1.9))*uPruga*.75);
  // sonde i terase
  if(uIskop>.01){ for(int i=0;i<10;i++){ vec4 s=uSonde[i]; if(s.z<1.) continue; vec2 q=vec2(p.x,-p.y)-s.xy; float ca=cos(uSondeA[i]),sa=sin(uSondeA[i]); q=vec2(q.x*ca+q.y*sa,-q.x*sa+q.y*ca); vec2 k=abs(q)-s.zw; float dd=max(k.x,k.y)+(n0.r-.5)*3.; if(dd<9.){ float unu=1.-smoothstep(-.6,.6,dd); vec2 bq=q/vec2(6.2,3.6); bq.x+=.5*mod(floor(bq.y),2.); vec2 fr=abs(fract(bq)-.5); float fuga=smoothstep(.44,.49,max(fr.x,fr.y)); float hh=h21(floor(bq)+float(i)); vec3 pl=mix(vec3(.215,.182,.132),vec3(.345,.300,.228),hh)*(.62+.66*n0.b); pl=mix(pl,vec3(.12,.095,.065),fuga*.85); pl*=.6+.4*smoothstep(0.,-3.5,dd); vec3 hr=vec3(.185,.135,.080)*(.7+.6*n0.r); float rub=(1.-smoothstep(1.,8.,dd))*(1.-unu); alb=mix(alb,mix(hr,pl,unu),max(unu,rub*.85)*uIskop); sum*=1.-max(unu,rub)*uIskop; dn*=1.-unu*.7; } } }
  // oblikovano jezgro piramida (samo u hipotezi)
  if(uKrc>.01){ vec4 C=texture(tC,uv); float bz=exp(-ud/60.); vec4 nn=texture(tN,p/2.7); float m=smoothstep(.30,.62,B.r+(n1.r-.5)*.28), pu=smoothstep(.30,.62,C.r+(n1.r-.5)*.22); float kk=smoothstep(0.,1.,uKrc*1.6-n2.r*.6); m*=kk; pu*=smoothstep(.0,.5,uKrc); float st=1.-smoothstep(.42,.78,nag); m*=mix(.25,1.,st); pu*=mix(.10,1.,st); float bz2=exp(-ud/16.); vec4 n9=texture(tN,p/.83); float sit=mix(1.,.72+.56*nn.b,bz)*mix(1.,.66+.68*n9.b,bz2); vec3 ze=mix(vec3(.105,.076,.048),vec3(.175,.134,.088),n1.r*.6+n2.g*.4)*(.72+.56*n0.b); ze=mix(ze,vec3(.215,.182,.137),smoothstep(.60,.80,n0.r)*.5); vec3 uz=mix(vec3(.150,.116,.078),vec3(.225,.186,.134),n1.g*.55+n0.g*.45)*(.70+.6*n0.b); float ka=smoothstep(.74,.80,n9.b+(nn.r-.5)*.25)*bz2; ze=mix(ze*sit,vec3(.26,.235,.195)*(.6+.8*nn.r),ka*.7); uz=mix(uz*sit,vec3(.30,.27,.22)*(.6+.8*nn.r),ka*.7); float bl2=C.g*smoothstep(.30,.60,n0.r*.5+nn.r*.5); uz=mix(uz,vec3(.085,.062,.042)*sit,bl2*.7); alb=mix(alb,ze,m*.94); alb=mix(alb,uz,pu*.92); float w=max(m,pu); sum*=1.-w; dn=mix(dn,(texture(tD,p/2.7).rg*2.-1.)*.22*bz+d0.rg*.16*bl+(texture(tD,p/.83).rg*2.-1.)*.20*bz2,w); }
  if(uObris>.001){ vec4 G=uPG[0]; vec2 q=p-G.xy; float W=G.w, m=max(abs(q.x),abs(q.y)), d=abs(m-W), aw=max(fwidth(m),.05); float t=abs(q.y)>abs(q.x)?(q.y<0.?(q.x+W):4.*W+(W-q.x)):(q.x>0.?2.*W+(q.y+W):6.*W+(W-q.y)); float l=(1.-smoothstep(.75,.75+aw,d))*min(1.,1.6/aw+.25)*step(t/(8.*W),uObris*1.02); alb=mix(alb,vec3(.62,.59,.53)*(.75+.5*n0.b),l*.92); sum*=1.-l; }
  alb*=mix(1.,.70+.6*texture(tN,p/3.1).b,exp(-ud/45.)*(1.-sum)*.8);
  // snijeg
  float sn=uSnijeg*smoothstep(.38,.62,(alt-430.)/520.+(n2.r-.5)*.55+(n1.r-.5)*.3-g.y*.22+.18)*(1.-smoothstep(.8,1.2,nag)); alb=mix(alb,vec3(.56,.60,.66),sn);
  vec3 Nn=normalize(vec3(-g.x-dn.x,1.,-g.y-dn.y)); float jac=1.;
  // presjek
  if(uRez>.01){ float q=rezQ(p); float zid=smoothstep(1.2,1.7,nag)*step(abs(q),70.); float pod=smoothstep(0.,30.,q)*(1.-zid); alb=mix(alb,mix(vec3(.034,.034,.028),vec3(.058,.054,.044),n2.r),pod*uRez); if(zid>.01){ vec2 wq=vec2(P2(vP),vP.y); vec3 zs=slojevi(vP,0.,texture(tN,mat2(.80,-.60,.60,.80)*wq/67.),texture(tN,wq/231.),sg); alb=mix(alb,zs*.88,zid); Nn=normalize(mix(Nn,vec3(.93,.34,.05)+vec3(0.,d1.r,d1.g)*.10,zid)); sj=mix(sj,1.,zid); ao=mix(ao,.62+.38*smoothstep(0.,160.,vP.y),zid); kr=mix(kr,1.,zid); } }
  float nl=max(dot(Nn,uSun),0.); ao*=kr*mix(1.,.72,sum*bs); float os=oblakSj(p);
  vec3 col=alb*(uSunCol*nl*sj*os+uAmb*(.62+.38*Nn.y)*ao+vec3(.10,.085,.06)*uSunCol*(1.-Nn.y)*.5*ao);
  col+=alb*uSunCol*sum*.14*pow(max(dot(normalize(vP-cameraPosition),uSun),0.),3.)*sj;
  // voda u koritu
  float wr=(1.-smoothstep(-aw,aw,rj))*(1.-uRez*step(0.,rezQ(p)))*smoothstep(.55,.9,uUsjek); if(wr>.01){ vec3 V=normalize(cameraPosition-vP); vec2 w=(texture(tD,p/29.+uT*vec2(.03,.021)).rg-.5)*.22+(texture(tD,p/97.-uT*vec2(.011,.017)).rg-.5)*.16; w*=exp(-ud/2600.)+.12; vec3 wn=normalize(vec3(w.x,1.,w.y)); float F=.03+.97*pow(1.-max(dot(wn,V),0.),5.); vec3 R=reflect(-V,wn); R.y=abs(R.y)+.02; vec3 dub=mix(vec3(.022,.042,.030),vec3(.070,.080,.048),smoothstep(-13.,-1.,rj)); vec3 vc=dub*(uAmb*.9+uSunCol*.30*sj*os)+0.; vc=mix(vc,nebo(R)*vec3(.60,.66,.64),F*.88)+uSunCol*pow(max(dot(R,uSun),0.),260.)*3.*sj*os; col=mix(col,vc,wr); }
  // dno pod jezerom
  if(uVodaA>.01&&vP.y<uVodaY){ float d=uVodaY-vP.y; col*=mix(vec3(1.),exp(-d*vec3(.10,.035,.03)),uVodaA); }
  if(uXray>.01){ float l=dot(col,vec3(.3,.55,.15)); col=mix(col,vec3(l)*vec3(.16,.21,.22)+vec3(.004,.009,.011),uXray*.9); }
  if(uNoc>.01) col+=alb*vec3(1.,.47,.16)*uNoc*dot(texture(tC,uv).ab,uSjj)*(1.1+.2*sin(uT*7.+p.x*.7)*sin(uT*5.3+p.y*.9));
  vec3 iz=ton(zrak(col,vP)); if(uRez>.01){ float q=rezQ(p); iz=mix(iz,uPodB,smoothstep(20.,620.,q)*uRez*(1.-smoothstep(1.2,1.7,nag))); } fC=vec4(iz,1.); }`;

/* ---------- daleke planine ---------- */
const FAR_VS = GL + `in vec3 aP; in vec3 aN; out vec3 vP,vN; out float vB; void main(){ vec2 p=aP.xy; vec2 a=ORIG+20., b=ORIG+SIZE-20.; vec2 q=clamp(p,a,b); float d=length(p-q); float hc=visina(q); float k=smoothstep(0.,5200.,d); float y=mix(hc,aP.z,k); if(d<1.) y-=60.; vP=vec3(p.x,y,p.y); vN=normalize(mix(vec3(0.,1.,0.),aN,k)); vB=k; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const FAR_FS = GL + `in vec3 vP,vN; in float vB; out vec4 fC; void main(){ if(uKlip>.5&&vP.y<uVodaY) discard; if(uRez>.01&&rezQ(vP.xz)>-10.&&abs(vP.z+1200.)<9000.&&vP.x>6200.) discard;
  vec2 p=vP.xz; vec4 n=texture(tN,p/2300.), m=texture(tN,p/520.); vec4 d=texture(tD,p/2300.)*2.-1.; float alt=vP.y/VE+400.;
  vec3 su=mix(vec3(.022,.034,.014),vec3(.042,.054,.021),m.r), tr=mix(vec3(.078,.098,.038),vec3(.118,.124,.054),m.g); float f=smoothstep(.34,.60,n.r*.55+n.g*.25+.17+uDivlje*.25+(m.r-.5)*.35-smoothstep(1500.,1850.,alt)*.8); f*=mix(1.,.35,uStepa);
  vec3 c=mix(mix(tr,vec3(.25,.22,.13),uStepa),su,f); c=mix(c,vec3(.34,.33,.30),smoothstep(1700.,2050.,alt+(m.r-.5)*300.)*.7); c=mix(c,vec3(.36,.32,.25),uGolo*(1.-vB)*.8);
  float sn=max(uSnijeg*smoothstep(.35,.6,(alt-600.)/700.+(m.r-.5)*.5),smoothstep(1750.,2050.,alt+(m.r-.5)*400.)*.35*uStepa); c=mix(c,vec3(.56,.60,.66),sn);
  vec3 N=normalize(vN+vec3(-d.b,0.,-d.a)*.38); float nl=max(dot(N,uSun),0.); c*=uSunCol*nl*oblakSj(p*.5)+uAmb*(.6+.4*N.y); if(uXray>.01) c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.16,.21,.22),uXray*.9); fC=vec4(ton(zrak(c,vP)),1.); }`;

/* ---------- nebo ---------- */
const NEB_VS = GL + `in vec3 position; out vec3 vD; void main(){ vD=position; vec4 q=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=q.xyww; }`;
const NEB_FS = GL + `in vec3 vD; out vec4 fC; void main(){ vec3 d=normalize(vD); vec3 c=nebo(d); float s=max(dot(d,uSun),0.); c+=uSunCol*smoothstep(.99990,.99997,s)*16.+uSunCol*smoothstep(.9975,1.,s)*.35;
  if(d.y>.004){ vec2 q=d.xz/(d.y+.09); vec2 w=uT*vec2(.0016,.0006); float a=texture(tN,q*.082+w).r, b=texture(tN,q*.27+w*1.7+.37).g, e=texture(tN,q*.9+w*2.3).r; float n=a*.60+b*.28+e*.12; float pr=mix(.64,.45,uOblaci); float o=smoothstep(pr,pr+.20,n); o*=o*(1.5-.5*o); float gu=smoothstep(pr+.05,pr+.30,n);
    float dl=texture(tN,(q+normalize(uSun.xz+1e-4)*.42)*.082+w).r*.60+b*.28+e*.12; float ru=clamp((n-dl)*5.+.5,0.,1.); vec3 oc=mix(uSunCol*.33+uAmb*.62,uAmb*.55+uHor*.16,gu*.75); oc+=uSunCol*(ru*.16+pow(s,14.)*.5*(1.-gu)); float hz=smoothstep(.0,.16,d.y); c=mix(c,oc,o*hz*.92); }
  if(uNoc>.01&&d.y>.0){ vec2 q=vec2(atan(d.z,d.x)*38.,d.y*52./(.35+d.y)); vec2 i=floor(q), f=fract(q)-.5; float h=h21(i+7.); vec2 o=(vec2(h21(i+3.),h21(i+11.))-.5)*.7; float r=length((f-o)*vec2(max(.25,sqrt(1.-d.y*d.y)),1.)); c+=vec3(.9,.95,1.)*smoothstep(.93,.99,h)*exp(-r*r*900.)*(.6+.4*sin(uT*2.+h*60.))*uNoc*smoothstep(.02,.2,d.y)*2.2*step(c.r,.6); }
  if(uXray>.01) c=mix(c,c*vec3(.10,.13,.15),uXray*.9);
  fC=vec4(ton(c),1.); }`;

/* ---------- jezero ---------- */
const VOD_VS = GL + `in vec2 aXZ; out vec3 vP; out vec4 vQ; uniform mat4 uZrc; void main(){ vP=vec3(aXZ.x,uVodaY,aXZ.y); vQ=uZrc*vec4(vP,1.); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const VOD_FS = GL + `in vec3 vP; in vec4 vQ; out vec4 fC; uniform sampler2D tR; uniform float uIma; void main(){ vec2 p=vP.xz; float ud=length(vP-cameraPosition); vec3 V=(cameraPosition-vP)/ud;
  vec2 g=(texture(tD,p/47.+uT*vec2(.021,.013)).rg-.5)*.20+(texture(tD,p/173.-uT*vec2(.007,.011)).rg-.5)*.16+(texture(tD,p/19.+uT*vec2(-.03,.04)).rg-.5)*.12*exp(-ud/700.); g*=.22+.78*exp(-ud/3000.);
  vec3 N=normalize(vec3(-g.x,1.,-g.y)); float F=.02+.98*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; vec3 rf=nebo(R);
  if(uIma>.5){ vec2 u=vQ.xy/vQ.w*.5+.5+N.xz*vec2(.16,.09); vec4 t=texture(tR,clamp(u,.002,.998)); rf=t.rgb*t.rgb*4.; }
  vec2 q=clamp(p,ORIG+20.,ORIG+SIZE-20.); float un=1.-smoothstep(0.,200.,length(p-q)); float dub=mix(60.,uVodaY-visina(q),un); vec3 a=vec3(.060,.165,.135), b=vec3(.010,.050,.052); float os=oblakSj(p); vec3 c=mix(a,b,1.-exp(-max(dub,0.)/22.))*(uAmb*1.1+uSunCol*.42*max(uSun.y,.1)*os);
  c=mix(c,rf,F); float s=max(dot(R,uSun),0.); c+=uSunCol*(pow(s,900.)*3.2+pow(s,140.)*.17)*os; float al=clamp(1.-exp(-max(dub,0.)/3.2),0.,1.); al=max(al,F*step(0.,dub)); float pj=smoothstep(3.,.4,dub)*smoothstep(-.4,.3,dub)*(.35+.65*texture(tN,p/23.+uT*.02).b); c=mix(c,vec3(.75)*(uAmb+uSunCol*.4),pj*.35*un); fC=vec4(ton(zrak(c,vP)),al*uVodaA); }`;

/* ---------- drveće ---------- */
const DRV_VS = GL + `uniform vec2 uVrh; uniform float uTvrd; in vec2 aUg; in vec2 aPoz; in vec4 aR; uniform float uStablo,uDrvU; out vec2 vU; out vec3 vP; out vec4 vB; out float vSj,vZ; out vec3 vD,vG;
void main(){ vec2 p=aPoz, uv=(p-ORIG)/SIZE; vec4 A=textureLod(tA,uv,0.), B=textureLod(tB,uv,0.); float rj=A.r*127.5-20.-uRijeka; float f=gustina(A.a,B.a,gradski(B.g,p),rj,p); f*=smoothstep(3.,10.,rj);
  f*=1.-(1.-smoothstep(4.,16.,A.g*127.5-20.))*step(1990.,uGodina); f*=1.-(1.-smoothstep(9.,17.,A.b*127.5-20.))*step(1880.,uGodina); float v=smoothstep(aR.x*.97-.05,aR.x*.97+.05,f*1.04-.02)*step(.012,f)*mix(1.,smoothstep(62.,96.,length(p-uVrh)),uTvrd);
  if(uIskop>.01) for(int i=0;i<10;i++){ vec4 s=uSonde[i]; if(s.z<1.) continue; vec2 q=vec2(p.x,-p.y)-s.xy; float ca=cos(uSondeA[i]),sa=sin(uSondeA[i]); q=abs(vec2(q.x*ca+q.y*sa,-q.x*sa+q.y*ca))-s.zw; if(max(q.x,q.y)<25.) v*=1.-uIskop; }
  if(uKrc>.01){ float cc=max(B.r,textureLod(tC,uv,0.).r); v*=1.-step(aR.y*.93+.03,krci(p))*smoothstep(.10,.30,cc); } float hh=visina(p); if(uHip>.5&&cameraPosition.y-hh<34.) v*=smoothstep(9.,17.,length(p-cameraPosition.xz)); if(uVodaA>.5&&hh<uVodaY+1.) v=0.;
  vec3 c=vec3(p.x,hh-1.2,p.y); float ud=length(c-cameraPosition); if(v<.03||ud>uDrvU){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float cp=texture(tN,p/900.+.7).r; bool cr=aR.w<mix(.02+.62*smoothstep(.60,.68,cp),1.,uCrn); float h=mix(13.,22.,aR.y)*uStablo*(.35+.65*v)*(cr?1.18:1.); float w=h*(cr?.56:mix(1.02,1.42,aR.z)); vec3 de=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), go=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec3 up=normalize(mix(vec3(0.,1.,0.),go,.5));
  vP=c+de*(aUg.x-.5)*w+up*aUg.y*h; vD=de; vG=up; float ob=cr?3.:floor(fract(aR.y*7.3+aR.x*3.1)*2.999); float zr=fract(aR.z*11.)>.5?1.:0.; vU=vec2((ob+mix(.004,.996,mix(aUg.x,1.-aUg.x,zr)))*.25,aUg.y); vZ=zr; vB=vec4(aR.yz,cr?1.:0.,f); vSj=textureLod(tL,uv,0.).b; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const DRV_FS = GL + `in vec2 vU; in vec3 vP; in vec4 vB; in float vSj,vZ; in vec3 vD,vG; out vec4 fC; uniform sampler2D tS; void main(){ if(uKlip>.5&&vP.y<uVodaY) discard; vec4 t=texture(tS,vU); if(t.a<.42) discard;
  vec3 naz=cross(vD,vG); vec2 n=(t.rg*2.-1.); if(vZ>.5) n.x=-n.x; vec3 N=normalize(vD*n.x+vG*(n.y+.35)+naz*sqrt(max(0.,1.-dot(n,n))));
  vec4 sk=texture(tN,vP.xz/760.); vec3 a=mix(vec3(.026,.042,.014),vec3(.060,.076,.024),vB.x*.55+sk.r*.45); a=mix(a,vec3(.082,.080,.030),smoothstep(.70,1.05,vB.y*.6+sk.g*.55)*.6); a=mix(a,vec3(.034,.066,.018)*(.75+.6*vB.x),uTropi*.7); if(vB.z>.5) a=mix(vec3(.014,.028,.016),vec3(.030,.047,.023),vB.x); a=mix(a,vec3(.5,.54,.58),uSnijeg*smoothstep(.45,.95,t.b)*.55);
  float vi=smoothstep(.02,.75,vU.y); float nl=max(dot(N,uSun)*.88+.12,0.); float os=oblakSj(vP.xz); vec3 c=a*(uSunCol*nl*vSj*os*(.40+.95*t.b)*mix(.40,1.,vi)+uAmb*(.55+.45*N.y)*mix(.34,1.05,vi)*(.5+.6*t.b));
  c+=a*uSunCol*.45*pow(max(dot(normalize(vP-cameraPosition),uSun),0.),4.)*vSj*vi; if(uXray>.01){ float l=dot(c,vec3(.3,.55,.15)); c=mix(c,vec3(l)*vec3(.16,.21,.22),uXray*.9);} fC=vec4(ton(zrak(c,vP)),1.); }`;

const SJE_FS = GL + `in float vA; out vec4 fC; void main(){ if(vA<.01) discard; fC=vec4(.010,.014,.022,vA); }`;
const SJD_FS = GL + `in float vA; in vec2 vK2,vW; out vec4 fC; void main(){ if(texture(tA,(vW-ORIG)/SIZE).r*127.5-20.-uRijeka<.5) discard; float r=dot(vK2,vK2); r+=(texture(tN,vW/13.).r-.5)*1.1+(texture(tN,vW/3.7).b-.5)*.75; if(r>1.||vA<.01) discard; fC=vec4(.010,.014,.022,vA); }`;
const SJD_VS = GL + `uniform vec2 uVrh; uniform float uTvrd; in vec2 aUg; in vec2 aPoz; in vec4 aR; uniform float uStablo,uDrvU; out float vA; out vec2 vK2,vW;
void main(){ vec2 p=aPoz, uv=(p-ORIG)/SIZE; vec4 A=textureLod(tA,uv,0.), B=textureLod(tB,uv,0.); vec3 c=vec3(p.x,visina(p),p.y); float ud=length(c-cameraPosition); float rj=A.r*127.5-20.-uRijeka; float f=gustina(A.a,B.a,gradski(B.g,p),rj,p)*smoothstep(3.,10.,rj); float v=smoothstep(aR.x*.97-.05,aR.x*.97+.05,f*1.04-.02)*step(.012,f)*mix(1.,smoothstep(62.,96.,length(p-uVrh)),uTvrd); if(uKrc>.01){ float cc=max(B.r,textureLod(tC,uv,0.).r); v*=1.-step(aR.y*.93+.03,krci(p))*smoothstep(.10,.30,cc); } float sj=textureLod(tL,uv,0.).b; if(uRez>.01&&rezQ(p)>-75.) v=0.; if(uIskop>.01) for(int i=0;i<10;i++){ vec4 s=uSonde[i]; if(s.z<1.) continue; vec2 q=abs(vec2(p.x,-p.y)-s.xy)-s.zw; if(max(q.x,q.y)<74.) v*=1.-uIskop; }
  if(v<.05||ud>3600.||sj<.05||(uVodaA>.5&&c.y<uVodaY+1.)||uXray>.6){ gl_Position=vec4(2.,2.,2.,1.); return; } float h=mix(13.,22.,aR.y)*uStablo*(.35+.65*v), w=h*mix(.50,.70,aR.z); vec2 sd=normalize(-uSun.xz), so=vec2(-sd.y,sd.x); float du=min(h*.62*length(uSun.xz)/max(uSun.y,.08),h*2.6); vec2 k=(aUg*2.-1.)*1.18; vK2=k; vec2 q=p+sd*(du*.55+k.x*(w*.78+du*.42))+so*k.y*w*.78; vW=q; vA=.50*sj*(1.-smoothstep(1800.,3500.,ud))*smoothstep(0.,.3,v); gl_Position=projectionMatrix*viewMatrix*vec4(q.x,visina(q)+mix(.12,1.1,smoothstep(12.,110.,ud)),q.y,1.); }`;
/* ---------- kuće ---------- */
const KUC_VS = GL + `in vec3 aV,aNo; in float aDio; in vec4 aI,aJ; uniform float uNeolit,uSrednji,uKrov; out vec3 vP,vN,vL; out vec4 vK; out float vSj;
void main(){ float vr=aJ.w; float g=vr<.5?uNeolit:vr>2.5?uSrednji:smoothstep(aI.w,aI.w+7.,uGodina); if(vr>.5&&vr<2.5&&uGodina<1400.) g=0.; vec2 uv=(aI.xy-ORIG)/SIZE; if(g<.02||(uHip>.01)){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec3 s=vec3(aJ.x,aJ.z*(.15+.85*g),aJ.y); vec3 v=aV*s; float c=cos(aI.z),n=sin(aI.z); vec3 q=vec3(v.x*c-v.z*n,v.y,v.x*n+v.z*c); vec3 no=aNo/s; no=normalize(vec3(no.x*c-no.z*n,no.y,no.x*n+no.z*c)); vP=vec3(aI.x+q.x,visina(aI.xy)+q.y,aI.y+q.z); vN=no; vL=vec3(aV.x*aJ.x,aV.y*aJ.z,aV.z*aJ.y); vK=vec4(vr,aDio,h21(aI.xy*.013),h21(aI.yx*.017+3.)); vSj=textureLod(tL,uv,0.).b; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const KUC_FS = GL + `in vec3 vP,vN,vL; in vec4 vK; in float vSj; out vec4 fC; uniform float uKrov; void main(){ vec3 a; float r=vK.z,q=vK.w; float bl=exp(-length(vP-cameraPosition)/700.); vec3 N=normalize(vN);
  if(vK.y>.5){ vec3 cr=mix(vec3(.36,.115,.052),vec3(.50,.20,.095),q); cr=mix(cr,vec3(.27,.10,.06),step(.8,r)); vec3 sd=mix(vec3(.115,.092,.07),vec3(.19,.16,.125),q); vec3 sl=mix(vec3(.30,.235,.115),vec3(.40,.32,.17),q); a=vK.x<.5||vK.x>2.5?mix(sl,sd,vK.x>2.5?.55:0.):vK.x>1.5?mix(vec3(.30,.30,.30),vec3(.42,.40,.37),q):(r<uKrov?cr:sd); a*=.86+.28*mix(.5,step(.5,fract(vL.y*1.6)),bl); }
  else { vec3 zm=mix(vec3(.56,.53,.47),vec3(.72,.69,.62),q); if(uGodina>1950.&&vK.x>.5&&vK.x<2.5){ zm=r<.2?vec3(.62,.50,.33):r<.32?vec3(.52,.36,.26):r<.42?vec3(.50,.52,.50):zm; } if(vK.x<.5) zm=mix(vec3(.30,.215,.125),vec3(.40,.30,.185),q); if(vK.x>2.5) zm=vL.y<2.2?vec3(.36,.335,.29):vec3(.24,.165,.10); a=zm; float du=abs(N.x*cos(0.)+0.)>2.?0.:0.; vec2 w=vec2(vL.x+vL.z,vL.y); vec2 fw=fract(w/vec2(2.9,2.8)); float pr=step(.33,fw.x)*step(fw.x,.67)*step(.34,fw.y)*step(fw.y,.80)*step(.3,vL.y); a=mix(a,vec3(.055,.06,.07),pr*(vK.x<.5?0.:.86)*mix(.35,1.,bl)); a*=mix(.62,1.,smoothstep(-1.,2.5,vL.y)); }
  float nl=max(dot(N,uSun),0.); vec3 c=a*(uSunCol*nl*vSj*oblakSj(vP.xz)+uAmb*(.62+.38*N.y)); if(uXray>.01) c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.16,.21,.22),uXray*.9); fC=vec4(ton(zrak(c,vP)),1.); }`;

const SJK_VS = KUC_VS.replace('out vec3 vP,vN,vL; out vec4 vK; out float vSj;','vec3 vP,vN,vL; vec4 vK; float vSj; out float vA;').replace(/gl_Position=projectionMatrix\*viewMatrix\*vec4\(vP,1\.\); \}$/,'float g0=visina(aI.xy); vec2 qq=vP.xz-uSun.xz/max(uSun.y,.16)*max(vP.y-g0,0.); vA=.56*vSj*(1.-smoothstep(3200.,5200.,length(vP-cameraPosition)))*(1.-uXray); gl_Position=projectionMatrix*viewMatrix*vec4(qq.x,visina(qq)+.9,qq.y,1.); }');
/* ---------- tvrđava, crkva, džamije, most ---------- */
const OBJ_VS = GL + `in vec3 aV,aNo; in vec2 aS; in vec3 aM; uniform float uTvrd,uRus,uCrkva,uMost; out vec3 vP,vN,vL; out float vM; out float vSj; void main(){ float g=aM.y<.5?uTvrd:aM.y<1.5?uCrkva:aM.y<2.5?smoothstep(aM.z,aM.z+7.,uGodina):uMost; if(g<.02||uHip>.01){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float y=aV.y; if(aM.y<.5&&uRus>.01){ float v=.9+4.6*pow(h21(floor(aV.xz/5.)+2.),2.); y=min(y,mix(60.,v,uRus)); } float b=visina(aS); y=y<0.?y:y*g; vP=vec3(aV.x,b+y,aV.z); vN=aNo; vL=aV; vM=aM.x; vSj=textureLod(tL,(aS-ORIG)/SIZE,0.).b; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const OBJ_FS = GL + `in vec3 vP,vN,vL; in float vM,vSj; out vec4 fC; void main(){ vec3 N=normalize(vN),a; vec4 n=texture(tN,vec2(vL.x+vL.z,vL.y)/7.); float bl=exp(-length(vP-cameraPosition)/900.);
  if(vM<.5){ vec2 q=vec2(abs(N.x)>.7?vL.z:vL.x,vL.y)/vec2(1.7,.85); q.x+=.5*mod(floor(q.y),2.); vec2 f=abs(fract(q)-.5); float fu=smoothstep(.42,.49,max(f.x,f.y)); a=mix(vec3(.225,.200,.162),vec3(.365,.332,.275),h21(floor(q))); a*=.72+.55*n.b; a=mix(a,a*.42,fu*bl); }
  else if(vM<1.5) a=vec3(.155,.115,.08)*(.7+.6*n.b); else if(vM<2.5) a=vec3(.66,.64,.585)*(.85+.3*n.b); else if(vM<3.5) a=vec3(.30,.335,.345); else if(vM<4.5) a=vec3(.42,.15,.075)*(.8+.4*n.b); else a=vec3(.05,.045,.04);
  float nl=max(dot(N,uSun),0.); vec3 c=a*(uSunCol*nl*vSj*oblakSj(vP.xz)+uAmb*(.62+.38*N.y)); if(uXray>.01) c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.16,.21,.22),uXray*.9); fC=vec4(ton(zrak(c,vP)),1.); }`;

const SJO_VS = OBJ_VS.replace('out vec3 vP,vN,vL; out float vM; out float vSj;','vec3 vP,vN,vL; float vM; float vSj; out float vA;').replace(/gl_Position=projectionMatrix\*viewMatrix\*vec4\(vP,1\.\); \}$/,'vec2 q=vP.xz-uSun.xz/max(uSun.y,.16)*max(vP.y-b,0.); vA=.56*(1.-smoothstep(3200.,5200.,length(vP-cameraPosition)))*(1.-uXray); gl_Position=projectionMatrix*viewMatrix*vec4(q.x,visina(q)+1.2,q.y,1.); }');
/* ---------- tuneli (svijetle kroz teren) i dim ---------- */
const TUN_VS = GL + `in vec3 aV; in vec4 aC; uniform float uTa,uTb,uPx; out vec4 vC; void main(){ vec4 a=projectionMatrix*viewMatrix*vec4(aV,1.); vC=aC; gl_Position=a; }`;
const TUN_FS = GL + `in vec4 vC; out vec4 fC; uniform float uTa,uTb; void main(){ float s=vC.z<.5?uTa:uTb; if(s<.01) discard; float r=abs(vC.y); float j=exp(-r*r*7.)*.95+exp(-r*r*1.6)*.22; float pu=.72+.28*sin(vC.x*.012-uT*2.2); float ot=smoothstep(0.,1.,s*1.6-vC.w); vec3 c=mix(vec3(1.,.72,.34),vec3(1.,.93,.78),exp(-r*r*20.)); fC=vec4(c,j*pu*ot*(1.-smoothstep(.8,1.,r))); }`;
const VOZ_VS = GL + `in vec3 aV,aNo; in vec2 aO; uniform vec4 uVoz; uniform float uVozV; out vec3 vP,vN; out float vM; out float vSj; void main(){ vec2 d=uVoz.zw, b=vec2(-d.y,d.x); vec3 v=aV*1.5; vec2 p=uVoz.xy+d*(v.x-aO.x*1.5)+b*v.z; if(uVozV<.02||uXray>.5){ gl_Position=vec4(2.,2.,2.,1.); return; } vP=vec3(p.x,visina(p)+.6+v.y*uVozV,p.y); vN=vec3(aNo.x*d.x+aNo.z*b.x,aNo.y,aNo.x*d.y+aNo.z*b.y); vM=aO.y; vSj=textureLod(tL,(p-ORIG)/SIZE,0.).b; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const VOZ_FS = GL + `in vec3 vP,vN; in float vM,vSj; out vec4 fC; void main(){ vec3 N=normalize(vN); vec3 a=vM<.5?vec3(.030,.031,.034):vM<1.5?vec3(.16,.055,.035):vec3(.10,.095,.085); vec3 c=a*(uSunCol*max(dot(N,uSun),0.)*vSj*oblakSj(vP.xz)+uAmb*(.62+.38*N.y)); fC=vec4(ton(zrak(c,vP)),1.); }`;
const DIM_VS = GL + `uniform vec4 uVoz; in vec2 aUg; in vec4 aI; in vec2 aJ; uniform float uDim[4]; out vec2 vU; out float vA,vO; out vec3 vP; void main(){ int k=int(aJ.x+.5); float j=uDim[k]; if(j<.02){ gl_Position=vec4(2.,2.,2.,1.); return; } float f=fract(uT*.07+aI.w); float r=mix(3.,aI.z*.55,sqrt(f)); vec2 iz=k==3?uVoz.xy+uVoz.zw*5.-uVoz.zw*f*300.:aI.xy; vec3 c=vec3(iz.x,visina(iz)+7.+f*aI.z,iz.y)+vec3(f*f*aI.z*.55+sin(uT*.3+aI.w*30.)*2.,0.,f*f*aI.z*.2); vec3 de=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), go=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vP=c+(de*(aUg.x-.5)+go*(aUg.y-.5))*r*2.; vU=aUg; vO=aI.w*7.; vA=j*smoothstep(0.,.08,f)*(1.-f)*(1.-f)*aJ.y; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const DIM_FS = GL + `in vec2 vU; in float vA,vO; in vec3 vP; out vec4 fC; void main(){ float r=length(vU-.5)*2.; float n=texture(tN,vU*.20+vO+uT*.004).r; float a=smoothstep(1.,.1,r+(n-.5)*1.1)*smoothstep(1.,.8,r)*vA*.42; vec3 c=vec3(.62)*(uAmb*.9+uSunCol*.38); fC=vec4(ton(zrak(c,vP)),a); }`;

/* ================================================================== */
const Scena = { VE, Y, spremna: false };
window.Scena = Scena;

Scena.init = async function (platno, opc) {
  opc = opc || {}; const jav = opc.napredak || (() => {});
  const P = window.PODACI, korak = () => new Promise(r => setTimeout(r, 0));
  const ren = new THREE.WebGLRenderer({ canvas: platno, antialias: opc.kvalitet > 0, powerPreference: 'high-performance', alpha: false });
  if (!ren.capabilities.isWebGL2) throw new Error('WebGL2');
  ren.autoClear = false; Scena.ren = ren; const kv = opc.kvalitet;
  jav(.1); await korak();
  /* visine */
  const vb = await raspakuj(P.visine), M = N * N, danas = new Float32Array(M), q = new Int32Array(M);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    let r = vb[i] | vb[i + M] << 8; if (r > 32767) r -= 65536;
    const p = y && x ? q[i - 1] + q[i - N] - q[i - N - 1] : x ? q[i - 1] : y ? q[i - N] : 0; q[i] = p + r; danas[i] = 380 + q[i] / 10;
  }
  const mk = await raspakuj(P.maske), kb = await raspakuj(P.kuce); jav(.25); await korak();
  const sum1 = perlin(5), sum2 = perlin(17);
  const fbm = (f, x, y, o) => { let a = 1, s = 0, t = 0; for (let k = 0; k < o; k++) { s += a * f(x, y); t += a; a *= .5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; } return s / t; };
  /* zaravan prije usijecanja: zaglađeni omotač današnjih vrhova */
  const B = 80, K = 8, mx = new Float32Array(B * B), mn = new Float32Array(B * B);
  for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { let a = 0, b = 9e9; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const h = danas[(y * K + j) * N + x * K + i]; if (h > a) a = h; if (h < b) b = h; } mx[y * B + x] = a; mn[y * B + x] = b; }
  const filt = (src, R, f) => { let a = src; for (const o of [1, B]) { const d = new Float32Array(B * B); for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { let v = null; for (let k = -R; k <= R; k++) { const X = o === 1 ? clamp(x + k, 0, B - 1) : x, Yy = o === 1 ? y : clamp(y + k, 0, B - 1); v = f(v, a[Yy * B + X], k); } d[y * B + x] = v.t !== undefined ? v.s / v.t : v; } a = d; } return a; };
  const maxf = (v, x) => v === null ? x : Math.max(v, x), minf = (v, x) => v === null ? x : Math.min(v, x), gauss = s => (v, x, k) => { v = v || { s: 0, t: 0 }; const w = Math.exp(-k * k / (2 * s * s)); v.s += x * w; v.t += w; return v; };
  const env = filt(filt(mx, 6, maxf), 14, gauss(5)), dno = filt(filt(mn, 7, minf), 12, gauss(5));
  const bspl = (a, x, y) => { x = clamp(x, 0, B - 1); y = clamp(y, 0, B - 1); const X = Math.floor(x), Yy = Math.floor(y), u = x - X, v = y - Yy; const w = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]; const wx = w(u), wy = w(v); let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += wx[i] * wy[j] * a[clamp(Yy + j - 1, 0, B - 1) * B + clamp(X + i - 1, 0, B - 1)]; return s; };
  const ploca = new Float32Array(M), tau = new Float32Array(M), jez = new Float32Array(M), sprud = new Float32Array(M), pir = new Float32Array(M).fill(1e5), rez = new Uint8Array(M), pid = new Uint8Array(M), pal = new Float32Array(M), ploc = new Float32Array(M);
  const PIRA = Scena.PIRA = [ // e, n, vrh, osnova, nagib strane, visina stepenika
    { e: 0, n: 0, v: 764, o: 546, a: 30, m: 42 }, { e: 1920, n: -495, v: 658, o: 470, a: 30, m: 26 }, { e: 344, n: -2310, v: 568, o: 480, a: 30, m: 24 }, { e: 440, n: -487, v: 652, o: 500, a: 31, m: 24 }, { e: 997, n: -1395, v: 631, o: 490, a: 36, m: 24 }];
  for (const p of PIRA) p.t = Math.tan(p.a * Math.PI / 180);
  for (let y = 0, i = 0; y < N; y++) { const nn = 7600 - (y + .5) * CELL; for (let x = 0; x < N; x++, i++) { const e = ORX + (x + .5) * CELL;
    const s = fbm(sum1, e / 900, nn / 900, 4); ploca[i] = Math.max(bspl(env, (x + .5) / K - .5, (y + .5) / K - .5) + 22 + s * 26, danas[i] + 6);
    const d0 = bspl(dno, (x + .5) / K - .5, (y + .5) / K - .5); tau[i] = clamp((danas[i] - d0) / Math.max(60, ploca[i] - d0) * .86 + (s * .5 + .5) * .14, 0, 1);
    const dd = (e + nn - 1200) * .7071, ob = dd > 0 ? ss(4300, 8200, dd + s * 1500) : ss(3300, 7600, -dd + s * 1500); jez[i] = 636 + ob * 190 + s * 22;
    const u = (e * .82 + nn * .57), v = (-e * .57 + nn * .82), r = 1 - Math.abs(fbm(sum2, u / 1500, v / 330 + sum1(u / 1400, v / 1400) * 1.5, 4)) * 2.1; sprud[i] = 703.4 - ss(.55, .93, r) * 7.5 + fbm(sum1, e / 210, nn / 210, 2) * 2.4;
    { let un = -1, va = 1e5; for (let k = 0; k < 5; k++) { const p = PIRA[k], w = (p.v - p.o) / p.t, ae = Math.abs(e - p.e), an = Math.abs(nn - p.n), m = Math.max(ae, an), R = w + p.m + 3; if (m < R) un = Math.max(un, p.o - 1.4); else { const d = Math.hypot(Math.max(ae - R, 0), Math.max(an - R, 0)); va = Math.min(va, p.o - 1.4 + d * .35 + d * d * 7.4e-4 + s * Math.min(d, 120) * .12); } if (m < w && p.v - m * p.t > pal[i]) { pal[i] = p.v - m * p.t; pid[i] = k + 1; } }
      pir[i] = Math.min(danas[i], un > 0 ? un : va); if (e > -760 && e < -418 && nn > -190 && nn < 230) { const du = Math.max(-575 - e, -120 - nn, nn - 160, 0); pir[i] = Math.min(pir[i], 545.7 + du * 1.02 + s * Math.min(du, 60) * .25); } ploc[i] = un > 0 ? un : 1e5; }
    rez[i] = e > 30 && Math.abs(nn - 150) < 2700 ? 1 : 0; } }
  for (let r = 0; r < 2; r++) { const o = pir.slice(); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (o[i] > danas[i] - .4 && o[i - 1] > danas[i - 1] - .4 && o[i + 1] > danas[i + 1] - .4) continue; const e = ORX + (x + .5) * CELL, nn = 7600 - (y + .5) * CELL; if (e > -780 && e < -400 && nn > -210 && nn < 250) continue; pir[i] = Math.min(ploc[i], (o[i] * 4 + (o[i - 1] + o[i + 1] + o[i - N] + o[i + N]) * 2 + o[i - N - 1] + o[i - N + 1] + o[i + N - 1] + o[i + N + 1]) / 16); } }
  jav(.45); await korak();
  const ST = { n: N, cell: CELL, VE, danas, ploca, tau, jez, sprud, pir, rez, pid, pal };
  Scena.H = new Float32Array(M); let H2 = new Float32Array(M), L1 = new Uint8Array(M * 4), L2 = new Uint8Array(M * 4);
  Scena.visina = (e, n) => { const x = clamp((e - ORX) / CELL - .5, 0, N - 1.001), y = clamp((-n - ORZ) / CELL - .5, 0, N - 1.001), i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * N + i, H = Scena.H; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + N] * (1 - u) + H[k + N + 1] * u) * v; };
  /* teksture */
  const T = (d, w, h, f, t, opt) => { const x = new THREE.DataTexture(d, w, h, f, t); x.minFilter = x.magFilter = THREE.LinearFilter; Object.assign(x, opt || {}); x.needsUpdate = true; return x; };
  const tH = T(Scena.H, N, N, THREE.RedFormat, THREE.FloatType, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); tH.internalFormat = 'R32F';
  const tL = T(L1, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  /* maske: udaljenost od rijeke, puta, pruge; šuma, naselje, polja, ravan */
  const G = 1280, ga = new Uint8Array(G * G * 4), sdf = [new Float32Array(G * G).fill(200), new Float32Array(G * G).fill(200), new Float32Array(G * G).fill(200)];
  const glatko = l => { const o = []; for (let i = 0; i < l.length - 1; i++) { const a = l[Math.max(0, i - 1)], b = l[i], c = l[i + 1], d = l[Math.min(l.length - 1, i + 2)]; for (let k = 0; k < 6; k++) { const t = k / 6, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } o.push(l[l.length - 1]); return o; };
  const crt = (F, l, w) => { l = glatko(l); const c = SIZE / G; for (let i = 0; i < l.length - 1; i++) { const [ax, an] = l[i], [bx, bn] = l[i + 1], ay = -an, by = -bn, dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy || 1, R = 108 + w; const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - ORX) / c)), x1 = Math.min(G - 1, Math.ceil((Math.max(ax, bx) + R - ORX) / c)), y0 = Math.max(0, Math.floor((Math.min(ay, by) - R - ORZ) / c)), y1 = Math.min(G - 1, Math.ceil((Math.max(ay, by) + R - ORZ) / c)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = ORX + (x + .5) * c - ax, Yy = ORZ + (y + .5) * c - ay, t = clamp((X * dx + Yy * dy) / q, 0, 1), d = Math.hypot(X - t * dx, Yy - t * dy) - w, k = y * G + x; if (d < F[k]) F[k] = d; } } };
  crt(sdf[0], P.bosna, 23); crt(sdf[0], P.fojnica, 14); crt(sdf[0], P.stavnja, 9); crt(sdf[1], P.autoput, 12.5); crt(sdf[1], P.cesta, 5); crt(sdf[1], P.put, 4.6); crt(sdf[2], P.pruga, 3);
  Scena.pruga = glatko(P.pruga);
  const Q = 320 * 320, m8 = (c, x, y) => { x = clamp(x, 0, 318.999); y = clamp(y, 0, 318.999); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = c * Q + j * 320 + i; return (mk[k] * (1 - u) + mk[k + 1] * u) * (1 - v) + (mk[k + 320] * (1 - u) + mk[k + 321] * u) * v; };
  for (let y = 0, i = 0; y < G; y++) for (let x = 0; x < G; x++, i++) { ga[i * 4] = clamp((sdf[0][i] + 20) * 2, 0, 255); ga[i * 4 + 1] = clamp((sdf[1][i] + 20) * 2, 0, 255); ga[i * 4 + 2] = clamp((sdf[2][i] + 20) * 2, 0, 255); ga[i * 4 + 3] = m8(0, x / 4 - .375, y / 4 - .375); }
  const gb = new Uint8Array(M * 4); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const e = ORX + (x + .5) * CELL, nn = 7600 - (y + .5) * CELL; let u = 0; for (const p of PIRA) { const m = Math.max(Math.abs(e - p.e), Math.abs(nn - p.n)); u = Math.max(u, ss(p.o - 34, p.o - 4, p.v - m * p.t)); } gb[i * 4] = 255 * u; gb[i * 4 + 1] = m8(1, x / 2 - .25, y / 2 - .25); gb[i * 4 + 2] = m8(2, x / 2 - .25, y / 2 - .25); gb[i * 4 + 3] = m8(3, x / 2 - .25, y / 2 - .25); }
  const tA = T(ga, G, G, THREE.RGBAFormat, THREE.UnsignedByteType), tB = T(gb, N, N, THREE.RGBAFormat, THREE.UnsignedByteType); jav(.6); await korak();
  /* šum i njegovi nagibi */
  const Z = 512, nz = new Uint8Array(Z * Z * 4), nd = new Uint8Array(Z * Z * 4), ch = [0, 1, 2, 3].map(() => new Float32Array(Z * Z)), pf = [perlin(31), perlin(47), perlin(59), perlin(71)];
  const per = [6, 5, 48, 9], okt = [6, 6, 3, 5]; for (let c = 0; c < 4; c++) for (let y = 0, i = 0; y < Z; y++) for (let x = 0; x < Z; x++, i++) { let a = 1, s = 0, t = 0, p = per[c]; for (let o = 0; o < okt[c]; o++) { let v = pf[c](x / Z * p, y / Z * p, p); if (c === 3) v = 1 - Math.abs(v) * 2; s += a * v; t += a; a *= .54; p *= 2; } ch[c][i] = s / t; }
  for (let c = 0; c < 4; c++) { const a = ch[c]; let lo = 9, hi = -9, me = 0; for (const v of a) { me += v; } me /= a.length; let va = 0; for (const v of a) va += (v - me) ** 2; va = Math.sqrt(va / a.length); lo = me - va * 2.6; hi = me + va * 2.6; for (let i = 0; i < a.length; i++) { a[i] = clamp((a[i] - lo) / (hi - lo), 0, 1); nz[i * 4 + c] = a[i] * 255; } }
  for (let y = 0, i = 0; y < Z; y++) for (let x = 0; x < Z; x++, i++) { const X = (x + 1) % Z, X0 = (x + Z - 1) % Z, Yy = (y + 1) % Z, Y0 = (y + Z - 1) % Z, g = (a, k) => clamp(127.5 + a * k * 127.5, 0, 255); nd[i * 4] = g(ch[0][y * Z + X] - ch[0][y * Z + X0], 9); nd[i * 4 + 1] = g(ch[0][Yy * Z + x] - ch[0][Y0 * Z + x], 9); nd[i * 4 + 2] = g(ch[3][y * Z + X] - ch[3][y * Z + X0], 5); nd[i * 4 + 3] = g(ch[3][Yy * Z + x] - ch[3][Y0 * Z + x], 5); }
  const pon = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: Math.min(8, ren.capabilities.getMaxAnisotropy()) };
  const tN = T(nz, Z, Z, THREE.RGBAFormat, THREE.UnsignedByteType, pon), tD = T(nd, Z, Z, THREE.RGBAFormat, THREE.UnsignedByteType, pon); tN.needsUpdate = tD.needsUpdate = true; jav(.75); await korak();
  /* parcele: 1600 m pločica */
  const FZ = 1024, fd = new Uint8Array(FZ * FZ * 4), fr = sluc(99), CC = 7, cel = [...Array(CC * CC)].map(() => ({ x: .15 + .7 * fr(), y: .15 + .7 * fr(), a: fr() * 3.14, w: 15 + 17 * fr(), k: fr() * 1000 }));
  const hs = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let y = 0, i = 0; y < FZ; y++) for (let x = 0; x < FZ; x++, i++) { const wx = x / FZ * CC, wy = y / FZ * CC, cx = Math.floor(wx), cy = Math.floor(wy); let d1 = 9, d2 = 9, c1 = null, ox = 0, oy = 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const c = cel[((cy + j + CC) % CC) * CC + (cx + k + CC) % CC], dx = cx + k + c.x - wx, dy = cy + j + c.y - wy, d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; c1 = c; ox = dx; oy = dy; } else if (d < d2) d2 = d; }
    const X = ox * 1600 / CC, Yy = oy * 1600 / CC, u = X * Math.cos(c1.a) + Yy * Math.sin(c1.a), v = -X * Math.sin(c1.a) + Yy * Math.cos(c1.a), sw = c1.w, st = Math.floor(u / sw), f = u / sw - st, du = 70 + 60 * hs(st, c1.k), sv = Math.floor(v / du + hs(st, 3)), fv = v / du + hs(st, 3) - sv; const iv = Math.min(Math.min(f, 1 - f) * sw, Math.min(fv, 1 - fv) * du, (d2 - d1) * 114); fd[i * 4] = 255 * hs(st + sv * 17, c1.k); fd[i * 4 + 1] = clamp(iv * 14, 0, 255); fd[i * 4 + 2] = 127 + 127 * Math.sin(u * 2.4); fd[i * 4 + 3] = 255 * hs(st + 5, c1.k + sv); }
  const tF = T(fd, FZ, FZ, THREE.RGBAFormat, THREE.UnsignedByteType, pon); tF.needsUpdate = true;
  /* krošnje: tri listopadne i jedna četinarska */
  const sw = 256, sh = 256, kk = 256 / 192, SW = sw * 4, sd = new Uint8Array(SW * sh * 4), sz = new Float32Array(SW * sh).fill(-9), sr = sluc(4);
  const mrlja = (cx, cy, r, z, b, ox, mek) => { for (let y = Math.max(0, cy - r | 0); y <= Math.min(sh - 1, cy + r); y++) for (let x = Math.max(1, cx - r | 0); x <= Math.min(sw - 2, cx + r); x++) { const u = (x - cx) / r, v = (y - cy) / r, d = u * u + v * v; if (d > 1 || (d > .5 && sr() < (d - .5) * 1.5)) continue; const zz = z + Math.sqrt(1 - d) * r, i = y * SW + x + ox; if (zz < sz[i]) continue; sz[i] = zz; const j = i * 4, gx = (x - sw / 2) / (sw * .46), gy = (y - sh * .52) / (sh * .46); sd[j] = 127.5 + 127.5 * clamp(u * .62 + gx * mek, -1, 1); sd[j + 1] = 127.5 + 127.5 * clamp(v * .62 + gy * mek, -1, 1); sd[j + 2] = 255 * clamp(b * (.45 + .55 * (v * .5 + .5)) + .12 * sr(), 0, 1); sd[j + 3] = 255; } };
  for (let o = 0; o < 3; o++) { const gr = [...Array(11 + o * 3)].map((_, k) => { const a = k * 2.4 + sr(), r = .26 + .50 * sr(); return [128 + Math.cos(a) * r * 104, 134 + Math.sin(a) * r * (74 + o * 9) + 6, 24 + 20 * sr(), .60 + .40 * sr()]; });
    for (const [gx, gy, gr0, gb0] of gr) for (let k = 0; k < 230; k++) { const a = sr() * 6.283, r = Math.sqrt(sr()) * (sr() < .12 ? 1.18 : 1), x = Math.cos(a) * r, y = Math.sin(a) * r; mrlja(gx + x * gr0, gy + y * gr0 * .84, 2.4 + 3.6 * sr(), Math.sqrt(Math.max(0, 1 - r * r)) * gr0 + sr() * 7, gb0 * (.30 + .70 * sr()), o * sw, .42); }
    for (let y = 0; y < 92; y++) for (let x = 120; x < 135; x++) { const br = 5.5 - y * .02 + (y < 10 ? (10 - y) * .25 : 0); if (Math.abs(x - 127.5) > br) continue; const i = y * SW + x + o * sw; if (sz[i] < -8) { sd[i * 4] = 127 + (x - 127.5) * 13; sd[i * 4 + 1] = 127; sd[i * 4 + 2] = 26 + 14 * sr(); sd[i * 4 + 3] = 255; } } }
  for (let k = 0; k < 2300; k++) { const t = Math.pow(sr(), .85), y = 12 + 236 * t, sl = (t * 13) % 1, w = 100 * Math.pow(1 - t, .85) * (.58 + .42 * (1 - sl)) + 2, x = sr() * 2 - 1; mrlja(128 + x * w, y, 2.2 + 3.4 * sr() * (1 - t * .5), Math.sqrt(1 - x * x) * w * .7, .32 + .62 * sr() * (1 - sl * .4), 3 * sw, .5); }
  for (let i = 0; i < SW * sh; i++) if (!sd[i * 4 + 3]) { sd[i * 4] = 127; sd[i * 4 + 1] = 150; sd[i * 4 + 2] = 110; }
  const tS = T(sd, SW, sh, THREE.RGBAFormat, THREE.UnsignedByteType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }); tS.needsUpdate = true; jav(.85); await korak();

  /* zajednički uniformi */
  const v3 = () => ({ value: new THREE.Vector3() }), f1 = x => ({ value: x || 0 });
  const U = Scena.U = { uT: f1(), uMagla: f1(4e-5), uMaglaH: f1(.0011), uOblaci: f1(.4), uEkspo: f1(1), uLin: f1(), uSun: v3(), uSunCol: v3(), uZenit: v3(), uHor: v3(), uAmb: v3(), tH: { value: tH }, tL: { value: tL }, tA: { value: tA }, tB: { value: tB }, tN: { value: tN }, tD: { value: tD }, tF: { value: tF }, tS: { value: tS }, uSonde: { value: [...Array(10)].map(() => new THREE.Vector4()) }, uSondeA: { value: new Float32Array(10) }, uGr: { value: new Float32Array(5) }, uDim: { value: new Float32Array(4) }, uZrc: { value: new THREE.Matrix4() }, tR: { value: null }, uIma: f1(), uVrh: { value: new THREE.Vector2() }, uVoz: { value: new THREE.Vector4(0, 0, 1, 0) }, uVozV: f1(), uPodB: v3(), tC: { value: null }, uKrc: f1(), uSjj: { value: new THREE.Vector2(0, 1) }, uNoc: f1(), uPodz: f1(), uBak: { value: [...Array(8)].map(() => new THREE.Vector4()) } };
  for (const k of 'uSuma uDivlje uCrn uTropi uStepa uSnijeg uGolo uPolja uGrad uXray uHip uRez uIskop uGradR uGodina uNabor uUsjek uVodaY uKlip uVodaA uRijeka uPutevi uPruga uKrajDet uStablo uDrvU uNeolit uSrednji uKrov uTvrd uRus uCrkva uMost uZat uTa uTb uPx'.split(' ')) U[k] = f1();
  U.uDrvU.value = kv > 1 ? 9000 : kv > 0 ? 7000 : 5200;
  const mat = (vs, fs, o) => new THREE.RawShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: U }, o || {}));
  const sc = Scena.sc = new THREE.Scene(), kam = Scena.kam = new THREE.PerspectiveCamera(40, 1, 9, 160000);
  const dod = (g, m, red) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = red || 0; sc.add(x); return x; };
  const sjena = () => ({ transparent: true, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilZPass: THREE.IncrementStencilOp });
  const BA = THREE.BufferAttribute, IBA = THREE.InstancedBufferAttribute;
  /* teren u 8x8 komada */
  { const kr = kv > 0 ? 1 : 2, d = 80 / kr, a = new Float32Array((d + 1) * (d + 1) * 2), ix = []; for (let y = 0, i = 0; y <= d; y++) for (let x = 0; x <= d; x++) { a[i++] = x * kr * CELL; a[i++] = y * kr * CELL; } for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) { const i = y * (d + 1) + x; ix.push(i, i + d + 1, i + 1, i + 1, i + d + 1, i + d + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('aXZ', new BA(a, 2)); g.setIndex(new BA(new Uint16Array(ix), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(800, 220, 800), 1330); const m = mat(TER_VS, TER_FS);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = new THREE.Mesh(g, m); x.position.set(ORX + 10 + i * 1600, 0, ORZ + 10 + j * 1600); x.updateMatrixWorld(); x.matrixAutoUpdate = false; sc.add(x); } }
  /* daleke planine: stvarni vrhovi oko Visokog, približnih položaja */
  { const VR = [[-35300, -2400, 2112, 9500], [-16500, -19700, 1700, 7500], [-30000, -13000, 1871, 9000], [6500, -30300, 2067, 9000], [7500, -25000, 1510, 6500], [15500, -41900, 2088, 10000], [31600, -28600, 1916, 10000], [22000, -16300, 1627, 6500], [26000, -5200, 1453, 8000], [40000, -5000, 1652, 11000], [19500, 22600, 1349, 9500], [8300, 15900, 1350, 6000], [-6000, 41500, 1297, 9000], [-42000, 33700, 1943, 12000], [-16500, 21500, 1250, 7000], [-10000, -14100, 1380, 5500], [30000, 34000, 1300, 14000]];
    const hf = (e, n) => { let h = 520 + 60 * fbm(sum1, e / 7000, n / 7000, 3), g = 0; for (const [x, y, v, r] of VR) { const k = Math.exp(-Math.pow(Math.hypot(e - x, n - y) / r, 1.45)); g = Math.max(g, k * (v - 560) + g * k * .15); } const os = Math.abs(e + n - 1200) * .7071; g += clamp((os - 9000) / 26000, 0, 1) * 330; const r = 1 - Math.abs(fbm(sum2, e / 5200, n / 5200, 6)) * 2.2; return Math.min(2140, h + g * (.72 + .34 * r) + r * 110 * clamp(g / 300, .25, 1)); };
    const NA = kv > 0 ? 360 : 220, NR = kv > 0 ? 100 : 60, a = [], nn = [], ix = []; for (let j = 0; j <= NR; j++) { const r = 5600 * Math.pow(16.5, Math.pow(j / NR, .92)); for (let i = 0; i <= NA; i++) { const t = i / NA * 6.28319, x = Math.cos(t) * r, z = -1200 + Math.sin(t) * r, d = Math.max(60, r * .012), h = Y(hf(x, -z)), hx = Y(hf(x + d, -z)), hz = Y(hf(x, -z - d)); a.push(x, z, h); const v = new THREE.Vector3(-(hx - h) / d, 1, -(hz - h) / d).normalize(); nn.push(v.x, v.y, v.z); if (i < NA && j < NR) { const k = j * (NA + 1) + i; ix.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('aP', new BA(new Float32Array(a), 3)); g.setAttribute('aN', new BA(new Float32Array(nn), 3)); g.setIndex(ix); dod(g, mat(FAR_VS, FAR_FS, { side: THREE.DoubleSide }), 1); }
  /* nebo */
  { const g = new THREE.SphereGeometry(1, 48, 32); dod(g, mat(NEB_VS, NEB_FS, { side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }), 5); }
  /* jezero */
  { const a = [], ix = [], NA = 96, NR = 40; for (let j = 0; j <= NR; j++) { const r = j ? 200 * Math.pow(420, (j - 1) / (NR - 1)) : 0; for (let i = 0; i <= NA; i++) { const t = i / NA * 6.28319; a.push(Math.cos(t) * r, -1200 + Math.sin(t) * r); if (i < NA && j < NR) { const k = j * (NA + 1) + i; ix.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('aXZ', new BA(new Float32Array(a), 2)); g.setIndex(ix); Scena.voda = dod(g, mat(VOD_VS, VOD_FS, { transparent: true, side: THREE.DoubleSide, depthWrite: false }), 6); }
  /* drveće */
  { const r = sluc(12), rz = kv > 1 ? 22.5 : kv > 0 ? 28 : 38, po = [], ra = []; const sadi = (cx, cz, R, R0, rz) => { for (let z = -R; z < R; z += rz) for (let x = -R; x < R; x += rz) { const X = cx + x + r() * rz, Zz = cz + z + r() * rz, d = Math.hypot(X - cx, Zz - cz); if (d > R || r() < ss(R0, R, d)) continue; const gx = clamp((X - ORX) / 10 | 0, 0, G - 1), gz = clamp((Zz - ORZ) / 10 | 0, 0, G - 1); if (sdf[0][gz * G + gx] < 5) continue; po.push(X, Zz); ra.push(r() * 255, r() * 255, r() * 255, r() * 255); } }; sadi(150, 250, 4800, 3300, rz); sadi(-2700, -6000, 1800, 900, rz); if (kv > 0) { sadi(20, 0, 1050, 620, 15.5); sadi(-3150, -7050, 700, 350, 17); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aUg', new BA(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aPoz', new IBA(new Float32Array(po), 2)); g.setAttribute('aR', new IBA(new Uint8Array(ra), 4, true)); g.instanceCount = po.length / 2; Scena.brojDrveca = g.instanceCount; Scena.drvece = dod(g, mat(DRV_VS, DRV_FS), 2); if (kv > 0) dod(g, mat(SJD_VS, SJD_FS, sjena()), 1); }
  /* kuće */
  { const kn = P.brojKuca, d = new Int16Array(kb.buffer, kb.byteOffset, kn * 8), A = [[], []], C = [[], []]; for (let i = 0; i < kn; i++) { const v = k => d[k * kn + i], w = v(6) === 2 ? 1 : 0; A[w].push(v(0), -v(1), -v(2) / 1000, v(7)); C[w].push(v(3) / 10, v(4) / 10, v(5) / 10, v(6)); }
    const lice = (V, NN, D, pts, no, di) => { for (let k = 1; k < pts.length - 1; k++) for (const p of [pts[0], pts[k], pts[k + 1]]) { V.push(...p); NN.push(...no); D.push(di); } };
    for (let w = 0; w < 2; w++) { const V = [], NO = [], D = [], h = w ? .97 : .56, b = -.55; lice(V, NO, D, [[-.5, b, .5], [.5, b, .5], [.5, h, .5], [-.5, h, .5]], [0, 0, 1], 0); lice(V, NO, D, [[.5, b, -.5], [-.5, b, -.5], [-.5, h, -.5], [.5, h, -.5]], [0, 0, -1], 0);
      if (w) { lice(V, NO, D, [[.5, b, .5], [.5, b, -.5], [.5, h, -.5], [.5, h, .5]], [1, 0, 0], 0); lice(V, NO, D, [[-.5, b, -.5], [-.5, b, .5], [-.5, h, .5], [-.5, h, -.5]], [-1, 0, 0], 0); lice(V, NO, D, [[-.5, h, .5], [.5, h, .5], [.5, h, -.5], [-.5, h, -.5]], [0, 1, 0], 1); }
      else { lice(V, NO, D, [[.5, b, .5], [.5, b, -.5], [.5, h, -.5], [.5, 1, 0], [.5, h, .5]], [1, 0, 0], 0); lice(V, NO, D, [[-.5, b, -.5], [-.5, b, .5], [-.5, h, .5], [-.5, 1, 0], [-.5, h, -.5]], [-1, 0, 0], 0); const o = .57, e = h - .06; lice(V, NO, D, [[-.56, e, o], [.56, e, o], [.56, 1.02, 0], [-.56, 1.02, 0]], [0, .5, .44], 1); lice(V, NO, D, [[.56, e, -o], [-.56, e, -o], [-.56, 1.02, 0], [.56, 1.02, 0]], [0, .5, -.44], 1); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aV', new BA(new Float32Array(V), 3)); g.setAttribute('aNo', new BA(new Float32Array(NO), 3)); g.setAttribute('aDio', new BA(new Float32Array(D), 1)); g.setDrawRange(0, D.length); g.setAttribute('aI', new IBA(new Float32Array(A[w]), 4)); g.setAttribute('aJ', new IBA(new Float32Array(C[w]), 4)); g.instanceCount = A[w].length / 4; dod(g, mat(KUC_VS, KUC_FS, { side: THREE.DoubleSide }), 0); if (kv > 0) dod(g, mat(SJK_VS, SJE_FS, sjena()), 1); } }
  /* tvrđava, Mile, džamije, most */
  { const V = [], NO = [], S = [], MM = []; const f4 = (p, no, s, m) => { for (const k of [0, 1, 2, 0, 2, 3]) { V.push(...p[k]); NO.push(...no); S.push(...(typeof s === 'function' ? s(p[k]) : s)); MM.push(...m); } };
    const kut = (cx, cz, sx, sz, y0, y1, a, m, s) => { const c = Math.cos(a), n = Math.sin(a), R = (x, z) => [cx + x * c - z * n, cz + x * n + z * c], P4 = [R(-sx / 2, -sz / 2), R(sx / 2, -sz / 2), R(sx / 2, sz / 2), R(-sx / 2, sz / 2)]; s = s || [cx, cz]; for (let k = 0; k < 4; k++) { const A = P4[k], B0 = P4[(k + 1) % 4], dx = B0[0] - A[0], dz = B0[1] - A[1], l = Math.hypot(dx, dz) || 1; f4([[A[0], y0, A[1]], [B0[0], y0, B0[1]], [B0[0], y1, B0[1]], [A[0], y1, A[1]]], [dz / l, 0, -dx / l], s, m); } f4(P4.map(p => [p[0], y1, p[1]]), [0, 1, 0], s, m); };
    const pir4 = (cx, cz, sx, sz, y0, y1, a, m, s) => { const c = Math.cos(a), n = Math.sin(a), R = (x, z) => [cx + x * c - z * n, cz + x * n + z * c], P4 = [R(-sx / 2, -sz / 2), R(sx / 2, -sz / 2), R(sx / 2, sz / 2), R(-sx / 2, sz / 2)]; s = s || [cx, cz]; for (let k = 0; k < 4; k++) { const A = P4[k], B0 = P4[(k + 1) % 4], dx = B0[0] - A[0], dz = B0[1] - A[1], l = Math.hypot(dx, dz) || 1, t = Math.min(sx, sz) / 2, h = y1 - y0, q = Math.hypot(t, h); f4([[A[0], y0, A[1]], [B0[0], y0, B0[1]], [cx, y1, cz], [cx, y1, cz]], [dz / l * h / q, t / q, -dx / l * h / q], s, m); } };
    const krov = (cx, cz, sx, sz, y0, y1, a, m, zid) => { const c = Math.cos(a), n = Math.sin(a), R = (x, y, z) => [cx + x * c - z * n, y, cz + x * n + z * c], s = [cx, cz], h = y1 - y0, q = Math.hypot(h, sz / 2), nn = z => [-z * n * h / q, sz / 2 / q, z * c * h / q]; f4([R(-sx / 2, y0, sz / 2), R(sx / 2, y0, sz / 2), R(sx / 2, y1, 0), R(-sx / 2, y1, 0)], nn(1), s, m); f4([R(sx / 2, y0, -sz / 2), R(-sx / 2, y0, -sz / 2), R(-sx / 2, y1, 0), R(sx / 2, y1, 0)], nn(-1), s, m); for (const e of [-1, 1]) f4([R(e * sx * .49, y0, -sz / 2), R(e * sx * .49, y0, sz / 2), R(e * sx * .49, y1, 0), R(e * sx * .49, y1, 0)], [e * c, 0, e * n], s, zid); };
    const valj = (cx, cz, r0, r1, y0, y1, m, s, k = 14) => { for (let i = 0; i < k; i++) { const a = i / k * 6.2832, b = (i + 1) / k * 6.2832; f4([[cx + Math.cos(a) * r0, y0, cz + Math.sin(a) * r0], [cx + Math.cos(b) * r0, y0, cz + Math.sin(b) * r0], [cx + Math.cos(b) * r1, y1, cz + Math.sin(b) * r1], [cx + Math.cos(a) * r1, y1, cz + Math.sin(a) * r1]], [Math.cos((a + b) / 2), (r0 - r1) / (y1 - y0 + .01) * .7, Math.sin((a + b) / 2)], s || [cx, cz], m); } };
    // Visoki: prsten zidova niz vrh, kule, kapija na jugozapadu, palata
    let vx = 0, vz = 0, vh = 0; for (let e = -60; e <= 60; e += 5) for (let n = -60; n <= 60; n += 5) { const i = Math.floor((n * -1 - ORZ) / CELL) * N + Math.floor((e - ORX) / CELL); if (danas[i] > vh) { vh = danas[i]; vx = ORX + (Math.floor((e - ORX) / CELL) + .5) * CELL; vz = ORZ + (Math.floor((-n - ORZ) / CELL) + .5) * CELL; } }
    Scena.vrh = [vx, -vz]; U.uVrh.value.set(vx, vz); const K0 = [0, 0, 0], T0 = [1, 0, 0]; const os = [[-46, 26], [-20, 34], [16, 33], [44, 22], [52, -4], [38, -27], [6, -34], [-28, -31], [-50, -10]], rot = .35, TT = os.map(([x, z]) => [vx + x * Math.cos(rot) - z * Math.sin(rot), vz + x * Math.sin(rot) + z * Math.cos(rot)]);
    for (let i = 0; i < TT.length; i++) { const A = TT[i], B0 = TT[(i + 1) % TT.length], L = Math.hypot(B0[0] - A[0], B0[1] - A[1]), k = Math.ceil(L / 6), dx = (B0[0] - A[0]) / L, dz = (B0[1] - A[1]) / L, nx = dz, nn = -dx; for (let j = 0; j < k; j++) { const a = [A[0] + dx * L * j / k, A[1] + dz * L * j / k], b = [A[0] + dx * L * (j + 1) / k, A[1] + dz * L * (j + 1) / k], w = 1.1, zub = 9 + (j % 2 ? 0 : 1.7), sn = p => [p[0], p[2]]; for (const s of [1, -1]) f4([[a[0] + nx * w * s, -7, a[1] + nn * w * s], [b[0] + nx * w * s, -7, b[1] + nn * w * s], [b[0] + nx * w * s, zub, b[1] + nn * w * s], [a[0] + nx * w * s, zub, a[1] + nn * w * s]], [nx * s, 0, nn * s], sn, K0); f4([[a[0] + nx * w, zub, a[1] + nn * w], [b[0] + nx * w, zub, b[1] + nn * w], [b[0] - nx * w, zub, b[1] - nn * w], [a[0] - nx * w, zub, a[1] - nn * w]], [0, 1, 0], sn, K0); } }
    for (const [i, s, h] of [[0, 9, 16], [1, 8, 14], [3, 11, 19], [5, 9, 16], [7, 8.5, 17], [8, 8.5, 17]]) { const [x, z] = TT[i]; kut(x, z, s, s, -9, h, rot, K0); pir4(x, z, s + 1.6, s + 1.6, h, h + 6.5, rot, T0); }
    kut(vx + 6, vz + 2, 25, 12, -6, 12, rot, [0, 0, 0]); krov(vx + 6, vz + 2, 27, 14, 12, 18.5, rot, T0, K0); kut(vx + 22, vz - 9, 11, 11, -6, 24, rot, K0); pir4(vx + 22, vz - 9, 12.6, 12.6, 24, 32, rot, T0); kut(vx - 20, vz + 10, 14, 8, -6, 7, rot + .5, K0); krov(vx - 20, vz + 10, 15.5, 9.6, 7, 11.5, rot + .5, T0, K0);
    // Mile (Arnautovići)
    { const x = -470, z = -3400; Scena.mile = [x, -z]; kut(x, z, 27, 11, -2, 9, .15, [2, 1, 0]); krov(x, z, 28.5, 12.6, 9, 16, .15, T0, [2, 1, 0]); kut(x - 15.5, z - 2.3, 6.5, 6.5, -2, 19, .15, [0, 1, 0]); pir4(x - 15.5, z - 2.3, 7.6, 7.6, 19, 28, .15, [1, 1, 0]); for (let i = V.length / 3 - 1; i >= 0 && MM[i * 3 + 1] === 0 && S[i * 2] === x; i--) MM[i * 3 + 1] = 1; for (let i = 0; i < 20; i++) kut(x + 24 + (i % 5) * 7.5 + (i * 37 % 5), z - 14 + Math.floor(i / 5) * 9, 2.2, 1.2, -1, 1.5 + (i * 7 % 3) * .3, .15 + (i % 3) * .1, [0, 1, 0]); }
    // džamije
    for (const [e, n, g, s] of [[330, 1130, 1477, 15], [120, 1290, 1560, 13], [470, 1640, 1600, 12], [40, 1010, 1650, 12], [-150, 1500, 1720, 12], [300, 760, 1980, 17], [-2040, 1850, 1960, 11], [1500, -170, 1965, 11], [2210, 1190, 1970, 11]]) { const x = e, z = -n, m = k => [k, 2, g]; kut(x, z, s, s, -3, s * .62, .55, m(2)); pir4(x, z, s * 1.12, s * 1.12, s * .62, s * 1.05, .55, m(g > 1900 ? 4 : 1)); const mx0 = x + s * .62, mz = z + s * .3; valj(mx0, mz, 1.75, 1.5, -2, s * 1.9, m(2), [x, z]); valj(mx0, mz, 2.3, 2.3, s * 1.9, s * 2.02, m(2), [x, z]); valj(mx0, mz, 1.3, 1.2, s * 2.02, s * 2.3, m(2), [x, z]); valj(mx0, mz, 1.7, .05, s * 2.3, s * 2.95, m(3), [x, z]); }
    // most na Bosni
    { const bx = 520, bz = -1530, a = .18, L = 108, W = 7, c = Math.cos(a), n = Math.sin(a), R = (x, y, z) => [bx + x * c - z * n, y, bz + x * n + z * c], M3 = [0, 3, 0], s = [bx - 75, bz], K = 48, luk = x => { const u = ((x + L / 2) / L * 5) % 1, d = Math.abs(u - .5) * 2; return d > .84 ? -6 : 1.2 + 4.6 * Math.sqrt(1 - (d / .84) ** 2); }, gore = x => 8.4 + 3 * (1 - (x / (L / 2)) ** 2); for (let i = 0; i < K * 2; i++) { const x0 = -L / 2 + L * i / (K * 2), x1 = -L / 2 + L * (i + 1) / (K * 2); for (const q of [1, -1]) f4([R(x0, luk(x0 + .001), q * W / 2), R(x1, luk(x1 - .001), q * W / 2), R(x1, gore(x1), q * W / 2), R(x0, gore(x0), q * W / 2)], [-n * q, 0, c * q], s, M3); f4([R(x0, gore(x0) - .9, W / 2), R(x1, gore(x1) - .9, W / 2), R(x1, gore(x1) - .9, -W / 2), R(x0, gore(x0) - .9, -W / 2)], [0, 1, 0], s, M3); f4([R(x0, luk(x0 + .001), W / 2), R(x1, luk(x1 - .001), W / 2), R(x1, luk(x1 - .001), -W / 2), R(x0, luk(x0 + .001), -W / 2)], [0, -1, 0], s, M3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('aV', new BA(new Float32Array(V), 3)); g.setAttribute('aNo', new BA(new Float32Array(NO), 3)); g.setAttribute('aS', new BA(new Float32Array(S), 2)); g.setAttribute('aM', new BA(new Float32Array(MM), 3)); g.setDrawRange(0, V.length / 3); dod(g, mat(OBJ_VS, OBJ_FS, { side: THREE.DoubleSide }), 0); dod(g, mat(SJO_VS, SJE_FS, sjena()), 1); }
  /* tuneli: 0 = istraženi dio kod Ravnih (shema), 1 = mreža iz hipoteze (shema) */
  { const V = [], C = [], ix = []; const cijev = (l, w, vrsta, red) => { const o = glatko(l); let s = 0; const b0 = V.length / 3; for (let i = 0; i < o.length; i++) { const a = o[Math.max(0, i - 1)], b = o[Math.min(o.length - 1, i + 1)], dx = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(dx, dn) || 1, nx = -dn / L, nn = dx / L; if (i) s += Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1]); const gx = clamp((o[i][0] - ORX) / CELL | 0, 0, N - 1), gy = clamp((-o[i][1] - ORZ) / CELL | 0, 0, N - 1), y = Y(Math.min(danas[gy * N + gx] - 18, vrsta ? 520 : 480)); for (const q of [-1, 1]) { V.push(o[i][0] + nx * w * q, y, -(o[i][1] + nn * w * q)); C.push(s, q, vrsta, red); } if (i) { const k = b0 + i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } } };
    const R = [-1304, 2215]; Scena.ravne = R; const g0 = (l, r) => cijev(l.map(p => [R[0] + p[0], R[1] + p[1]]), 13, 0, r);
    g0([[0, 0], [38, -14], [70, 6], [112, -8], [150, -34], [205, -28], [252, -62]], 0); g0([[70, 6], [84, 44], [122, 70], [168, 62], [205, 92]], .25); g0([[112, -8], [118, -52], [96, -92], [132, -128]], .3); g0([[150, -34], [176, 6], [214, 18], [262, 4]], .4); g0([[122, 70], [108, 112], [140, 146]], .5); g0([[205, -28], [222, -84], [190, -122]], .5);
    const m = (l, r) => cijev(l, 34, 1, r); m([[-1304, 2215], [-900, 1500], [-420, 760], [0, 0]], 0); m([[0, 0], [260, -190], [440, -487]], .25); m([[440, -487], [700, -960], [997, -1395]], .35); m([[997, -1395], [700, -1880], [344, -2310]], .5); m([[0, 0], [900, -120], [1920, -495]], .3); m([[1920, -495], [1560, -1010], [997, -1395]], .5); m([[-1304, 2215], [-300, 1900], [520, 1480], [1900, 1700], [3493, 2125]], .4); m([[520, 1480], [260, 720], [0, 0]], .5);
    const g = new THREE.BufferGeometry(); g.setAttribute('aV', new BA(new Float32Array(V), 3)); g.setAttribute('aC', new BA(new Float32Array(C), 4)); g.setIndex(ix); Scena.tun = dod(g, mat(TUN_VS, TUN_FS, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 9); }
  /* dim iz ognjišta (0 neolit, 1 srednji vijek, 2 kasaba, 3 fabrike) */
  { const I = [], J = [], r = sluc(8); const izv = (e, n, h, v, j, k) => { const s = r(); for (let i = 0; i < k; i++) { I.push(e, -n, h, (s + i / k) % 1); J.push(v, j); } };
    for (let i = 0; i < 9; i++) izv(-2700 + (r() - .5) * 230, 6240 + (r() - .5) * 210, 62, 0, 1, 9); for (let i = 0; i < 4; i++) izv(-300 + r() * 210, -40 + r() * 80, 45, 1, .8, 8); izv(vrhE(), vrhN(), 48, 1, .8, 8); for (let i = 0; i < 3; i++) izv(-520 + r() * 140, 3420 + r() * 120, 48, 1, .8, 8); for (let i = 0; i < 9; i++) izv(80 + r() * 360, 900 + r() * 640, 46, 2, .7, 8); izv(0, 0, 46, 3, 1.5, 26);
    function vrhE() { return Scena.vrh[0] + 6; } function vrhN() { return Scena.vrh[1] - 2; }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aUg', new BA(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aI', new IBA(new Float32Array(I), 4)); g.setAttribute('aJ', new IBA(new Float32Array(J), 2)); g.instanceCount = I.length / 4; dod(g, mat(DIM_VS, DIM_FS, { transparent: true, depthWrite: false }), 8); }
  /* voz na pruzi, oko 1900. */
  { const V = [], NO = [], O = []; const kut = (x0, x1, y0, y1, w, o, m) => { const P8 = (x, y, q) => [x, y, q * w / 2], F = [[[x0, y0, 1], [x1, y0, 1], [x1, y1, 1], [x0, y1, 1], [0, 0, 1]], [[x1, y0, -1], [x0, y0, -1], [x0, y1, -1], [x1, y1, -1], [0, 0, -1]], [[x1, y0, 1], [x1, y0, -1], [x1, y1, -1], [x1, y1, 1], [1, 0, 0]], [[x0, y0, -1], [x0, y0, 1], [x0, y1, 1], [x0, y1, -1], [-1, 0, 0]], [[x0, y1, 1], [x1, y1, 1], [x1, y1, -1], [x0, y1, -1], [0, 1, 0]]]; for (const f of F) for (const k of [0, 1, 2, 0, 2, 3]) { V.push(...P8(...f[k])); NO.push(...f[4]); O.push(o, m); } };
    kut(-1, 5.4, .7, 2.6, 1.7, 0, 0); kut(-4.2, -1, .7, 3.6, 2.3, 0, 0); kut(3.9, 4.6, 2.6, 4.2, .7, 0, 0); kut(-2.6, 2.6, .7, 2.5, 2.1, 8.2, 0); for (let i = 0; i < 5; i++) { kut(-4, 4, .8, 3.1, 2.3, 16.4 + i * 9, 1); kut(-4.2, 4.2, 3.1, 3.4, 2.5, 16.4 + i * 9, 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('aV', new BA(new Float32Array(V), 3)); g.setAttribute('aNo', new BA(new Float32Array(NO), 3)); g.setAttribute('aO', new BA(new Float32Array(O), 2)); g.setDrawRange(0, V.length / 3); dod(g, mat(VOZ_VS, VOZ_FS, { side: THREE.DoubleSide }), 0);
    const l = Scena.pruga, du = [0]; for (let i = 1; i < l.length; i++) du.push(du[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); const naj = (e, n) => { let b = 0, d = 1e9; l.forEach((p, i) => { const q = Math.hypot(p[0] - e, p[1] - n); if (q < d) { d = q; b = i; } }); return du[b]; }, s0 = naj(420, 2330), s1 = naj(1900, 1840); let t0 = null;
    Scena.voz = vr => { if (vr === null) { t0 = null; return 0; } if (t0 === null) t0 = vr - 9; const k = ((vr - t0) * 24) % (s1 - s0), s = s0 + k; let i = 1; while (i < du.length - 1 && du[i] < s) i++; const f = (s - du[i - 1]) / (du[i] - du[i - 1] || 1), a = l[i - 1], b = l[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; U.uVoz.value.set(mix(a[0], b[0], f), -mix(a[1], b[1], f), (b[0] - a[0]) / L, -(b[1] - a[1]) / L); return ss(0, 60, k) * (1 - ss(s1 - s0 - 60, s1 - s0, k)); }; }
  /* sonde na Visočici (konglomerat) i terase na Plješevici (pješčar): položaji su okvirni */
  [[-30, 205, 26, 15, 0], [-120, 300, 34, 12, .1], [60, 300, 20, 13, -.15], [-10, 410, 38, 10, .05], [-190, 190, 16, 22, .2], [120, 215, 13, 20, -.3], [1770, -440, 36, 13, .5], [1690, -400, 30, 10, .5], [1840, -395, 26, 12, .2], [390, -60, 11, 26, 0]].forEach((s, i) => { U.uSonde.value[i].set(s[0], s[1], s[2], s[3]); U.uSondeA.value[i] = s[4]; });
  jav(.95); await korak();

  /* ---------- račun u pozadini ---------- */
  let rad = null, ceka = null, zauzet = false, zad = '', hitno = true, preskoci = false;
  Scena.hitno = () => { hitno = true; zad = ''; }; // sljedeći teren računaj odmah, bez pozadinske niti
  const primi = (H, L) => { Scena.H = H; tH.image.data = H; tL.image.data = L; tH.needsUpdate = tL.needsUpdate = true; Scena.verzija = (Scena.verzija || 0) + 1; };
  if (!opc.sinhrono) try {
    const src = 'const racunaj=' + racunaj.toString() + ';let S;onmessage=e=>{const d=e.data;if(d.S){S=d.S;return}racunaj(S,d.P,d.H,d.L);postMessage({H:d.H,L:d.L},[d.H.buffer,d.L.buffer])}';
    rad = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); rad.postMessage({ S: ST });
    rad.onerror = () => { rad = null; zauzet = false; zad = ''; };
    rad.onmessage = e => { if (preskoci) { preskoci = false; zauzet = false; H2 = e.data.H; L2 = e.data.L; if (ceka) { const c = ceka; ceka = null; posalji(c); } return; } const sH = Scena.H, sL = tL.image.data; primi(e.data.H, e.data.L); H2 = sH; L2 = sL; zauzet = false; if (ceka) { const c = ceka; ceka = null; posalji(c); } };
  } catch (e) { rad = null; }
  const posalji = p => { if (!rad) { racunaj(ST, p, H2, L2); const a = Scena.H, b = tL.image.data; primi(H2, L2); H2 = a; L2 = b; return; } if (zauzet) { ceka = p; return; } zauzet = true; rad.postMessage({ P: p, H: H2, L: L2 }, [H2.buffer, L2.buffer]); };
  Scena.teren = p => { const k = [p.us, p.nab, p.nan, p.hip, p.cut].map(x => x.toFixed(4)).join() + (p.lev ? p.lev.map(x => x.toFixed(0)).join() : '') + [p.sx, p.sy, p.sz].map(x => x.toFixed(3)).join(); if (k === zad) return; zad = k; if (hitno && rad) { hitno = false; ceka = null; if (zauzet) preskoci = true; racunaj(ST, p, Scena.H, tL.image.data); tH.needsUpdate = tL.needsUpdate = true; Scena.verzija = (Scena.verzija || 0) + 1; return; } posalji(p); };
  { racunaj(ST, { us: 0, nab: 0, nan: 0, hip: 0, cut: 0, sx: .5, sy: .5, sz: .5 }, Scena.H, L1); tH.needsUpdate = tL.needsUpdate = true; }

  /* ---------- odraz u jezeru ---------- */
  const rt = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), k2 = new THREE.PerspectiveCamera(); U.tR.value = rt.texture;
  const odraz = () => { const y = U.uVodaY.value; const d = new THREE.Vector3(); kam.getWorldDirection(d); const p = kam.position.clone(), c = p.clone().add(d); p.y = 2 * y - p.y; c.y = 2 * y - c.y; k2.fov = kam.fov; k2.aspect = kam.aspect; k2.near = kam.near; k2.far = kam.far; k2.updateProjectionMatrix(); k2.position.copy(p); k2.up.set(0, 1, 0); k2.lookAt(c); k2.updateMatrixWorld(); k2.matrixWorldInverse.copy(k2.matrixWorld).invert(); U.uZrc.value.multiplyMatrices(k2.projectionMatrix, k2.matrixWorldInverse); U.uKlip.value = 1; U.uLin.value = 1; U.uIma.value = 0; Scena.voda.visible = false; ren.setRenderTarget(rt); ren.clear(); ren.render(sc, k2); ren.setRenderTarget(null); Scena.voda.visible = true; U.uKlip.value = 0; U.uLin.value = 0; U.uIma.value = 1; };
  Scena.velicina = (w, h, pr) => { ren.setPixelRatio(pr); ren.setSize(w, h, false); kam.aspect = w / h; const s = Math.min(1, 900 / Math.max(w, h)) * pr; rt.setSize(Math.max(64, w * s * .7 | 0), Math.max(64, h * s * .7 | 0)); };

  /* ---------- crtanje jednog stanja ---------- */
  const lin = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
  Scena.postavi = (S, vr) => {
    const az = S.az * Math.PI / 180, el = Math.max(2, S.el) * Math.PI / 180, sx = Math.sin(az) * Math.cos(el), sz = -Math.cos(az) * Math.cos(el), sy = Math.sin(el);
    U.uSun.value.set(sx, sy, sz); const d = ss(5, 30, S.el), ob = S.oblaci; const sj = (1 - ob * .28) * S.sunce;
    U.uSunCol.value.fromArray(lin([3.9, 2.45, 1.42], [4.0, 3.68, 3.18], d).map(x => x * sj)); U.uZenit.value.fromArray(lin(lin([.17, .27, .47], [.13, .30, .64], d), [.44, .50, .57], ob * .38)); U.uHor.value.fromArray(lin(lin([1.02, .76, .55], [.68, .84, .98], d), [.80, .85, .88], ob * .45)); U.uAmb.value.fromArray(lin(lin([.40, .44, .56], [.42, .56, .80], d), [.60, .66, .72], ob * .45).map(x => x * S.ambi));
    if (S.noc > .001) { const n = S.noc, m = (u, c) => { const v = u.value; v.set(mix(v.x, c[0], n), mix(v.y, c[1], n), mix(v.z, c[2], n)); }; m(U.uSunCol, [.17, .22, .34]); m(U.uZenit, [.007, .015, .040]); m(U.uHor, [.040, .056, .098]); m(U.uAmb, [.040, .058, .112]); }
    U.uNoc.value = S.noc; U.uSjj.value.set(S.kadar === 'tabor' ? 1 : 0, S.kadar === 'svecanost' ? 1 : 0); U.uKrc.value = S.krc; if (U.uObris) U.uObris.value = S.obris || 0; U.uPodz.value = S.podz > .5 ? 1 : 0;
    U.uT.value = vr; U.uMagla.value = S.magla * 1e-5; U.uOblaci.value = ob; U.uEkspo.value = S.ekspo; const s = (k, v) => U[k].value = v;
    s('uSuma', S.suma); s('uDivlje', S.divlje); s('uCrn', S.crn); s('uTropi', S.tropi); s('uStepa', S.stepa); s('uSnijeg', S.snijeg); s('uGolo', S.golo); s('uPolja', S.polja); s('uGrad', S.grad); s('uXray', S.xray); s('uHip', S.hip); s('uRez', S.cut); s('uIskop', S.iskop); s('uGodina', S.godina); s('uGradR', S.gradR); s('uNabor', S.nab); s('uUsjek', S.us); s('uVodaY', Y(S.voda)); s('uVodaA', S.vodaA); s('uRijeka', S.rijeka); s('uPutevi', S.putevi); s('uPruga', S.pruga); s('uStablo', S.stablo); s('uNeolit', S.neolit); s('uSrednji', S.srednji); s('uKrov', S.krov); s('uTvrd', S.tvrd); s('uRus', S.rus); s('uCrkva', S.crkva); s('uMost', S.most); s('uZat', S.zat); s('uTa', S.ta); s('uTb', S.tb);
    for (let i = 0; i < 5; i++) U.uGr.value[i] = S['g' + i]; U.uDim.value[0] = S.neolit; U.uDim.value[1] = S.srednji; U.uDim.value[2] = S.kasaba; const vz = S.voz > .02 ? S.voz * Scena.voz(vr) : Scena.voz(null); U.uVozV.value = vz; U.uDim.value[3] = vz;
    Scena.voda.visible = S.vodaA > .01; Scena.tun.visible = S.ta + S.tb > .01;
    if (window.Gradnja && Gradnja.spremna) Gradnja.postavi(S, vr);
    Scena.teren({ us: S.us, nab: S.nab, nan: S.nan, hip: S.hip, cut: S.cut, sx, sy, sz, lev: S.gradnja > .5 ? Scena.nivoi(S) : null });
  };
  Scena.crtaj = () => { if (window.Gradnja && Gradnja.podzemno) return Gradnja.crtajPodzemno(); kam.updateProjectionMatrix(); kam.updateMatrixWorld(); kam.matrixWorldInverse.copy(kam.matrixWorld).invert(); if (Scena.voda.visible) odraz(); ren.clear(); ren.render(sc, kam); };
  const pv = new THREE.Vector3(); Scena.naEkran = (e, n, y) => { pv.set(e, y, -n).project(kam); return { x: pv.x * .5 + .5, y: .5 - pv.y * .5, z: pv.z }; };
  Scena.zaklonjeno = (e, n, y) => { const c = kam.position, dx = e - c.x, dy = y - c.y, dz = -n - c.z; for (let i = 1; i < 40; i++) { const t = Math.pow(i / 40, .8) * .985; if (Scena.visina(c.x + dx * t, -(c.z + dz * t)) > c.y + dy * t + 14) return true; } return false; };
  Scena.nivoi = S => PIRA.map((p, k) => p.o + (p.v - p.o) * S['g' + k] - (S['g' + k] > 0 ? 0 : 400));
  Scena._ = { GL, U, mat, dod, T, BA, IBA, sc, kam, ren, N, CELL, ORX, ORZ, SIZE, VE, danas, pir, PIRA, sdf, G, glatko, perlin, sluc, P, kv, sjena, mix, clamp, ss, tA, tB };
  if (window.Gradnja) { jav(.97); await korak(); await Likovi.raspakuj(raspakuj); await korak(); Gradnja.init(Scena._); }
  Scena.spremna = true; jav(1);
};
})();
