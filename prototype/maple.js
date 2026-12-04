"use strict";

// World coordinates are logical pixels. These names also form the existing
// snapshot/recording interface in share.js.
const cv=document.getElementById("forest"), ctx=cv.getContext("2d",{alpha:false});
const surface=document.createElement("canvas"), ground=MapleGround(surface);
const query=new URLSearchParams(location.search), WALL=query.has("wallpaper"), PREVIEW=query.has("preview");
const TASKBAR=40, GRID_X0=6, GRID_Y0=8, CELL_W=76, CELL_H=100;
const STEP=10, MORPH=500, TAU=2*Math.PI;
const limits={
  mapleTrees:[22,0,70], ferns:[12,0,50], mushrooms:[7,0,30], fallingLeaves:[15,0,60],
  pinecones:[6,0,18], signposts:[2,0,5],
  foxes:[1,0,3], fireflies:[9,0,36], lighting:[0,0,2], trailWidth:[54,32,105],
  wind:[.85,0,2], adaptive:[1,0,1],
};
const defaults=Object.fromEntries(Object.entries(limits).map(([key,[value]])=>[key,value]));
const P={...defaults};
let W=0,H=0,icons=[],seed=789441,frameN=0,paused=false,previewScale=.60;
let cols,rows,density,base,from,to,revision=0,morphStart=-1e9,links=[];
let clock=0,windClock=0,lastFrame=0,due=0,dusk=0,night=0,dirty=true;
let grove=[],animals=[],marks=[],leafKicks=[],litter=[],art;
let activeEdge=[], activeGrove=[];
let leafFlights=[];
let densityField;
let oldGrove=new Map(), targetGrove=new Map();
let nearbyDetails=[];
let fireflyRoosts=[];
const groveControls=new Set(["mapleTrees","ferns","mushrooms","pinecones","signposts"]);
const treeTypes=new Set(["red","gold","oak","fir"]);
const cap=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=cap(t,0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
function random(i,salt) {
  let h=Math.imul(i+1,0x9e3779b1)^Math.imul(salt+seed,0x85ebca77);
  h=Math.imul(h^(h>>>16),0x7feb352d); h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
const progress=now=>1-Math.pow(1-cap((now-morphStart)/MORPH,0,1),2.65);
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
    const a=rects[i],b=rects[j],dist=Math.hypot(a.cx-b.cx,a.cy-b.cy);
    if(dist<reach) candidates.push({i,j,dist});
  }
  candidates.sort((a,b)=>a.dist-b.dist);
  const parent=rects.map((_,i)=>i), result=[];
  const root=i=>{while(parent[i]!==i)i=parent[i];return i;};
  for(const {i,j,dist} of candidates){
    const l=root(i),r=root(j);
    if(l===r) continue;
    parent[r]=l;
    if(dist<P.trailWidth*1.72) continue;
    const a=rects[i],b=rects[j];
    const bend=(Math.sin(a.cx*.02+b.cy*.018)>.0?1:-1)*dist*.095;
    result.push(curve([a.cx,a.cy],[b.cx,b.cy],bend));
    if(result.length>=26)break;
  }
  return result;
}
function commit(instant=false) {
  const rects=P.adaptive?iconRects():[];
  const now=performance.now(), blend=progress(now);
  const current=density.compute(rects,P.trailWidth,25);
  if(!instant&&current===densityField&&links.length===0&&rects.length===0) {
    updateGrove(1,true);dirty=true;return;
  }
  densityField=current;
  const m=current.s;
  const next=Float32Array.from(base,(v,i)=>Math.min(v,m[i]-.09*P.trailWidth));
  links=iconPaths(rects);
  // Rasterize each short curve within its own bounding box.
  const radius=cap(P.trailWidth*.37,14,28), padding=radius+35;
  for(const path of links) {
    const segments=pathSegments(path);
    const xs=path.map(p=>p[0]),ys=path.map(p=>p[1]);
    const l=Math.max(0,Math.floor((Math.min(...xs)-padding)/STEP));
    const r=Math.min(cols-1,Math.ceil((Math.max(...xs)+padding)/STEP));
    const t=Math.max(0,Math.floor((Math.min(...ys)-padding)/STEP));
    const b=Math.min(rows-1,Math.ceil((Math.max(...ys)+padding)/STEP));
    for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
      const i=y*cols+x, waviness=4*Math.sin(x*.44+y*.29+seed*.01);
      next[i]=Math.min(next[i],distance(x*STEP,y*STEP,segments)-radius+waviness);
    }
  }
  if(instant||paused||!to||to.length!==next.length) from=next;
  else if(blend>=1) from=to;
  else from=Float32Array.from(to,(v,i)=>mix(from[i],v,blend));
  to=next; morphStart=from===to?now-MORPH:now; revision++;
  // Keep only details that can be visible on either bank. Rebuild the
  // shortlist with the field so a moving trail does not drag its scenery.
  activeEdge=litter.filter(({x,y})=>{
    const a=sample(from,x,y), b=sample(to,x,y);
    return Math.min(a,b)<39 && Math.max(a,b)>-22;
  });
  const animateFoliage=activeGrove.length>0 && activeGrove.some(g=>targetGrove.has(g));
  updateGrove(blend,from===to||!animateFoliage);
  ground.relief(from,to,cols,rows);dirty=true;
}
function buildGrove(){
  grove=[];activeGrove=[];animals=[];marks=[];leafKicks=[];fireflyRoosts=[];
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
      const size=(type==="signpost"?43:20)*(.81+.32*random(i,217))*cap(Math.sqrt(H/760),.74,1.30);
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
  for(let i=0;i<175;i++){
    const type=i<100?"fern":"mushroom";
    const alternate=random(i,142)>.47;
    const paint=alternate?(type==="fern"?"fernStone":"mushroomOchre"):type;
    grove.push({type,paint,x:W*random(i,71),y:H*random(i,11),phase:random(i,98)*TAU,
      s:(type==="fern"?34:25)*(.65+random(i,35)*.83)*lifeSize,priority:random(i,91),
      mirror:random(i,150)<.5?-1:1});
  }
  grove.push(...trailDetails);
  grove.sort((a,b)=>a.y-b.y);
}
const clearOfIcons=(x,y,r)=>icons.every(ic=>x<ic.x-r || x>ic.x+ic.w+r || y<ic.y-r || y>ic.y+ic.h+r);
const nearIcon=(g)=>icons.some(ic=>{
  const tall=g.type==="signpost"||g.prominent;
  const top=g.y-g.s*(tall?.84:.44),r=g.s*.49+5;
  return g.x+r>ic.x&&g.x-r<ic.x+ic.w&&top<ic.y+ic.h&&g.y+6>ic.y;
});
const walkable=(x,y)=>x>14&&y>24&&x<W-14&&y<H-15&&sample(to,x,y)<-5&&clearOfIcons(x,y,25);
function findPathPoint(i, salt) {
  for(let j=0;j<130;j++){
    const x=W*(.06+random(i*437+j,salt)*.88),y=H*(.23+random(i*437+j,salt+26)*.69);
    if(walkable(x,y))return [x,y];
  }
  return null;
}
function updateAnimals(dt){
  animals.length=Math.min(animals.length,P.foxes);
  for(let i=0;i<P.foxes;i++){
    let f=animals[i];
    if(!f){
      const start=findPathPoint(i,31);
      if(!start) break;
      f=animals[i]={x:start[0],y:start[1],heading:i===0?-.6:2.7,facing:1,step:0,
        breath:0,rest:0,beat:6+i*1.8,phase:random(i,55)*TAU,pose:4,
        walk:0,paw:0,bob:0,nextSniff:4.0+i*.9,kickAfter:0};
    }
    if(!walkable(f.x,f.y)){
      f.breath=cap(f.breath-dt*4,0,1);
      if(f.breath>.01){f.pose=4;continue;}
      const next=findPathPoint(i,32+(revision%13));
      if(next){[f.x,f.y]=next;f.breath=0;}else{f.breath=0;continue;}
    }
    f.breath=cap(f.breath+dt*2.2,0,1);
    f.bob=mix(f.bob,0,Math.min(1,dt*10));
    if(f.sniff>0){
      f.sniff-=dt; f.pose=f.sniff>.18?5:4;
      continue;
    }
    if(f.rest>0){
      f.rest-=dt;
      f.pose=f.rest>1.20?5:f.rest>.30?(f.sleeping?7:6):4;
      continue;
    }
    if(clock>=f.nextSniff){
      const target=nearbyDetails.find(g=>g.type==="pinecone"&&
        Math.hypot(g.x-f.x,g.y-f.y)<26&&
        Math.abs(g.x-f.x)>5&&Math.sign(g.x-f.x)===f.facing);
      if(target){
        f.sniff=.75;
        f.nextSniff=clock+8;
        f.pose=5;
        continue;
      }
    }
    f.beat-=dt;
    if(f.beat<0){
      f.beat=7.2+3*Math.sin(f.phase+clock*.12)**2;
      f.sleeping=P.lighting===2 && Math.sin(f.phase+clock*.21)>.0;
      f.rest=(f.sleeping?2.6:1.65)+Math.sin(f.phase+clock*.3)*.29; f.pose=5;
      continue;
    }
    const speed=27+2*Math.sin(clock*.85+f.phase);
    // Prefer the current direction, but avoid the boundary and icon labels.
    const desired=f.heading+dt*.31*Math.sin(clock*.54+f.phase);
    const ahead=ang=>walkable(f.x+Math.cos(ang)*24,f.y+Math.sin(ang)*24);
    let turn=desired;
    for(const a of [0,.35,-.35,.66,-.66,1.04,-1.04,Math.PI]){
      if(ahead(desired+a)){turn=desired+a;break;}
    }
    const delta=Math.atan2(Math.sin(turn-f.heading),Math.cos(turn-f.heading));
    f.heading+=cap(delta,-dt*2.9,dt*2.9);
    if(Math.abs(Math.cos(f.heading))>.26)f.facing=Math.cos(f.heading)>=0?1:-1;
    const x=f.x+dt*speed*Math.cos(f.heading),y=f.y+dt*speed*Math.sin(f.heading);
    if(!walkable(x,y)){f.pose=4;continue;}
    f.x=x;f.y=y;
    f.walk+=speed*dt;
    f.step=f.walk/4.55;
    f.pose=Math.floor(f.step)%4;
    f.bob=-.65*(1-Math.cos(f.step*Math.PI));
    const paw=Math.floor(f.step/2);
    if(paw!==f.paw) {
      f.paw=paw;
      const side=paw%2===0?-1:1, cos=Math.cos(f.heading), sin=Math.sin(f.heading);
      const mark={x:x-cos*6-sin*side*2.8,y:y-sin*6+cos*side*2.8,
        at:clock,angle:f.heading,side};
      if(sample(to,mark.x,mark.y)<-1)marks.push(mark);
      if(P.fallingLeaves>0&&clock>=f.kickAfter&&sample(to,mark.x,mark.y)>-25){
        // Keep the leaf's landing point on the ground while the lift decays.
        leafKicks.push({x:mark.x,y:mark.y,at:clock,angle:f.heading+side*.53,
          paint:(paw+i)%3,size:3.6+(paw%3)*1.2});
        f.kickAfter=clock+.54;
      }
      if(marks.length>52)marks.shift();
    }
  }
  marks=marks.filter(m=>clock-m.at<3.35);
  leafKicks=leafKicks.filter(leaf=>clock-leaf.at<.90);
}
function sprite(type,x,y,w,alpha=1,sway=0,mirror=1){
  if(alpha<.012)return;
  const images=art.sprites[type];
  const draw=(frame)=>{
    const image=images[frame]||images[0], {canvas,baseX,baseY}=image, h=w*canvas.height/canvas.width;
    ctx.drawImage(canvas,-w*baseX,-h*baseY,w,h);
  };
  ctx.save();ctx.translate(x,y);ctx.transform(mirror,0,sway,1,0,0);
  ctx.globalAlpha=alpha;
  if(night>.988)draw(2);
  else if(dusk>.988)draw(1);
  else {
    draw(0);
    if(dusk>.01){ctx.globalAlpha=alpha*dusk;draw(1);}
    if(night>.01){ctx.globalAlpha=alpha*night;draw(2);}
  }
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
        ctx.drawImage(art.canopyShade,g.x-g.s*.63,g.y-g.s*.16,g.s*1.29,g.s*.46);
        const amount=Math.min(1,P.fallingLeaves/15);
        if(amount>0&&g.type!=="fir"&&g.groveShade>.24){
          const size=g.s*(g.prominent?1.18:1.03);
          ctx.globalAlpha=a*amount*(.73-.55*night);
          ctx.drawImage(art.leafBeds[Math.floor(g.groveShade*4)],g.x-size*.50,
            g.y-size*.25,size,size*.47);
        }
        ctx.restore();
      }
      ctx.save();ctx.translate(g.x,g.y);
      const sway=g.type==="signpost"?0:.070*Math.sin(windClock*1.5+g.phase);
      ctx.transform(1+.27*dusk-.17*night,0,sway,1,0,0);
      ctx.globalAlpha=a*(.20+.065*dusk-.092*night);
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
      if(Math.min(root,crown+12)>g.s*.31&&(!g.prominent||!nearIcon(g)))trees.push(g);
    } else if(g.paint){
      if(root>8&&!nearIcon(g))herbs.push({g,root});
    } else if(root>6&&root<71&&!nearIcon(g)&&g.x>g.s*.48&&g.x<W-g.s*.48&&g.y>g.s*.94&&g.y<H-10){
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
  }).filter(({distance})=>distance>=16&&distance<91);
  cones.sort((a,b)=>a.score-b.score);
  let conesLeft=P.pinecones;
  for(const {g} of cones){
    if(conesLeft<=0)break;
    if(treeDistance(g,lowerPlants)<25||treeDistance(g,livingTrees)<13)continue;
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
    const d=mix(sample(from,leaf.x,leaf.y),sample(to,leaf.x,leaf.y),blend);
    const stoneAlpha=smooth((d+21)/12)*smooth((4-d)/12);
    if(leaf.bank<.48 && stoneAlpha>.03) {
      const i=leaf.ink,w=6.5+leaf.scale*9;
      function pebble(lighting,opacity){
        if(opacity<.01)return;
        ctx.globalAlpha=stoneAlpha*opacity*.83;
        const stamp=art.grit[lighting][i];
        ctx.drawImage(stamp,-w*.5,-w*.42,w,w*.82);
        if(leaf.drift>.52)ctx.drawImage(stamp,w*.29,w*.07,w*.47,w*.38);
      }
      ctx.save();ctx.translate(leaf.x,leaf.y);ctx.rotate(leaf.angle*.38);
      pebble(0,1);pebble(1,dusk);pebble(2,night);ctx.restore();
    }
    const tuftAlpha=smooth((d-5)/13)*smooth((39-d)/16);
    if(leaf.bank>.53 && tuftAlpha>.02){
      const phase=windClock*1.65+leaf.angle;
      const size=(12+10*leaf.scale)*(leaf.bank>.86?1.18:1);
      const variant=Math.floor(leaf.angle*7)%4;
      ctx.save();ctx.translate(leaf.x,leaf.y);
      ctx.transform(1,0,.13*Math.sin(phase),1,0,0);
      const opacity=tuftAlpha*(.70+.12*Math.sin(leaf.angle));
      const draw=(light,weight)=>{
        ctx.globalAlpha=opacity*weight;
        ctx.drawImage(art.tufts[light][variant],-size*.5,-size*.66,size,size*.80);
      };
      draw(0,1);
      if(dusk>.01)draw(1,dusk);
      if(night>.01)draw(2,night);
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
function drawWeather(blend){
  for(let i=0;i<P.fallingLeaves;i++){
    const leaf=leafFlights[i];
    const life=leaf.offset+windClock/leaf.period;
    const turn=Math.floor(life),time=life-turn;
    const falling=smooth(time/.76);
    const x0=((leaf.x+turn*.382)%1)*W;
    const y0=(.12+.76*((leaf.y+turn*.236)%1))*H;
    const flutter=Math.sin(falling*8+leaf.angle)-Math.sin(8+leaf.angle);
    const bearing=(18+leaf.size*4)*falling;
    const x=x0+bearing+flutter*6;
    const groundY=y0+falling*27;
    const lift=(1-falling)*(27+leaf.size*3.4);
    const y=groundY-lift;
    if(x>W+15||y<-15||!clearOfIcons(x,y,5))continue;
    const distance=sample(to,x,groundY);
    const opacity=smooth(time/.13)*smooth((1-time)/.17)*(.56+.27*leaf.x)
      *(1-night*.57)*(distance<-28?.71:1);
    const size=leaf.size;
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
  const glowMix=night+.22*dusk;
  if(glowMix>.01) for(let i=0;i<P.fireflies;i++){
    const phase=random(i,71)*TAU;
    const tree=fireflyRoosts[i%Math.max(1,fireflyRoosts.length)];
    const distance=tree?tree.s*(.24+tree.groveShade*.16):15;
    const atX=tree?tree.x+tree.s*(tree.groveShade-.45)*.63:(.03+random(i,19)*.94)*W;
    const atY=tree?tree.y+tree.s*.12:(.22+random(i,18)*.70)*H;
    const x=atX+distance*Math.sin(clock*.42+phase);
    const y=atY+distance*.57*Math.cos(clock*.53+phase);
    if(sample(to,x,y)<-46||!clearOfIcons(x,y,4))continue;
    const pulse=.16+.84*Math.pow(.5+.5*Math.sin(clock*(.83+random(i,8)) +phase),2.7);
    const radius=5+random(i,63)*4;
    const visibility=tree?mix(oldGrove.get(tree)||0,targetGrove.get(tree)||0,blend):.77;
    ctx.globalAlpha=visibility*glowMix*pulse*.26;
    ctx.drawImage(art.glow,x-radius*1.25,y-radius*.62,radius*2.5,radius*1.8);
    ctx.globalAlpha=visibility*glowMix*pulse;
    ctx.drawImage(art.glow,x-radius,y-radius,radius*2,radius*2);
  }
  ctx.globalAlpha=1;
}
function draw(now){
  if(!art||!to)return;
  if(surface.width!==cv.width||surface.height!==cv.height){surface.width=cv.width;surface.height=cv.height;}
  const blend=paused?1:progress(now);
  ground.draw(W,H,STEP,blend,windClock,dusk,night,seed);
  ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(surface,0,0);
  ctx.setTransform(cv.width/W,0,0,cv.height/H,0,0);
  drawTrailEdges(blend);
  const visible=drawTreeLayers(blend);
  drawFootprints(blend);
  const subjects=animals.filter(f=>f.breath>.01).sort((a,b)=>a.y-b.y);
  const drawFox=f=>{
    const w=cap(H*.083,43,84);
    shadow(f.x+f.facing*2,f.y+1,w*.31,w*.08,.44*f.breath);
    const resting=f.pose===6||f.pose===7;
    const breath=resting ? .25*Math.sin(clock*3.2+f.phase) : (f.bob||0);
    sprite("fox"+f.pose,f.x,f.y+breath,w,f.breath,0,f.facing);
  };
  let actorIndex=0;
  for(const [g,a] of visible){
    while(actorIndex<subjects.length&&subjects[actorIndex].y<g.y)drawFox(subjects[actorIndex++]);
    const motion=treeTypes.has(g.type)?1:g.type==="fern"?.67:0;
    const wind=motion*(.035*Math.sin(windClock*1.9+g.phase)+.016*Math.sin(windClock*3.2+g.phase));
    sprite(g.paint||g.type,g.x,g.y,g.s,a,wind,g.mirror||1);
  }
  while(actorIndex<subjects.length)drawFox(subjects[actorIndex++]);
  drawWeather(blend);dirty=false;
}
function frame(now){
  requestAnimationFrame(frame);
  if(paused){lastFrame=0;if(dirty)draw(now);return;}
  if(now+.4<due)return;
  const cadence=1000/30,dt=lastFrame?Math.min((now-lastFrame)/1000,.12):cadence/1000;
  due=now-(Math.max(0,now-due)%cadence)+cadence;lastFrame=now;
  clock+=dt;windClock+=dt*P.wind;
  const rate=1-Math.exp(-dt*3.9);
  dusk=mix(dusk,Number(P.lighting===1),rate);night=mix(night,Number(P.lighting===2),rate);
  updateAnimals(dt);draw(now);frameN++;
}
function resize(){
  const box=cv.getBoundingClientRect(),w=box.width||innerWidth,h=box.height||innerHeight;
  const changed=w!==W||h!==H;W=w;H=h;
  const scale=PREVIEW?previewScale:Math.min(devicePixelRatio||1,1.6);
  cv._scale=scale;
  const px=Math.max(2,Math.round(W*scale)),py=Math.max(2,Math.round(H*scale));
  if(cv.width!==px||cv.height!==py){cv.width=px;cv.height=py;dirty=true;}
  if(changed){buildGeometry();commit(true);}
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
  if(foliageChanged)updateGrove(1,true);
  if(paused){
    dusk=Number(P.lighting===1);night=Number(P.lighting===2);updateAnimals(1);
  }
  dirty=true;
}
function handle(raw){
  let m;try{m=typeof raw==="string"?JSON.parse(raw):raw;}catch{return;}
  if(!m)return;
  if(m.t==="icons"){
    const k=devicePixelRatio||1;
    const incoming=m.vis&&Array.isArray(m.r)?m.r.filter(a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)&&a[2]>a[0]&&a[3]>a[1])
      .map(([l,t,r,b])=>({x:l/k,y:t/k,w:(r-l)/k,h:(b-t)/k})):[];
    if(incoming.length===icons.length&&icons.every((a,i)=>{
      const b=incoming[i];return a.x===b.x&&a.y===b.y&&a.w===b.w&&a.h===b.h;
    }))return;
    icons=incoming;showIcons();commit();
  } else if(m.t==="settings"||m.t==="reset")settings(m.v||{},m.t==="reset");
  else if(m.t==="view"&&PREVIEW&&Number.isFinite(m.scale)){previewScale=cap(m.scale,.24,1.25);resize();}
  else if(m.t==="pause"&&!PREVIEW&&!window.desklandRecording?.()){
    paused=!!m.v;
    if(paused && to && from!==to) {
      from=to;
      morphStart=performance.now()-MORPH;
      ground.relief(from,to,cols,rows);
    }
    dirty=true;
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
    if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;commit();});}
  });
  examples.addEventListener("lostpointercapture",()=>{drag=null;});
}
window.MapleTrail={inspect(x=W*.5,y=H*.5){
  const t=paused?1:progress(performance.now());
  return {distance:mix(sample(from,x,y),sample(to,x,y),t),target:sample(to,x,y),
    links:links.length,frames:frameN,paused,foxes:animals.map(({x,y,pose})=>({x,y,pose})),
    trees:grove.filter(g=>treeTypes.has(g.type))
      .map(g=>({x:g.x,y:g.y,alpha:mix(oldGrove.get(g)||0,targetGrove.get(g)||0,t)}))
      .filter(g=>g.alpha>.012),
    details:nearbyDetails.map(({type,x,y,mirror})=>({type,x,y,mirror})),ready:!!art};
}};
resize();addEventListener("resize",resize);
const host=WALL?window.chrome?.webview:null;
host?.addEventListener("message",event=>handle(event.data));
if(PREVIEW)addEventListener("message",event=>{if(event.source===parent)handle(event.data);});
MapleArt.load().then(assets=>{
  art=assets;draw(performance.now());
  if(!WALL&&!PREVIEW)standalone();
  if(PREVIEW)parent.postMessage(JSON.stringify({t:"ready"}),"*");
  host?.postMessage("ready");
  requestAnimationFrame(frame);
}).catch(error=>{
  console.error("Maple Trail art:",error);
  document.body.dataset.error="maple-art";
});
