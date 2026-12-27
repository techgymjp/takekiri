// 竹・切り口・竹林の塗り方。色は画面の色のまま計算する（変換なし）。
import { BAMBOO } from './config.js';
import { INNER, RIDGE } from './bamboo.js';

export const MAX = 8;
const f = (v) => v.toFixed(5);

// 朝の光。左手前の上から日が差し、竹林の奥が明るい
const LIGHT = `
  const vec3 SUN = vec3(-0.557, 0.557, 0.616);
  uniform sampler2D uTex; uniform float uTime, uSnow, uWet; uniform vec3 uAirA, uAirB, uSunC, uAmb;
  vec3 airAt(float x){ return mix(uAirA, uAirB, exp(-pow((x+3.5)/9.0,2.0))); }
  float dapple(vec3 w){ // 葉の間からもれる光
    vec2 p = vec2(w.x*0.09 + w.z*0.05, w.y*0.05 - w.z*0.04) + vec2(sin(uTime*0.31), cos(uTime*0.23))*0.006;
    return smoothstep(0.36, 0.62, texture2D(uTex, p).g*0.65 + texture2D(uTex, p*2.3+0.37).g*0.35);
  }
  vec3 grade(vec3 c){ c = max(c, 0.0); c = c*(1.0+c*0.12)/(1.0+c*0.32)*1.18; float l=dot(c,vec3(0.3,0.59,0.11)); return mix(vec3(l), c, 1.02-0.30*smoothstep(0.45,1.0,l)); }
`;
const HEAD = `precision highp float;
  uniform vec4 uCut; uniform float uSide; uniform vec4 uNodes[${MAX}];
  varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vU;
  float planeY(vec3 p){ return (uCut.w - uCut.x*p.x - uCut.z*p.z) / uCut.y; }
  float rimY(int i, vec3 p){ return uNodes[i].x + uNodes[i].y*p.x + uNodes[i].z*p.z; }
  float nodeY(int i, vec3 p){ return rimY(i,p) - ${f(BAMBOO.nodeCup)}*max(0.0, 1.0 - dot(p.xz,p.xz)/${f(INNER * INNER)}); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  ${LIGHT}`;
export const VERT = `attribute float around; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vU;
  void main(){ vP=position; vU=around; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`;

