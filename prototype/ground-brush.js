"use strict";

// Two small, seamless sheets of gouache marks. They contain no scenery or
// desktop layout. The fragment shaders choose how much paint to reveal at
// each world coordinate and apply the current light, wind, tide and relief.
window.GroundBrush = (() => {
  const TAU = Math.PI*2;
  const side = 384;
  const pixels = 1024;
  function sampler(seed) {
    return () => {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      return seed / 4294967296;
    };
  }
  // Scatter small clusters instead of scattering individual dots uniformly.
  // Replay the same local drawing across the join, including its highlights.
  function scatter(c,r,count,radius,paint) {
    for(let i=0;i<count;i++) {
      const x=r()*side,y=r()*side,seed=(r()*4294967296)>>>0;
      for(let yy=y>side-radius ? y-side : y; yy<side+radius; yy+=side)
        for(let xx=x>side-radius ? x-side : x; xx<side+radius; xx+=side) {
          c.save();c.translate(xx,yy);
          paint(c,sampler(seed),i);
          c.restore();
        }
    }
  }
  function oval(c,x,y,w,h,fill,rotation=0) {
    c.beginPath();c.ellipse(x,y,w,h,rotation,0,TAU);c.fillStyle=fill;c.fill();
  }
  // A blade is formed by two unequal strokes tapering towards one point.
  function blade(c,x,y,dx,h,width,color,curve=0) {
    c.beginPath();c.moveTo(x-width*.55,y);
    c.quadraticCurveTo(x+dx*.29-width+curve,y-h*.62,x+dx,y-h);
    c.quadraticCurveTo(x+dx*.56+width+curve,y-h*.48,x+width*.5,y);
    c.closePath();c.fillStyle=color;c.fill();
  }
  function pasture(c,r) {
    // Short dragged strokes supply the nap of the grass below the tall blades.
    scatter(c,r,2510,14,(c,q)=>{
      const pale=q()>.48;
      const ink=pale?"#f3f08c":"#255944";
      const n=2+q()*5;
      const angle=(q()-.44)*1.08;
      c.rotate(angle);
      for(let i=0;i<n;i++){
        c.globalAlpha=.09+q()*.26;
        const x=(q()-.5)*9, y=(q()-.5)*6;
        blade(c,x,y,1.7+q()*2.7,1+q()*2.3,.36+q()*.85,ink,.12);
      }
    });
    // Underpaint a cool hollow, then fan several stems towards the sun.
    scatter(c,r,640,19,(c,q)=>{
      const s=.42+q()**1.6*.94;
      c.scale(s,s);c.rotate((q()-.5)*.63);
      oval(c,.35,.20,4.6,1.31,"#34572e2f",-.08);
      oval(c,.2,-.2,2.9,.80,"#29442c44");
      const n=3+Math.floor(4*q()), warm=q()>.79;
      const light=warm?"#ffe68f":"#d7e97b";
      const base=warm?"#849043":"#35724b";
      for(let i=0;i<n;i++){
        const angle=(i+.3+.52*q())/n-.5;
        const dx=angle*(9.6+q()*6.2)+1.26;
        const h=(2.3+q()*5.5)*(1.23-Math.abs(angle));
        const width=.6+q()*.88;
        const x=3.3*angle,y=(q()-.5);
        c.globalAlpha=.71+q()*.22;
        blade(c,x,y,dx,h,width,base,.18);
        blade(c,x-.15,y-h*.11,dx-.09,h*.89,width*.73,
          q()<.48?warm?"#dcbb65":"#7fba55":light,.13);
        if(q()>.36)blade(c,x+.29,y,dx*.63,h*.71,width*.26,"#345c359f");
      }
    });
    scatter(c,r,158,19,(c,q)=>{
      const s=.47+q()*.8;c.scale(s,s);
      const count=2+Math.floor(q()*4);
      for(let i=0;i<count;i++){
        c.save();c.translate((q()-.5)*12,(q()-.5)*9);
        c.rotate(q()*TAU);
        const d=.5+q()*.8;c.scale(d,d);
        for(let j=0;j<3;j++){
          c.rotate(TAU/3+.24*(q()-.5));
          const a=q();
          oval(c,.18,-1.35,1.57,1.8,"#254e393a");
          c.beginPath();c.moveTo(0,0);
          c.bezierCurveTo(-3.13,-1.51,-1.32,-4.25,0,-2.95);
          c.bezierCurveTo(1.51,-4.37,2.65,-1.22,0,0);
          c.fillStyle=a>.68?"#8eb34c":a>.28?"#508a46":"#3a7755";c.fill();
          blade(c,-.28,-.64,-.64,1.91,.64,"#d9ea8db9",-.26);
          blade(c,0,-.2,.02,2.53,.14,"#dffb987d");
        }
        c.restore();
      }
    });
    scatter(c,r,97,16,(c,q)=>{
      c.rotate((q()-.53)*1.23);
      const h=4+q()*7,dx=(q()-.44)*5;
      blade(c,0,0,dx,h,.48,"#597335bc");
      for(let i=0;i<4;i++) {
        const x=dx*(1-.08*i)+(i%2-.5)*.83;
        oval(c,x,-h+i*.82,.44,.78,i%2?"#d2a94fce":"#f9eda4ec",dx*.13+(i%2-.5));
      }
    });
  }
  function stone(c,q,w,h,ink,face,shine) {
    const n=5+Math.floor(q()*3),shape=new Path2D();
    for(let j=0;j<n;j++) {
      const a=(j+.37*q())*TAU/n;
      const x=Math.cos(a)*w*(.76+.27*q()), y=Math.sin(a)*h*(.79+.27*q());
      if(j)shape.lineTo(x,y);else shape.moveTo(x,y);
    }
    shape.closePath();
    oval(c,.28*w,.43*h,1.24*w,.92*h,"#5c382938");
    oval(c,.13*w,.29*h,w,.91*h,"#61463665");
    c.fillStyle=ink;c.fill(shape);
    c.save();
    c.translate(-.067*w,-.21*h);c.scale(.94,.82);c.fillStyle=face;c.fill(shape);
    c.clip();
    oval(c,-.49*w,-.58*h,.81*w,.37*h,shine,-.39);
    if(q()>.35)oval(c,.34*w,.05*h,.17*w,.15*h,"#6c4f3849",-.13);
    c.restore();
  }
  function rockGroup(c,q,sand) {
    const s=sand?.34+.65*q():.43+q()**2*1.38;
    c.scale(s,s);
    const n=1+Math.floor(q()*4);
    for(let j=0;j<n;j++){
      c.save();
      if(j)c.translate((q()-.5)*14,(q()-.5)*9);
      c.rotate((q()-.5)*1.45);
      const w=(j? .4+q()*.98 : 1.1+q()*2.42), h=w*(.46+.47*q());
      const rose=q();
      if(sand)stone(c,q,w,h,"#b77e5e",rose>.69?"#efaf86":rose>.32?"#fbe6bf":"#fff8e3","#fffeecca");
      else if(rose>.71)stone(c,q,w,h,"#84553f","#bc835c","#edb76e");
      else if(rose>.48)stone(c,q,w,h,"#786655","#a69776","#f4d9a7");
      else stone(c,q,w,h,"#99704c","#d6aa77","#ffe1a9");
      c.restore();
    }
  }
  function mineral(c,r,sand) {
    // Broken arcs of grains, fine quartz and a few warm shell fragments.
    scatter(c,r,sand?2240:1640,21,(c,q)=>{
      const ochre=q()>.4, len=4+q()*9, angle=(q()-.5)*1.1;
      c.rotate(angle);
      for(let j=0;j<len;j++){
        const sz=.19+(q()**3)*(sand?.56:.86);
        const x=(q()-.5)*16,y=(q()-.5)*7+.03*x*x;
        const dark=sand?(ochre?"#b1794d":"#85574b"):(ochre?"#984d22":"#674435");
        c.globalAlpha=.18+q()*.55;
        oval(c,x,y,sz*1.11,sz*.80,q()>.33?dark:"#fffce1",q()*1.5);
        if(sz>.4)oval(c,x-.16,y-.46*sz,sz*.72,sz*.47,"#fffad6");
      }
    });
    // Narrow sweeps of dry pigment catch light on only one side.
    scatter(c,r,sand?643:980,20,(c,q)=>{
      const w=(sand?3:2)+q()**2*(sand?9:7);
      const h=.39+q()*.93;
      c.rotate((q()-.5)*(sand?.92:1.86));
      c.globalAlpha=.13+q()*.39;
      c.beginPath();c.moveTo(-w*.58,0);c.quadraticCurveTo(w*.08,-h*.64,w*.52,h*.27);
      c.quadraticCurveTo(w*.16,h*.76,-w*.58,0);
      c.fillStyle=sand?"#be884f":"#925936";c.fill();
      oval(c,w*.06,h*.59,w*.46,h*.29,"#fff3c9",.02);
    });
    scatter(c,r,sand?234:397,24,(c,q)=>rockGroup(c,q,sand));
    if(!sand)scatter(c,r,105,18,(c,q)=>{
      const w=3+q()*7;c.rotate((q()-.5)*2.8);
      c.lineCap="round";c.lineWidth=.76;
      c.beginPath();c.moveTo(-w*.5,.18);c.quadraticCurveTo(.2,-.12,w*.5,-.23);
      c.strokeStyle="#835034b9";c.stroke();
      c.lineWidth=.33;c.translate(-.09,-.34);c.strokeStyle="#fdde91da";c.stroke();
      blade(c,-.2,-.08,2.6,1.4,.67,"#c27a37bf");
    });
  }
  // Periodic distance to the two nearest wavelets. Two warped readings
  // produce caustics under the water and finer lace in retreating foam.
  function pool(gl) {
    const n=14, size=384,random=sampler(36192);
    const points=Array.from({length:n*n},()=>[random()*.86+.07,random()*.86+.07]);
    const data=new Uint8Array(size*size*2);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=x/size*n,v=y/size*n;
      const i=Math.floor(u),j=Math.floor(v);
      let a=8,b=8;
      for(let yy=j-1;yy<=j+1;yy++)for(let xx=i-1;xx<=i+1;xx++){
        const p=points[(yy+n)%n*n+(xx+n)%n];
        const dx=xx+p[0]-u,dy=yy+p[1]-v;
        const d=dx*dx+dy*dy;
        if (d<a){b=a;a=d;}else if(d<b)b=d;
      }
      const off=(y*size+x)*2;
      data[off]=Math.min(255,(Math.sqrt(b)-Math.sqrt(a))*462);
      data[off+1]=Math.min(255,Math.sqrt(a)*335);
    }
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,size,size,0,gl.RG,gl.UNSIGNED_BYTE,data);
  }
  const painters = {
    grass:pasture,
    sand:(c,r)=>mineral(c,r,true),
    soil:(c,r)=>mineral(c,r,false),
  };
  function create(gl,material) {
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    if(material==="pool")pool(gl);
    else {
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=pixels;
      const c=canvas.getContext("2d");
      c.scale(pixels/side,pixels/side);
      painters[material](c,sampler(0x217197));
      const old=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,old);
    }
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }
  function bind(gl,texture,location,slot){
    gl.activeTexture(gl.TEXTURE0+slot);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.uniform1i(location,slot);
  }
  return {create,bind};
})();
