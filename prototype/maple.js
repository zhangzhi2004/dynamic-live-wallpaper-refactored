"use strict";

// World coordinates are logical pixels. These names also form the existing
// snapshot/recording interface in share.js.
const cv=document.getElementById("forest"), ctx=cv.getContext("2d",{alpha:false});
const surface=document.createElement("canvas"), ground=MapleGround(surface);
const query=new URLSearchParams(location.search), WALL=query.has("wallpaper"), PREVIEW=query.has("preview");
const TASKBAR=40, GRID_X0=6, GRID_Y0=8, CELL_W=76, CELL_H=100;
const STEP=10, MORPH=440, DRAG_MS=210, TAU=2*Math.PI;
const limits={
  detailScale:[100,80,120],frameRate:[1,0,2],
  mapleTrees:[22,0,70], ferns:[12,0,50], mushrooms:[7,0,30], fallingLeaves:[15,0,60],
  pinecones:[6,0,18], signposts:[2,0,5],
  foxes:[1,0,3], fireflies:[9,0,36], lighting:[0,0,2], trailWidth:[54,32,105],
  wind:[.85,0,2], adaptive:[1,0,1],
};
const defaults=Object.fromEntries(Object.entries(limits).map(([key,[value]])=>[key,value]));
const P={...defaults};
let W=0,H=0,icons=[],seed=789441,frameN=0,paused=false,previewScale=.60;
let cols,rows,density,base,from,to,revision=0,morphStart=-1e9,morphDuration=MORPH,links=[];
let clock=0,windClock=0,dusk=0,night=0,dirty=true,layoutSeen=false;
let grove=[],animals=[],marks=[],leafKicks=[],litter=[],art;
let eddies=[],nextEddy=0;
let activeEdge=[], activeGrove=[];
let leafFlights=[];
let densityField, junctions=[];
let oldGrove=new Map(), targetGrove=new Map();
let nearbyDetails=[];
let fireflyRoosts=[];
const groveControls=new Set(["detailScale","mapleTrees","ferns","mushrooms","pinecones","signposts"]);
const treeTypes=new Set(["red","gold","oak","fir"]);
const cap=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=cap(t,0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
function random(i,salt) {
  let h=Math.imul(i+1,0x9e3779b1)^Math.imul(salt+seed,0x85ebca77);
  h=Math.imul(h^(h>>>16),0x7feb352d); h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
const progress=now=>1-Math.pow(1-cap((now-morphStart)/morphDuration,0,1),2.65);
function distance(x,y,path) {
  let min=1e9;
  for(const {x0,y0,dx,dy,inv} of path){
    const px=x-x0,py=y-y0;
    const t=cap((px*dx+py*dy)*inv,0,1);
    min=Math.min(min,(px-t*dx)**2+(py-t*dy)**2);
  }
  return Math.sqrt(min);
}
function pathSegments(points) {
  return points.slice(1).map(([x,y],i)=>{
    const [x0,y0]=points[i],dx=x-x0,dy=y-y0;
    return {x0,y0,dx,dy,inv:1/Math.max(.01,dx*dx+dy*dy)};
  });
}
function softenPath(points) {
  const output=[];
  const spline=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  for(let i=0;i<points.length-1;i++){
    const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(i+2,points.length-1)];
    for(let j=0;j<6;j++){
      const t=j/6;
      output.push([spline(a[0],b[0],c[0],d[0],t),spline(a[1],b[1],c[1],d[1],t)]);
    }
  }
  output.push(points.at(-1));
  return output;
}
function curve(a,b,bend) {
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.max(1,Math.hypot(dx,dy));
  return Array.from({length:9},(_,i)=>{
    const t=i/8, offset=Math.sin(Math.PI*t)*bend;
    return [a[0]+dx*t-dy/len*offset,a[1]+dy*t+dx/len*offset];
  });
}
function buildGeometry() {
  cols=Math.ceil(W/STEP)+1;rows=Math.ceil(H/STEP)+1;
  const wx=new Float32Array(cols*rows),wy=new Float32Array(cols*rows);
  base=new Float32Array(cols*rows);
  const phase=random(8,11)*TAU, offset=(random(5,13)-.5)*.14;
  const stops=[[-.12,.88],[.10,.76],[.29,.70],[.45,.63],[.60,.50],[.70,.40],[.82,.36],[1.09,.27]];
  const points=stops.map(([x,y])=>[x*W,(y+offset+.022*Math.sin(x*13+phase))*H]);
  const mainPath=pathSegments(softenPath(points));
  const sidePath=pathSegments(curve([.71*W,.40*H+offset*H],[.72*W,-.02*H],-.074*W));
  const glade=[(.69+offset)*W,.41*H];
  const radius=cap(H/19,24,55);
  for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
    const px=x*STEP,py=y*STEP,i=y*cols+x;
    const swayX=11*Math.sin(py*.016+phase)+6*Math.sin(px*.032+py*.018);
    const swayY=7*Math.sin(px*.012+phase)+4*Math.sin(px*.026-py*.018);
    wx[i]=swayX*.029;wy[i]=swayY*.029;
    const xx=px+swayX*.50,yy=py+swayY*.76;
    const softField=Math.hypot((xx-glade[0])*.78,yy-glade[1])-radius*1.34;
    base[i]=Math.min(distance(xx,yy,mainPath)-radius*(.48+py/H*.62),
      distance(xx,yy,sidePath)-radius*.37,softField);
  }
  density=createTerrainField(cols,rows,STEP,{wx,wy});
  activeEdge=[];
  buildGrove();
}
function sample(arr,x,y) {
  const gx=cap(x/STEP,0,cols-1.0001),gy=cap(y/STEP,0,rows-1.0001);
  const i=Math.floor(gx)+Math.floor(gy)*cols, sx=gx%1,sy=gy%1;
  return mix(mix(arr[i],arr[i+1],sx),mix(arr[i+cols],arr[i+cols+1],sx),sy);
}
function iconRects(){
  return icons.map(ic=>({cx:ic.x+ic.w/2,cy:ic.y+ic.h/2,hw:ic.w/2,hh:ic.h/2}))
    .sort((a,b)=>a.cx-b.cx||a.cy-b.cy||a.hw-b.hw||a.hh-b.hh);
}
// Kruskal links neighboring clusters at most once. Dense desktop columns are
// already joined by the field itself and therefore need no extra branches.
function iconPaths(rects) {
  const reach=cap(P.trailWidth*4.4,166,325);
  const candidates=[];
  for(let i=0;i<rects.length;i++) for(let j=i+1;j<rects.length;j++){
    const a=rects[i],b=rects[j],dx=b.cx-a.cx;
    if(dx>=reach)break; // iconRects is sorted from left to right.
    const dy=b.cy-a.cy, squared=dx*dx+dy*dy;
    if(squared<reach*reach) candidates.push({i,j,dist:Math.sqrt(squared)});
  }
  candidates.sort((a,b)=>a.dist-b.dist);
  const parent=rects.map((_,i)=>i), result=[];
  const root=i=>{while(parent[i]!==i)i=parent[i];return i;};
  for(const {i,j,dist} of candidates){
    const l=root(i),r=root(j);
    if(l===r) continue;
    parent[r]=l;
    if(dist<P.trailWidth*1.72 || result.length>=26) continue;
    const a=rects[i],b=rects[j];
    const bend=Math.sin(a.cx*.02+b.cy*.018)*dist*.095;
    result.push(curve([a.cx,a.cy],[b.cx,b.cy],bend));
  }
  // Give each nearby, isolated group one entrance, starting at the
  // clearing closest to the trail. Already connected groups need none.
  const groups=new Map();
  for(let i=0;i<rects.length;i++){
    const {cx:x,cy:y}=rects[i], id=root(i);
    if(x<0||x>W||y<0||y>H)continue;
    const d=sample(base,x,y), old=groups.get(id);
    if(!old||d<old.d)groups.set(id,{x,y,d});
  }
  junctions=[];
  const limit=cap(P.trailWidth*4.1,155,252);
  for(const {x,y,d} of [...groups.values()].sort((a,b)=>a.d-b.d)){
    if(d>limit||junctions.length>=3)break;
    if(d<P.trailWidth*1.32)continue;
    // Follow the unmodified trail field downhill, then curve into its
    // shoulder. This also follows the warped spur and the main clearing.
    let tx=x,ty=y;
    for(let k=0;k<14;k++){
      const depth=sample(base,tx,ty);
      if(depth<0)break;
      const dx=sample(base,tx+11,ty)-sample(base,tx-11,ty);
      const dy=sample(base,tx,ty+11)-sample(base,tx,ty-11);
      const step=cap(depth+10,10,26)/Math.max(1,Math.hypot(dx,dy));
      tx=cap(tx-dx*step,0,W);ty=cap(ty-dy*step,0,H);
    }
    if(sample(base,tx,ty)>0)continue;
    const bend=d*.17*Math.sin(x*.009+y*.006+random(7,27)*TAU);
    junctions.push(curve([x,y],[tx,ty],bend));
  }
  return result;
}
function commit(instant=false,dragging=false) {
  const rects=P.adaptive?iconRects():[];
  const now=performance.now(), blend=progress(now);
  const current=density.compute(rects,P.trailWidth,25);
  if(!instant&&current===densityField) {
    // With adaptation off the path stays put, but the foliage still
    // needs to avoid the new icon positions.
    if(!P.adaptive){updateGrove(1,true);syncAnimals();dirty=true;}
    return;
  }
  densityField=current;
  const m=current.s;
  const next=new Float32Array(base.length), inset=.09*P.trailWidth;
  for(let i=0;i<base.length;i++)next[i]=Math.min(base[i],m[i]-inset);
  links=iconPaths(rects);
  // Rasterize each short curve within its own bounding box.
  function carve(path,radius) {
    const padding=radius+35;
    const segments=pathSegments(path);
    const xs=path.map(p=>p[0]),ys=path.map(p=>p[1]);
    const l=Math.max(0,Math.floor((Math.min(...xs)-padding)/STEP));
    const r=Math.min(cols-1,Math.ceil((Math.max(...xs)+padding)/STEP));
    const t=Math.max(0,Math.floor((Math.min(...ys)-padding)/STEP));
    const b=Math.min(rows-1,Math.ceil((Math.max(...ys)+padding)/STEP));
    for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
      const i=y*cols+x, waviness=4*Math.sin(x*.44+y*.29+seed*.01);
      const bank=distance(x*STEP,y*STEP,segments)-radius+waviness;
      const overlap=Math.max(0,1-Math.abs(next[i]-bank)/17);
      next[i]=Math.min(next[i],bank)-4.25*overlap*overlap;
    }
  }
  for(const path of links)carve(path,cap(P.trailWidth*.37,14,28));
  for(const path of junctions)carve(path,cap(P.trailWidth*.28,12,21));
  if(instant||paused||!to||to.length!==next.length) from=next;
  else if(blend>=1) from=to;
  else {
    // Once a morph starts its source is private, so a drag can advance it
    // in place. A settled frame may still alias the target.
    if(from!==to)for(let i=0;i<to.length;i++)from[i]=mix(from[i],to[i],blend);
  }
  morphDuration=dragging?DRAG_MS:MORPH;
  to=next; morphStart=from===to?now-MORPH:now; revision++;
  if(!instant&&!paused&&frameN>1&&P.adaptive&&P.fallingLeaves&&clock>=nextEddy){
    for(const {rect} of density.arrivals){
      if(eddies.length>=Math.min(P.fallingLeaves,12))break;
      const {cx,cy}=rect;
      for(let k=0;k<3&&eddies.length<Math.min(P.fallingLeaves,12);k++){
        const angle=(k+random(revision,24))*TAU/3;
        const x=cx+Math.cos(angle)*(rect.hw+P.trailWidth*.74);
        const y=cy+Math.sin(angle)*(rect.hh+P.trailWidth*.74);
        if(sample(from,x,y)-sample(next,x,y)<3||!clearOfIcons(x,y,7))continue;
        eddies.push({x,y,angle,at:clock,size:8+random(k+revision,38)*5,paint:(k+revision)%3});
      }
    }
    nextEddy=clock+.15;
  }
  // Rustling leaves make a nearby cub pause and look up. Never interrupt
  // a leap, a sniff or sleep, including when dragging many icons quickly.
  if(!instant&&!paused&&frameN>1&&P.adaptive&&density.arrivals.length) {
    for(const f of animals){
      if(f.activity || f.route || (f.alertAfter??0)>clock || !walkable(f.x,f.y))continue;
      const heard=density.arrivals.find(({rect})=>Math.hypot(f.x-rect.cx,f.y-rect.cy)<foxSize()*3.6);
      if(!heard)continue;
      f.alertAfter=clock+7;
      beginClip(f,"listen");
    }
  }
  // Keep only details that can be visible on either bank. Rebuild the
  // shortlist with the field so a moving trail does not drag its scenery.
  activeEdge=[];
  for(const leaf of litter){
    const a=sample(from,leaf.x,leaf.y), b=sample(to,leaf.x,leaf.y);
    if(Math.min(a,b)>=39||Math.max(a,b)<=-22)continue;
    leaf.start=a;leaf.end=b;
    activeEdge.push(leaf);
  }
  const animateFoliage=activeGrove.length>0 && activeGrove.some(g=>targetGrove.has(g));
  updateGrove(blend,from===to||!animateFoliage);
  syncAnimals();
  ground.relief(from,to,cols,rows);dirty=true;
}
function buildGrove(){
  grove=[];activeGrove=[];animals=[];marks=[];leafKicks=[];eddies=[];fireflyRoosts=[];
  const trailDetails=[];
  leafFlights=Array.from({length:limits.fallingLeaves[2]},(_,i)=>({
    x:random(i,32),y:random(i,102),offset:random(i,77),angle:random(i,8)*TAU,
    period:4.8+4.2*random(i,41),size:4.5+5.5*random(i,27),id:i,
  }));
  const spacing=cap(Math.sqrt(W*H/760),24,60);
  litter=[];
  for(let y=0;y<H/spacing;y++)for(let x=0;x<W/spacing;x++){
    const i=y*Math.ceil(W/spacing)+x;
    litter.push({x:(x+random(i,110))*spacing,y:(y+random(i,112))*spacing,
      angle:random(i,116)*TAU,scale:.53+random(i,120)*.74,ink:i%3,
      drift:random(i,122),bank:random(i,124)});
    if(random(i,183)>.18) {
      const x0=(x+.18+random(i,211)*.69)*spacing;
      const y0=(y+.20+random(i,209)*.67)*spacing;
      const type=i%3===0?"signpost":"pinecone";
      const size=(type==="signpost"?36:12.5)*(.81+.32*random(i,217))*cap(Math.sqrt(H/760),.74,1.30);
      trailDetails.push({type,x:x0,y:y0,s:size,phase:random(i,221)*TAU,
        priority:random(i,227),mirror:random(i,230)<.5?-1:1});
    }
  }
  const tile=cap(Math.sqrt(W*H/110),36,125), lifeSize=cap(Math.sqrt(H/830),.66,1.38);
  let id=0;
  for(let row=-1;row<Math.ceil(H/tile)+2;row++)for(let col=-1;col<Math.ceil(W/tile)+2;col++){
    const i=id++,x=(col+.14+.72*random(i,1))*tile,y=(row+.13+.74*random(i,2))*tile;
    // Leave wide breaks between the groves, like the open water and grass
    // around the painted details in the other wallpapers.
    const spread=.50+.50*Math.sin(x*.008+y*.0039+random(7,17)*TAU);
    const tint=random(i,11);
    const prominent=x>W*.28&&x<W*.94&&y>H*.37&&y<H*.89&&random(i,252)>.82;
    const groveShade=random(i,257);
    const type=prominent?(tint<.67?"red":"gold"):tint<.29?"fir":tint<.58?"gold":tint<.81?"red":"oak";
    const scale=prominent?(116+21*random(i,6)):(57+46*random(i,6));
    grove.push({x,y,type,prominent,groveShade,priority:random(i,89)*.65+(1-spread)*.35,
      s:scale*lifeSize*(.76+.42*cap(y/H,0,1)),phase:random(i,32)*TAU});
  }
  // Mature trees frame the path. They retain the same clearance checks
  // as the smaller trees when icons reshape the scene.
  const frames=[[.34,.84],[.64,.84],[.91,.64],[.73,.58],[.52,.46]];
  frames.forEach(([u,v],i)=>{
    const jitter=(random(i,262)-.5)*.033;
    grove.push({x:W*(u+jitter),y:H*(v+jitter),type:i%3===1?"gold":"red",
      prominent:true,groveShade:random(i,265),priority:.12+i*.062,
      s:(124+12*random(i,267))*lifeSize,phase:random(i,269)*TAU});
  });
  const fronds=["fern","fernStone","berryFern"];
  const caps=["mushroom","mushroomOchre","bolete","chanterelle"];
  for(let i=0;i<175;i++){
    const type=i<100?"fern":"mushroom";
    const choices=type==="fern"?fronds:caps;
    const paint=choices[Math.floor(random(i,142)*choices.length)];
    grove.push({type,paint,x:W*random(i,71),y:H*random(i,11),phase:random(i,98)*TAU,
      s:(type==="fern"?31:20)*(.7+random(i,35)*.72)*lifeSize,priority:random(i,91),
      mirror:random(i,150)<.5?-1:1});
  }
  grove.push(...trailDetails);
  for(const g of grove){
    g.baseSize=g.s*(treeTypes.has(g.type)?.95:1);
    g.s=g.baseSize*P.detailScale/100;
  }
  grove.sort((a,b)=>a.y-b.y);
}
const clearOfIcons=(x,y,r)=>icons.every(ic=>x<ic.x-r || x>ic.x+ic.w+r || y<ic.y-r || y>ic.y+ic.h+r);
const nearIcon=(g)=>icons.some(ic=>{
  const tall=g.type==="signpost"||g.prominent;
  const top=g.y-g.s*(tall?.84:.44),r=g.s*.49+5;
  return g.x+r>ic.x&&g.x-r<ic.x+ic.w&&top<ic.y+ic.h&&g.y+6>ic.y;
});
// Leave room for the fox to turn without filling the entire trail.
const foxSize=()=>cap(Math.min(W,H)*.055,32,78)*(P.detailScale/100);
function walkable(x,y,w=foxSize()) {
  const r=w*.455;
  return x>r+2&&x<W-r-2&&y>w*.78&&y<H-15&&sample(to,x,y)<-5&&
    clearOfIcons(x,y-w*.32,r);
}
function apart(x,y,self,w) {
  return animals.every(other=>other===self||(Math.hypot(x-other.x,y-other.y)>w*.86&&
    (!other.leap||Math.hypot(x-other.leap.endX,y-other.leap.endY)>w*.86)));
}
function findPathPoint(i, salt) {
  const w=foxSize();
  for(let j=0;j<180;j++){
    const x=W*(.06+random(i*437+j,salt)*.88),y=H*(.23+random(i*437+j,salt+26)*.69);
    if(walkable(x,y,w)&&apart(x,y,animals[i],w))return [x,y];
  }
  return null;
}