// 竹の皮。縦の細い筋、白い粉、日焼け、小さな傷
export const SKIN = `${HEAD}
  void main(){
    if (uSide*(vP.y-planeY(vP)) > 0.0 || vW.y < ${f(BAMBOO.bottom)}) discard;
    vec2 uv=vec2(vU*2.0, vP.y*0.11);
    vec3 a=texture2D(uTex, uv).rgb, wide=texture2D(uTex, vec2(vU, vP.y*0.045+0.3)).rgb;
    float lineL=texture2D(uTex, uv+vec2(0.0035,0.0)).r;
    vec3 n=normalize(vN), side=normalize(vec3(n.z,0.0,-n.x));
    n=normalize(n + side*(a.r-lineL)*0.38);
    vec3 v=normalize(cameraPosition-vW);

    vec3 col=mix(vec3(0.17,0.27,0.075), vec3(0.37,0.46,0.15), 0.22+0.62*wide.g);
    col=mix(col, vec3(0.56,0.55,0.24), smoothstep(0.56,0.86,wide.g)*0.42);
    col*=0.76+0.46*a.r;
    float dust=smoothstep(0.42,0.75,texture2D(uTex, vec2(vU+0.4, vP.y*0.09)).g)*0.17;
    float gloss=1.0;
    for(int i=0;i<${MAX};i++){ float h=vP.y-rimY(i,vP); if(abs(h)>1.2) continue;
      float under=smoothstep(-1.15,-0.27,h)*(1.0-smoothstep(-0.25,-0.215,h));
      dust=max(dust, under*under*(0.50+0.34*a.r+0.2*(a.g-0.5)));
      col=mix(col, vec3(0.17,0.12,0.055), 0.86*exp(-pow((h+0.165)/0.022,2.0)));           // 皮のはがれた跡
      col=mix(col, vec3(0.33,0.31,0.12), 0.55*exp(-pow((h+0.10)/0.05,2.0)));
      col=mix(col, vec3(0.45,0.47,0.20), 0.38*exp(-pow((h-0.02)/0.06,2.0)));
      col*=1.0-0.22*exp(-pow((h-0.13)/0.07,2.0)); }
    col=mix(col, vec3(0.66,0.72,0.61), dust); gloss-=dust;
    col=mix(col, vec3(0.13,0.12,0.06), smoothstep(0.55,0.95,a.b)*0.55);                  // 斑点と傷

    float sun=dapple(vW), d=max(0.0,dot(n,SUN));
    float up=n.y*0.5+0.5;
    vec3 light=mix(vec3(0.33,0.35,0.24), vec3(0.62,0.72,0.66), up)*(0.62+0.38*max(0.0,n.z))*uAmb*1.12 + vec3(1.62,1.42,1.03)*uSunC*d*(0.22+0.78*sun);
    col*=1.0-0.22*uWet;
    float snow=uSnow*smoothstep(0.30,0.62, n.y*1.1 - n.x*0.42 + (wide.g-0.5)*0.9 + (a.g-0.5)*0.5); col=mix(col, vec3(0.86,0.90,0.96), snow);
    float under=clamp((vW.y+${f(-BAMBOO.bottom)})/2.4,0.0,1.0); light*=0.45+0.55*under;
    vec3 c=col*light;
    vec3 h=normalize(SUN+v); float nh=max(0.0,dot(n,h));
    c+=vec3(1.0,0.94,0.78)*(0.17*pow(nh,14.0)+0.30*pow(nh,70.0))*(0.25+0.75*sun)*gloss*(0.45+0.75*a.r)*(uSunC+0.10);
    c+=uAirB*uWet*0.42*pow(max(0.0,dot(n,normalize(vec3(-0.45,0.35,0.82)))),24.0)*(0.35+0.9*a.r);  // 濡れた艶
    float fres=pow(1.0-max(0.0,dot(n,v)),3.5);
    c+=mix(uAirA*0.65, uAirB, smoothstep(-0.2,0.5,-n.x))*fres*0.52*(0.6+0.4*gloss);
    c*=1.0-0.35*exp(-abs(vP.y-planeY(vP))*26.0)*step(uSide,0.0);
    gl_FragColor=vec4(grade(c),1.0);
  }`;

// 筒の内側と節の板。薄い膜の張った、乾いた淡い色。奥ほど光が届かない
export const INSIDE = `${HEAD} uniform float uFloor;
  void main(){
    float deep=planeY(vP)-vP.y; if (deep < (uFloor>0.5 ? -1.2*fwidth(deep) : 0.0) || vW.y < ${f(BAMBOO.bottom)}) discard; deep=max(deep,0.0);
    float shut=0.0, near=9.0;
    for(int i=0;i<${MAX};i++){ float g=vP.y-nodeY(i,vP); if(uFloor<0.5){ if(uNodes[i].w>0.5 && g<0.0) shut=1.0; near=min(near, g>0.0?g:9.0); } }
    float r=length(vP.xz)/${f(INNER)};
    vec3 n; vec3 col;
    vec3 v=normalize(cameraPosition-vW);
    if (uFloor>0.5) {
      vec2 q=vP.xz; float a=texture2D(uTex, q*0.42+0.2).g, fine=texture2D(uTex, q*1.7).r, crease=texture2D(uTex, vec2(vU*2.0,r*0.16)).r;
      n=normalize(vN); if(n.y<0.0) n=-n;
      n=normalize(n+vec3(texture2D(uTex,q*0.9+0.02).g-texture2D(uTex,q*0.9).g,0.0,texture2D(uTex,q*0.9+vec2(0.0,0.02)).g-texture2D(uTex,q*0.9).g)*1.6);
      col=mix(vec3(0.60,0.49,0.29), vec3(0.88,0.79,0.55), 0.15+0.5*a+0.35*mix(fine,crease,smoothstep(0.35,0.9,r)));
      col=mix(col, vec3(0.46,0.33,0.17), smoothstep(0.66,0.9,a)*0.35);
      col*=1.0-0.42*smoothstep(0.74,1.0,r);
    } else {
      vec3 a=texture2D(uTex, vec2(vU*2.0+0.13, vP.y*0.13)).rgb; float b=texture2D(uTex, vec2(vU, vP.y*0.21)).g;
      n=normalize(vec3(vN.x,0.0,vN.z)); if(dot(n,v)<0.0) n=-n;
      col=mix(vec3(0.61,0.50,0.30), vec3(0.93,0.85,0.63), 0.12+0.55*a.r+0.35*b);
      col=mix(col, vec3(0.48,0.35,0.18), smoothstep(0.6,0.95,a.b)*0.4);
      col*=1.0-0.45*exp(-near*7.0);
    }
    float open=exp(-deep*mix(0.72,1.35,shut))*mix(1.0,0.26,shut);
    if (uFloor>0.5 && uNodes[int(uFloor)-1].w<0.5) open*=0.7;
    float d=max(0.0,dot(n,SUN));
    vec3 light=vec3(0.64,0.63,0.57)*uAmb+vec3(0.72,0.62,0.46)*uSunC*d*exp(-deep*1.1);
    vec3 c=col*light*open + vec3(0.050,0.030,0.014);
    c+=col*vec3(0.20,0.16,0.07)*uSunC*exp(-deep*2.6)*(1.0-shut);                              // 薄い筒を透ける光
    gl_FragColor=vec4(grade(c),1.0);
  }`;

