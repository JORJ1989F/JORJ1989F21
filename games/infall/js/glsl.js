// INFALL. Produced by Jack Orville Rose Jr.
// Shared GLSL: noise, star fields, and light bending around the black hole.

// uZero is always 0. Starting loops from it stops the Windows shader compiler unrolling them, which could take minutes.
export const NOISE = /* glsl */`
uniform int uZero;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
const mat3 RM=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fbm(vec3 p,int o){float s=0.,a=.5;for(int i=uZero;i<o;i++){s+=a*vn(p);p=RM*p*2.02+11.3;a*=.5;}return s;}
float ridged(vec3 p,int o){float s=0.,a=.5;for(int i=uZero;i<o;i++){float n=1.-abs(vn(p)*2.-1.);s+=a*n*n;p=RM*p*2.03+7.7;a*=.5;}return s;}
`;

// Temperature 0..1 to a black-body-like colour (deep red to blue-white).
export const HEAT = /* glsl */`
vec3 heat(float t){
  t=clamp(t,0.,1.6);
  vec3 c=vec3(1.,.09,.015);
  c=mix(c,vec3(1.,.30,.07),smoothstep(.08,.34,t));
  c=mix(c,vec3(1.,.60,.27),smoothstep(.30,.58,t));
  c=mix(c,vec3(1.,.86,.66),smoothstep(.55,.85,t));
  c=mix(c,vec3(.86,.93,1.),smoothstep(.85,1.25,t));
  return c*smoothstep(-.05,.35,t);
}
`;

export const STARS = /* glsl */`
vec3 starLayer(vec3 rd,float sc,float dens,float px,float seed){
  vec3 p=rd*sc,i=floor(p),c=vec3(0);
  for(int a=uZero;a<8;a++){
    vec3 o=vec3(a&1,(a>>1)&1,(a>>2)&1),id=i+floor(fract(p)-.5)+o;
    vec3 r=h33(id+seed);
    float m=h31(id*1.7+seed+4.);
    if(m>dens)continue;
    vec3 q=normalize(id+.2+.6*r);
    float d=length(rd-q);
    float mag=pow(h31(id+seed+9.),14.)*16.+.12+.5*pow(h31(id+seed+2.),4.);
    float w=px*(.86+.05*min(mag,8.));
    float s=exp(-d*d/(w*w))+.0035*mag/(1.+d*d/(w*w*5.))*smoothstep(18.*px,0.,d);
    vec3 col=mix(vec3(1.,.62,.38),vec3(.62,.76,1.),smoothstep(.15,.85,r.x));
    col=mix(col,vec3(1),.45);
    c+=col*s*mag;
  }
  return c;
}
`;

// Null geodesics round a non-spinning black hole with horizon radius 1.
// p: camera position, v: unit ray direction. Returns the bent direction in v, disc light in col, and its cover in a.
export const HOLE = /* glsl */`
uniform float uDiskT;
vec4 diskAt(vec3 p,vec3 v){
  float r=length(p.xz);
  if(r<2.35||r>15.)return vec4(0);
  float ph=atan(p.z,p.x),w=1.35/pow(r,1.5);
  float a=ph-w*uDiskT;
  vec2 cs=vec2(cos(a),sin(a));
  float n=fbm(vec3(r*3.1,cs*2.2),5);
  float n2=fbm(vec3(r*10.,cs*5.+3.),4);
  float n3=fbm(vec3(r*1.1+9.,cs*1.4),3);
  float d=smoothstep(.30,.72,n)*.75+.45*smoothstep(.35,.75,n2);
  d*=.45+1.1*n3;
  float env=smoothstep(2.35,3.3,r)*pow(smoothstep(15.,4.,r),1.35);
  float dens=env*(.16+1.25*d);
  float beta=sqrt(.5/max(r-1.,.6));
  vec3 vel=normalize(vec3(-p.z,0.,p.x))*beta;
  float g=sqrt(max(1.-1.5/r,.03))/(1.+dot(vel,v));
  float T=1.02*pow(3./r,.72)*g;
  vec3 c=heat(T)*pow(g,3.)*pow(3./r,1.55)*(.25+1.7*d);
  return vec4(c*7.5,clamp(dens*1.15,0.,1.));
}
bool bend(vec3 p,inout vec3 v,out vec3 col,out float cover,int steps){
  col=vec3(0);cover=0.;
  vec3 hv=cross(p,v);float h2=dot(hv,hv);
  float r=length(p);
  float far=max(r*1.02,32.);
  for(int i=uZero;i<steps;i++){
    r=length(p);
    if(r<1.004)return true;
    if(r>far&&dot(p,v)>0.)break;
    float dt=clamp(.085*r,.03,2.4);
    if(r<4.)dt=min(dt,.09*(r-.75));
    dt=max(dt,.012);
    float ay=abs(p.y),vy=abs(v.y);
    vec3 a0=-1.5*h2*p/pow(r,5.);
    vec3 q=p+v*dt+.5*a0*dt*dt;
    float r1=length(q);
    vec3 a1=-1.5*h2*q/pow(max(r1,.4),5.);
    vec3 nv=v+.5*(a0+a1)*dt;
    if(p.y*q.y<0.){
      float t=p.y/(p.y-q.y);
      vec4 d=diskAt(mix(p,q,t),normalize(nv));
      col+=(1.-cover)*d.rgb*d.a;cover+=(1.-cover)*d.a;
      if(cover>.985)return true;
    }
    p=q;v=nv;
  }
  v=normalize(v);
  return false;
}
`;

// Height fog coloured by the sky itself, so distance melts into the horizon.
const FOG_AMT = /* glsl */`
uniform vec4 uFogP;
float fogAmt(vec3 rd,float d,float cy){
  float b=uFogP.y,k=rd.y*b;
  float base=uFogP.x*exp(-clamp(b*(cy-uFogP.z),-6.,40.));
  float t=abs(k*d)<1e-3?d:(1.-exp(-clamp(k*d,-30.,30.)))/k;
  return 1.-exp(-min(base*t,30.));
}`;
export const FOG = /* glsl */`uniform samplerCube uFogCube;uniform float uFogGain;${FOG_AMT}
vec3 fogCol(vec3 rd){vec3 q=normalize(vec3(rd.x,max(rd.y,uFogP.w),rd.z));return textureCube(uFogCube,q).rgb*uFogGain;}
`;
export const FOG_V = FOG_AMT; // for vertex shaders, which only need the amount
