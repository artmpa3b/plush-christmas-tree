// A living plush Christmas tree. WebGL2, no dependencies.
// createTree(canvas, stage) draws the scene into canvas and fits it into the box of the stage element.
export function createTree(canvas,stage,{calm=false,podium=false,lightPage=true,signEvery=3,lightsOn=8,onLost,onSound=()=>{},onGlow=()=>{}}={}){
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:true,powerPreference:'high-performance'});
if(!gl)return null;
const small=Math.min(innerWidth,innerHeight)<600;
const abort=new AbortController(),on=(t,e,f)=>t.addEventListener(e,f,{signal:abort.signal});

/* ---------- settings ---------- */
const HAIRS=small?125000:290000;      // hairs on the ribbon
const BALL_HAIRS=small?4000:7000;    // hairs on one ball
const SIGN_HAIRS=small?6000:12000;   // hairs on the sign
const SIGN_EVERY=signEvery;          // every third click gives the sign instead of a ball, 0: balls only
const BALL_SIZE=.47,SIGN_SIZE=.76,SIGN_COLOR=[1,.88,.72];
const MAX_BALLS=60,MAX_FLOOR=small?24:45;    // ornaments on the tree and on the floor
const LIGHTS_ON=lightsOn,LIGHTS_OFF=Math.min(3,lightsOn-1);       // how many ornaments switch the garland on and off
const SNOW=small?620:1500;            // snow specks on the branches
const FALL_SPEED=22;                 // speed at which the ribbon coils
const COLORS=[[1,.13,.004],[1,.5,.004],[.88,.014,.016],[.003,.21,.76]]; // orange, yellow, red, blue (linear RGB)

/* ---------- shape: a spiral with a curl on top ---------- */
const KEYS=[ // coil radius, height and centre shift at every quarter turn
 [2.6,.1,.28],[2.66,-.02,.28],[2.84,-.02,.26],[2.8,.02,.23],[2.78,.14,.25],[2.62,.52,.23],[2.4,1.05,.2],[2.26,1.56,.18],[2.12,1.92,.17],
 [1.88,2.7,.14],[1.68,2.9,.12],[1.63,3.32,.1],[1.59,3.84,.09],[1.22,4.45,.06],[.98,4.72,.04],[.93,5.02,.02],[.89,5.5,0]];
const TIP=[[.6,5.92,-.12],[.14,6.22,-.02],[-.08,6.64,.02],[.12,7.01,.04],[.36,7.38,.05],[.5,7.78,.02]];
const WIDE=1.29,TALL=.93;
const cr=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
function buildCurve(){
  let pts=[];const K=KEYS.length-1,k=i=>KEYS[clamp(i,0,K)];
  for(let i=0;i<K;i++)for(let j=0;j<16;j++){
    const t=j/16,a=(-.75+(i+t)*.25)*Math.PI*2;
    const y=cr(k(i-1)[1],k(i)[1],k(i+1)[1],k(i+2)[1],t),r=cr(k(i-1)[0],k(i)[0],k(i+1)[0],k(i+2)[0],t)*lerp(WIDE,1.12,clamp(y/6,0,1));
    pts.push([Math.sin(a)*r+cr(k(i-1)[2],k(i)[2],k(i+1)[2],k(i+2)[2],t)*.4,y,Math.cos(a)*r]);
  }
  const T=[pts[pts.length-8],[KEYS[K][0]*1.12,KEYS[K][1],0],...TIP],q=i=>T[clamp(i,0,T.length-1)];
  for(let i=1;i<T.length-1;i++)for(let j=0;j<10;j++)pts.push([0,1,2].map(c=>cr(q(i-1)[c],q(i)[c],q(i+1)[c],q(i+2)[c],j/10)));
  pts.push(T[T.length-1]);
  for(let n=0;n<8;n++)pts=pts.map((p,i)=>i&&i<pts.length-1?p.map((v,c)=>v*.5+(pts[i-1][c]+pts[i+1][c])*.25):p);
  return pts.map(p=>[p[0],p[1]*TALL,p[2]]);
}
const N=400,M=200,SEC=16;
const raw=buildCurve(),acc=[0];
for(let i=1;i<raw.length;i++)acc[i]=acc[i-1]+Math.hypot(raw[i][0]-raw[i-1][0],raw[i][1]-raw[i-1][1],raw[i][2]-raw[i-1][2]);
const L=acc[acc.length-1],DS=L/(N-1);
const C=new Float32Array(N*3),R0=new Float32Array(N),R=new Float32Array(N);
for(let i=0,j=0;i<N;i++){
  const s=i*DS;while(j<raw.length-2&&acc[j+1]<s)j++;
  const t=clamp((s-acc[j])/(acc[j+1]-acc[j]),0,1);
  for(let c=0;c<3;c++)C[i*3+c]=lerp(raw[j][c],raw[j+1][c],t);
  R0[i]=lerp(.76,.62,smooth(.3,.8,s/L))*lerp(.62,1,smooth(0,3.4,s)); // the start is a little thinner and hides under the coil
  const e=clamp(1-Math.min(s,L-s)/R0[i],0,1);           // rounded ends
  R[i]=R0[i]*Math.sqrt(Math.max(.004,1-e*e));
}

/* ---------- ribbon physics ---------- */
const P=new Float32Array(N*3),Pp=new Float32Array(N*3),D3=new Float32Array(N*3),V=new Float32Array(N*3);
const Tn=new Float32Array(N*3),Nr=new Float32Array(N*3),Bn=new Float32Array(N*3),Lag=new Float32Array(N*3);
let F=-14,speed=6,squash=0,squashV=0,landed=false,landedAt=0,frozen=false,clock=0,active=0,balls=[],fresh=true;
const at=(A,x,c)=>{x=clamp(x,0,N-1);const i=Math.min(N-2,x|0);return lerp(A[i*3+c],A[i*3+3+c],x-i)};
function kick(i,x,y,z,w=5){for(let j=Math.max(0,i-w*3|0);j<Math.min(N,i+w*3);j++){const g=Math.exp(-(((j-i)/w)**2));V[j*3]+=x*g;V[j*3+1]+=y*g;V[j*3+2]+=z*g}}
function physics(dt){
  if(!frozen&&F<L){
    const was=F;
    speed=F<0?Math.min(26,speed+60*dt):lerp(speed,clamp((L-F)*3+1.6,1.2,FALL_SPEED),1-Math.exp(-5*dt));
    F=Math.min(L,F+speed*dt);
    if(F>0){const i=F/DS|0,k=was<0?6:dt*26;kick(i,-at(C,i,0)*k*.12,-k,-at(C,i,2)*k*.12,6)}
    if(F>=L){squashV=-.75;landed=true;landedAt=clock}
    active=2;
  }
  const n=2,h=dt/n,T=1500;
  for(let q=0;q<n;q++){
    for(let i=0;i<N;i++)for(let c=0;c<3;c++){
      const j=i*3+c,a=i?D3[j-3]:D3[j],b=i<N-1?D3[j+3]:D3[j];
      V[j]+=((a+b-2*D3[j])*T-D3[j]*95-V[j]*5.5)*h;
    }
    for(let j=0;j<N*3;j++)D3[j]=clamp(D3[j]+V[j]*h,-.5,.5);
    squashV+=(-squash*110-squashV*5)*h;squash+=squashV*h;
  }
}
function pose(dt){
  Pp.set(P);
  const f=clamp(F,0,L)/DS,lift=Math.max(0,-F),b=[0,1,2].map(c=>at(C,f,c));
  let t=[0,1,2].map(c=>at(C,f+.5,c)-at(C,f-.5,c));const tl=Math.hypot(...t);t=t.map(v=>v/tl);
  const bend=1.25,sy=1+squash,sx=1-squash*.45;
  for(let i=0;i<N;i++){
    const j=i*3,d=(i-f)*DS;let x,y,z;
    if(d<=0&&F>=0){x=C[j];y=C[j+1];z=C[j+2]}
    else{ // still falling: from the touch point the ribbon bends smoothly upward, toward the axis
      const e=bend*(1-Math.exp(-d/bend)),u=d-e,g=Math.exp(-Math.max(0,d-.3)/6.5),w=smooth(0,7,d)*.5;
      x=(b[0]+t[0]*e)*g+Math.sin(d*.42+clock*5)*w;
      z=(b[2]+t[2]*e)*g+Math.cos(d*.36+clock*4.2)*w;
      y=b[1]+t[1]*e+u+lift;
    }
    const q=lean*Math.pow(clamp(C[j+1]/7,0,1.1),1.25)*(d<=0?1:0);
    P[j]=x*sx+D3[j]+q*(cam.x?cam.x[0]:1);P[j+1]=y*sy+D3[j+1]-Math.abs(q)*Math.abs(lean)*.1;P[j+2]=z*sx+D3[j+2]+q*(cam.x?cam.x[2]:0);
  }
  // tangent and a twist-free frame
  let nx=0,ny=1,nz=0;
  for(let i=0;i<N;i++){
    const a=Math.max(0,i-1)*3,c=Math.min(N-1,i+1)*3,j=i*3;
    let x=P[c]-P[a],y=P[c+1]-P[a+1],z=P[c+2]-P[a+2],l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
    let q=nx*x+ny*y+nz*z;nx-=q*x;ny-=q*y;nz-=q*z;l=Math.hypot(nx,ny,nz);
    if(l<1e-4){nx=1;ny=0;nz=0;q=x;nx-=q*x;ny-=q*y;nz-=q*z;l=Math.hypot(nx,ny,nz)}
    nx/=l;ny/=l;nz/=l;
    Tn[j]=x;Tn[j+1]=y;Tn[j+2]=z;Nr[j]=nx;Nr[j+1]=ny;Nr[j+2]=nz;
    Bn[j]=y*nz-z*ny;Bn[j+1]=z*nx-x*nz;Bn[j+2]=x*ny-y*nx;
  }
  if(fresh){Lag.fill(0);fresh=false}
  else if(dt>0){const k=1-Math.exp(-14*dt);for(let j=0;j<N*3;j++)Lag[j]+=(clamp((P[j]-Pp[j])/dt,-14,14)-Lag[j])*k}
}

/* ---------- touch: a grid of springs over the fur surface ---------- */
const felt=new Float32Array(M*SEC*4),feltV=new Float32Array(M*SEC*4);
let touch=[0,99,0],touchV=[0,0,0],touchOn=0,feltLive=0;
function feel(dt){
  if(touchOn>.02)feltLive=5;
  if(feltLive<=0)return false;feltLive-=dt;
  const rad=.78,sp=Math.hypot(...touchV),go=touchV.map(v=>v/(sp+2)*2.2);
  for(let m=0;m<M;m++){
    const i=Math.min(N-1,m*2),j=i*3,near=touchOn>.02&&Math.hypot(P[j]-touch[0],P[j+1]-touch[1],P[j+2]-touch[2])<R[i]+rad+.1;
    for(let a=0;a<SEC;a++){
      const o=(a*M+m)*4;let x=0,y=0,z=0,k=11,c=2.9;          // soft return with a slight tremble
      if(near){
        const g=a/SEC*Math.PI*2,u=Math.cos(g),v=Math.sin(g),r=R[i]*.85;
        const dx=P[j]+(Nr[j]*u+Bn[j]*v)*r-touch[0],dy=P[j+1]+(Nr[j+1]*u+Bn[j+1]*v)*r-touch[1],dz=P[j+2]+(Nr[j+2]*u+Bn[j+2]*v)*r-touch[2];
        const l=Math.hypot(dx,dy,dz),w=smooth(rad,.08,l)*touchOn;
        if(w>.01){const q=2.1*w/Math.max(l,.06);x=dx*q+go[0]*w;y=dy*q+go[1]*w;z=dz*q+go[2]*w;k=11+320*w;c=2.9+27*w}
      }
      feltV[o]+=((x-felt[o])*k-feltV[o]*c)*dt;feltV[o+1]+=((y-felt[o+1])*k-feltV[o+1]*c)*dt;feltV[o+2]+=((z-felt[o+2])*k-feltV[o+2]*c)*dt;
      felt[o]+=feltV[o]*dt;felt[o+1]+=feltV[o+1]*dt;felt[o+2]+=feltV[o+2]*dt;
    }
  }
  return true;
}