// 切り口。面の上の点が、筒の輪の中か、節の板の中かを計算して塗る。どちらでもなければ穴
export const CAP = `${HEAD} uniform float uHole;
  void main(){
    float r=length(vP.xz), ang=atan(vP.z,vP.x), R=1.0, plate=0.0;
    vec2 q=vP.xz;
    float rough=texture2D(uTex, q*0.33).g-0.5, fine=texture2D(uTex, q*1.9).r-0.5;
    float hole=${f(INNER)}+0.022*(texture2D(uTex, normalize(q)*0.12+0.5).g-0.5)-0.007+fine*0.006;  // 筒の厚みのむら
    hole=min(hole,${f(INNER)});
    float edge=9.0;
    for(int i=0;i<${MAX};i++){ float h=vP.y-rimY(i,vP); if(abs(h)>0.9) continue;
      R+=${f(RIDGE[0])}*exp(-pow(h/${f(RIDGE[1])},2.0))+${f(RIDGE[2])}*exp(-pow((h+0.18)/${f(RIDGE[3])},2.0))-${f(RIDGE[4])}*exp(-pow((h-0.25)/0.16,2.0));
      float fat=${f(BAMBOO.nodeThick / 2)}*(1.0+rough*0.16+fine*0.05)+0.075*pow(smoothstep(0.62,1.0,r/${f(INNER)}),2.0); // 板は筒へ向かって太くなる
      float d=abs(vP.y-nodeY(i,vP))-fat; edge=min(edge,abs(d));
      float w=fwidth(d)+1e-5; plate=max(plate,1.0-smoothstep(-w,w,d)); }
    float px=fwidth(r)+1e-5;
    float wall=smoothstep(-px,px,r-hole);
    float solid=max(wall,plate)*(1.0-smoothstep(-px,px,r-R));
    float t=clamp((r-hole)/(R-hole),0.0,1.0);

    // 維管束の点。外側ほど細かく詰まる。斜めの切り口では、斬った向きに伸びて見える
    vec3 col=mix(vec3(0.90,0.84,0.67), vec3(0.93,0.90,0.74), t)+rough*0.09+fine*0.06;
    float rows=8.0; vec2 g=vec2(ang/6.28318*190.0, pow(t,1.35)*rows); g.x+=0.5*floor(g.y);
    vec2 id=floor(g), c0=fract(g)-0.5; float n1=hash(vec2(mod(id.x,190.0),id.y)), n2=hash(id.yx+7.1);
    vec2 off=(vec2(n1,n2)-0.5)*0.42; float far=length((c0-off)*vec2(0.85,1.0)), gw=min(1.0,length(fwidth(vP.xz))*28.0);
    float dotv=(1.0-smoothstep(0.20-gw*0.18,0.30+gw*0.18,far))*(0.55+0.45*n2);
    col=mix(col, vec3(0.54,0.43,0.25), dotv*(0.38+0.34*t)*wall*(1.0-gw*0.35));
    col=mix(col, mix(vec3(0.84,0.75,0.55),vec3(0.95,0.89,0.71),0.5+rough+fine*0.7), plate*(1.0-wall));   // 節の板の断面
    col*=1.0-0.26*(1.0-smoothstep(0.0,0.035,abs(r-hole)))*wall*(1.0-plate);
    col=mix(col, vec3(0.72,0.72,0.36), smoothstep(R-0.075,R-0.03,r)*0.75);
    col=mix(col, vec3(0.20,0.27,0.08), smoothstep(R-0.030,R-0.014,r));
    // 刃の通った細い跡
    vec2 dir=normalize(uCut.xz+1e-5); float mark=texture2D(uTex, vec2(dot(q,vec2(dir.x,dir.y))*0.9, dot(q,vec2(-dir.y,dir.x))*0.07)).r-0.5;
    col*=1.0+mark*0.16;

    vec3 n=normalize(vN); if(n.y<0.0) n=-n;
    n=normalize(n+vec3(fine,0.0,mark)*0.10);
    vec3 v=normalize(cameraPosition-vW), hv=normalize(SUN+v);
    float sun=0.55+0.45*dapple(vW);
    vec3 c=col*(vec3(0.60,0.62,0.60)*uAmb+vec3(0.66,0.60,0.49)*uSunC*max(0.0,dot(n,SUN))*sun);
    c+=vec3(1.0,0.95,0.82)*0.10*pow(max(0.0,dot(n,hv)),22.0)*sun*uSunC;                    // 斬りたての湿り気
    if (uHole>0.5 && r<R) { c=mix(vec3(0.07,0.045,0.02),c,solid); solid=1.0; }
    gl_FragColor=vec4(grade(c),solid);
  }`;