// A pinecone can sit in the grass, but the fox's paws stay on the trail.
// The nose, rather than the centre of the body, must reach the cone.
function sniffRoute(g,face,f=null) {
  const w=foxSize(),x=g.x-face*(w*.354+g.s*.38),y=g.y-g.s*.18;
  const x0=f?.x??x-face*w*.95,y0=f?.y??y;
  if(f){
    const forward=(x-x0)*face;
    if(g===f.lastCone||forward<0||forward>w*1.36||
       Math.abs(y-y0)>forward*.84+w*.07||Math.cos(f.heading)*face<.1)return null;
  }
  for(let k=0;k<=5;k++){
    if(!walkable(mix(x0,x,k/5),mix(y0,y,k/5),w))return null;
  }
  return {g,x,y,x0,y0,face};
}
function firstConeRoute() {
  for(const g of nearbyDetails){
    if(g.type!=="pinecone")continue;
    const route=sniffRoute(g,1)||sniffRoute(g,-1);
    if(route)return route;
  }
  return null;
}

const foxClips={
  sniff:[[4,.20],[9,.42],[5,.91],[9,1.09],[5,1.44],[9,1.63],[4,1.92]],
  listen:[[4,.16],[8,.48],[14,1.29],[8,1.63],[4,1.97]],
  pounce:[[4,.24],[16,.86],[17,1.11],[18,1.25],[19,1.42],[20,1.60],
    [21,1.74],[22,1.90],[23,2.33],[9,2.52],[8,3.12],[4,3.39]],
  sneeze:[[4,.21],[10,.45],[6,2.01],[11,2.25],[6,2.75],[10,3.05],[4,3.25]],
  sit:[[4,.26],[10,.46],[6,1.16],[11,1.82],[6,2.39],[10,2.61],[4,2.86]],
  sleep:[[4,.30],[10,.53],[6,.98],[11,1.30],[12,1.66],[13,2.14],
    [7,5.48],[13,5.91],[12,6.39],[10,6.68],[4,7.02]],
};
function beginClip(f,name) {
  f.activity=name;
  f.start=clock;
  if(name==="sneeze")f.lean=(random(++f.sneezes,146)-.5)*.58;
  if(name==="sleep")f.dream=random(++f.naps,194);
  f.pose=foxClips[name][0][0];
}
// One windborne leaf draws the fox into a short leap. Reserve a landing
// place and verify the swept path, including the air above the trail.
function planLeap(f,w) {
  // A cub close to the verge can also make a short bound obliquely
  // towards the centre of the path. Never jump through an icon.
  for(const reach of [.92,.70,.48])for(const slope of [Math.sin(f.heading)*.55,0,-.28,.28,-.54,.54]){
    const dx=f.facing*w*reach,dy=slope*w;
    let clear=true;
    for(let j=0;j<=6;j++){
      const t=j/6,x=f.x+dx*t,y=f.y+dy*t;
      if(!walkable(x,y,w)||!apart(x,y,f,w)||y<w*1.15||
        !clearOfIcons(x,y-w*.69,w*.51)){
        clear=false;
        break;
      }
    }
    if(clear&&clearOfIcons(f.x+dx+f.facing*w*.45,f.y+dy,w*.18)){
      f.leap={x:f.x,y:f.y,endX:f.x+dx,endY:f.y+dy};
      beginClip(f,"pounce");
      return true;
    }
  }
  return false;
}
function cancelLeap(f) {
  f.leap=null;
  f.activity=null;
  f.pose=4;
  f.bob=0;
  f.nextLeap=clock+3;
}
function moveLeap(f,elapsed) {
  const leap=f.leap,w=foxSize();
  // Keep horizontal velocity steady in the air. Acceleration on takeoff
  // and braking on landing occupy only the first and last 12 percent.
  const t=cap((elapsed-1.10)/.76,0,1);
  const edge=.12;
  const progress=(t<edge?t*t/(2*edge):t>1-edge?1-edge-(1-t)**2/(2*edge):t-edge*.5)/(1-edge);
  const x=mix(leap.x,leap.endX,progress),y=mix(leap.y,leap.endY,progress);
  const airborne=cap((elapsed-1.20)/.55,0,1);
  const lift=w*.32*4*airborne*(1-airborne);
  if(!walkable(x,y,w)||!clearOfIcons(x,y-lift-w*.32,w*.46)||!apart(x,y,f,w)){
    cancelLeap(f);
    return;
  }
  f.x=x;f.y=y;f.bob=-lift;
}
function playClip(f) {
  const elapsed=clock-f.start;
  const pair=foxClips[f.activity].find(([,end])=>elapsed<end);
  if(pair){
    f.pose=pair[0];
    if(f.leap)moveLeap(f,elapsed);
    if(f.activity==="sneeze" && elapsed>=1.87 && elapsed<2.35){
      const t=(elapsed-1.87)/.48;
      f.bob=foxSize()*.046*Math.sin(t*Math.PI)*Math.sin((t-.24)*Math.PI*2);
    }
    return true;
  }
  f.leap=null;
  f.activity=null;
  f.route=null;
  f.beat=7+3*Math.sin(f.phase+clock*.12)**2;
  f.nextSniff=clock+4.3;
  return false;
}
function syncAnimals(){
  // A layout or a paused settings change may invalidate a paw print or
  // cover a fox. Reconcile those without spending a second of walk time.
  animals.length=Math.min(animals.length,P.foxes);
  marks=marks.filter(m=>m.owner<P.foxes&&clearOfIcons(m.x,m.y,4)&&sample(to,m.x,m.y)<0);
  leafKicks=leafKicks.filter(l=>P.fallingLeaves>0&&l.owner<P.foxes&&clearOfIcons(l.x,l.y,5));
  eddies=eddies.filter(l=>clearOfIcons(l.x,l.y,6)).slice(0,P.fallingLeaves);
  // Removing the leaves after takeoff hides the leaf, but the fox still
  // needs to complete its arc. Only a blocked landing can cut it short.
  for(const f of animals)if(f.leap&&((!P.fallingLeaves&&clock-f.start<1.10)||
      !walkable(f.leap.endX,f.leap.endY)))cancelLeap(f);
  if(paused)updateAnimals(0);
}
function updateAnimals(dt){
  animals.length=Math.min(animals.length,P.foxes);
  const w=foxSize();
  for(let i=0;i<P.foxes;i++){
    let f=animals[i];
    if(!f){
      const route=i===0?firstConeRoute():null;
      const start=route?[route.x0,route.y0]:findPathPoint(i,31);
      if(!start)break;
      const heading=route?(route.face>0?0:Math.PI):i===0?-.6:2.7;
      f=animals[i]={x:start[0],y:start[1],heading,facing:Math.cos(heading)<0?-1:1,
        breath:dt===0?1:0,beat:5.8+i*1.8,phase:random(i,55)*TAU,pose:4,
        step:0,paw:0,bob:0,nextSniff:clock+1.7,nextLeap:clock+5.6+i*2.2,
        kickAfter:0,stops:0,naps:0,sneezes:0,route};
    }
    if(!walkable(f.x,f.y,w)){
      f.route=f.activity=f.leap=f.evade=null;
      f.breath=dt===0?0:cap(f.breath-dt*4,0,1);
      f.pose=4;
      if(f.breath>.01)continue;
      const next=findPathPoint(i,32+(revision%13));
      if(!next){f.breath=0;continue;}
      [f.x,f.y]=next;f.breath=dt===0?1:0;f.bob=0;f.beat=5;
    }
    if(f.route&&(!nearbyDetails.includes(f.route.g)||!walkable(f.route.x,f.route.y,w))){
      f.route=f.activity=null;
      f.pose=4;
    }
    if(dt===0)continue;
    f.breath=cap(f.breath+dt*2.6,0,1);
    f.bob=mix(f.bob,0,Math.min(1,dt*10));
    if(f.activity&&playClip(f))continue;
    if(!f.route&&clock>=f.nextSniff){
      for(const g of nearbyDetails){
        if(g.type!=="pinecone")continue;
        f.route=sniffRoute(g,f.facing,f);
        if(f.route)break;
      }
      f.nextSniff=clock+.38;
    }
    if(f.route&&Math.hypot(f.x-f.route.x,f.y-f.route.y)<1.2){
      f.lastCone=f.route.g;
      f.facing=f.route.face;
      beginClip(f,"sniff");
      continue;
    }
    if(!f.route&&P.lighting!==2&&P.fallingLeaves>0&&P.wind>0&&clock>=f.nextLeap&&
      !animals.some(other=>other.leap || other.activity==="sneeze")){
      if(planLeap(f,w)){
        f.nextLeap=clock+30+6*Math.sin(f.phase);
        continue;
      }
      f.nextLeap=clock+.61;
    }
    f.beat-=dt;
    if(!f.route&&f.beat<0){
      f.lastCone=null;
      let action="sleep";
      if(P.lighting!==2){
        const stop=f.stops++;
        action=canCatch(f) && (!stop || random(stop,213+i)<.43) ? "sneeze" :
          random(stop,219+i)<.58 ? "listen" : "sit";
      }
      beginClip(f,action);
      continue;
    }
    const route=f.route;
    const desired=route?Math.atan2(route.y-f.y,route.x-f.x):
      f.heading+dt*.31*Math.sin(clock*.54+f.phase);
    const look=route?Math.min(w*.33,Math.hypot(f.x-route.x,f.y-route.y)):w*.37;
    const free=(x,y)=>walkable(x,y,w)&&apart(x,y,f,w);
    // Hold the chosen exit until the turn is complete. Re-evaluating a
    // blocked heading every step can strand the fox at a concave bend.
    let turn=f.evade??desired;
    if(f.evade!=null&&Math.cos(f.evade-f.heading)>.94)f.evade=null;
    if(f.evade==null) for(const offset of [0,.35,-.35,.66,-.66,1.04,-1.04,1.48,-1.48,2.1,-2.1,Math.PI]){
      const a=desired+offset;
      if(free(f.x+Math.cos(a)*look,f.y+Math.sin(a)*look)){
        turn=a;
        if(offset!==0)f.route=null;
        break;
      }
    }
    const delta=Math.atan2(Math.sin(turn-f.heading),Math.cos(turn-f.heading));
    f.heading+=cap(delta,-dt*3.1,dt*3.1);
    const cosHeading=Math.cos(f.heading),sinHeading=Math.sin(f.heading);
    if(Math.abs(cosHeading)>.26)f.facing=cosHeading>=0?1:-1;
    const speed=w*(.48+.035*Math.sin(clock*.85+f.phase))*cap(1.4-Math.abs(delta)*.5,.14,1);
    const distance=Math.min(speed*dt,look);
    const x=f.x+distance*cosHeading,y=f.y+distance*sinHeading;
    if(!free(x,y)){
      f.route=null;
      f.pose=4;
      if(f.evade==null){
        let safest=-Infinity;
        for(let k=0;k<16;k++){
          const a=f.heading+k*Math.PI/8;
          const nx=f.x+Math.cos(a)*w*.49,ny=f.y+Math.sin(a)*w*.49;
          const depth=-sample(to,nx,ny);
          if(free(nx,ny)&&depth>safest){safest=depth;f.evade=a;}
        }
        if(f.evade==null)f.heading+=dt*2.3;
      }
      continue;
    }
    f.x=x;f.y=y;
    f.step+=distance/(w*.093);
    f.pose=Math.abs(cosHeading)<.21&&Math.abs(delta)>.53?
      (sinHeading<0?15:14):Math.floor(f.step)%4;
    f.bob=-w*.007*(1-Math.cos(f.step*Math.PI));
    const paw=Math.floor(f.step/2);
    if(paw!==f.paw) {
      f.paw=paw;
      const side=paw%2===0?-1:1, cos=Math.cos(f.heading), sin=Math.sin(f.heading);
      const mark={x:x-cos*6-sin*side*2.8,y:y-sin*6+cos*side*2.8,
        at:clock,angle:f.heading,side,owner:i};
      if(sample(to,mark.x,mark.y)<-1)marks.push(mark);
      if(P.fallingLeaves>0&&clock>=f.kickAfter&&sample(to,mark.x,mark.y)>-25){
        // Keep the leaf's landing point on the ground while the lift decays.
        leafKicks.push({x:mark.x,y:mark.y,at:clock,angle:f.heading+side*.53,
          paint:(paw+i)%3,size:3.6+(paw%3)*1.2,owner:i});
        f.kickAfter=clock+.54;
      }
      if(marks.length>52)marks.shift();
    }
  }
  marks=marks.filter(m=>clock-m.at<3.35);
  leafKicks=leafKicks.filter(leaf=>clock-leaf.at<.90);
  if(eddies.length)eddies=eddies.filter(leaf=>clock-leaf.at<1.28);
}
// Source-over dims the layers below it. Account for that coverage so a
// lighting change does not brighten a tree fading out of a new clearing.
function paintInLight(alpha,draw){
  ctx.globalAlpha=alpha;
  if(night>.995)return draw(2);
  if(dusk>.995)return draw(1);
  if(dusk+night<.005)return draw(0);
  const moon=alpha*night, sunset=alpha*dusk, day=alpha-moon-sunset;
  if(day>.001){
    ctx.globalAlpha=Math.min(1,day/(1-moon-sunset));
    draw(0);
  }
  if(sunset>.001){
    ctx.globalAlpha=Math.min(1,sunset/(1-moon));
    draw(1);
  }
  if(moon>.001){
    ctx.globalAlpha=moon;
    draw(2);
  }
}
function sprite(type,x,y,w,alpha=1,sway=0,mirror=1,stretch=1){
  if(alpha<.012)return;
  const images=art.sprites[type];
  const draw=(frame)=>{
    const image=images[frame]||images[0], {canvas,baseX,baseY}=image, h=w*canvas.height/canvas.width;
    ctx.drawImage(canvas,-w*baseX,-h*baseY,w,h);
  };
  ctx.save();ctx.translate(x,y);ctx.transform(mirror,0,sway,stretch,0,0);
  paintInLight(alpha,draw);
  ctx.restore();
}
function shadow(x,y,rx,ry,alpha){
  ctx.save();ctx.globalAlpha=alpha;
  ctx.drawImage(art.shadow,x-rx,y-ry,rx*2,ry*2);ctx.restore();
}
function drawTreeLayers(blend){
  const selected=[];
  for(const g of activeGrove){
    const a=mix(oldGrove.get(g)||0,targetGrove.get(g)||0,blend);
    if(a>.012)selected.push([g,a]);
  }
  for(const [g,a] of selected){
    const cast=art.cast[g.type];
    if(cast){
      const scale=g.s/110;
      if(treeTypes.has(g.type)) {
        ctx.save();ctx.globalAlpha=a*(.15+.045*night)*(g.prominent?1.2:.79);
        const gust=.032*Math.sin(windClock*1.9+g.phase);
        ctx.drawImage(art.canopyShade,g.x-g.s*(.63+gust),g.y-g.s*.16,g.s*1.29,g.s*.46);
        const amount=Math.min(1,P.fallingLeaves/15);
        if(amount>0&&g.type!=="fir"&&g.groveShade>.24){
          const size=g.s*(g.prominent?1.18:1.03);
          ctx.globalAlpha=a*amount*(.88-.61*night);
          ctx.drawImage(art.leafBeds[Math.floor(g.groveShade*4)],g.x-size*.50,
            g.y-size*.25,size,size*.47);
        }
        ctx.restore();
      }
      ctx.save();ctx.translate(g.x,g.y);
      const sway=g.type==="signpost"?0:.070*Math.sin(windClock*1.5+g.phase);
      ctx.transform(1+.27*dusk-.17*night,0,sway,1,0,0);
      ctx.globalAlpha=a*(.245+.055*dusk-.12*night);
      ctx.drawImage(cast,-40*scale,-33*scale,cast.width*scale,cast.height*scale);
      ctx.restore();
    }
    const narrow=g.type==="signpost";
    shadow(g.x+g.s*.032,g.y,g.s*(narrow?.16:.25),g.s*.091,a*.34);
  }
  return selected;
}
function updateGrove(blend,instant=false){
  const trees=[], herbs=[], details=[];
  for(const g of grove){
    if(g.x < -g.s*.35 || g.x > W+g.s*.35 || g.y<12 || g.y>H+g.s*.6)continue;
    const root=sample(to,g.x,g.y);
    if(treeTypes.has(g.type)){
      const crown=sample(to,g.x,g.y-g.s*.48);
      if(Math.min(root,crown+12)>g.s*.31&&!nearIcon(g))trees.push(g);
    } else if(g.paint){
      if(root>8&&!nearIcon(g))herbs.push({g,root});
    } else if(root>(g.type==="pinecone"?-6:6)&&root<71&&!nearIcon(g)&&g.x>g.s*.48&&g.x<W-g.s*.48&&g.y>g.s*.94&&g.y<H-10){
      details.push({g,root});
    }
  }
  const prior=new Map();
  if(!instant) for(const g of activeGrove){
    const a=mix(oldGrove.get(g)||0,targetGrove.get(g)||0,blend);
    if(a>.012)prior.set(g,a);
  }
  targetGrove=new Map();
  const standouts=trees.filter(g=>g.prominent).sort((a,b)=>{
    const weight=g=>g.priority*.46+Math.abs(g.y/H-.65)*.29+Math.abs(g.x/W-.57)*.17;
    return weight(a)-weight(b);
  });
  const livingTrees=[];
  const heroCount=Math.min(3,Math.ceil(P.mapleTrees/10));
  for(const g of standouts){
    if(livingTrees.length>=heroCount)break;
    if(treeDistance(g,livingTrees)<Math.max(129,W*.13))continue;
    livingTrees.push(g);
  }
  trees.sort((a,b)=>a.priority-b.priority);
  for(const g of trees) {
    if(livingTrees.length>=P.mapleTrees)break;
    if(g.prominent||livingTrees.some(other=>Math.hypot(other.x-g.x,other.y-g.y)<
      (other.prominent?.36:.26)*(other.s+g.s)))continue;
    livingTrees.push(g);
  }
  for(const g of livingTrees)targetGrove.set(g,1);
  fireflyRoosts=grove.filter(g=>treeTypes.has(g.type)&&(targetGrove.has(g)||prior.has(g))&&
    g.x>25&&g.x<W-25&&g.y>45&&g.y<H-18);
  const conifers=livingTrees.filter(g=>g.type==="fir");
  const coneTrees=conifers.length?conifers:grove.filter(g=>g.type==="fir");
  const lowerPlants=[], add=(g)=>{targetGrove.set(g,1);lowerPlants.push(g);};
  function treeDistance(g,pool){
    let distance=Infinity;
    for(const tree of pool)distance=Math.min(distance,Math.hypot(g.x-tree.x,g.y-tree.y));
    return distance;
  }
  const spacing=Math.max(104,H*.21);
  nearbyDetails=[];
  const signs=details.filter(({g,root})=>g.type==="signpost"&&root>10&&root<32).map(({g,root})=>{
    const dx=sample(to,g.x+7,g.y)-sample(to,g.x-7,g.y);
    const dy=sample(to,g.x,g.y+7)-sample(to,g.x,g.y-7);
    const wide=Math.abs(dx)+Math.abs(dy);
    const score=Math.abs(root-17)*.03+g.priority*.47+Math.abs(g.y/H-.57)*.37+
      Math.abs(g.x/W-.53)*.46;
    return {g,dx,dy,wide,score};
  }).filter(s=>s.wide>5);
  signs.sort((a,b)=>a.score-b.score);
  for(const {g,dx,dy} of signs){
    if(nearbyDetails.length>=P.signposts)break;
    if(treeDistance(g,livingTrees)<24||treeDistance(g,nearbyDetails)<spacing)continue;
    const len=Math.hypot(dx,dy);
    const tx=-dy/len,ty=dx/len,nx=dx/len,ny=dy/len;
    const x=g.x-nx*25,y=g.y-ny*25;
    const ahead=sample(to,x+tx*24,y+ty*24),behind=sample(to,x-tx*24,y-ty*24);
    // The arrow points toward the more open end of the path.
    g.mirror=(ahead<=behind?1:-1)*(tx<0?-1:1);
    add(g);nearbyDetails.push(g);
  }
  const cones=details.filter(({g})=>g.type==="pinecone").map(({g,root})=>{
    const distance=treeDistance(g,coneTrees);
    // Give a few cones to the edge of the path, where the fox can reach
    // them without stepping into the grass.
    const score=Math.abs(distance-35)*.020+g.priority*.44+Math.abs(root-13)*.018;
    return {g,distance,score};
  }).filter(({distance})=>distance>=16);
  cones.sort((a,b)=>a.score-b.score);
  // Keep one accessible cone when a stretch of trail runs beside a fir.
  let trailCone;
  if(P.pinecones){
    const index=cones.findIndex(({g})=>sample(to,g.x,g.y)<23&&treeDistance(g,lowerPlants)>=38&&
      treeDistance(g,livingTrees)>=13&&(sniffRoute(g,1)||sniffRoute(g,-1)));
    if(index>0)cones.unshift(...cones.splice(index,1));
    if(index>=0)trailCone=cones[0].g;
  }
  let conesLeft=P.pinecones;
  for(const {g,distance} of cones){
    if(conesLeft<=0)break;
    if(g!==trailCone&&distance>=91)continue;
    if(treeDistance(g,lowerPlants)<38||treeDistance(g,livingTrees)<13)continue;
    conesLeft--;add(g);nearbyDetails.push(g);
  }
  const available={fern:P.ferns,mushroom:P.mushrooms};
  const ranked=herbs.map(({g,root})=>{
    const distance=treeDistance(g,livingTrees);
    const shade=Number.isFinite(distance)?Math.abs(distance-(g.type==="fern"?34:25))*.003:0;
    return {g,score:g.priority+.20*shade+.003*Math.abs(root-39)};
  });
  ranked.sort((a,b)=>a.score-b.score);
  for(const {g} of ranked){
    if(available[g.type]<=0||treeDistance(g,lowerPlants)<g.s*.43+9||treeDistance(g,livingTrees)<13)continue;
    available[g.type]--;add(g);
  }
  oldGrove=instant?targetGrove:prior;
  activeGrove=[...new Set([...oldGrove.keys(),...targetGrove.keys()])].sort((a,b)=>a.y-b.y);
}
function drawTrailEdges(blend){
  const amount=Math.min(1,P.fallingLeaves/15);
  for(const leaf of activeEdge){
    const d=mix(leaf.start,leaf.end,blend);
    const stoneAlpha=smooth((d+21)/12)*smooth((4-d)/12);
    if(leaf.bank<.48 && stoneAlpha>.03) {
      const i=leaf.ink,w=4.1+leaf.scale*8.4;
      function pebble(lighting){
        const stamp=art.grit[lighting][i];
        ctx.drawImage(stamp,-w*.5,-w*.42,w,w*.82);
        if(leaf.drift>.52)ctx.drawImage(stamp,w*.29,w*.07,w*.47,w*.38);
      }
      ctx.save();ctx.translate(leaf.x,leaf.y);ctx.rotate(leaf.angle*.38);
      paintInLight(stoneAlpha*.78,pebble);ctx.restore();
    }
    const tuftAlpha=smooth((d-5)/13)*smooth((39-d)/16);
    if(leaf.bank>.53 && tuftAlpha>.02){
      const phase=windClock*1.65+leaf.angle;
      const size=(12+10*leaf.scale)*(leaf.bank>.86?1.18:1);
      const variant=Math.floor(leaf.angle*7)%4;
      ctx.save();ctx.translate(leaf.x,leaf.y);
      ctx.transform(1,0,.13*Math.sin(phase),1,0,0);
      const opacity=tuftAlpha*(.70+.12*Math.sin(leaf.angle));
      paintInLight(opacity,light=>{
        ctx.drawImage(art.tufts[light][variant],-size*.5,-size*.66,size,size*.80);
      });
      ctx.restore();
    }
    if(amount===0)continue;
    const edge=smooth((d+20)/22)*smooth((37-d)/18);
    if(edge<.02)continue;
    const w=(5.0+leaf.bank*3)*leaf.scale;
    ctx.save();ctx.translate(leaf.x,leaf.y);ctx.rotate(leaf.angle);
    ctx.globalAlpha=edge*amount*(.65-.39*night);
    ctx.drawImage(art.leaves[leaf.ink],-w*.5,-w*.38,w,w*.76);
    if(leaf.drift>.71){
      ctx.rotate(1.1);ctx.globalAlpha*=.58;
      ctx.drawImage(art.leaves[(leaf.ink+1)%3],w*.12,w*.3,w*.65,w*.61);
    }
    ctx.restore();
  }
}
function drawFootprints(blend){
  ctx.fillStyle="#5c3d25";
  for(const mark of marks){
    const d=mix(sample(from,mark.x,mark.y),sample(to,mark.x,mark.y),blend);
    if(d>0)continue;
    ctx.save();ctx.translate(mark.x,mark.y);ctx.rotate(mark.angle);
    ctx.globalAlpha=(1-smooth((clock-mark.at)/3.35))*(.32-.17*night);
    ctx.beginPath();
    ctx.ellipse(-.6,0,1.35,.83,mark.side*.27,0,TAU);
    ctx.ellipse(.9,-.64,.38,.33,0,0,TAU);
    ctx.ellipse(1.30,.06,.41,.31,0,0,TAU);
    ctx.ellipse(.84,.70,.38,.30,0,0,TAU);
    ctx.fill();
    ctx.restore();
  }
}
function drawTurningLeaf(x,y,groundY,angle,tumble,size,opacity,paint) {
  if(opacity<.02||!clearOfIcons(x,y,size*.48))return;
  const lift=Math.max(0,groundY-y);
  if(lift<32)shadow(x+lift*.24,groundY,size*.55,size*.16,(1-lift/32)*opacity*.36);
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.scale(.26+.74*Math.abs(Math.cos(tumble)),1);
  ctx.globalAlpha=opacity;
  ctx.drawImage(paint,-size*.5,-size*.5,size,size);
  ctx.restore();
}
// If the fox has stopped, one of the free leaves drifts down, rests
// on its nose for a beat and is blown away by the sneeze.
function canCatch(f) {
  const w=foxSize();
  return P.lighting!==2 && P.wind>0 && P.fallingLeaves>eddies.length &&
    !animals.some(a=>a.leap||a.activity==="sneeze") &&
    f.y>w*.84 && clearOfIcons(f.x+f.facing*w*.31,f.y-w*.68,w*.16);
}
function drawNoseLeaf(f) {
  const age=clock-f.start,w=foxSize(),land=smooth(age/1.08),lift=smooth((age-1.98)/.94);
  const twist=f.lean, still=1-land;
  const breath=1+Math.sin(clock*3.05+f.phase)*.011;
  const x=f.x+f.facing*w*(.318+still*(.4+.17*Math.sin(age*7+twist))+.81*lift);
  const y=f.y+f.bob-w*(.635*breath+.80*still+.32*Math.sin(lift*Math.PI)-.37*lift);
  const opacity=f.breath*smooth(age/.28)*(1-smooth((age-2.53)/.5));
  drawTurningLeaf(x,y,f.y,f.facing*(.54+twist+still*3.8+lift*6.7),
    still*6.2+lift*5.25,w*.153,opacity,art.playLeaf);
}
function offerMoment() {
  const f=animals.find(a=>a.breath>.65 && !a.activity && !a.evade) ||
    animals.find(a=>a.breath>.65);
  if (!f) return;
  const start=name=>{
    if (f.activity) return;
    f.route=null;
    beginClip(f,name);
    return f;
  };
  SceneCamera.moment([
    ["sneeze","foxes",()=>canCatch(f) && start("sneeze")],
    ["pounce","foxes",()=>{
      if (f.activity || !canCatch(f) || !planLeap(f,foxSize())) return;
      f.route=null;
      f.nextLeap=clock+29;
      return f;
    }],
    ["dream","foxes",()=>P.lighting===2 && start("sleep")],
    ["ears","foxes",()=>start("listen")],
    // Never interrupt an actor mid-stride in a jump or carrying a prop.
    ["watch","foxes",()=>f.activity && f],
  ]);
}
function drawPounceLeaf(f) {
  const leap=f.leap,w=foxSize(),age=clock-f.start;
  // Drift down to eye level, skim past the front paws, then spin to a
  // stop on the trail. The leaf is independent of the fox's jump arc.
  const descent=smooth(age/1.37),gust=smooth((age-1.08)/.83);
  const x=leap.x+(leap.endX-leap.x)*gust+
    f.facing*w*(.14+.38*descent-.09*gust+.09*Math.sin(age*6)*(1-gust));
  const groundY=mix(leap.y,leap.endY,gust);
  const lift=w*(1.23-.46*descent-.75*smooth((age-1.44)/.71));
  const angle=age*3.7-1;
  const still=smooth((age-1.92)/.23);
  const opacity=smooth(age/.25)*(1-smooth((age-2.33)/.52));
  drawTurningLeaf(x,groundY-lift,groundY,mix(angle,6.78,still),
    (1-still)*(age*5.2+1),w*.217,opacity,art.playLeaf);
}
function leafPosition(leaf){
  const life=leaf.offset+windClock/leaf.period;
  const turn=Math.floor(life),time=life-turn;
  const falling=smooth(time/.76);
  const x0=((leaf.x+turn*.382)%1)*W;
  const y0=(.12+.76*((leaf.y+turn*.236)%1))*H;
  const flutter=Math.sin(falling*8+leaf.angle)-Math.sin(8+leaf.angle);
  const x=x0+(18+leaf.size*4)*falling+flutter*6;
  const groundY=y0+falling*27;
  const lift=(1-falling)*(27+leaf.size*3.4);
  return {x,y:groundY-lift,groundY,lift,falling,time};
}
// One of the existing fireflies drifts down towards a sleeping fox.
// Fade between the two paths during a dark beat of the firefly's pulse.
function fireflyAt(i,blend){
  const phase=random(i,71)*TAU;
  const tree=fireflyRoosts[i%Math.max(1,fireflyRoosts.length)];
  const distance=tree?tree.s*(.24+tree.groveShade*.16):15;
  const atX=tree?tree.x+tree.s*(tree.groveShade-.45)*.63:(.03+random(i,19)*.94)*W;
  const atY=tree?tree.y+tree.s*.12:(.22+random(i,18)*.70)*H;
  let x=atX+distance*Math.sin(clock*.42+phase);
  let y=atY+distance*.57*Math.cos(clock*.53+phase);
  let pulse=.16+.84*Math.pow(.5+.5*Math.sin(clock*(.83+random(i,8))+phase),2.7);
  let visibility=tree?mix(oldGrove.get(tree)||0,targetGrove.get(tree)||0,blend):.77;
  const fox=animals[i];
  let visit=0;
  if(fox?.activity==="sleep"&&night>.01){
    const age=clock-fox.start-.39*(fox.dream??0);
    visit=smooth((age-.37)/1.12)*(1-smooth((age-5.48)/1.12));
    if(visit>.5){
      // Fly round the ear, then drift in front of the muzzle. The bright
      // core stays outside the fur even when the fox turns to face left.
      const w=foxSize(),t=smooth((age-.92)/2.42)*(1-smooth((age-4.44)/1.60));
      const arc=Math.sin(Math.PI*t);
      const sway=fox.dream??0;
      x=fox.x+fox.facing*w*(.82-.37*t+(.06+.19*sway)*arc+.043*Math.sin(age*(3+sway)));
      y=fox.y-w*(.75-.59*t+.11*arc+.042*Math.cos(age*(2.5+sway*1.6)));
      visibility=fox.breath*night;
      pulse=.58+.4*Math.sin(age*3.4+.45);
    }
    visibility*=Math.abs(1-2*visit);
  }
  if(x<0||x>W||y<0||y>H||(visit<=.5&&sample(to,x,y)<-46)||!clearOfIcons(x,y,4))return null;
  return {x,y,alpha:visibility*pulse*(night+.22*dusk),radius:5+random(i,63)*4,visiting:visit>.5};
}
function drawWeather(){
  const chase=animals.find(f=>f.leap);
  const catchLeaf=animals.find(f=>f.activity==="sneeze");
  if(chase&&P.fallingLeaves)drawPounceLeaf(chase);
  else if(catchLeaf && P.fallingLeaves && P.wind>0)drawNoseLeaf(catchLeaf);
  for(const leaf of eddies){
    const age=cap((clock-leaf.at)/1.28,0,1),ease=1-(1-age)**2;
    const x=leaf.x+Math.cos(leaf.angle)*ease*34+age*13;
    const groundY=leaf.y+Math.sin(leaf.angle)*ease*28;
    const height=4*age*(1-age)*(14+leaf.size);
    const opacity=smooth(age/.14)*(1-smooth((age-.66)/.34))*(.9-night*.43);
    drawTurningLeaf(x,groundY-height,groundY,leaf.angle+ease*5.8,
      age*8,leaf.size,opacity,art.leaves[leaf.paint]);
  }
  const count=Math.max(0,P.fallingLeaves-Number(!!(chase||catchLeaf))-eddies.length);
  for(let i=0;i<count;i++){
    const leaf=leafFlights[i];
    const {x,y,groundY,lift,falling,time}=leafPosition(leaf);
    if(x>W+15||y<-15||!clearOfIcons(x,y,5))continue;
    const distance=sample(to,x,groundY);
    const opacity=smooth(time/.13)*smooth((1-time)/.17)*(.56+.27*leaf.x)
      *(1-night*.57)*(distance<-28?.71:1);
    const size=leaf.size*P.detailScale/100;
    if(lift<20){
      const contact=(1-lift/20)*opacity*.29;
      shadow(x+lift*.24,groundY,size*.42,size*.16,contact);
    }
    const spin=mix(.58+.42*Math.cos(falling*15+leaf.angle),.92,smooth((falling-.74)/.26));
    ctx.save();ctx.translate(x,y);ctx.rotate(leaf.angle+falling*4.1);
    ctx.scale(spin,1);ctx.globalAlpha=opacity;
    ctx.drawImage(art.leaves[leaf.id%3],-size*.5,-size*.5,size,size);ctx.restore();
  }
  if(P.fallingLeaves>0) for(const leaf of leafKicks){
    const age=(clock-leaf.at)/.90, t=1-(1-age)**2;
    const x=leaf.x+Math.cos(leaf.angle)*t*11,
      groundY=leaf.y+Math.sin(leaf.angle)*t*7;
    const lift=5.5*Math.sin(Math.PI*Math.min(1,age*1.34));
    const a=smooth(age*14)*(1-smooth((age-.55)/.45))*(.63-.33*night);
    if(a<.02||!clearOfIcons(x,groundY,5))continue;
    shadow(x+lift*.2,groundY,leaf.size*.53,leaf.size*.21,a*.18);
    ctx.save();ctx.translate(x,groundY-lift);ctx.rotate(leaf.angle+t*2.4);
    ctx.globalAlpha=a;
    ctx.drawImage(art.leaves[leaf.paint],-leaf.size*.5,-leaf.size*.43,leaf.size,leaf.size*.86);
    ctx.restore();
  }
  for(const {x,y,alpha,radius,visiting} of lights){
    if(visiting){
      ctx.globalAlpha=alpha*.23;
      ctx.drawImage(art.glow,x-16,y-9,32,30);
    }
    ctx.globalAlpha=alpha*.26;
    ctx.drawImage(art.glow,x-radius*1.25,y-radius*.62,radius*2.5,radius*1.8);
    ctx.globalAlpha=alpha;
    ctx.drawImage(art.glow,x-radius,y-radius,radius*2,radius*2);
  }
  ctx.globalAlpha=1;
}
const lights=[];
function draw(now){
  if(!art||!to)return;
  if(surface.width!==cv.width||surface.height!==cv.height){surface.width=cv.width;surface.height=cv.height;}
  const blend=paused?1:progress(now);
  lights.length=0;
  if(night+.22*dusk>.01)for(let i=0;i<P.fireflies;i++){
    const light=fireflyAt(i,blend);
    if(light)lights.push(light);
  }
  if(SceneCamera.active){
    if(SceneCamera.moment)offerMoment();
    const w=foxSize(),actors=[];
    const chosen=SceneCamera.pick("foxes",animals,f=>f.breath>.15);
    animals.forEach((f,i)=>{
      if(f.breath>.15)actors.push({key:"fox"+i,kind:"foxes",x:f.x+w*f.facing*.09,
        y:f.y-w*.40,span:w*2.85,number:animals.length>1?i+1:0});
    });
    if(chosen && animals.indexOf(chosen)>0){
      const index=actors.findIndex(a=>a.key==="fox"+animals.indexOf(chosen));
      if(index>0)actors.unshift(...actors.splice(index,1));
    }
    for(const kind of ["signposts","mushrooms","ferns","mapleTrees","pinecones"]){
      const type=kind.slice(0,-1);
      let item;
      for(const g of targetGrove.keys()){
        if(kind==="mapleTrees" ? !treeTypes.has(g.type) : g.type!==type)continue;
        if(g.x>g.s*.46&&g.x<W-g.s*.46&&g.y>g.s*.86&&g.y<H-10&&(!item||g.s>item.s))item=g;
      }
      if(item)actors.push({key:kind,kind,x:item.x,y:item.y-item.s*.42,span:Math.max(82,item.s*2.25)});
    }
    if(P.fallingLeaves){
      const f=animals.find(f=>f.leap||f.activity==="sneeze");
      if(f)actors.push({key:"fallingLeaves",kind:"fallingLeaves",x:f.x,y:f.y-w*.55,span:w*3.2});
      else for(let i=0;i<P.fallingLeaves-eddies.length;i++){
        const {x,y}=leafPosition(leafFlights[i]);
        if(x>10&&x<W-10&&y>10&&y<H-10&&clearOfIcons(x,y,5)){
          actors.push({key:"fallingLeaves",kind:"fallingLeaves",x,y,span:188});
          break;
        }
      }
    }
    const glow=lights[0];
    if(glow)actors.push({key:"fireflies",kind:"fireflies",x:glow.x,y:glow.y,span:158});
    SceneCamera.track(now,W,H,actors,P.foxes?"foxes":"");
  }
  const camera=SceneCamera.view;
  ground.draw(W,H,STEP,blend,windClock,dusk,night,seed,camera);
  ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(surface,0,0);
  ctx.setTransform(cv.width/W,0,0,cv.height/H,0,0);
  ctx.scale(camera.zoom,camera.zoom);
  ctx.translate(-camera.x,-camera.y);
  drawTrailEdges(blend);
  const visible=drawTreeLayers(blend);
  drawFootprints(blend);
  const subjects=animals.filter(f=>f.breath>.01).sort((a,b)=>a.y-b.y);
  const drawFox=f=>{
    const w=foxSize(),low=f.pose===7||f.pose===12||f.pose===13;
    const sitting=f.pose===6||f.pose===11;
    const alert=f.pose===14&&f.activity==="listen";
    const height=cap(-f.bob/(w*.32),0,1);
    shadow(f.x+w*(.07+.08*height),f.y+1,w*(sitting?.29:.39),w*(low?.12:.09),
      .37*f.breath*(1-.43*height));
    shadow(f.x,f.y,w*(sitting?.21:.29),w*.051,.42*f.breath*(1-height));
    // The paws stay planted while the chest expands, even on a long hold.
    const breath=(low||sitting)?1+Math.sin(clock*(low?2.35:3.05)+f.phase)*.011:1;
    sprite("fox"+f.pose,f.x,f.y+f.bob,w,f.breath,
      alert?.048*Math.sin((clock-f.start-.48)*Math.PI/.81):0,f.facing,breath);
  };
  let actorIndex=0;
  for(const [g,a] of visible){
    while(actorIndex<subjects.length&&subjects[actorIndex].y<g.y)drawFox(subjects[actorIndex++]);
    const motion=treeTypes.has(g.type)?1:g.type==="fern"?.67:0;
    const wind=motion*(.035*Math.sin(windClock*1.9+g.phase)+.016*Math.sin(windClock*3.2+g.phase));
    sprite(g.paint||g.type,g.x,g.y,g.s,a,wind,g.mirror||1);
  }
  while(actorIndex<subjects.length)drawFox(subjects[actorIndex++]);
  drawWeather();dirty=false;
}
function frame(now){
  if(!SceneCamera.exporting)requestAnimationFrame(frame);
  if(paused){ScenePace.reset();return;}
  const elapsed=ScenePace.tick(now);
  if(!elapsed)return;
  const dt=Math.min(elapsed/1000,.10);
  clock+=dt;windClock+=dt*P.wind;
  const rate=1-Math.exp(-dt*3.9);
  dusk=mix(dusk,Number(P.lighting===1),rate);night=mix(night,Number(P.lighting===2),rate);
  updateAnimals(dt);draw(now);frameN++;
  if(layoutSeen && art)ScenePace.confirm(cv);
}
function resize(){
  const box=cv.getBoundingClientRect(),w=box.width||innerWidth,h=box.height||innerHeight;
  const changed=w!==W||h!==H;W=w;H=h;
  const scale=PREVIEW?previewScale:Math.min(devicePixelRatio||1,1.6);
  cv._scale=scale;
  const px=Math.max(2,Math.round(W*scale)),py=Math.max(2,Math.round(H*scale));
  if(cv.width!==px||cv.height!==py){cv.width=px;cv.height=py;dirty=true;}
  if(changed){buildGeometry();commit(true);}
  if(paused)paintStill();
}
const examples=document.getElementById("sample-icons");
function showIcons(){
  if(WALL)return;
  examples.replaceChildren(...icons.map((ic,i)=>{
    const el=document.createElement("div");el.className="sample-icon";el.dataset.index=i;
    if(!PREVIEW)el.style.pointerEvents="auto";
    const position=el.style;position.left=ic.x+"px";position.top=ic.y+"px";
    position.width=ic.w+"px";position.height=ic.h+"px";
    el.append(document.createElement("i"),document.createElement("b"));return el;
  }));
}
function settings(values={},reset=false){
  const oldSeed=seed,oldWidth=P.trailWidth,oldAdaptive=P.adaptive;
  const oldFoxes=P.foxes, oldLeaves=P.fallingLeaves, oldSize=P.detailScale;
  let foliageChanged=false;
  for(const [key,[def,min,max]] of Object.entries(limits)){
    if(!reset&&!Number.isFinite(values[key]))continue;
    const val=Number.isFinite(values[key])?values[key]:def;
    const next=cap(key==="wind"?val:Math.round(val),min,max);
    if(groveControls.has(key)&&P[key]!==next)foliageChanged=true;
    P[key]=next;
  }
  if(Number.isFinite(values.seed))seed=Math.trunc(values.seed);
  if(seed!==oldSeed){buildGeometry();commit();}
  else if(P.trailWidth!==oldWidth||P.adaptive!==oldAdaptive)commit();
  if(oldSize!==P.detailScale){
    for(const g of grove)g.s=g.baseSize*P.detailScale/100;
    // Release a route if its pinecone moved out of reach. The fox keeps
    // its feet planted instead of jumping to a different start position.
    for(const f of animals){
      if(!f.route)continue;
      const route=sniffRoute(f.route.g,f.route.face);
      if(route){ f.route.x=route.x; f.route.y=route.y; }
      else { f.route=null; f.activity=null; }
    }
  }
  if(foliageChanged)updateGrove(1,true);
  if(oldFoxes!==P.foxes||oldLeaves!==P.fallingLeaves)syncAnimals();
  if(paused){dusk=Number(P.lighting===1);night=Number(P.lighting===2);}
  dirty=true;
}
// A covered or maximized WebView can stop receiving animation frames.
// Respond to desktop messages directly, without advancing the fox clock.
function paintStill() {
  if(!art || !to || !W || !H)return;
  if(paused) {
    morphStart=performance.now()-morphDuration;
    dusk=Number(P.lighting===1);night=Number(P.lighting===2);
    syncAnimals();
  }
  draw(performance.now());
  if(layoutSeen)ScenePace.confirm(cv);
}
function handle(raw){
  let m;try{m=typeof raw==="string"?JSON.parse(raw):raw;}catch{return;}
  if(!m)return;
  if(m.t==="icons"){
    const first=!layoutSeen;
    layoutSeen=true;
    const k=devicePixelRatio||1;
    const incoming=m.vis&&Array.isArray(m.r)?m.r.filter(a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)&&a[2]>a[0]&&a[3]>a[1])
      .map(([l,t,r,b])=>({x:l/k,y:t/k,w:(r-l)/k,h:(b-t)/k})):[];
    if(!first&&incoming.length===icons.length&&icons.every((a,i)=>{
      const b=incoming[i];return a.x===b.x&&a.y===b.y&&a.w===b.w&&a.h===b.h;
    }))return;
    icons=incoming;
    if(!(PREVIEW&&m.overlay))showIcons();
    commit(first&&WALL,PREVIEW&&m.dragging===true);
    ScenePace.nudge();
    if(paused || (first&&WALL))paintStill();
  } else if(m.t==="settings"||m.t==="reset"){
    settings(m.v||{},m.t==="reset");
    ScenePace.set(P.frameRate);
    ScenePace.nudge();
    if(paused)paintStill();
  }
  else if(m.t==="view"&&PREVIEW&&Number.isFinite(m.scale)){previewScale=cap(m.scale,.24,1.25);resize();}
  else if(m.t==="pause"&&!PREVIEW&&!window.desklandRecording?.()){
    paused=!!m.v;
    ScenePace.reset();
    if(paused)paintStill();
  }
}
function standalone(){
  icons=[[.12,.20],[.19,.20],[.27,.27],[.74,.55],[.84,.64]].map(([x,y])=>({x:x*W,y:y*H,w:65,h:73}));
  showIcons();commit(true);
  let drag=null,pending=false;
  examples.addEventListener("pointerdown",e=>{
    const el=e.target.closest(".sample-icon");
    if(!el)return;
    const ic=icons[Number(el.dataset.index)];
    drag={el,ic,dx:e.clientX-ic.x,dy:e.clientY-ic.y};el.setPointerCapture(e.pointerId);
  });
  examples.addEventListener("pointermove",e=>{
    if(!drag)return;
    const {ic,el,dx,dy}=drag;
    ic.x=cap(e.clientX-dx,0,W-ic.w);ic.y=cap(e.clientY-dy,0,H-ic.h);
    el.style.left=ic.x+"px";el.style.top=ic.y+"px";
    if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;commit(false,true);});}
  });
  examples.addEventListener("lostpointercapture",()=>{drag=null;});
}
window.MapleTrail={inspect(x=W*.5,y=H*.5){
  const t=paused?1:progress(performance.now());
  return {distance:mix(sample(from,x,y),sample(to,x,y),t),target:sample(to,x,y),
    links:links.length,entrances:junctions.length,frames:frameN,paused,
    eddies:eddies.length,
    foxes:animals.map(({x,y,pose,activity,route,facing,bob,leap})=>({x,y,pose,facing,
      lift:leap?-bob:0,
      activity:activity||(route?"approach":"walk"),size:foxSize()})),
    trees:grove.filter(g=>treeTypes.has(g.type))
      .map(g=>({x:g.x,y:g.y,alpha:mix(oldGrove.get(g)||0,targetGrove.get(g)||0,t)}))
      .filter(g=>g.alpha>.012),
    details:nearbyDetails.map(({type,x,y,mirror})=>({type,x,y,mirror})),ready:!!art};
}};
resize();
if(!SceneCamera.exporting)addEventListener("resize",resize);
const host=WALL?window.chrome?.webview:null;
host?.addEventListener("message",event=>handle(event.data));
if(PREVIEW&&!SceneCamera.exporting)addEventListener("message",event=>{if(event.source===parent)handle(event.data);});
const artReady=MapleArt.load().then(assets=>{
  if(SceneCamera.exporting){art=assets;return;}
  art=assets;paintStill();
  if(!WALL&&!PREVIEW)standalone();
  if(PREVIEW)parent.postMessage(JSON.stringify({t:"ready"}),"*");
  host?.postMessage("ready");
  requestAnimationFrame(frame);
}).catch(error=>{
  ScenePace.fail("maple-art");
  console.error("Maple Trail art:",error);
  document.body.dataset.error="maple-art";
});
if(SceneCamera.exporting)window.prepareClip=async(values,layout)=>{
  await artReady;
  if(!art)throw new Error("Maple Trail art unavailable");
  icons=layout;
  settings(values);
  commit(true);
  dusk=Number(P.lighting===1);
  night=Number(P.lighting===2);
  return surface.getContext("webgl2");
};
