"use strict";

window.MapleArt=(()=>{
  const asset=(name)=>new URL("assets/"+name,document.currentScript.src).href;
  const paths={
    grove:asset("maple-grove.webp?v=gouache"),
    fox:asset("maple-kit-action.webp?v=0.3.10"),
    details:asset("nature-details.webp?v=0.3.10"),
    undergrowth:asset("maple-understory.webp"),
  };
  const names=["red","gold","oak","fir","fern","mushroom"];
  const open=src=>new Promise((resolve,reject)=>{
    const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("Could not load "+src));img.src=src;
  });
  function layer(w,h){
    const canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    const c=canvas.getContext("2d");
    c.imageSmoothingQuality="high";
    return [canvas,c];
  }
  const filters=["saturate(1.04) contrast(1.04)","sepia(.15) saturate(1.10) brightness(.935)",
    "grayscale(.17) sepia(.08) hue-rotate(-24deg) saturate(.71) brightness(.68)"];
  function versions(img,sx,sy,sw,sh,baseX,baseY,palette=filters){
    return palette.map(filter=>{
      const [canvas,c]=layer(sw,sh);c.filter=filter;
      c.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);return {canvas,baseX,baseY};
    });
  }
  function glow(stops){
    const [canvas,c]=layer(64,64);
    const g=c.createRadialGradient(32,32,0,32,32,31);
    stops.forEach(([p,color])=>g.addColorStop(p,color));
    c.fillStyle=g;c.fillRect(0,0,64,64);return canvas;
  }
  function castingShadow(image,pivotX,pivotY){
    // Project the actual painted canopy onto the ground, from the trunk
    // outward. Keep this small and cached because the shadow moves often.
    const [canvas,c]=layer(152,84);
    c.save();c.translate(40,33);c.filter="blur(2px)";
    c.transform(.77,.05,-.84,-.38,0,0);
    c.drawImage(image,-110*pivotX,-110*pivotY,110,110);
    c.restore();
    c.globalCompositeOperation="source-in";c.fillStyle="#394334";c.fillRect(0,0,canvas.width,canvas.height);
    return canvas;
  }
  function leaf(color){
    const [canvas,c]=layer(32,32);
    const shape=new Path2D("M16 27l1-6-6 2 1-4-7 1 2-5-3-4 7 1-1-7 5 5L17 2l3 8 5-5-1 8 6-2-3 5 1 4-7-2 1 4-5-1z");
    c.fillStyle=color;c.fill(shape);c.lineWidth=.9;c.strokeStyle="#6c452990";
    c.beginPath();c.moveTo(16,27);c.lineTo(17,8);c.moveTo(17,19);c.lineTo(10,15);c.moveTo(17,19);c.lineTo(24,14);c.stroke();
    return canvas;
  }
  function playLeaf(){
    // Only one leaf can draw a fox's attention. Cache the curl of its edge
    // and the fine, backlit veins just once for the whole animation.
    const [canvas,c]=layer(80,80);
    const outline=new Path2D("M38 58 Q28 55 16 60 L18 52 3 41 12 38 7 24 21 29 24 23 33 35 29 13 36 16 42 2 47 17 53 13 48 35 58 22 60 29 74 24 68 38 77 40 61 52 65 60 Q54 56 42 58 Q41 69 34 77 L31 75 Q38 66 38 58Z");
    const wash=c.createLinearGradient(22,10,51,65);
    wash.addColorStop(0,"#ffb649");wash.addColorStop(.47,"#ed6029");wash.addColorStop(1,"#ac331c");
    c.fillStyle=wash;c.fill(outline);
    c.strokeStyle="#9b3823";c.lineWidth=1.4;c.lineJoin="round";c.stroke(outline);
    c.clip(outline);
    c.fillStyle="#91262055";c.fill(new Path2D("M42 3L40 55 68 39 61 51 73 59 40 64 20 54 40 55Z"));
    c.strokeStyle="#ffda84";c.lineCap="round";c.lineWidth=1.8;
    c.stroke(new Path2D("M33 76 Q41 66 40 52 L42 11 M40 52 Q28 47 13 32 M40 52 Q54 47 68 32 M40 54L23 54 M41 54L57 54"));
    c.lineWidth=1.1;
    c.stroke(new Path2D("M40 42L34 24 M40 46L47 22 M30 46L25 33 M26 43L15 43 M51 46L57 34 M55 43L65 43"));
    c.strokeStyle="#ffd568bc";c.lineWidth=3;c.stroke(outline);
    return canvas;
  }
  function leafBeds(leaves) {
    return Array.from({length:4},(_,variant)=>{
      const [canvas,c]=layer(132,62);
      // Draw a diffuse pigmented patch below the individual leaf shapes.
      c.save();c.translate(66,29);c.scale(1,.50);
      const elliptical=c.createRadialGradient(0,0,1,0,0,51);
      elliptical.addColorStop(0,"#ae8b525a");elliptical.addColorStop(.49,"#ae945333");
      elliptical.addColorStop(1,"#ae945300");c.fillStyle=elliptical;
      c.fillRect(-57,-57,114,114);c.restore();
      for(let i=0;i<30;i++){
        const angle=i*2.399+variant*1.06;
        const radius=5+Math.sqrt((i+.3)/30)*43;
        const size=3.4+((i*7+variant)%11)*.37;
        c.save();c.translate(66+radius*Math.cos(angle),30+radius*.52*Math.sin(angle));
        c.rotate(angle*.71+Math.sin(i+variant)*1.5);c.globalAlpha=.41+.125*(i%4);
        c.drawImage(leaves[(i+variant)%leaves.length],-size*.5,-size*.4,size,size*.8);
        c.restore();
      }
      return canvas;
    });
  }
  function gritStamps() {
    const palettes=[
      ["#8b7c61","#b6a58a","#eadaad"],
      ["#85694f","#b29676","#e7c591"],
      ["#384b4a","#65807b","#9caaa0"],
    ];
    const shapes=[
      "M6 12Q6 7 10 5Q17 3 21 11Q21 16 16 17Q10 18 6 12Z",
      "M6 12Q8 7 13 6Q19 5 21 9Q22 14 17 16Q11 18 6 12Z",
      "M8 14Q7 11 10 7Q15 3 20 8Q23 13 18 16Q13 18 8 14Z",
    ];
    return palettes.map(([shade,mid,light])=>shapes.map(shape=>{
      const [canvas,c]=layer(28,23);
      c.fillStyle=shade+"4c";
      c.beginPath();c.ellipse(14.5,14.5,9,3.1,.09,0,Math.PI*2);c.fill();
      const stone=new Path2D(shape);
      const pigment=c.createLinearGradient(10,5,19,18);
      pigment.addColorStop(0,light);
      pigment.addColorStop(.63,mid);
      pigment.addColorStop(1,shade);
      c.fillStyle=pigment;c.fill(stone);
      c.save();c.clip(stone);
      c.strokeStyle=light+"70";c.lineWidth=1;
      c.beginPath();c.moveTo(7,12);c.quadraticCurveTo(13,8,18,10);c.stroke();
      c.restore();
      return canvas;
    }));
  }
  function grassTufts(){
    const daylight=["#667d4d","#7a8a56","#a6a66a","#bec084"];
    const twilight=["#667349","#7f8050","#a18f58","#c6b577"];
    const moonlight=["#355b52","#44695b","#61816a","#8b9d82"];
    return [daylight,twilight,moonlight].map(palette=>Array.from({length:4},(_,variant)=>{
      const [canvas,c]=layer(36,29);
      c.fillStyle=palette[0]+"45";
      c.beginPath();c.ellipse(18,24,9,2.4,0,0,Math.PI*2);c.fill();
      const widths=[8,13,9,16,11,6,14];
      for(let i=0;i<widths.length;i++){
        const x=11+2.25*i,top=23-widths[(i+variant*2)%widths.length];
        const bend=(i-3)*2.5+Math.sin(variant*1.4+i*.95)*3.8;
        c.beginPath();c.moveTo(x-1.2,24);
        c.quadraticCurveTo(x+bend*.44,top+6,x+bend,top);
        c.quadraticCurveTo(x+bend*.72,top+7,x+1.1,24);
        c.fillStyle=palette[i%4];c.fill();
      }
      return canvas;
    }));
  }
  async function load(){
    const [grove,fox,understory,details]=await Promise.all([
      open(paths.grove),open(paths.fox),open(paths.undergrowth),open(paths.details),
    ]);
    const sprites={}, cast={};
    // The packed artwork keeps a fixed baseline in every cell, so footfalls
    // and the trunks' contact shadows stay fixed as their pictures change.
    const w=grove.width/3,h=grove.height/2;
    for(let i=0;i<names.length;i++){
      sprites[names[i]]=versions(grove,i%3*w,Math.floor(i/3)*h,w,h,.50,i<4?.946:.91);
      if(i<4)cast[names[i]]=castingShadow(sprites[names[i]][0].canvas,.50,.946);
    }
    const fw=fox.width/4,fh=fox.height/6;
    const foxLight=["saturate(.93)",filters[1],"grayscale(.23) saturate(.85) brightness(.74)"];
    for(let i=0;i<24;i++)sprites["fox"+i]=versions(fox,i%4*fw,Math.floor(i/4)*fh,fw,fh,.50,.91,foxLight);
    const tile=details.width/3;
    for(const [i,name] of ["bolete","chanterelle","berryFern"].entries()){
      sprites[name]=versions(details,i*tile,tile,tile,tile,.50,.91);
    }
    const detailNames=["signpost","pinecone","mushroomOchre","fernStone"];
    const cell=understory.width/2;
    for(const [i,name] of detailNames.entries()){
      sprites[name]=versions(understory,i%2*cell,Math.floor(i/2)*cell,cell,cell,.50,.88);
    }
    cast.signpost=castingShadow(sprites.signpost[0].canvas,.50,.88);
    const shadow=glow([[0,"#1d271de0"],[.48,"#292a20b6"],[1,"#2b322200"]]);
    const canopyShade=glow([[0,"#344332b0"],[.48,"#46543e65"],[1,"#52634c00"]]);
    const lantern=glow([[0,"#fffde0"],[.08,"#fff1afff"],[.15,"#fae692c4"],
      [.29,"#ffdc6c70"],[.65,"#ffcd5626"],[1,"#ffc04f00"]]);
    const leaves=["#b67554","#cfaa6e","#aa634a"].map(leaf);
    return {sprites,shadow,canopyShade,cast,glow:lantern,tufts:grassTufts(),grit:gritStamps(),
      leaves,playLeaf:playLeaf(),leafBeds:leafBeds(leaves)};
  }
  function thumbnail(key){
    const n={mapleTrees:"red",ferns:"fern",mushrooms:"mushroom",foxes:"kit",fallingLeaves:"leaf",
      fireflies:"firefly",pinecones:"pinecone",signposts:"signpost"}[key];
    return n ? new URL("maple-icons/"+n+".webp?v=gouache",paths.grove).href : "";
  }
  return {load,thumbnail};
})();