/* ---- 竹林。遠いほど、寄ったときほど、ピントが外れてぼける ---- */
export const POLE_V = `attribute vec4 aAt; attribute vec3 aLook; uniform float uBlur; varying vec2 vS; varying vec3 vL; varying float vB; varying vec3 vW; uniform float uSway, uTime;
  void main(){ float r=aAt.z; vB=min(1.6, -aAt.y*uBlur/r+0.05); vS=vec2(position.x*(1.0+vB), position.y*27.0-5.2); vL=aLook;
    vec3 w=vec3(aAt.x+aAt.w*(vS.y+4.6)+sin((vS.y+4.6)*0.11+aLook.x*9.0)*0.10+vS.x*r+uSway*0.016*pow(max(0.0,vS.y+4.6),2.0)*(0.5+sin(uTime*(2.2+aLook.y)+aLook.x*6.0)), vS.y, aAt.y); vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`;
export const POLE_F = `precision highp float; ${LIGHT} varying vec2 vS; varying vec3 vL; varying float vB; varying vec3 vW;
  void main(){
    float s=vS.x, a=1.0-smoothstep(1.0-vB,1.0+vB*0.9,abs(s)); if(a<0.004) discard;
    a*=smoothstep(-4.75-vB*0.2,-4.5+vB*0.25,vS.y);
    float x=clamp(s,-1.0,1.0);
    vec3 tex=texture2D(uTex, vec2(asin(x)*0.16+vL.x, vS.y*0.05+vL.x*3.0), vB*5.0).rgb;
    vec3 col=mix(vec3(0.16,0.23,0.08), vec3(0.42,0.46,0.19), vL.y*0.7+0.3*tex.g)*(0.78+0.4*tex.r);
    float gap=2.1+vL.z*1.0, y=(fract((vS.y+vL.x*5.0)/gap)-0.5)*gap, w=0.05+vB*0.13;
    col=mix(col, vec3(0.64,0.69,0.55), 0.62*smoothstep(-0.55-w,-0.10,y)*(1.0-smoothstep(-0.10,-0.04+w,y)));
    col=mix(col, vec3(0.13,0.10,0.04), min(0.75,0.05/w)*exp(-pow(y/w,2.0)));
    float sun=dapple(vW*vec3(1.0,1.0,2.0));
    float d=max(0.0,-x*0.62+sqrt(1.0-x*x*0.98)*0.42);
    col*=vec3(0.50,0.56,0.46)*uAmb+vec3(1.25,1.10,0.74)*uSunC*d*(0.25+0.75*sun);
    col+=uAirB*0.78*pow(abs(x),4.0)*0.26*(0.4+0.6*step(x,0.0));
    col=mix(col, uAirB, uSnow*0.85*smoothstep(0.15,0.75,-x*0.7+(tex.g-0.5)*1.2));
    col*=0.55+0.45*smoothstep(-4.6,-1.5,vS.y);
    float mist=1.0-exp(-max(0.0,-vW.z-3.0)*0.052);
    vec3 air=airAt(vW.x);
    gl_FragColor=vec4(mix(grade(col),air,mist*0.90),a);
  }`;