/* ---------- soft light: shadows and occlusion between coils ---------- */
const light=new Float32Array(M*SEC*4),OCC=[];
let key=[0,1,0];
function shade(px,py,pz,nx,ny,nz,s,self){
  let ao=0,sh=1;
  for(let k=0;k<OCC.length;k++){
    const o=OCC[k];if(o.id===self||(self===-1&&o.id===-1&&Math.abs(o.s-s)<1.7))continue;
    const x=o.x-px,y=o.y-py,z=o.z-pz,d2=x*x+y*y+z*z,r2=o.r*o.r;
    const nd=x*nx+y*ny+z*nz;
    if(nd>0&&d2<20){const d=Math.sqrt(d2);ao+=Math.min(.6,nd/d*r2/(d2+.15)*o.w)}
    const t=x*key[0]+y*key[1]+z*key[2];
    if(t>0){const p=(d2-t*t)/r2;if(p<3.4)sh=Math.min(sh,lerp(.22,1,smooth(0,3.4,p)))}
  }
  return [Math.exp(-ao*1.9),sh];
}
function bake(){
  OCC.length=0;
  for(let i=0;i<N;i+=4)if(i*DS<F+1.5)OCC.push({id:-1,s:i*DS,x:P[i*3],y:P[i*3+1],z:P[i*3+2],r:R[i]*.95,w:.5});
  balls.forEach((b,k)=>{if(!b.free&&b.size>.02)OCC.push({id:k,s:0,x:b.p[0],y:b.p[1],z:b.p[2],r:b.size*(b.sign?.5:1),w:.9})});
  for(let m=0;m<M;m++){
    const j=Math.min(N-1,m*2)*3,i=j/3,air=smooth(.5,3.5,i*DS-F);   // air=1: this part is still falling, nothing around it, full light
    for(let a=0;a<SEC;a++){
      const g=a/SEC*Math.PI*2,c=Math.cos(g),s=Math.sin(g);
      const x=Nr[j]*c+Bn[j]*s,y=Nr[j+1]*c+Bn[j+1]*s,z=Nr[j+2]*c+Bn[j+2]*s,r=R[i]*.85;
      const v=air===1?[1,1]:shade(P[j]+x*r,P[j+1]+y*r,P[j+2]+z*r,x,y,z,i*DS,-1),o=(a*M+m)*4;
      // the side facing the inside of the tree barely sees the sky
      const rr=Math.hypot(P[j],P[j+2])+.001,inw=smooth(.25,-.75,(x*P[j]+z*P[j+2])/rr)*smooth(.15,.8,rr)*(1-smooth(F-2,F+.8,i*DS))*(1-smooth(5.2,6.2,C[j+1]));
      light[o]=lerp(v[0]*(1-.72*inw),1,air);light[o+1]=lerp(v[1]*(1-.8*inw),1,air);
    }
  }
}

/* ---------- podium: two tiers, or a bare floor that only takes shadows ---------- */
const R1=4.67,R2=5.6,H1=podium?.62:0,H2=podium?.95:0,FRONT=podium?R2:4;
const SHADE=podium?'.2,.04,.02':lightPage?'.13,.13,.17':'.01,.01,.02'; // shadow colour, sRGB: must be darker than the page
function podiumMesh(){
  const out=[],SEG=160,ring=(p,q,tier)=>{ // p,q: [radius, height, normal r, normal y]
    for(let i=0;i<SEG;i++){
      const v=[[p,i],[q,i],[q,i+1],[p,i],[q,i+1],[p,i+1]];
      for(const [k,j] of v){const a=j/SEG*Math.PI*2,x=Math.sin(a),z=Math.cos(a);out.push(x*k[0],k[1],z*k[0],x*k[2],k[3],z*k[2],tier)}
    }
  };
  const tier=(R,y,h,t)=>{
    const b=.07,p=[[0,y,0,1],[R-b,y,0,1]];
    for(let i=1;i<=6;i++){const a=i/6*Math.PI/2;p.push([R-b+Math.sin(a)*b,y-b+Math.cos(a)*b,Math.sin(a),Math.cos(a)])}
    p.push([R,y-h,1,0]);
    for(let i=0;i<p.length-1;i++)ring(p[i],p[i+1],t);
  };
  const w=podium?9:12,y=-H1-H2,q=(x,z)=>out.push(x,y,z,0,1,0,podium?2:3);
  q(-w,-w);q(w,-w);q(w,w);q(-w,-w);q(w,w);q(-w,w); // the shadow plane, first 6 vertices
  if(podium){tier(R2,-H1,H2,1);tier(R1,0,H1,0)}
  return new Float32Array(out);
}

/* ---------- WebGL ---------- */
const HEAD=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform mat4 uVP;uniform vec3 uEye,uKey,uTouch;uniform float uTime,uPx,uComb,uThick;out vec3 vCol;
float hash(float n){return fract(sin(n*127.1)*43758.5453);}
uniform vec3 uSoft; // contact height, compression, surface under the ornament
vec3 soft(vec3 p,vec3 c){float k=1.-uSoft.y;p.y=uSoft.x+(p.y-uSoft.x)*k;p.xz=c.xz+(p.xz-c.xz)/sqrt(k);float d=max(0.,uSoft.z-p.y);p.xz+=normalize(p.xz-c.xz+1e-4)*d*.5;p.y=max(p.y,uSoft.z);return p;}
// the finger acts as a small ball: it parts the hairs around it
vec3 comb(vec3 p,float r){vec3 d=p-uTouch;float l=length(d);return d/max(l,.04)*smoothstep(r,0.,l)*uComb;}
`;
const SPINE=HEAD+`
uniform sampler2D uSpine,uLight,uFelt;uniform float uLen;
const float N=${N}.,M=${M}.;const int SEC=${SEC};
vec4 row(float x,int y){int i=int(min(floor(x),N-2.));return mix(texelFetch(uSpine,ivec2(i,y),0),texelFetch(uSpine,ivec2(i+1,y),0),x-float(i));}
ivec2 cell(float s,float a,float r){int m=int(clamp(s*(N-1.)*.5+r-.5,0.,M-1.)+.5);float g=a/6.2831853*float(SEC);int k=int(floor(g+fract(r*7.3)));
  return ivec2(m,(k+SEC)%SEC);}
