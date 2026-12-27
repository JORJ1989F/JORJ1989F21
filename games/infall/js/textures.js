// INFALL. Produced by Jack Orville Rose Jr.
// Tileable surface detail, painted on the graphics card at load.
// Every texture packs: RG surface normal, B roughness, A height or shade.
import * as THREE from 'three';
import { NOISE } from './glsl.js';

// Periodic noise so every tile repeats without a seam.
const PN = /* glsl */`
float ph(vec2 p,float P){return h21(mod(p,P)+.37);}
float pn(vec2 p,float P){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(ph(i,P),ph(i+vec2(1,0),P),f.x),mix(ph(i+vec2(0,1),P),ph(i+vec2(1,1),P),f.x),f.y);}
float pf(vec2 u,float P,int o){float s=0.,a=.5;for(int i=uZero;i<o;i++){s+=a*pn(u*P,P);P*=2.;a*=.5;u+=.137;}return s;}
float pr(vec2 u,float P,int o){float s=0.,a=.5;for(int i=uZero;i<o;i++){float n=1.-abs(pn(u*P,P)*2.-1.);s+=a*n*n;P*=2.;a*=.52;u+=.171;}return s;}
vec3 vor(vec2 u,float P){vec2 p=u*P,i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=uZero-1;y<=1;y++)for(int x=uZero-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,P);vec2 r=g+h22(c+.5)-f;float d=dot(r,r);if(d<a){b=a;a=d;id=h21(c+3.1);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
`;

// Each returns vec3(height, roughness, shade).
const KINDS = {
  road: `
    float agg=pf(u,96.,3),wear=pf(u,5.,5),lane=pf(vec2(u.x,u.y*.25+.0),24.,3);
    vec2 g=u*vec2(4.,2.);vec2 f=fract(g);float e=min(min(f.x,1.-f.x)/4.,min(f.y,1.-f.y)/2.);
    float seam=smoothstep(.0009,.0032,e);
    vec2 q=min(f,1.-f)/vec2(4.,2.);float bolt=smoothstep(.0052,.004,length(q-vec2(.013)));
    float id=h21(floor(g)+2.);
    float h=seam*.9+agg*.13+bolt*.35*seam;
    float r=.30+.20*agg+.22*smoothstep(.42,.68,wear)-.14*id;r=mix(.75,r,seam);
    float s=.62+.24*id+.22*(agg-.45)-.22*smoothstep(.5,.75,wear);s*=mix(.35,1.,seam);
    return vec3(h,r,s);`,
  metal: `
    float h=0.,s=.75,r=.38;vec2 p=u;float P=4.;float ed=1.;float idd=0.;
    for(int i=uZero;i<4;i++){vec2 c=floor(p*P),f=fract(p*P);float k=h21(mod(c,P)+float(i)*7.3);
      float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))/P;
      if(k>.46+.13*float(i)||i==0){h+=(k-.5)*.45/float(i+1);float sm=smoothstep(.0006,.0026,e);ed=min(ed,sm);idd=k;}
      P*=2.;}
    float scr=pn(vec2(u.x*6.,u.y*256.),256.)*pn(vec2(u.x*3.,u.y*128.),128.);
    float grime=pf(u,6.,6);vec2 rf=fract(u*32.)-.5;float rv=smoothstep(.16,.10,length(rf))*step(.72,h21(mod(floor(u*32.),32.)));
    h=h+ed*.7+rv*.22;
    r=.30+.18*idd+.30*smoothstep(.45,.75,grime)+.10*scr;s=(.80+.12*idd)*mix(.5,1.,ed)*(1.-.32*smoothstep(.45,.8,grime));
    return vec3(h,r,s);`,
  rock: `
    vec2 w=u+.03*vec2(pf(u,6.,4),pf(u+.5,6.,4));
    float a=pr(w,4.,7),b=pf(w,12.,7);vec3 v=vor(w,7.);float cr=smoothstep(0.,.10,v.y-v.x);
    float strat=pn(vec2(u.x*3.,u.y*30.+pf(u,4.,3)*6.),30.);
    float h=a*1.15+b*.55+.10*cr+v.z*.12+strat*.10;
    return vec3(h,.80+.12*b-.10*a,.35+.55*a+.35*(b-.5)+.12*(v.z-.5));`,
  sand: `
    vec2 w=u+.035*vec2(pf(u,3.,4),pf(u+.37,3.,4));
    float rp=.5+.5*sin((w.y*22.+w.x*4.+2.2*pf(u,4.,3))*6.2831853);rp=pow(rp,1.4);
    float g=pf(u,120.,2),m=pf(u,4.,5);
    float h=rp*.34*smoothstep(.25,.6,m)+g*.09+m*.5;
    return vec3(h,.88-.1*g,.52+.20*m+.12*rp+.18*(g-.4));`,
  snow: `
    vec2 w=u+.05*vec2(pf(u,3.,4),pf(u+.37,3.,4));
    float d=pf(vec2(w.x*.5,w.y),5.,7),r=pr(w,5.,5),g=pf(u,160.,2);
    float h=d*.8+r*.16+g*.05;return vec3(h,.52+.25*g,.80+.18*d+.05*g);`,
  basalt: `
    vec2 w=u+.02*vec2(pf(u,8.,4),pf(u+.4,8.,4));vec3 v=vor(w,9.);vec3 v2=vor(w+.31,26.);
    float cr=smoothstep(0.,.16,v.y-v.x),cr2=smoothstep(0.,.2,v2.y-v2.x),b=pf(w,16.,6),a=pr(w,5.,6);
    float h=cr*.55+cr2*.16+b*.4+a*.4;return vec3(h,.72+.2*b-.12*v.z,.28+.35*a+.25*b-.18*(1.-cr));`,
};

const VS = `varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;

export async function bakeTexture(engine, kind, size, bump = 1) {
  const r = engine.renderer;
  const hm = engine.shader(`varying vec2 vUv;${NOISE}${PN}vec3 k(vec2 u){${KINDS[kind]}}void main(){gl_FragColor=vec4(k(vUv),1.);}`, {});
  const a = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  await engine.ready(hm); engine.pass(hm, a); await engine.sync();
  const nm = engine.shader(`varying vec2 vUv;uniform sampler2D t;uniform float px,k;
    float H(vec2 o){return texture2D(t,vUv+o*px).r;}
    void main(){float dx=(H(vec2(1,0))-H(vec2(-1,0)))*2.+H(vec2(1,1))-H(vec2(-1,1))+H(vec2(1,-1))-H(vec2(-1,-1));
      float dy=(H(vec2(0,1))-H(vec2(0,-1)))*2.+H(vec2(1,1))-H(vec2(1,-1))+H(vec2(-1,1))-H(vec2(-1,-1));
      vec3 n=normalize(vec3(-dx*k,-dy*k,1.));vec3 c=texture2D(t,vUv).rgb;gl_FragColor=vec4(n.xy*.5+.5,clamp(c.g,0.,1.),clamp(c.b,0.,1.));}`,
    { t: { value: a.texture }, px: { value: 1 / size }, k: { value: bump * size / 1024 * 3 } });
  const o = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: engine.maxAniso });
  await engine.ready(nm); engine.pass(nm, o); await engine.sync();
  a.dispose(); hm.dispose(); nm.dispose();
  o.texture.userData = { shared: true };
  return o.texture;
}
export const TEX_KINDS = Object.keys(KINDS);