export const GROUND_V = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const GROUND_F = `precision highp float; ${LIGHT} uniform sampler2D uLitter; uniform float uFoot, uStone; uniform float uBlur; varying vec3 vW;
  void main(){
    float off=abs(vW.z)*uBlur; vec2 p=vW.xz;
    vec3 col=texture2D(uLitter, p*0.115, log2(1.0+off*26.0)).rgb;
    col=mix(col, texture2D(uLitter, p.yx*0.071+0.4, 1.0+log2(1.0+off*26.0)).rgb, 0.35);
    float wide=texture2D(uTex, p*0.025).g; col*=0.72+0.56*wide;
    col=mix(col, vec3(0.20,0.27,0.09), smoothstep(0.52,0.76,texture2D(uTex,p*0.04+0.6).g)*0.45);
    if(uStone>0.5){ // 玄関先の石畳
      vec2 g=p/vec2(3.4,2.3); g.x+=0.5*mod(floor(g.y),2.0); vec2 id=floor(g), q=abs(fract(g)-0.5); float n=fract(sin(dot(id,vec2(12.9,78.2)))*43758.5);
      vec3 st=mix(vec3(0.47,0.46,0.42),vec3(0.66,0.64,0.57),n)*(0.72+0.45*texture2D(uTex,p*0.16+n).g+0.12*texture2D(uTex,p*0.9).g);
      float gap=smoothstep(0.468,0.488,max(q.x,q.y+0.004)); col=mix(st, vec3(0.17,0.18,0.09)*(0.6+wide), gap*0.9); }
    float sun=dapple(vec3(p.x*1.3,p.y*1.6,0.0));
    col*=vec3(0.58,0.60,0.54)*uAmb*(1.0-0.32*uWet)+vec3(0.95,0.80,0.52)*uSunC*sun;
    vec3 white=vec3(0.80,0.85,0.92)*(0.80+0.32*texture2D(uTex,p*0.06).g+0.10*texture2D(uTex,p*0.5).g);
    col=mix(col, white, uSnow*smoothstep(0.10,0.34,texture2D(uTex,p*0.17).g+0.10*wide));
    col+=uAirB*uWet*0.26*smoothstep(0.55,0.72,texture2D(uTex,p*vec2(0.05,0.11)+0.2).g);
    float d=length(p); col*=1.0-0.72*exp(-pow(d/uFoot,2.0));
    col*=1.0-0.35*exp(-pow((p.x-1.5*(0.4-p.y*0.3))/1.1,2.0))*smoothstep(1.0,-4.0,p.y)*step(-14.0,p.y);
    float mist=1.0-exp(-max(0.0,-vW.z-4.0)*0.060);
    vec3 air=airAt(vW.x);
    gl_FragColor=vec4(mix(grade(col),air,min(1.0,mist*1.08)),1.0);
  }`;