vec2 lit(float s,float a,float r){return texelFetch(uLight,cell(s,a,r),0).xy;}
vec3 warm(float s,float a,float r,float h){float g=texelFetch(uLight,cell(s,a,r),0).z;return vec3(.62,.3,.03)*g*(.25+.75*h);}
vec3 green(vec3 n,vec3 d,vec2 l,vec3 v,float h,float r,float cl){
  vec3 alb=mix(vec3(.001,.045,.003),vec3(.05,.37,.02),h*h*.7+h*.3);
  alb*=.72+.5*r;alb*=.8+.4*cl;
  vec3 m=normalize(n+d*.55);
  float dif=max(0.,dot(m,uKey)*.62+.38);
  float rim=pow(1.-max(0.,dot(n,v)),3.);
  float sp=pow(max(0.,1.-abs(dot(d,normalize(uKey+v)))),5.)*h;
  float occ=mix(.3,1.,h);
  float up=.5+.5*n.y;
  return (alb*(dif*dif*l.y*1.5+l.x*(.14+.26*up)+rim*l.x*.3)+vec3(.07,.13,.01)*sp*l.y*dif+vec3(${podium?'.04,.004,.002':'.012,.014,.012'})*(.35+rim*.9)*(1.-up*.6)*l.x)*occ*mix(.35,1.,l.x)*mix(.4,1.05,smoothstep(0.,.8,up))+vec3(.06,.13,.035)*pow(up,5.)*h*h*l.y*dif;
}`;
const FRAG=`#version 300 es
precision highp float;in vec3 vCol;out vec4 o;
void main(){vec3 c=max(vCol,0.);c=c/(1.+max(max(c.r,c.g),c.b)*.12);o=vec4(mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)),1.);}`;
const VS_HAIR=SPINE+`
layout(location=0) in vec2 aV;layout(location=1) in vec4 aI;
void main(){
  float s=aI.x,a=aI.y,r1=aI.z,r2=aI.w,h=aV.y,x=s*(N-1.);
  vec4 q=row(x,0);vec3 n0=normalize(row(x,1).xyz),t=normalize(row(x,2).xyz),lag=row(x,3).xyz;
  vec3 b=cross(t,n0),n=cos(a)*n0+sin(a)*b,side=cross(t,n);
  float S=s*uLen,R=q.w,e0=clamp(1.-S/.6,0.,1.),e1=clamp(1.-(uLen-S)/.45,0.,1.);
  vec3 cap=normalize(n+t*(e1*e1*2.5-e0*e0*2.5));
  // tufts: neighbouring hairs lean alike
  float c1=sin(S*5.1+sin(a*3.+S*1.7)*1.6),c2=sin(a*5.+S*2.3+sin(S*4.3)*1.4),c3=sin(S*11.+a*4.)*sin(a*9.-S*6.);
  float cl=clamp(.5+.25*c1*c2+.3*c3,0.,1.);
  float len=max(R,.12)*(.25+.15*r1+.08*cl);
  vec3 lean=t*(-.22+.5*c1+(r2-.5)*.9)+side*(.5*c2+(fract(r2*17.3)-.5)*.9);
  vec3 root=q.xyz+n*R*.66;
  vec3 wind=vec3(sin(uTime*1.3+q.y*2.+a),0.,cos(uTime*1.1+q.x*2.))*.02;
  vec3 bend=lean*.62+vec3(0.,-.1,0.)-clamp(lag*.05,-.8,.8)+wind;
  vec3 mid=root+len*cap*.55;
  vec3 felt=texelFetch(uFelt,cell(s,a,r2),0).xyz*(.75+.5*r1);   // memory of touch
  bend+=felt;
  // bend without stretching: the direction turns, the length stays
  vec3 dir=normalize(cap+bend*.45),tip=normalize(cap+bend*1.35);
  vec3 p=root+len*(dir*h+(tip-dir)*h*h*.6)*(1.-.12*min(1.,length(felt)));
  vec3 d=normalize(mix(dir,tip,h)),v=normalize(uEye-p);
  float w=max(.0135*uThick,uPx*.62)*(1.-pow(h,1.7)*.92);
  p+=normalize(cross(d,v)+1e-5)*aV.x*w;
  vCol=green(cap,d,lit(s,a,r2),v,h,r1,cl)+warm(s,a,r2,h);
  gl_Position=uVP*vec4(p,1.);
}`;
const VS_CORE=SPINE+`
layout(location=0) in vec2 aV;
void main(){vec4 q=row(aV.x*(N-1.),0);vec3 n0=normalize(row(aV.x*(N-1.),1).xyz),t=normalize(row(aV.x*(N-1.),2).xyz);
  vec3 n=cos(aV.y)*n0+sin(aV.y)*cross(t,n0),p=q.xyz+n*q.w*.7;
  vCol=green(n,n,lit(aV.x,aV.y,.5),normalize(uEye-p),.12,.5,.5);gl_Position=uVP*vec4(p,1.);}`;
const VS_BALL=HEAD+`
uniform vec3 uC,uA,uCol,uSway;uniform vec2 uLit;uniform float uR,uCore;uniform mat3 uB;
layout(location=0) in vec2 aV;layout(location=1) in vec4 aI;
void main(){
  vec3 n=aI.xyz;float r=aI.w,r2=hash(r+n.x),r3=hash(r2+n.y),h=aV.y;n=uB*n;
  vec3 p,d=n;float tone;
  if(uCore>.5){p=uC+n*uR*.86;h=.3;tone=1.;}
  else{
    vec3 lean=uB*vec3(r-.5,r2-.5,r3-.5)*.95;
    vec3 root=uC+n*uR*.8;lean+=comb(root,uR*1.1)*2.2-uSway;
    d=normalize(n+lean*(.4+h*.6));
    p=root+d*uR*(.19+.13*r)*h;
    vec3 v=normalize(uEye-p);
    p+=normalize(cross(d,v)+1e-5)*aV.x*max(.012*uThick,uPx*.6)*(1.-h*h*.85);tone=.68+.72*r2*r2;
  }
  p=soft(p,uC);
  vec3 v=normalize(uEye-p),m=normalize(n+d*.35);
  float dif=max(0.,dot(m,uKey)*.6+.4),touchAO=mix(.28,1.,smoothstep(-1.,-.25,dot(n,uA)));
  float rim=pow(1.-max(0.,dot(n,v)),3.);
  vec3 alb=mix(uCol*uCol*.5+uCol*.12,uCol,h*.75+.25)*tone;
  vCol=(alb*(dif*uLit.y*1.42+uLit.x*(.4+.2*n.y)+rim*.16)+vec3(.05)*rim*h*uLit.x+(uCol*.3+.004)*pow(max(0.,dot(m,uKey)),3.)*h*uLit.y)*touchAO*mix(.5,1.,h);
  gl_Position=uVP*vec4(p,1.);
}`;
const VS_SIGN=HEAD+`
uniform vec3 uC,uA,uCol,uSway;uniform vec2 uLit;uniform float uR,uCore;uniform mat3 uB;
layout(location=0) in vec2 aV;layout(location=1) in vec4 aI;layout(location=2) in vec3 aN;
void main(){
  vec3 n=uB*aN,root=uC+uB*aI.xyz*uR,p=root,d=n;float r=aI.w,r2=hash(r+aI.x),r3=hash(r2+aI.y),h=aV.y,tone=1.;
  if(uCore>.5)h=.3;
  else{
    vec3 lean=vec3(r-.5,r2-.5,r3-.5)*.9+comb(root,.5)*2.-uSway;
    d=normalize(n+lean*(.4+h*.6));
    p=root+d*uR*(.04+.02*r)*h;
    vec3 v=normalize(uEye-p);
    p+=normalize(cross(d,v)+1e-5)*aV.x*max(.0075*uThick,uPx*.6)*(1.-h*h*.85);tone=.92+.14*r2;
  }
  p=soft(p,uC);
  vec3 v=normalize(uEye-p),m=normalize(n+d*.12);
  float dif=max(0.,dot(m,uKey)*.5+.5);
  vec3 alb=uCol*tone;
  vCol=alb*(dif*uLit.y*1.02+uLit.x*(.3+.14*n.y))*mix(.86,1.,smoothstep(0.,.8,h));
  gl_Position=uVP*vec4(p,1.);
}`;
const VS_PODIUM=`#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;uniform mat4 uVP;out vec3 vP,vN;out float vT;
void main(){vP=aP;vN=aN.xyz;vT=aN.w;gl_Position=uVP*vec4(aP,1.);}`;
const FS_PODIUM=`#version 300 es
precision highp float;in vec3 vP,vN;in float vT;uniform float uYaw,uLaid,uTreeOn;out vec4 o;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float leather(vec2 p){return noise(p*13.)*.5+noise(p*29.)*.35+noise(p*61.)*.15;}
// tier colours from left to right (sRGB)
const vec3 S1[9]=vec3[9](vec3(0.941,0.173,0.110),vec3(0.757,0.043,0.024),vec3(0.780,0.071,0.047),vec3(0.761,0.067,0.047),vec3(0.627,0.031,0.016),vec3(0.529,0.012,0.008),vec3(0.455,0.008,0.008),vec3(0.447,0.016,0.008),vec3(0.490,0.075,0.047));
const vec3 S2[9]=vec3[9](vec3(1.000,0.435,0.290),vec3(0.886,0.157,0.110),vec3(0.804,0.106,0.075),vec3(0.745,0.090,0.071),vec3(0.639,0.031,0.020),vec3(0.561,0.020,0.012),vec3(0.518,0.016,0.008),vec3(0.518,0.039,0.020),vec3(0.518,0.098,0.051));
const vec3 T1[9]=vec3[9](vec3(1.000,0.541,0.392),vec3(1.000,0.384,0.275),vec3(0.980,0.306,0.220),vec3(0.953,0.278,0.204),vec3(0.933,0.251,0.188),vec3(0.910,0.227,0.169),vec3(0.886,0.212,0.165),vec3(0.863,0.204,0.165),vec3(0.835,0.200,0.153));
const vec3 T2[9]=vec3[9](vec3(0.984,0.549,0.400),vec3(1.000,0.447,0.329),vec3(1.000,0.400,0.314),vec3(0.992,0.357,0.275),vec3(0.984,0.337,0.271),vec3(0.965,0.310,0.247),vec3(0.925,0.235,0.188),vec3(0.867,0.231,0.180),vec3(0.867,0.251,0.192));
vec3 ramp(vec3 a[9],float x){x=clamp(x*4.+4.,0.,7.999);int i=int(x);return mix(a[i],a[i+1],smoothstep(0.,1.,x-float(i)));}
void main(){
  if(vT>2.5){ // no podium: soft tree shadow on the bare floor
    float an=atan(vP.x,vP.z)-uYaw+4.7123890,q=mod(an,6.2831853);
    float on=max(max(smoothstep(0.,.7,uLaid-q),smoothstep(5.3,6.28,q)*smoothstep(0.,.9,uLaid)),smoothstep(6.3,7.4,uLaid))*uTreeOn;
    float away=length(vP.xz-vec2(.15,0.))-3.5,wide=mix(1.3,3.4,smoothstep(-3.4,4.2,vP.x));
    float a=smoothstep(wide,0.,away);a=a*a*.42+smoothstep(.7,-.5,away)*.36;a*=on*mix(.6,1.,smoothstep(-3.2,1.,vP.x));
    o=vec4(vec3(${SHADE})*a,a);return;
  }
  if(vT>1.5){ // soft podium shadow on the floor
    vec2 q=vec2(vP.x-.85,vP.z+.1);float d=length(q)/${R2.toFixed(2)};
    float a=smoothstep(1.3,.84,d);a=a*a*.7*smoothstep(-.6,.9,vP.x/${R2.toFixed(2)});
    float c=smoothstep(1.06,.98,length(vP.xz)/${R2.toFixed(2)})*.35;a=max(a,c);o=vec4(vec3(.3,.1,.05)*a,a);return;
  }
  vec3 n=normalize(vN);float r=length(vP.xz),low=step(.5,vT),R=mix(${R1.toFixed(2)},${R2.toFixed(2)},low),x=vP.x/R,top=smoothstep(.45,.9,n.y);
  vec2 uv=mix(vec2(atan(vP.x,vP.z)*r,vP.y),vP.xz,top);
  vec3 side=low>.5?ramp(S2,x):ramp(S1,x),tp=low>.5?ramp(T2,x):ramp(T1,x);
  vec3 col=pow(mix(side,tp,top),vec3(2.2));
  float g=leather(uv);col*=1.+(g-.5)*mix(.05,.16,low);
  col+=vec3(.16,.05,.025)*smoothstep(.3,.65,n.y)*smoothstep(1.,.8,n.y)*(1.-.5*smoothstep(-.6,.9,x));   // thin highlight on the edge
  if(low>.5)col*=mix(1.,mix(.72,1.,smoothstep(0.,.35,r-${R1.toFixed(2)})),top);                        // slightly darker where the tiers meet
  else if(top>0.){ // soft tree shadow: narrow on the left, long on the right
    float an=atan(vP.x,vP.z)-uYaw+4.7123890,q=mod(an,6.2831853);
    float on=max(smoothstep(0.,.7,uLaid-q),smoothstep(6.3,7.4,uLaid))*uTreeOn;
    float away=length(vP.xz-vec2(.1,0.))-3.5,sh=smoothstep(mix(.75,1.9,smoothstep(-3.4,3.8,vP.x)),.1,away)*smoothstep(-2.4,-.7,away);
    sh=max(sh,smoothstep(.3,-.6,away)*.75);
    col*=mix(vec3(1.),vec3(.2,.1,.14),top*on*sh*mix(.5,1.,smoothstep(-3.2,-.4,vP.x)));
  }
  col=max(col,0.);o=vec4(pow(col,vec3(1./2.2)),1.);
}`;
const VS_BLOB=`#version 300 es
layout(location=0) in vec2 aV;uniform mat4 uVP;uniform vec4 uC;out vec2 vV;void main(){vV=aV;gl_Position=uVP*vec4(uC.xyz+vec3(aV.x,0.,aV.y)*uC.w,1.);}`;
const FS_BLOB=`#version 300 es
precision highp float;in vec2 vV;uniform float uA;out vec4 o;void main(){float a=smoothstep(1.,.05,length(vV));a*=a*uA*1.3;a=min(a,.8);o=vec4(vec3(${SHADE})*a,a);}`;
const VS_DOT=`#version 300 es
layout(location=0) in vec2 aV;layout(location=1) in vec4 aP;layout(location=2) in vec4 aC;uniform mat4 uVP;uniform vec3 uEye,uX,uY;out vec2 vV;out vec4 vC;
void main(){vV=aV;vC=aC;vec3 p=aP.xyz+normalize(uEye-aP.xyz)*mix(.34,.06,aC.a)+(uX*aV.x+uY*aV.y)*aP.w;gl_Position=uVP*vec4(p,1.);}`;
const FS_DOT=`#version 300 es
precision highp float;in vec2 vV;in vec4 vC;uniform float uTint;out vec4 o;
void main(){float d=length(vV);if(d>1.)discard;
  if(vC.a<.01){float g=exp(-d*d*5.)*(1.-d*d);if(uTint>.5){g*=vC.r*1.5;o=vec4(vec3(1.,.62,.16)*g,g*.86);}else o=vec4(vC.rgb*g,0.);return;} // halo: adds light to the fur, tints a light page
  float a=smoothstep(1.,.55,d)*vC.a;o=vec4(vC.rgb*(.86+.14*smoothstep(-.6,.5,vV.y))*a,a);}`;
function prog(vs,fs){
  const p=gl.createProgram();
  for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);
    if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(o));gl.attachShader(p,o)}
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))console.error(gl.getProgramInfoLog(p));
  const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a]=gl.getUniformLocation(p,a)}
  return {p,u};
}
const hairP=prog(VS_HAIR,FRAG),coreP=prog(VS_CORE,FRAG),ballP=prog(VS_BALL,FRAG),signP=prog(VS_SIGN,FRAG),podP=prog(VS_PODIUM,FS_PODIUM),blobP=prog(VS_BLOB,FS_BLOB),dotP=prog(VS_DOT,FS_DOT);
const buf=(d,t=gl.ARRAY_BUFFER)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,gl.STATIC_DRAW);return b};
const blade=k=>{const a=[];for(let i=0;i<k;i++)a.push(-1,i/k,1,i/k);a.push(0,1);return new Float32Array(a)};
function vao(verts,inst){
  const v=gl.createVertexArray();gl.bindVertexArray(v);
  buf(verts);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  if(inst){buf(inst);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,0,0);gl.vertexAttribDivisor(1,1)}
  return v;
}
// ribbon hairs: density follows the thickness
const inst=new Float32Array(HAIRS*4);
for(let i=0;i<HAIRS;i++){let s;do s=Math.random();while(Math.random()*.76>R0[Math.round(s*(N-1))]);
  inst[i*4]=s;inst[i*4+1]=Math.random()*Math.PI*2;inst[i*4+2]=Math.random();inst[i*4+3]=Math.random()}
const hairV=vao(blade(3),inst);
// dark base under the fur
const CS=16,cv=[],ci=[];
for(let i=0;i<N;i++)for(let j=0;j<=CS;j++)cv.push(i/(N-1),j/CS*Math.PI*2);
for(let i=0;i<N-1;i++)for(let j=0;j<CS;j++){const a=i*(CS+1)+j,b=a+CS+1;ci.push(a,b,a+1,a+1,b,b+1)}
const coreV=vao(new Float32Array(cv));buf(new Uint32Array(ci),gl.ELEMENT_ARRAY_BUFFER);
// ball: points on a Fibonacci sphere
const bi=new Float32Array(BALL_HAIRS*4),GA=Math.PI*(3-Math.sqrt(5));
for(let i=0;i<BALL_HAIRS;i++){const y=1-2*(i+.5)/BALL_HAIRS,r=Math.sqrt(1-y*y),a=i*GA+Math.random()*.02;bi.set([Math.cos(a)*r,y,Math.sin(a)*r,Math.random()],i*4)}
for(let i=BALL_HAIRS-1;i>0;i--){const j=Math.random()*(i+1)|0,t=bi.slice(i*4,i*4+4);bi.copyWithin(i*4,j*4,j*4+4);bi.set(t,j*4)} // shuffled: ornaments on the floor need only a part of the hairs
const ballV=vao(blade(2),bi);
const sv=[],si=[];
for(let i=0;i<=20;i++)for(let j=0;j<=32;j++){const t=i/20*Math.PI,a=j/32*Math.PI*2;sv.push(Math.sin(t)*Math.cos(a),Math.cos(t),Math.sin(t)*Math.sin(a),.5)}
for(let i=0;i<20;i++)for(let j=0;j<32;j++){const a=i*33+j,b=a+33;si.push(a,b,a+1,a+1,b,b+1)}
const sphV=gl.createVertexArray();gl.bindVertexArray(sphV);buf(new Float32Array(sv));gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,0,0);buf(new Uint32Array(si),gl.ELEMENT_ARRAY_BUFFER);
gl.bindVertexArray(null);
// the sign: five rays from one point and a stub below, extruded into a volume
const RAY=.13,LEN=.97,DEEP=.15,THICK=DEEP;
const SHAPE=[0,45,90,135,180].map(g=>{const a=g*Math.PI/180,c=Math.cos(a),q=Math.sin(a);
  const tip=[...Array(9)].map((_,i)=>{const t=(i/8-.5)*Math.PI;return [LEN-RAY+Math.cos(t)*RAY*1.1,Math.sin(t)*RAY*1.1]});
  return [[0,-RAY*.8],...tip,[0,RAY*.8]].map(([x,y])=>[x*c-y*q,x*q+y*c])});
SHAPE.push([[-.27,-.095],[-.12,-.25],[.12,-.25],[.27,-.095],[.12,.02],[-.12,.02]]);
// distance to the nearest polygon edge (inside > 0) and its normal
const edge=(g,x,y)=>{let d=9,n=null;g.forEach((a,i)=>{const b=g[(i+1)%g.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=(b[1]-a[1])/l,ny=-(b[0]-a[0])/l,q=(a[0]-x)*nx+(a[1]-y)*ny;if(q<d){d=q;n=[nx,ny]}});return {d,n}};
const deepest=(x,y)=>SHAPE.map(g=>edge(g,x,y)).reduce((a,b)=>b.d>a.d?b:a);
// an edge is picked in proportion to its length, otherwise the rounded tips grow denser
const pickEdge=g=>{const l=g.map((a,i)=>{const b=g[(i+1)%g.length];return Math.hypot(b[0]-a[0],b[1]-a[1])});let q=Math.random()*l.reduce((a,b)=>a+b),i=0;while((q-=l[i])>0&&i<l.length-1)i++;return i};
function signHairs(){
  const out=[];
  while(out.length<SIGN_HAIRS*7){
    if(Math.random()<.56){ // front and back
      const x=Math.random()*2-1,y=Math.random()*1.3-.3,e=deepest(x,y);if(e.d<0)continue;
      const f=Math.random()<.5?-1:1,k=1-Math.min(1,e.d/RAY),t=k*1.3,l=Math.hypot(t,1);
      out.push(x,y,f*DEEP*(.35+.65*Math.sqrt(1-k*k)),Math.random(),e.n[0]*t/l,e.n[1]*t/l,f/l);
    }else{ // side faces
      const g=SHAPE[Math.random()*SHAPE.length|0],i=pickEdge(g),a=g[i],b=g[(i+1)%g.length],w=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const q=Math.random(),x=lerp(a[0],b[0],q),y=lerp(a[1],b[1],q);if(deepest(x,y).d>.004)continue;
      const z=Math.random()*2-1,t=z*Math.abs(z)*.9,l=Math.hypot(t,1);
      out.push(x,y,z*DEEP*.55,Math.random(),(b[1]-a[1])/w/l,-(b[0]-a[0])/w/l,t/l);
    }
  }
  return new Float32Array(out);
}
function signBody(){ // three layers inset toward the middle: the body is round and solid from any side
  const o=[],tri=(n,...p)=>p.forEach(v=>o.push(...v,.5,...n));
  const inset=(g,q)=>g.map((p,i)=>{const a=g[(i+g.length-1)%g.length],b=g[(i+1)%g.length],n=(u,v)=>{const l=Math.hypot(v[0]-u[0],v[1]-u[1])||1;return [(v[1]-u[1])/l,-(v[0]-u[0])/l]},m=n(a,p),k=n(p,b),x=m[0]+k[0],y=m[1]+k[1],l=Math.hypot(x,y)||1;return [p[0]-x/l*q,p[1]-y/l*q]});
  for(const [z,q] of [[.45,0],[.78,.3],[.95,.6]])for(const g of SHAPE.map(s=>inset(s,q*RAY))){
    const DEEP=THICK*z;
    for(const f of [-1,1])for(let i=1;i<g.length-1;i++)tri([0,0,f],[...g[0],f*DEEP],[...g[i],f*DEEP],[...g[i+1],f*DEEP]);
    g.forEach((a,i)=>{const b=g[(i+1)%g.length],w=Math.hypot(b[0]-a[0],b[1]-a[1]),n=[(b[1]-a[1])/w,-(b[0]-a[0])/w,0];
      tri(n,[...a,-DEEP],[...b,-DEEP],[...b,DEEP]);tri(n,[...a,-DEEP],[...b,DEEP],[...a,DEEP])});
  }
  return new Float32Array(o);
}
function signVao(data,hair){
  const v=gl.createVertexArray();gl.bindVertexArray(v);
  if(hair){buf(blade(2));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)}
  buf(data);for(const [i,n,o] of [[1,4,0],[2,3,16]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,28,o);if(hair)gl.vertexAttribDivisor(i,1)}
  return v;
}
const body=signBody(),signV=signVao(signHairs(),true),bodyV=signVao(body,false);
gl.bindVertexArray(null);
const blobV=vao(new Float32Array([-1,-1,1,-1,-1,1,1,1]));
const DOTS=SNOW+200,dots=new Float32Array(DOTS*8),dotV=gl.createVertexArray();gl.bindVertexArray(dotV);
buf(new Float32Array([-1,-1,1,-1,-1,1,1,1]));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
const dotB=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,dotB);gl.bufferData(gl.ARRAY_BUFFER,dots.byteLength,gl.DYNAMIC_DRAW);
for(const [i,o] of [[1,0],[2,16]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,o);gl.vertexAttribDivisor(i,1)}
const pod=podiumMesh(),podV=gl.createVertexArray();gl.bindVertexArray(podV);buf(pod);
gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);gl.bindVertexArray(null);
const tex=(unit,w,h)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,w,h,0,gl.RGBA,gl.FLOAT,null)};
tex(0,N,4);tex(1,M,SEC);tex(2,M,SEC);
const spine=new Float32Array(N*16);
function upload(){
  for(let i=0;i<N;i++){const j=i*3;
    spine.set([P[j],P[j+1],P[j+2],R[i]],i*4);spine.set([Nr[j],Nr[j+1],Nr[j+2],0],(N+i)*4);
    spine.set([Tn[j],Tn[j+1],Tn[j+2],0],(2*N+i)*4);spine.set([Lag[j],Lag[j+1],Lag[j+2],0],(3*N+i)*4)}
  gl.activeTexture(gl.TEXTURE0);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,N,4,gl.RGBA,gl.FLOAT,spine);
}

/* ---------- camera ---------- */
const D=26,CY=3.2,PITCH=.24,POD_PITCH=.092;
let lean=0,leanV=0,yaw=0,yawV=0,sway=0,W=1,H=1,unit=50,cx=0,baseY=0,maxDpr=2,detail=1,cam={},podCam={},podKey=[0,1,0];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function resize(){
  W=canvas.clientWidth||1;H=canvas.clientHeight||1;const d=Math.min(devicePixelRatio||1,maxDpr);
  canvas.width=Math.round(W*d);canvas.height=Math.round(H*d);
  const c=canvas.getBoundingClientRect(),q=stage.getBoundingClientRect();
  unit=Math.max(8,podium?Math.min(q.width/11.4,q.height/12):Math.min(q.width/9.4,q.height/10.2));cx=q.left-c.left+q.width/2;baseY=q.bottom-c.top;look();for(const b of balls){b.rest=false;b.still=0;b.age=0}
}
function view(yaw,pitch,cy){
  const cp=Math.cos(pitch),sp=Math.sin(pitch),c=Math.cos(yaw),q=Math.sin(yaw);
  const z=[q*cp,sp,c*cp],x=[c,0,-q],y=[-q*sp,cp,-c*sp],e=[z[0]*D,cy+z[1]*D,z[2]*D];
  return {x,y,z,e};
}
// where a point lands on the screen, in scene units from the view centre
const project=(v,p)=>{const d=p.map((q,i)=>q-v.e[i]),k=D/-dot(v.z,d);return [dot(v.x,d)*k,dot(v.y,d)*k]};
function lens(v,px,py){ // the view centre lands on pixel px,py
  const a=2*unit*D/W,f=2*unit*D/H,n=6,r=160,A=(r+n)/(n-r),B=2*r*n/(n-r),m=new Float32Array(16);
  const sx=px/W*2-1,sy=1-py/H*2,o=[-dot(v.x,v.e),-dot(v.y,v.e),-dot(v.z,v.e)];
  for(let c=0;c<4;c++){const X=c<3?v.x[c]:o[0],Y=c<3?v.y[c]:o[1],Z=c<3?v.z[c]:o[2],q=c<3?0:1;
    m[c*4]=a*X-sx*Z;m[c*4+1]=f*Y-sy*Z;m[c*4+2]=A*Z+B*q;m[c*4+3]=-Z}
  return Object.assign(v,{m,a,f,sx,sy});
}
function look(){
  const w=yaw+sway;
  // the podium is seen from a lower angle, the tree tilts slightly to the viewer so the coils open up; both cameras meet at the touch point
  const p=view(0,POD_PITCH,0),py=baseY+project(p,[0,-H1-H2,FRONT])[1]*unit;podCam=lens(p,cx,py);
  const rise=smooth(7,26,F),tilt=lerp(POD_PITCH,PITCH,rise),cy=CY*rise; // the first coil lies exactly on the podium, then the tree tilts a little
  const flat=view(0,tilt,cy),touchY=py-project(p,[0,0,3.75])[1]*unit;
  cam=lens(view(w,tilt,cy),cx,touchY+project(flat,[0,-.66,3.65])[1]*unit);
  const k=[-.46,.8,.55],l=Math.hypot(...k),z=[Math.sin(w),0,Math.cos(w)];key=[0,1,2].map(i=>(k[0]*cam.x[i]+k[2]*z[i]+(i==1?k[1]:0))/l);podKey=k.map(v=>v/l);
}
function ray(px,py,c=cam){
  const u=(px/W*2-1-c.sx)/c.a,v=(1-py/H*2-c.sy)/c.f,d=[0,1,2].map(i=>c.x[i]*u+c.y[i]*v-c.z[i]),l=Math.hypot(...d);
  return d.map(q=>q/l);
}
function sphere(d,x,y,z,r,e=cam.e){const o=[x-e[0],y-e[1],z-e[2]],t=dot(o,d),q=dot(o,o)-t*t;return q<r*r?t-Math.sqrt(r*r-q):Infinity}
function pick(px,py,fur=false){ // fur: the ribbon only, without ornaments
  const d=ray(px,py);let best=Infinity,hit=null;
  for(let i=0;i<N&&i*DS<F-.4;i++){const t=sphere(d,P[i*3],P[i*3+1],P[i*3+2],R[i]*.93);if(t<best){best=t;hit={i}}}
  if(!fur)for(const b of balls)if(!b.free&&b.size>.1){const t=b.sign?sphere(d,...b.p.map((v,c)=>v+b.up[c]*b.size*.35),b.size*.72):sphere(d,...b.p,b.size);if(t<best){best=t;hit={ball:b}}}
  if(hit)hit.at=d.map((v,c)=>cam.e[c]+v*best);
  if(hit&&!hit.ball){
    const j=hit.i*3,v=[0,1,2].map(c=>cam.e[c]+d[c]*best-P[j+c]);
    hit.a=Math.atan2(v[0]*Bn[j]+v[1]*Bn[j+1]+v[2]*Bn[j+2],v[0]*Nr[j]+v[1]*Nr[j+1]+v[2]*Nr[j+2]);
  }
  return hit;
}

/* ---------- ornaments ---------- */
let colorI=0,clicks=0;
function place(b){
  if(b.sign){b.face=cam.z;b.up=cam.y;b.right=cam.x} // the sign always faces the viewer
  const j=b.i*3,c=Math.cos(b.a),s=Math.sin(b.a);
  b.n=[0,1,2].map(k=>Nr[j+k]*c+Bn[j+k]*s);
  b.p=b.n.map((v,k)=>P[j+k]+v*(R[b.i]*(b.sign?.82:.72)+b.size*(b.sign?.3:.8))+(b.sign?b.face[k]*b.size*.34:0));
}
function addBall(i,a){
  const sign=SIGN_EVERY>0&&++clicks%SIGN_EVERY===0,k=lerp(1,.8,i/N);
  const b={i,a,sign,r:sign?SIGN_SIZE*k:BALL_SIZE*k,size:0,g:0,v:4,spin:0,free:false,vel:[0,0,0],col:sign?SIGN_COLOR:COLORS[colorI++%COLORS.length]};
  onSound('hang',sign?2:1);
  place(b);balls.push(b);kick(i,-b.n[0]*2.6,(-b.n[1]*2.6-1.2),-b.n[2]*2.6,7);active=2.5;
  const on=balls.filter(q=>!q.free);if(on.length>MAX_BALLS)drop(on[0]);
}
/* an ornament can be picked up from the floor and hung back */
let carry=null;
function pickFloor(px,py,slack=0){
  const d=ray(px,py,podCam);let best=Infinity,hit=null;
  for(const b of balls)if(b.free&&!b.gone&&!b.held){const t=sphere(d,...(b.sign?b.c:b.p),b.r*(b.sign?.8:1)+slack,podCam.e);if(t<best){best=t;hit=b}}
  if(hit){const h=pick(px,py);if(h&&Math.hypot(...h.at.map((v,k)=>v-cam.e[k]))<best-.6)return null}
  return hit;
}
function carryTo(dt){ // follows the cursor in front of the tree
  const b=carry.b,d=ray(carry.x,carry.y-carry.lift,podCam),k=(D-5.4)/-dot(d,podCam.z),was=b.p;
  const to=d.map((v,c)=>podCam.e[c]+v*k);to[1]=Math.max(to[1],FLOOR+foot(b));
  b.p=was.map((v,c)=>lerp(v,to[c],1-Math.exp(-22*dt)));
  if(dt>0)b.vel=b.vel.map((v,c)=>lerp(v,clamp((b.p[c]-was[c])/dt,-12,12),.3));
  b.size=b.r;
  if(b.sign){const q=1-Math.exp(-9*dt),flip=dot(b.right,podCam.x)<-.9?.3:0;basis(b,b.right.map((v,c)=>lerp(v,podCam.x[c],q)+b.face[c]*flip),b.up.map((v,c)=>lerp(v,podCam.y[c],q)+b.face[c]*(dot(b.up,podCam.y)<-.9?.3:0)))} // turns to face the viewer while held
  b.sqV+=(-b.sq*300-b.sqV*13)*dt;b.sq=clamp(b.sq+b.sqV*dt,-.22,.4);
}
function nearest(x,y){ // in a gap between coils it catches the nearest coil at the front
  let any=null;
  for(const r of [0,.35,.7])for(let k=0;k<(r?8:1);k++){
    const a=k/8*Math.PI*2,h=pick(x+Math.sin(a)*r*unit,y+Math.cos(a)*r*unit,true);if(!h)continue;
    if(dot(h.at,cam.z)-CY*cam.z[1]>0)return h;any=any||h;
  }
  return any;
}
function letGo(cancel){
  const {b,x,y,lift}=carry;carry=null;b.held=false;
  const h=cancel?null:nearest(x,y-lift);
  if(h){onSound('hang',b.sign?2:1);Object.assign(b,{i:h.i,a:h.a,free:false,rest:false,spin:0,sq:0,sqV:0,g:1.18,v:0});place(b);
    balls.splice(balls.indexOf(b),1);balls.push(b); // hung last, falls last
    kick(b.i,-b.n[0]*2.6,-b.n[1]*2.6-1.2,-b.n[2]*2.6,7);active=2.5;const on=balls.filter(q=>!q.free);if(on.length>MAX_BALLS)drop(on[0]);return}
  b.rest=b.on=false;b.age=b.still=0;b.vel=b.vel.map(v=>clamp(v,-14,14)); // flies where it was thrown
  if(b.sign)tumble(b,[-1.5-Math.random()*2+b.vel[2]*.4,(Math.random()-.5)*2,-b.vel[0]*.5+(Math.random()-.5)*3]);else b.w=[b.vel[2]*.8,0,-b.vel[0]*.8];
}
function drop(b){
  if(b.free)return;
  // from the tree world to the podium world: same screen point, same depth; from here on the ornament lives on the floor
  const o=b.p.map((v,k)=>v-cam.e[k]),d=-dot(cam.z,o),X=dot(cam.x,o)+(cam.sx-podCam.sx)*d/cam.a,Y=dot(cam.y,o)+(cam.sy-podCam.sy)*d/cam.f;
  b.p=[0,1,2].map(k=>podCam.e[k]+podCam.x[k]*X+podCam.y[k]*Y-podCam.z[k]*d);
  const out=Math.atan2(b.p[0],b.p[2]),v=.7+Math.random()*1.7,j=b.i*3,sway=clamp(Lag[j]*cam.x[0]+Lag[j+2]*cam.x[2],-8,8)*.6;
  b.vel=[Math.sin(out)*v+sway,Math.random()*1.4,Math.cos(out)*v]; // carried away with the speed of the branch
  b.free=true;b.lane=6.4+Math.random()*.8;b.rest=b.on=false;b.sq=b.sqV=b.age=b.still=0;b.wait=0;
  if(b.sign){basis(b,podCam.x,podCam.y);tumble(b,[-1.5-Math.random()*3,(Math.random()-.5)*4,-b.vel[0]*.7+(Math.random()-.5)*4])}
  else{const m=k=>[0,1,2].map(c=>podCam.x[c]*cam.x[k]+podCam.y[c]*cam.y[k]+podCam.z[c]*cam.z[k]);basis(b,m(0),m(1));b.w=[0,1,2].map(()=>(Math.random()-.5)*5)}
  kick(b.i,0,2.2,0,6);active=2;
  const old=balls.filter(q=>q.free&&!q.gone&&!q.held);if(old.length>MAX_FLOOR)old[0].gone=true;
}
const FLOOR=-H1-H2,ground=q=>podium?q<R1?0:q<R2?-H1:FLOOR:0,foot=b=>b.r*(b.sign?.27:.9);
/* the sign falls as a rigid body: it tumbles, hits the floor and tiers with its rays, tips over and lies down */
const COM=.3,GYR=.24; // centre of mass above the base and squared radius of gyration, as fractions of the size
const TOUCH=[...[0,45,90,135,180].map(g=>[Math.cos(g*Math.PI/180)*.98,Math.sin(g*Math.PI/180)*.98]),[-.2,-.27],[.2,-.27]].flatMap(([x,y])=>[[x,y-COM,.17],[x,y-COM,-.17]]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unitv=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
const root=b=>{b.p=b.c.map((v,k)=>v-b.up[k]*COM*b.r)};
function tumble(b,w){ // a free sign: its pose comes from the podium world, w is the spin
  b.c=b.p.map((v,k)=>v+b.up[k]*COM*b.r);b.w=w;b.spin=0;b.g=1;b.still=0;b.low=b.p[1]-b.r;
}
function basis(b,right,up){b.up=unitv(up);b.face=unitv(cross(right,b.up));b.right=cross(b.up,b.face)}
/* shared ornament physics: weight, spin, impacts, friction, rolling, rest */
const G=34;                                       // gravity: about 0.7 s from the top to the floor
const mid=b=>b.sign?b.c:b.p,inert=b=>b.sign?GYR*b.r*b.r:.4*(.9*b.r)**2;
const bound=(z,s)=>((s>0?W-cx:cx)/unit-.2)*(D-z)/D-.55; // screen edge at this depth
function push(b,J,a,k=1){const t=cross(a,J),i=inert(b);for(let q=0;q<3;q++){b.vel[q]+=k*J[q];b.w[q]+=k*t[q]/i}}
// impact at point at; N points from o (an ornament or a fixed body) to b; returns the closing speed
function strike(b,o,at,N,e,mu,sv=0){
  const a=at.map((v,k)=>v-mid(b)[k]),c=o&&at.map((v,k)=>v-mid(o)[k]);
  const ub=cross(b.w,a),uo=o&&cross(o.w,c),u=[0,1,2].map(k=>b.vel[k]+ub[k]-(o?o.vel[k]+uo[k]:0));u[0]-=sv;
  const vn=dot(u,N);if(vn>=0)return 0;
  const mass=n=>{const x=cross(a,n);let m=1+dot(x,x)/inert(b);if(o){const y=cross(c,n);m+=1+dot(y,y)/inert(o)}return m};
  const jn=-(1+(vn<-1.2?e:0))*vn/mass(N),tv=u.map((v,k)=>v-N[k]*vn),tl=Math.hypot(...tv),J=N.map(v=>v*jn);
  if(tl>1e-4){const T=tv.map(v=>-v/tl),jt=Math.min(mu*jn,tl/mass(T));for(let k=0;k<3;k++)J[k]+=T[k]*jt}
  push(b,J,a);if(o)push(o,J,c,-1);
  return -vn;
}
let limbs=[];
function branches(){ // tree coils in the podium world: same screen point, same depth
  limbs=[];
  for(let i=0;i<N&&i*DS<F;i+=Math.max(1,Math.round(.3/DS))){
    const j=i*3,o=[0,1,2].map(k=>P[j+k]-cam.e[k]),d=-dot(cam.z,o),X=dot(cam.x,o)+(cam.sx-podCam.sx)*d/cam.a,Y=dot(cam.y,o)+(cam.sy-podCam.sy)*d/cam.f;
    const p=[0,1,2].map(k=>podCam.e[k]+podCam.x[k]*X+podCam.y[k]*Y-podCam.z[k]*d);
    limbs.push([p[0],p[1],p[2],R[i]*.82,clamp(Lag[j]*cam.x[0]+Lag[j+2]*cam.x[2],-9,9),i]);
  }
}
function brush(b,c,r){ // brushing the branches: a soft bounce, then it slides outward
  const q=Math.hypot(c[0],c[2])||1;let deep=0,hit=null;
  for(const l of limbs){const x=c[0]-l[0],y=c[1]-l[1],z=c[2]-l[2],m=l[3]+r,d2=x*x+y*y+z*z;if(d2<m*m){const d=Math.sqrt(d2)||.01;if(m-d>deep){deep=m-d;hit=[x/d,y/d,z/d,l]}}}
  if(!hit)return;
  let n=hit.slice(0,3);const out=[c[0]/q,0,c[2]/q],g=dot(n,out);if(g<.35)n=unitv(n.map((v,k)=>v+out[k]*(.35-g)*1.2));
  const at=c.map((v,k)=>v-n[k]*r),v=strike(b,null,at,n,.18,.3,hit[3][4]),m=mid(b),fix=Math.min(deep*.12,.02);for(let k=0;k<3;k++)m[k]+=n[k]*fix;
  if(v>4)onSound('brush',v);
  if(v>3){const k=v*.16;kick(hit[3][5],-(n[0]*cam.x[0])*k,-n[1]*k,-(n[0]*cam.x[2])*k,5);active=Math.max(active,1)}
}
const TIERS=podium?[[R1,0],[R2,-H1]]:[];
function ballWorld(b){ // ball against the floor and tiers: at an edge it rolls over the rim
  const p=b.p,r=.9*b.r;
  const touch=(N,pen)=>{const v=strike(b,null,p.map((c,k)=>c-N[k]*(r-pen)),N,.38,.55);for(let k=0;k<3;k++)p[k]+=N[k]*Math.max(0,pen-.002)*.6;if(N[1]>.5){b.on=true;if(v>1.5)b.sqV+=v*.45;if(v>2.5)onSound('puff',v)}};
  if(p[1]-r<FLOOR)touch([0,1,0],FLOOR-p[1]+r);
  for(const [R,top] of TIERS){
    const q=Math.hypot(p[0],p[2])||.01,ox=p[0]/q,oz=p[2]/q;
    if(q<R&&p[1]<top){if(top-p[1]<R-q)touch([0,1,0],top-p[1]+r);else touch([ox,0,oz],R-q+r);continue}
    const dq=Math.max(0,q-R),dy=Math.max(0,p[1]-top),d=Math.hypot(dq,dy);if(d<r&&d>0)touch([ox*dq/d,dy/d,oz*dq/d],r-d);
  }
}
function starWorld(b,h){
  const c=b.c,qc=Math.hypot(c[0],c[2]);let deep=0,dn=null,hit=0;b.low=99;
  for(const t of TOUCH){
    const a=[0,1,2].map(k=>(b.right[k]*t[0]+b.up[k]*t[1]+b.face[k]*t[2])*b.r),x=c[0]+a[0],y=c[1]+a[1],z=c[2]+a[2],q=Math.hypot(x,z),pen=ground(q)-y;
    if(y<b.low)b.low=y;if(pen<=0)continue;
    let N=[0,1,0],d=pen;const R=q<R1?R1:R2;
    if(podium&&q<R2&&R-q<pen&&qc>R-.05){N=[x/q,0,z/q];d=R-q} // side of a tier, the sign can lean on it
    if(d>deep){deep=d;dn=N}
    b.on=true;hit=Math.max(hit,strike(b,null,[x,y,z],N,.22,b.unseen?.08:.5));
  }
  if(dn)for(let k=0;k<3;k++)c[k]+=dn[k]*Math.max(0,deep-.004)*.5;
  if(b.on){const k=Math.exp(-2.2*h);for(let i=0;i<3;i++)b.w[i]*=k}
  if(hit>1.5)b.sqV+=hit*.22;if(hit>3)onSound('bell',hit);
}
// rays of the sign as soft rollers
const RAYS=[0,45,90,135,180].map(g=>[Math.cos(g*Math.PI/180),Math.sin(g*Math.PI/180)]);
function rays(b){root(b);return RAYS.map(([x,y])=>{const d=[0,1,2].map(k=>b.right[k]*x+b.up[k]*y);return [b.p.map((v,k)=>v+d[k]*.12*b.r),b.p.map((v,k)=>v+d[k]*.82*b.r)]})}
function closest([a,b],[c,d]){ // closest points of two segments
  const u=[0,1,2].map(k=>b[k]-a[k]),v=[0,1,2].map(k=>d[k]-c[k]),w=[0,1,2].map(k=>a[k]-c[k]),A=dot(u,u),B=dot(u,v),C=dot(v,v),E=dot(u,w),Q=dot(v,w),m=A*C-B*B;
  let s=m>1e-6?clamp((B*Q-C*E)/m,0,1):.5,t=C>1e-9?clamp((B*s+Q)/C,0,1):0;s=A>1e-9?clamp((B*t-E)/A,0,1):0;
  return [a.map((q,k)=>q+u[k]*s),c.map((q,k)=>q+v[k]*t)];
}
function meet(a,b){ // two ornaments
  if((a.rest&&b.rest)||a.gone||b.gone)return;
  const ma=mid(a),mb=mid(b),far=(a.sign?1.2:.9)*a.r+(b.sign?1.2:.9)*b.r;
  if(Math.abs(ma[0]-mb[0])>far||Math.abs(ma[1]-mb[1])>far||Math.abs(ma[2]-mb[2])>far)return;
  const sa=a.sign?rays(a):[[a.p,a.p]],sb=b.sign?rays(b):[[b.p,b.p]],m=(a.sign?.17:.9)*a.r+(b.sign?.17:.9)*b.r;let best=m,hit=null;
  for(const x of sa)for(const y of sb){const [p,q]=closest(x,y),d=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);if(d<best){best=d;hit=[p,q]}}
  if(!hit)return;
  const [p,q]=hit,n=best>.01?[0,1,2].map(k=>(q[k]-p[k])/best):[0,1,0],at=p.map((v,k)=>v+n[k]*(a.sign?.17:.9)*a.r);
  // a light touch does not wake a resting ornament, it works as a support
  for(const t of [a,b])if(t.rest){const o=t===a?b:a,v=(t===a?-1:1)*-dot(o.vel,n);if(Math.abs(v)>.9){t.rest=false;t.still=0}}
  const fix=Math.max(0,m-best-.01)*.4;
  if(a.rest){strike(b,null,at,n,.3,.4);for(let k=0;k<3;k++)mb[k]+=n[k]*fix}
  else if(b.rest){strike(a,null,at,n.map(v=>-v),.3,.4);for(let k=0;k<3;k++)ma[k]-=n[k]*fix}
  else{strike(b,a,at,n,.3,.4);for(let k=0;k<3;k++){mb[k]+=n[k]*fix*.5;ma[k]-=n[k]*fix*.5}}
  if(n[1]>.5)b.on=true;if(n[1]<-.5)a.on=true;
}
const wake=(p,r)=>{for(const b of balls)if(b.free&&b.rest&&Math.hypot(...mid(b).map((v,k)=>v-p[k]))<r){b.rest=false;b.still=0}};
function settle(b,h){ // rolling friction, screen edges, rest
  const c=mid(b),v=b.vel,w=b.w,low=!podium||c[1]<-H1;
  const ax=Math.abs(c[0]);b.unseen=podium?c[2]<(low?.6:-1)&&ax<R2+(low?1.8:.6):c[2]<-1.5&&ax<4.8;
  if(b.on&&!b.sign){const s=Math.hypot(v[0],v[2]),k=Math.max(0,1-(2.4+.25*s+Math.max(0,b.age-6))*h/(s+1e-6));if(!b.unseen){v[0]*=k;v[2]*=k;w[0]*=k;w[2]*=k}w[1]*=Math.exp(-3*h)}
  const s=Math.sign(c[0])||1,lim=bound(c[2],s),off=Math.abs(c[0])-lim;
  if(b.unseen&&b.on){if(ax<R2+.8)v[0]+=s*(Math.abs(v[0])<6?13:0)*h;else v[0]*=1-3*h;if(ax>R2*.75&&v[2]<5)v[2]+=12*h}      // behind the podium it cannot be seen: lead it out sideways so it is not lost
  else if(off>(c[2]>R2?.4:0)&&b.on&&(b.age<6||c[2]<R2)){b.unseen=true;v[0]-=s*8*h;if(c[2]<R2+.6)v[2]+=9*h;v[0]*=1-2*h}
  else if(off>-1.6&&v[0]*s>0&&low)v[0]-=s*Math.min(Math.abs(v[0]),v[0]*v[0]/(2*Math.max(.06,-off))*h);  // brakes smoothly near the screen edge
  if(Math.abs(c[0])>lim+3){c[0]=s*(lim+3);v[0]=0}
  if(v[2]>0&&c[2]>5.9&&low)v[2]-=Math.min(v[2],v[2]*v[2]/(2*Math.max(.05,b.lane-c[2]))*h);
  if(c[2]>7.3){c[2]=7.3;v[2]=Math.min(0,v[2])}if(c[2]<-7){c[2]=-7;v[2]=Math.max(0,v[2])}
  const m=Math.hypot(...w),top=b.sign?18:45;if(m>top)for(let i=0;i<3;i++)w[i]*=top/m;
  const lazy=1+Math.max(0,b.age-5)*.3;
  b.still=b.on&&!b.unseen&&Math.hypot(...v)<.24*lazy&&Math.hypot(...w)*b.r<.3*lazy?b.still+h:0;
  if(b.still>.3&&Math.abs(b.sqV)<.08){b.rest=true;v.fill(0);w.fill(0)}
}
function roll(dt){
  const L=balls.filter(b=>b.free&&!b.held);if(!L.length||!dt)return;
  if(Math.abs(lean)>.06||Math.abs(yawV)>.2||(drag&&drag.moved))for(const b of L)if(b.rest&&Math.hypot(mid(b)[0],mid(b)[2])<R1+.3){b.rest=false;b.still=0} // the tree pushes ornaments lying next to it
  for(const b of L)b.size=b.gone?Math.max(0,b.size-dt*1.6):b.r;
  if(L.every(b=>b.rest))return;
  branches();
  const n=Math.min(8,Math.ceil(dt*240)),h=dt/n;
  for(let s=0;s<n;s++){
    for(const b of L){
      if(b.rest)continue;const c=mid(b),v=b.vel;b.age+=h;b.on=false;v[1]-=G*h;
      if(b.sign){const f=dot(v,b.face)*.9*h;for(let k=0;k<3;k++)v[k]-=b.face[k]*f}      // air resists more when it falls flat
      else{const f=.012*Math.hypot(...v)*h;for(let k=0;k<3;k++)v[k]-=v[k]*f}
      for(let k=0;k<3;k++)c[k]+=v[k]*h;
      const turn=a=>{const q=cross(b.w,a);return a.map((t,k)=>t+q[k]*h)};basis(b,turn(b.right),turn(b.up));
    }
    for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++)meet(L[i],L[j]);
    for(const b of L){
      if(b.rest)continue;
      if(b.sign){for(const [,t] of rays(b))brush(b,t,.17*b.r);brush(b,b.c.slice(),.25*b.r);starWorld(b,h)}
      else{brush(b,b.p,.9*b.r);ballWorld(b)}
      settle(b,h);
    }
  }
  for(const b of L){
    if(b.sign)root(b);
    if(b.rest)continue;
    const calmSq=b.on?(b.sign?.04:.07):0; // crumples on impact and springs back, slightly pressed by its weight at rest
    for(let q=0;q<2;q++){b.sqV+=((calmSq-b.sq)*500-b.sqV*17)*dt/2;b.sq=clamp(b.sq+b.sqV*dt/2,-.12,b.sign?.26:.4)}
  }
}
function shake(n){ // every swing shakes some ornaments off, the fourth shakes all of them
  onSound('rustle',n);if(n<2)return;
  for(const b of balls)if(!b.free&&!b.wait&&(n>3||Math.random()<(n<3?.35:.6)))b.wait=.01+Math.random()*(n>3?.38:.2);
}
function stepBalls(dt){
  for(const b of balls){
    if(b.free)continue;
    if(b.wait&&(b.wait-=dt)<=0){drop(b);continue}
    b.v+=((1-b.g)*260-b.v*13)*dt;b.g+=b.v*dt;b.size=Math.max(0,b.g)*b.r;place(b);
  }
  if(carry)carryTo(dt);roll(dt);
  balls=balls.filter(b=>!b.gone||b.size>0);
}

/* ---------- garland: lights up from bottom to top once the tree is decorated ---------- */
const lamps=[];for(let s=1.5,k=0;s<L-.35;s+=.86,k++)lamps.push({i:Math.round(s/DS),k,on:0,p:[0,0,0]});
let lit=false,litAt=0,glow=0,glowSent=-1;
function lampPlace(l){ // sits on the outer side of the coil, waving up and down
  const j=l.i*3,q=Math.hypot(P[j],P[j+2]),o=q>.7?[P[j]/q,0,P[j+2]/q]:[0,0,1],f=.3+.55*Math.sin(l.k*1.7),t=[Tn[j],Tn[j+1],Tn[j+2]];
  let n=[o[0]*Math.cos(f),Math.sin(f),o[2]*Math.cos(f)];const g=dot(n,t);n=unitv(n.map((v,c)=>v-t[c]*g));l.p=n.map((v,c)=>P[j+c]+v*R[l.i]*1.04);
}
function garland(dt){
  const on=balls.reduce((n,b)=>n+(b.free?0:1),0),was=glow;
  if(!lit&&landed&&on>=LIGHTS_ON){lit=true;litAt=clock;onSound('lights',1)}else if(lit&&on<=LIGHTS_OFF){lit=false;litAt=clock;onSound('dark',1)}
  let sum=0,moving=false;
  for(const l of lamps){const go=lit?clock-litAt>l.k*.022:clock-litAt<(lamps.length-l.k)*.008&&l.on>0,to=go?1:0;
    if(Math.abs(to-l.on)>.004){l.on+=(to-l.on)*(1-Math.exp(-(to?9:12)*dt));moving=true}else l.on=to;sum+=l.on;if(l.on)lampPlace(l)}
  glow=sum/lamps.length;if(Math.abs(glow-glowSent)>.008||(glow!==was&&(glow===0||glow===1))){glowSent=glow;onGlow(glow)}
  return moving;
}
function warmth(){ // pools of warm light on the fur around the bulbs
  const A=lamps.filter(l=>l.on>.01);
  for(let m=0;m<M;m++){const i=Math.min(N-1,m*2),j=i*3,r=R[i]*.95,near=A.filter(l=>Math.abs(l.p[0]-P[j])<1.7&&Math.abs(l.p[1]-P[j+1])<1.7&&Math.abs(l.p[2]-P[j+2])<1.7);
    for(let a=0;a<SEC;a++){let g=0;
      if(near.length){const t=a/SEC*Math.PI*2,c=Math.cos(t),s=Math.sin(t),x=P[j]+(Nr[j]*c+Bn[j]*s)*r,y=P[j+1]+(Nr[j+1]*c+Bn[j+1]*s)*r,z=P[j+2]+(Nr[j+2]*c+Bn[j+2]*s)*r;
        for(const l of near){const d=(x-l.p[0])**2+(y-l.p[1])**2+(z-l.p[2])**2;g+=l.on*Math.exp(-d*4.5)}}
      light[(a*M+m)*4+2]=Math.min(1.3,g)}}
}

/* ---------- snow: rests on the coils, falls off when jolted, grows back ---------- */
const toPod=p=>{const o=[0,1,2].map(k=>p[k]-cam.e[k]),d=-dot(cam.z,o),X=dot(cam.x,o)+(cam.sx-podCam.sx)*d/cam.a,Y=dot(cam.y,o)+(cam.sy-podCam.sy)*d/cam.f;return [0,1,2].map(k=>podCam.e[k]+podCam.x[k]*X+podCam.y[k]*Y-podCam.z[k]*d)};
const drifts=Array.from({length:46},()=>[4+Math.random()*(N-8),(Math.random()-.5)*1.5]); // snow lies in patches
const flakes=Array.from({length:SNOW},()=>({s:3}));
function seed(f,wait){
  const d=drifts[Math.random()*drifts.length|0],near=()=>(Math.random()+Math.random()+Math.random()-1.5);
  Object.assign(f,{s:3,t:wait,g:0,r:.011+.026*Math.random()**2.5,i:Math.round(clamp(d[0]+near()*9,3,N-4)),u:d[1]+near()*.9,h:1+Math.random()*.13,e:(Math.random()-.5)*DS,p:[0,0,0]});
}
function onBranch(f){
  const j=f.i*3,t=[Tn[j],Tn[j+1],Tn[j+2]],side=unitv([t[2],0,-t[0]+1e-4]);let n=side.map((v,c)=>v*f.u+(c===1?1:0));const g=dot(n,t);n=unitv(n.map((v,c)=>v-t[c]*g));
  f.p=n.map((v,c)=>P[j+c]+t[c]*f.e+v*R[f.i]*f.h);
}
function snowfall(dt){
  for(const f of flakes){
    if(f.s===3){if(landed&&(f.t-=dt)<0){f.s=0;f.g=0}continue}
    if(f.s===0){
      f.g=Math.min(1,f.g+dt*1.6);onBranch(f);const j=f.i*3,m=Math.hypot(Lag[j],Lag[j+1],Lag[j+2]);
      if(m>1&&Math.random()<(m-1)*1.5*dt){const x=(Lag[j]*cam.x[0]+Lag[j+2]*cam.x[2])*.6;f.p=toPod(f.p);f.s=1;f.t=Math.random()*9;f.v=[x+(Math.random()-.5)*2.4,Math.random()*2.2,(Math.random()-.2)*2.2]}
      continue;
    }
    if(f.s===1){
      f.t+=dt;const v=f.v,k=Math.exp(-2.2*dt);v[0]=v[0]*k+Math.sin(f.t*5)*2.2*dt;v[2]=v[2]*k+Math.cos(f.t*4.3)*2.2*dt;v[1]+=(-22-v[1]*(4.4+30*f.r))*dt;
      for(let c=0;c<3;c++)f.p[c]+=v[c]*dt;
      const y=ground(Math.hypot(f.p[0],f.p[2]))+f.r*.5;if(f.p[1]<y){f.p[1]=y;f.s=2;f.t=0}
      continue;
    }
    f.t+=dt;f.g=1-smooth(1.6,3.4,f.t);if(f.g<=0)seed(f,1.5+Math.random()*6); // melts on the floor
  }
}
function drawDots(n,v,halo){
  if(!n)return;gl.useProgram(dotP.p);gl.uniformMatrix4fv(dotP.u.uVP,false,v.m);gl.uniform3fv(dotP.u.uEye,v.e);gl.uniform3fv(dotP.u.uX,v.x);gl.uniform3fv(dotP.u.uY,v.y);
  gl.bindVertexArray(dotV);gl.bindBuffer(gl.ARRAY_BUFFER,dotB);gl.bufferSubData(gl.ARRAY_BUFFER,0,dots,0,n*8);
  gl.enable(gl.BLEND);gl.depthMask(false);
  // on a light page a halo is drawn twice: light where the canvas is already painted, a warm tint where the page shows through
  for(const [a,b,tint] of halo&&lightPage?[[gl.DST_ALPHA,gl.ONE,0],[gl.ONE_MINUS_DST_ALPHA,gl.ONE,1]]:[[gl.ONE,gl.ONE_MINUS_SRC_ALPHA,0]]){gl.blendFunc(a,b);gl.uniform1f(dotP.u.uTint,tint);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n)}
  gl.depthMask(true);gl.disable(gl.BLEND);
}
function sparkle(onTree){
  let n=0;const put=(p,r,a,b,c,k)=>{dots.set([p[0],p[1],p[2],r,a,b,c,k],n++*8)};
  const lampsOn=onTree?lamps.filter(l=>l.on>.01).map(l=>({l,w:calm?1:.82+.18*Math.sin(clock*2.1+l.k*2.4)})):[];
  for(const {l,w} of lampsOn){const e=l.on*w;put(l.p,.62*l.on,.62*e,.3*e,.08*e,0)}
  drawDots(n,cam,true);n=0;
  for(const f of flakes)if(onTree?f.s===0:f.s===1||f.s===2)put(f.p,f.r*(f.s===0?f.g:1),...(lightPage&&!onTree?[.7,.79,.9]:[1,.965,.92]),f.s===2?f.g*.95:.95);
  for(const {l,w} of lampsOn)put(l.p,.085*l.on,1,.9*w+.06,.62*w+.06,1);
  drawDots(n,onTree?cam:podCam);
}

/* ---------- frame ---------- */
let raf=0,shown=true,mouse=null,last=0,slow=0,bakedYaw=9;
function common(p,thick,v=cam,k=key,comb=touchOn){
  gl.useProgram(p.p);const u=p.u;gl.uniformMatrix4fv(u.uVP,false,v.m);gl.uniform3fv(u.uEye,v.e);gl.uniform3fv(u.uKey,k);
  gl.uniform3fv(u.uTouch,touch);gl.uniform1f(u.uTime,calm?0:clock);
  gl.uniform1f(u.uPx,1/(unit*canvas.height/H));gl.uniform1f(u.uComb,comb);gl.uniform1f(u.uThick,thick);
  if(u.uSpine)gl.uniform1i(u.uSpine,0);if(u.uLight)gl.uniform1i(u.uLight,1);if(u.uFelt)gl.uniform1i(u.uFelt,2);if(u.uLen)gl.uniform1f(u.uLen,L);
  return u;
}
function shadows(){ // soft spots under ornaments on the floor
  const L=balls.filter(b=>b.free&&!b.held);if(!L.length)return;
  gl.useProgram(blobP.p);gl.uniformMatrix4fv(blobP.u.uVP,false,podCam.m);gl.bindVertexArray(blobV);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  for(const b of L){const o=b.sign?b.c:b.p,y=ground(Math.hypot(o[0],o[2])),h=Math.max(0,(b.sign?b.low:b.p[1]-foot(b))-y);
    gl.uniform4f(blobP.u.uC,o[0]+b.size*.2,y+.015,o[2],b.size*((b.sign?1.3:1.75)+h*.35));gl.uniform1f(blobP.u.uA,.62/(1+h*1.6));gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  gl.depthMask(true);gl.disable(gl.BLEND);
}
function draw(){
  gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(podP.p);gl.uniformMatrix4fv(podP.u.uVP,false,podCam.m);gl.uniform1f(podP.u.uYaw,-(yaw+sway));gl.uniform1f(podP.u.uLaid,F/3.45);gl.uniform1f(podP.u.uTreeOn,F>0?1:0);
  gl.bindVertexArray(podV);gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLES,0,6);gl.enable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLES,6,pod.length/7-6);
  shadows();
  gl.clear(gl.DEPTH_BUFFER_BIT);
  common(coreP,1);gl.bindVertexArray(coreV);gl.drawElements(gl.TRIANGLES,ci.length,gl.UNSIGNED_INT,0);
  const n=HAIRS*detail|0,thick=Math.sqrt(240000/n);
  common(hairP,thick);gl.bindVertexArray(hairV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,7,n);
  for(const free of [false,true]){
    if(free)sparkle(true);
    const list=balls.filter(b=>b.free===free),part=free?.62:1;if(!list.length)continue;
    if(free){gl.useProgram(podP.p);gl.colorMask(false,false,false,false);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(2,8);gl.bindVertexArray(podV);gl.drawArrays(gl.TRIANGLES,6,pod.length/7-6);gl.disable(gl.POLYGON_OFFSET_FILL);gl.colorMask(true,true,true,true)}
    const view=free?[podCam,podKey,0]:[cam,key,touchOn],uBall=common(ballP,Math.sqrt(8000/BALL_HAIRS/part),...view);
    if(list.some(b=>b.sign))common(signP,Math.sqrt(12000/SIGN_HAIRS/part),...view);
    for(const b of list){
      const u=b.sign?signP.u:uBall;gl.useProgram(b.sign?signP.p:ballP.p);
      if(b.sign){ // opens up with a turn
        const q=(1-b.g)*1.5+b.spin,c=Math.cos(q),w=Math.sin(q);
        gl.uniformMatrix3fv(u.uB,false,[...b.right.map((v,i)=>v*c+b.up[i]*w),...b.up.map((v,i)=>v*c-b.right[i]*w),...b.face]);
      }
      else gl.uniformMatrix3fv(u.uB,false,b.free?[...b.right,...b.up,...b.face]:[1,0,0,0,1,0,0,0,1]);
      const l=b.free?[1,1]:shade(...b.p,...b.n,0,balls.indexOf(b));
      gl.uniform3fv(u.uC,b.p);gl.uniform3fv(u.uA,b.free?[0,0,0]:b.n);gl.uniform3fv(u.uCol,b.col);gl.uniform1f(u.uR,b.size);gl.uniform3f(u.uSoft,b.free?(b.sign&&!b.held?b.low:b.p[1]-foot(b)):0,b.free?b.sq:0,b.free&&!b.sign&&!b.held?ground(Math.hypot(b.p[0],b.p[2])):-99);
      gl.uniform2f(u.uLit,lerp(.6,1,l[0]),lerp(.68,1,l[1]));
      const j=b.i*3;gl.uniform3f(u.uSway,...(b.free?(b.rest?[0,0,0]:b.vel):[Lag[j],Lag[j+1],Lag[j+2]]).map(v=>clamp(v*.07,-.7,.7)));
      if(b.sign){
        gl.uniform1f(u.uCore,1);gl.bindVertexArray(bodyV);gl.drawArrays(gl.TRIANGLES,0,body.length/7);
        gl.uniform1f(u.uCore,0);gl.bindVertexArray(signV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,5,SIGN_HAIRS*part|0);continue;
      }
      gl.uniform1f(u.uCore,1);gl.bindVertexArray(sphV);gl.drawElements(gl.TRIANGLES,si.length,gl.UNSIGNED_INT,0);
      gl.uniform1f(u.uCore,0);gl.bindVertexArray(ballV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,5,BALL_HAIRS*part|0);
    }
  }
  sparkle(false);gl.bindVertexArray(null);
}
function step(dt){
  clock+=dt;
  if(!drag||!drag.moved){yaw+=yawV*dt;yawV*=Math.exp(-3*dt)}
  sway=calm?0:Math.sin(clock*.45)*.045*smooth(0,4,landed?clock-landedAt:0);
  look();
  if(drag&&!drag.grab&&!drag.moved&&!drag.far&&drag.on&&(drag.held+=dt)>.2){drag.grab=true;drag.from=mouse[0];canvas.style.cursor='grabbing'}
  const pull=drag&&drag.grab?clamp((mouse[0]-drag.from)/unit*.8,-1.5,1.5):0;
  if(pull||Math.abs(lean)>.002||Math.abs(leanV)>.02){for(let q=0;q<3;q++){leanV+=((pull-lean)*(drag&&drag.grab?420:150)-leanV*(drag&&drag.grab?22:5))*dt/3;lean+=leanV*dt/3}active=Math.max(active,.3)}
  if(active>0){physics(dt);pose(dt);active-=dt}
  stepBalls(dt);snowfall(dt);const glows=garland(dt);
  const h=mouse&&!(drag&&(drag.moved||drag.grab))?pick(...mouse):null;
  if(h){
    const was=touch,jump=touchOn<.05||Math.hypot(...h.at.map((v,c)=>v-was[c]))>1.2;
    if(!jump&&dt>0)touchV=touchV.map((v,c)=>lerp(v,clamp((h.at[c]-was[c])/dt,-14,14),.35));else touchV=[0,0,0];
    touch=h.at;
    if(!h.ball&&Math.hypot(...touchV)>1.5){kick(h.i,...touchV.map(v=>v*dt*.9),5);active=Math.max(active,1)}
  }
  touchOn+=((h?1:0)-touchOn)*(1-Math.exp(-(h?16:9)*dt));
  if(feel(dt)){gl.activeTexture(gl.TEXTURE2);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,M,SEC,gl.RGBA,gl.FLOAT,felt)}
  const again=active>0||Math.abs(yaw+sway-bakedYaw)>.012;if(glows||(again&&glow))warmth();
  if(glows&&!again){gl.activeTexture(gl.TEXTURE1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,M,SEC,gl.RGBA,gl.FLOAT,light)}
  if(again){bake();gl.activeTexture(gl.TEXTURE1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,M,SEC,gl.RGBA,gl.FLOAT,light);upload();bakedYaw=yaw+sway}
}
function frame(now){
  const real=(now-last)/1000;last=now;
  if(real<.2){ // on a slow device reduce the density and the resolution
    slow=lerp(slow,real,.05);
    if(slow>.03&&clock>1.5){if(detail>.45)detail*=.8;else if(maxDpr>1.25){maxDpr=1.25;resize()}slow=.016}
  }
  if(shown){step(clamp(real,0,1/30));draw()}
  raf=requestAnimationFrame(frame);
}

/* ---------- controls ---------- */
let drag=null;
const where=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
function swing(x,t){ // count sharp changes of direction
  const g=drag,min=Math.max(12,unit*.3);
  if(!g.dir){if(Math.abs(x-g.ext)>min){g.dir=Math.sign(x-g.ext);g.ext=x}return}
  if((x-g.ext)*g.dir>0){g.ext=x;return}
  if(Math.abs(x-g.ext)<min)return;
  g.swings=t-g.swingAt<650?g.swings+1:1;g.swingAt=t;g.dir*=-1;g.ext=x;
  if(g.on&&g.swings>1&&!g.grab){g.grab=true;g.from=x;yawV=0}
  if(g.grab)shake(g.swings);
}
on(canvas,'pointerdown',e=>{if(e.button||carry||drag)return;const p=where(e),finger=e.pointerType!=='mouse',toy=pickFloor(...p,finger?.22:.04);canvas.setPointerCapture(e.pointerId);
  if(toy){wake(mid(toy),2.2);toy.held=true;toy.rest=false;toy.vel=[0,0,0];toy.sqV=3;carry={b:toy,id:e.pointerId,x:p[0],y:p[1],lift:finger?34:0};mouse=p;yawV=0;canvas.style.cursor='grabbing';return}
  drag={p,x:p[0],t:e.timeStamp,from:p[0],moved:false,on:!!pick(...p),touch:e.pointerType!=='mouse',far:false,grab:false,held:0,dir:0,ext:p[0],turnX:p[0],swings:0,swingAt:0};mouse=p;yawV=0});
on(canvas,'pointermove',e=>{
  if(carry&&e.pointerId!==carry.id)return;
  const p=mouse=where(e);if(carry){carry.x=p[0];carry.y=p[1];return}
  if(drag){
    swing(p[0],e.timeStamp);
    if(!drag.grab&&!drag.moved&&Math.hypot(p[0]-drag.p[0],p[1]-drag.p[1])>7){drag.far=true;if(!(drag.touch&&drag.on)){drag.moved=true;drag.x=p[0]}}
    if(drag.moved&&!drag.grab){const d=-(p[0]-drag.x)*.008,dt=Math.max(.004,(e.timeStamp-drag.t)/1000);yaw+=d;yawV=lerp(yawV,clamp(d/dt,-6,6),.4);drag.x=p[0];drag.t=e.timeStamp}
  }
  canvas.style.cursor=drag&&(drag.moved||drag.grab)?'grabbing':pickFloor(...p,.04)?'grab':pick(...p)?'pointer':'grab';
});
on(canvas,'pointerup',e=>{
  if(carry){if(e.pointerId!==carry.id)return;[carry.x,carry.y]=where(e);letGo();canvas.style.cursor='grab';if(e.pointerType!=='mouse')mouse=null;return}
  if(drag&&drag.grab&&(drag.held>.7||Math.abs(where(e)[0]-drag.from)>6||drag.swings)){} // released after shaking
  else if(drag&&!drag.moved&&!drag.far){const h=pick(...where(e));if(h)h.ball?drop(h.ball):addBall(h.i,h.a)}
  else if(drag&&e.timeStamp-drag.t>80)yawV=0;
  drag=null;canvas.style.cursor='grab';if(e.pointerType!=='mouse')mouse=null;
});
for(const t of ['touchstart','touchmove'])canvas.addEventListener(t,e=>{if(carry&&e.cancelable)e.preventDefault()},{passive:false,signal:abort.signal}); // the page does not scroll while an ornament is carried
on(canvas,'pointercancel',()=>{if(carry)letGo(true);drag=null;mouse=null});
on(canvas,'pointerleave',()=>{if(!drag&&!carry)mouse=null});
on(canvas,'keydown',e=>{
  if(e.key==='ArrowLeft')yawV=-1.6;else if(e.key==='ArrowRight')yawV=1.6;
  else if(e.key==='Backspace'||e.key==='Delete'){leanV=9;active=2;shake(4)}
  else if((e.key==='Enter'||e.key===' ')&&!e.repeat){e.preventDefault();for(let k=0;k<60;k++){const h=pick(W*(.2+.6*Math.random()),H*(.1+.75*Math.random()));if(h&&!h.ball){addBall(h.i,h.a);break}}}
});
function start(){
  carry=null;balls=[];colorI=clicks=0;D3.fill(0);V.fill(0);squash=squashV=0;speed=14;landed=false;fresh=true;frozen=false;active=2;yaw=yawV=sway=0;felt.fill(0);feltV.fill(0);feltLive=1;
  lean=leanV=0;lit=false;glow=0;for(const l of lamps)l.on=0;for(let q=2;q<light.length;q+=4)light[q]=0;onGlow(0);
  for(const f of flakes)seed(f,.2+Math.random()*2.2);
  if(calm){F=L;landed=true;pose(0);return}
  F=-(baseY/unit+1);pose(0);fresh=true; // start above the top edge of the screen
}

on(canvas,'webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);onLost&&onLost()});
const ro=new ResizeObserver(resize);ro.observe(canvas);ro.observe(stage);
const io=new IntersectionObserver(q=>{shown=q[0].isIntersecting});io.observe(canvas);
resize();start();raf=requestAnimationFrame(t=>{last=t;frame(t)});
return {
  destroy(){cancelAnimationFrame(raf);abort.abort();ro.disconnect();io.disconnect()},
  replay:start,
  // for checks: freeze the coiling at fraction k
  at(k){start();F=k*L;frozen=true;fresh=true;for(let i=0;i<30;i++)step(1/60);if(k>=1){landed=true;for(let i=0;i<150;i++){landedAt=clock;step(1/60)}}draw()},
  info:()=>({toys:balls.map(b=>({free:b.free,sign:b.sign,r:b.r,rest:!!b.rest,on:!!b.on,v:b.vel,w:b.w,sq:b.sq,p:b.p,at:(c=>{const o=b.p.map((v,k)=>v-c.e[k]),d=-dot(c.z,o);return [(dot(c.x,o)*c.a/d+c.sx+1)*W/2,(1-dot(c.y,o)*c.f/d-c.sy)*H/2]})(b.free?podCam:cam)})),glow,snow:[0,1,2,3].map(k=>flakes.filter(f=>f.s===k).length),lamps:lamps.length,floor:balls.filter(b=>b.free).length,awake:balls.filter(b=>b.free&&!b.rest).length,F,L,balls:balls.length,ms:slow*1000,detail,unit}),
};
}