export const SPRAY_V = `varying vec2 vUv; varying vec3 vW; uniform float uTime, uSway; void main(){ vUv=uv; vec4 w=instanceMatrix*vec4(position,1.0);
    w.x+=sin(uTime*0.7+w.y+w.z)*0.05*(1.0-uv.y)+uSway*(1.6+1.5*sin(uTime*3.4+w.y*0.7+w.z))*(1.2-uv.y); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const SPRAY_F = `precision highp float; ${LIGHT} uniform sampler2D uLeaf; uniform float uBlur; varying vec2 vUv; varying vec3 vW;
  void main(){ vec4 c=texture2D(uLeaf, vUv, log2(1.0+abs(vW.z)*uBlur*26.0)); if(c.a<0.01) discard; vec3 col=c.rgb/max(c.a,0.01)*(uAmb*0.72+uSunC*0.42); col=mix(col,uAirB*1.02,uSnow*0.72*smoothstep(0.2,0.6,texture2D(uTex,vUv*1.3).g+0.1));
    float mist=1.0-exp(-max(0.0,-vW.z-2.0)*0.055); vec3 air=airAt(vW.x);
    gl_FragColor=vec4(mix(col,air,mist*0.9)*c.a,c.a); }`;

// いちばん奥。地平線の下は、地面の霞と同じ色でつなぐ
export const BACK_F = `precision highp float; ${LIGHT} uniform sampler2D uSky; varying vec3 vW;
  void main(){ vec2 uv=vec2(vW.x/90.0+0.5,(vW.y-4.0)/60.0+0.5); vec3 c=texture2D(uSky,uv).rgb; float l=dot(c,vec3(0.33));
    vec3 air=airAt(vW.x); c=mix(c*air*1.12, air*(0.55+0.6*l), 0.55);
    gl_FragColor=vec4(mix(air,c,smoothstep(-4.8,2.5,vW.y)),1.0); }`;

export const SHOW_V = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;
export const SHOW_F = `precision mediump float; uniform sampler2D uPlate; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(uPlate,vUv).rgb,1.0); }`;

// 雨・雪・花びら。動きは全部ここで計算する
export const FX_V = `attribute vec4 aS; uniform float uTime, uFx; varying vec2 vQ; varying float vK;
  void main(){ vQ=position.xy; vK=aS.w; float rain=step(1.5,uFx)*(1.0-step(2.5,uFx))+step(3.5,uFx), t=uTime;
    float wind=uFx>3.5?-9.0:(uFx>2.5?-0.35:(uFx<1.5?-0.5:-1.0)), fall=rain>0.5?17.0+aS.w*6.0:(uFx>2.5?0.75+aS.w*0.6:0.5+aS.w*0.35);
    float z=aS.z*13.0-8.0, y=mod(aS.y*14.0-t*fall,14.0), x=mod(aS.x*16.0+t*wind,16.0)-8.0;
    if(rain<0.5) x+=sin(t*(0.7+aS.w)+aS.y*40.0)*0.35;
    vec3 w=vec3(x,y-4.8,z); vec2 q=position.xy;
    if(rain>0.5){ vec2 d=normalize(vec2(wind,-fall)); w.xy+=d*q.y*0.62+vec2(-d.y,d.x)*q.x*0.012; }
    else { float a=t*(0.6+aS.w)*(uFx<1.5?1.0:0.0)+aS.x*6.0, s=uFx<1.5?0.085:0.03+0.05*aS.w; vec2 e=q*vec2(1.0,uFx<1.5?0.55+0.4*sin(a*2.0):1.0)*s; w.xy+=vec2(e.x*cos(a)-e.y*sin(a),e.x*sin(a)+e.y*cos(a)); }
    gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`;
export const FX_F = `precision highp float; uniform float uFx; uniform vec3 uAirB; varying vec2 vQ; varying float vK;
  void main(){ bool rain=(uFx>1.5&&uFx<2.5)||uFx>3.5; float r=length(vQ);
    float a=rain?(1.0-abs(vQ.y))*0.42*(1.0-abs(vQ.x)*0.6):(1.0-smoothstep(uFx<1.5?0.8:0.25,1.0,r))*0.92;
    vec3 c=rain?uAirB*1.25:(uFx<1.5?mix(vec3(0.96,0.74,0.78),vec3(1.0,0.91,0.91),vK):vec3(0.97,0.98,1.0));
    gl_FragColor=vec4(min(c,1.0),a); }`;

// 門松の下を巻くわらと縄
export const STRAW_F = `${HEAD} uniform float uRope;
  void main(){ if (vW.y < ${f(BAMBOO.bottom)}) discard; vec3 n=normalize(vN), v=normalize(cameraPosition-vW); vec3 a, col; float ang=atan(vP.z,vP.x);
    if(uRope>0.5){ float tw=fract(ang*11.0+vU*1.0+uRope*0.37), fib=texture2D(uTex,vec2(ang*1.9+vU*0.09,vU*0.5)).r; float g=sin(tw*3.14159);
      col=mix(vec3(0.42,0.31,0.15),vec3(0.95,0.83,0.55),0.12+0.55*g+0.33*fib); }
    else { a=texture2D(uTex,vec2(vU*3.0,vP.y*0.10)).rgb; float b=texture2D(uTex,vec2(vU*7.0+0.3,vP.y*0.07)).r, l=texture2D(uTex,vec2(vU*3.0+0.004,vP.y*0.10)).r;
      n=normalize(n+normalize(vec3(n.z,0.0,-n.x))*(a.r-l)*0.7);
      col=mix(vec3(0.56,0.44,0.23),vec3(0.98,0.88,0.61),smoothstep(0.15,0.8,a.r*0.55+b*0.45)); col=mix(col,vec3(0.68,0.66,0.36),smoothstep(0.6,0.9,a.g)*0.4); }
    float sun=dapple(vW); vec3 c=col*(vec3(0.52,0.53,0.48)*uAmb*(0.7+0.3*n.y)+vec3(1.15,1.0,0.74)*uSunC*max(0.0,dot(n,SUN))*(0.35+0.65*sun))*(1.0-0.2*uWet);
    c=mix(c,vec3(0.86,0.90,0.96),uSnow*smoothstep(0.45,0.8,n.y+(texture2D(uTex,vP.xz*0.3).g-0.5)));
    c*=0.68+0.32*smoothstep(0.0,1.2,vW.y+${f(-BAMBOO.bottom)});
    gl_FragColor=vec4(grade(c),1.0); }`;

// 客の玄関。横長の画面では、左端の無地の壁を折り返して続ける
export const HOUSE_F = `precision highp float; ${LIGHT} uniform sampler2D uHouse; varying vec3 vW;
  void main(){ float u=vW.x/22.0+0.5, k=0.13; vec2 uv=vec2(u, (vW.y+${f(-BAMBOO.bottom)})/22.0);
    if(u<0.0) uv.x=k*abs(mod(-u/k+1.0,2.0)-1.0); else if(u>1.0) uv.x=k*abs(mod((u-1.0)/k+1.0,2.0)-1.0);
    if(uv.y>0.995) uv.y=0.995;
    vec3 c=texture2D(uHouse,uv).rgb; float sun=dapple(vW*1.2)*smoothstep(8.6,6.4,vW.y+vW.x*0.12);
    float paper=smoothstep(0.62,0.95,c.r)*smoothstep(0.5,0.9,c.g);
    vec3 l=vec3(0.60,0.61,0.57)*uAmb*(1.0-0.2*uWet)+vec3(0.62,0.54,0.40)*uSunC*sun+vec3(0.36,0.27,0.12)*paper;
    c*=l; float low=vW.y+${f(-BAMBOO.bottom)}; c*=0.72+0.28*smoothstep(0.0,2.2,low);
    c=mix(c, vec3(0.86,0.90,0.96), uSnow*smoothstep(0.9,0.2,low+(texture2D(uTex,vW.xy*0.12).g-0.5)*1.4)*0.95);
    c*=1.0-0.42*exp(-pow((vW.x-1.0)/2.6,2.0)-pow(max(0.0,low-2.0)/5.5,2.0));
    gl_FragColor=vec4(grade(c),1.0); }`;
