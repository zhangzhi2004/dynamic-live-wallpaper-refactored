"use strict";

// Each animal has its own joint positions and expression cycle. Draw these
// poses only when building the shared WebGL atlas or a settings portrait.
window.SceneCast = (() => {
  const ink = "#352932", milk = "#fff8e5", pink = "#f88e8c", tau = Math.PI * 2;
  const counts = { rabbits:14, butterflies:10, fireflies:6, crabs:16, turtles:12, birds:12, kayaks:18 };
  const portraits = {rabbits:1, butterflies:0, fireflies:2, crabs:12, turtles:10, birds:2, kayaks:13};
  const variants = { rabbits:2, butterflies:3, fireflies:1, crabs:2, turtles:2, birds:1, kayaks:1 };
  const thumbnails = new Map();
  const tint = (c, x, y, x2, y2, ...colors) => {
    const g = c.createLinearGradient(x, y, x2, y2);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  };
  function paint(c, shape, color, edge, width = 1.5) {
    const p = typeof shape === "string" ? new Path2D(shape) : shape;
    if (color) { c.fillStyle = color; c.fill(p); }
    if (edge) { c.lineWidth = width; c.strokeStyle = edge; c.stroke(p); }
  }
  const stroke = (c, path, color, width) => paint(c,path,null,color,width);
  function oval(c,x,y,rx,ry,color,angle=0,edge,width) {
    const p=new Path2D();p.ellipse(x,y,rx,ry,angle,0,tau);paint(c,p,color,edge,width);
  }
  function joint(c,x,y,angle,fn,sx=1,sy=1) {
    c.save();c.translate(x,y);c.rotate(angle);c.scale(sx,sy);fn();c.restore();
  }
  function eye(c,x,y,rx,ry,closed=false,base=ink,glint=milk) {
    if(closed) {
      stroke(c,`M${x-rx*1.3} ${y+1}q${rx*1.3} ${-ry*1.45} ${rx*2.6} 0`,base,2.9);
      return;
    }
    oval(c,x,y,rx,ry,base);
    oval(c,x-rx*.24,y-ry*.34,rx*.32,ry*.26,glint);
  }

  // The blades, paws and contact point all use this same shoulder pivot.
  function strokePose(phase) {
    const t = phase * tau, drive = Math.sin(t);
    const x = 10 + 6 * Math.cos(t), y = 1 + 3.5 * drive;
    const angle = -.39 - .91 * Math.cos(t-.22);
    return {x,y,angle,tipX:x-39*Math.sin(angle),tipY:y+39*Math.cos(angle)};
  }
  function kayak(c, index) {
    const watching=index>=12, p=watching ? 0 : index/12;
    const t=p*tau, strokeData=strokePose(p);
    const lean=.079*Math.cos(t+.16), bob=Math.sin(t)*1.45;
    const look=watching?Math.sin((index-11)*Math.PI/7):0;
    // A curved bow on both sides of the cockpit, cotton scarf blowing aft.
    paint(c,"M-54 9Q-38 3 -16 4Q20 8 52 -2Q56 7 40 17Q3 29 -54 9Z","#ad522d","#8e4229");
    paint(c,"M-48 9Q-28 4 7 7Q34 4 49 2Q30 17 -27 15Z","#723931");
    joint(c,-5,bob,lean,()=>{
      oval(c,0,-3,19,22,"#292531");
      oval(c,4,2,13,14,"#5e5556");
      paint(c,`M-10 -13Q-29 -26 -40 ${-17+2*Math.sin(t)}Q-37 -14 -35 -11L-39 -6Q-23 -5 -10 -13Z`,"#cc4542","#963337");
      stroke(c,"M-28 -17L-29 -9M-32 -17L-33 -10","#ffd49f",1.8);
      joint(c,-1,-27,-.09-look*.19,()=>{
        const fur=tint(c,-11,-24,9,16,"#403944","#322e37","#24232e");
        paint(c,"M-22 -5Q-26 -22 -22 -25Q-19 -27 -8 -18Q0 -20 9 -18Q22 -28 24 -23Q25 -18 22 -5Q32 15 7 19Q-11 22 -21 14Q-30 6 -22 -5Z",fur,"#211f29",2);
        paint(c,"M-19 -18Q-18 -20 -12 -14L-19 -11Z M19 -18L19 -11L13 -14Z","#947879");
        stroke(c,"M-22 -6Q-27 0 -25 4M-19 -23L-14 -20","#635562",1.55);
        joint(c,4+look*2,1-3.8*look,0,()=>{
          const shut = !watching || index===12 || index===17;
          eye(c,-10,-1,3.35,4.2,shut,milk,ink);
          eye(c,9,-1,3.35,4.2,shut,milk,ink);
          if(!shut)for(const x of [-10,9]){
            oval(c,x+.63,-1.7,2.26,2.85,"#242330");
            oval(c,x+1,-3,.81,.82,"#fff5e2");
          }
          paint(c,"M-2.4 2.2Q0 .6 2.3 2.1Q2.1 4 .1 5Q-2.5 4 -2.4 2.2","#ffa0a1");
          stroke(c,"M-4.8 5.9Q-1.6 8.3 0 4.6Q1.5 8.2 4.7 5.8",milk,1.8);
          for(const side of [-1,1])joint(c,0,0,0,()=>{
            stroke(c,"M14 3L24 1M14 6L23 7M13 8L20 11","#fff5e6",1.25);
          },side,1);
        });
      });
      paint(c,"M-21 -13Q-2 -6 17 -14L15 -9Q2 -3 -20 -8Z","#ea6050");
      oval(c,-17,-9,5,4,"#e05140");
    });
    const hull=tint(c,-6,9,0,32,"#fcb64c","#ee8040","#ce5129");
    paint(c,"M-55 5C-22 16 21 14 54 -3Q53 21 32 28Q-10 36 -41 26Q-51 21 -55 5Z",hull,"#a44a2e",2);
    stroke(c,"M-52 9C-20 20 22 18 51 2","#fff2bf",4.3);
    stroke(c,"M-42 22Q-23 29 -1 27","#f6a14e",1.6);
    oval(c,37,17,4.5,4.3,"#fff1b8");oval(c,37,17,2.7,2.6,"#b35634");
    const {x,y,angle}=strokeData;
    const hand=(d)=>[x-d*Math.sin(angle),y+d*Math.cos(angle)];
    const front=hand(-10),back=hand(8);
    for(const [from,pt] of [[15,front],[-17,back]]){
      stroke(c,`M${from} -2Q${from+2} 5 ${pt.join(" ")}`,"#24212b",9.3);
    }
    joint(c,x,y,angle,()=>{
      stroke(c,"M0 -16V35","#843e28",5.8);stroke(c,"M0 -16V35","#ffc071",3.7);
      paint(c,"M-2.2 23Q-7 25 -6 38Q-5 44 0 44Q6 44 6 37Q7 26 2 23Z","#c67d46","#803d31");
      stroke(c,"M-3 28L-3 38M.5 25V40","#ffcca0",1.4);
    });
    for(const [x,y] of [front,back]){
      oval(c,x,y,5.8,5.5,"#312d38",0,"#22212a",1.4);
      stroke(c,`M${x-3} ${y-1}q2 -2 4 -2`,"#625765",1.3);
    }
  }
  function gull(c,index){
    const phase=index/12*tau;
    const up=Math.sin(phase), lift=-.26-up*1.12;
    const wing=(back)=>{
      const base=back?-8:-4;
      joint(c,base,back?-8:-4,-lift-(back?.24:0),()=>{
        const feather=tint(c,-25,-14,-23,11,back?"#b9cad6":"#f9f4e7","#b3c9d5","#849cb3");
        paint(c,"M3 3C-3 -14 -24 -14 -44 -12Q-55 -11 -41 -4Q-48 0 -36 4Q-42 9 -28 10C-20 15 -7 14 3 3Z",feather,"#56607b",1.8);
        paint(c,"M-38 -12L-43 -6L-41 -4Q-45 .2 -36 4Q-40 7 -32 10L-27 4L-34 2L-31 -4Z","#4e607d");
        stroke(c,"M-7 1Q-15 -6 -29 -5M-13 6Q-21 3 -26 3","#fffff4ac",2);
      });
    };
    joint(c,5,5+up*2,0,()=>{
      wing(true);
      stroke(c,"M-18 11L-26 19L-33 18M-19 10L-30 14L-34 13","#d98539",4);
      const white=tint(c,4,-22,-5,21,"#fffef4","#fff8e6","#cedee2");
      paint(c,"M-22 -4L-38 -9Q-46 -6 -40 1L-32 8Q-20 24 -2 23Q21 23 30 11Q48 -11 31 -23C20 -33 9 -25 5 -17Q-11 -15 -22 -4Z",white,"#77717a",1.85);
      stroke(c,"M15 -22Q21 -28 19 -32M20 -24Q27 -30 30 -29","#f5e8d7",3.5);
      oval(c,19,2,6.8,3.9,"#f2997f",.1);
      eye(c,26,-9,3.9,5,index===8||index===9);
      paint(c,"M36 -9Q47 -8 48 -3Q47 .5 37 1L33 -2Z","#ffb437","#aa653a",1.4);
      stroke(c,"M36 -2H46","#cc743e",1.35);
      wing(false);
    });
  }


  // The lop has one folded ear. Its partner has a dark caramel patch
  // around one eye. Long ears lag behind both take-off and touchdown.
  function rabbit(c,index,variant){
    const ear=[.12,.32,.24,.72,1,1.14,1.28,.59,.19,.08,-.04,-.03,.06,.21][index];
    const reach=[0,0,.16,.46,.93,1,.64,.04,0,0,0,0,0,0][index];
    const dip=[0,-1,5,1,-2,-2,0,6,1,-1,-3,-3,-2,-1][index];
    const tilt=[0,.03,.11,-.15,-.14,0,.19,.16,.06,-.14,-.21,-.19,-.11,.03][index];
    const perk=[0,0,0,0,0,0,0,0,.12,.6,1,1,.7,.18][index];
    const eyesShut=index===1||index===2||index===7||index===13;
    const line=variant?"#88452e":"#935b4a";
    const white=variant?"#ffe2ae":"#fff7e8";
    const fur=tint(c,-5,-20,4,36,white,white,variant?"#d6834c":"#ebc7ae");
    const amber=tint(c,-6,-24,4,10,"#efa451","#d67339","#bf6135");
    const arm=(a,x,y,far)=>joint(c,x,y,a,()=>{
      const back=far?(variant?"#d89056":"#dfb49e"):white;
      paint(c,"M-6 -1Q-8 16 -3 19Q5 24 8 17Q11 11 5 -1Z",back,line,1.9);
      if(!far)stroke(c,"M-1 19Q-2 16 -1 15M3 19V16","#d69980",1.2);
    });
    joint(c,-4,8+dip,0,()=>{
      const hip=-7*reach;
      arm(.42+reach*1.12,hip-21,13,true);
      arm(-.12-reach,14,9,true);
      joint(c,hip-28,0,reach*.32,()=>{
        paint(c,"M6 6Q-5 13 -12 6Q-21 -2 -14 -8Q-14 -16 -5 -15Q3 -18 8 -11Q17 -6 6 6",milk,line,1.9);
        stroke(c,"M-10 4Q-5 10 4 5","#f0cfb0",3.2);
      });
      joint(c,-4,4,0,()=>{
        oval(c,0,0,27+reach*8,24-dip*.3,variant?amber:fur,0,line,2);
        oval(c,12,5,13,16,"#fff5db",.18);
      });
      joint(c,hip-14,9,.26+reach*1.07,()=>{
        paint(c,"M12 -4Q18 7 10 13Q20 14 15 21Q11 26 -9 22Q-18 19 -17 6Q-17 -5 -7 -10Q0 -15 8 -10",variant?amber:fur,line,2);
        paint(c,"M-9 21Q-8 15 7 14Q19 14 15 21Q11 25 -9 21",white);
        stroke(c,"M9 22L9 19M5 22L5 19","#d79982",1.4);
      });
      arm(-.11-reach*1.29+perk*1.43,5+reach*5,11-perk*2,false);
    });
    joint(c,14+reach*5,-5+dip,tilt,()=>{
      const ears=(front,angle,len)=>joint(c,front?-11:9,-12,angle,()=>{
        const color=variant && front?amber:front?fur:"#f3d5bd";
        paint(c,"M-7 6Q-19 -25 -9 -34C2 -46 12 -34 10 -19Q10 -6 5 5Z",color,line,2);
        paint(c,"M-4 2Q-12 -28 -5 -31Q4 -36 4 -22Q5 -9 1 2Z",variant&&front?"#ffb19b":"#ffb0ac");
        stroke(c,"M-8 -29Q-11 -24 -9 -18","#fff8dda0",2.2);
      },1,len);
      ears(false,.48-ear*.94-perk*.45,.84+.12*perk);
      ears(true,-.45-ear*(variant?.76:.93)-.35*(1-perk),.97);
      paint(c,"M-24 -5C-22 -25 13 -27 21 -12Q26 -6 25 0Q31 10 22 15Q12 23 -8 20Q-26 18 -27 8Q-29 5 -24 -5Z",fur,line,2.2);
      if(variant){
        paint(c,"M-22 -9Q-18 -18 -7 -19Q-1 -19 0 -10Q1 -1 -5 6Q-14 11 -22 6Q-27 4 -22 -9",amber);
        paint(c,"M-17 -14Q-10 -24 -3 -21L-7 -17Z","#eca55c");
      }
      stroke(c,"M-15 -16Q-10 -20 -5 -19",variant?"#f8c082":"#fffef0",2.4);
      paint(c,"M-15 12Q-12 6 -5 6Q0 0 7 4Q16 -1 22 7Q29 14 12 18Q-10 23 -15 12Z","#fffbed");
      joint(c,4+perk*1.5,0-perk,0,()=>{
        if(!eyesShut){
          stroke(c,"M-14 -7Q-11 -9 -9 -9",line,1.55);
          if(perk>.4)stroke(c,"M7 -10Q11 -11 14 -8",line,1.4);
        }
        eye(c,-11,0,3.3+perk*.53,4.15+perk*.65,eyesShut);
        eye(c,11,-1,3+perk*.5,4+perk*.7,eyesShut);
        oval(c,-16,7,4.6,2.7,"#fa9386",-.17);
        oval(c,15,6,3.3,2.35,"#fa9386",-.18);
        const sniff=(index===10||index===12)?-1.7:0;
        joint(c,1.3,4+sniff,0,()=>{
          if(index===11)oval(c,0,5,2,2.65,"#7b413d");
          else stroke(c,"M-4.7 3.6Q-2 6.6 0 2.5Q1.5 6 4.2 3.3","#713e37",1.8);
          paint(c,"M-2.5 0Q-1 -1.3 2.4 -.2Q2 2 0 2.6Q-2 2 -2.5 0","#e67569","#ab4f4b",.8);
        });
      });
    });
  }
  // One bigger claw waves independently while the feet scuttle sideways.
  function crab(c,index,variant){
    const waving=index>=10, t=(waving?0:index/10)*tau;
    const raised=waving?[.18,.58,.87,1,.72,.34][index-10]:.035*(1+Math.cos(t));
    const blush=variant?"#ff7276":"#f95040";
    const red=variant?"#df4849":"#d94424",line=variant?"#88343e":"#8b3727";
    const paintRed=tint(c,0,-22,4,20,"#ffb365",blush,red);
    joint(c,0,6+Math.sin(t*2)*2-raised*2,-.06*raised+.028*Math.sin(t),()=>{
      for(const side of [1,-1])joint(c,0,0,0,()=>{
        for(let i=0;i<3;i++){
          const s=Math.sin(t+2.1*i)*side;
          const path=`M${21-i*3} ${1+i*5}Q${39-i*2+s*2} ${-2+i*9} ${42-i*5+4*s} ${12+i*9-Math.max(0,s)*5}`;
          stroke(c,path,line,7.2);stroke(c,path,blush,4.45);
        }
        const big=side===-1;
        const lift=big?raised:.025*Math.sin(t);
        joint(c,21,0,-.75*lift+(big?-.14:.07)+.06*Math.sin(t),()=>{
          stroke(c,"M-2 3Q15 6 17 -9",line,10);stroke(c,"M-2 3Q15 6 17 -9",red,6.6);
          joint(c,18,-13,.35+.32*lift-.15*Math.cos(t),()=>{
            paint(c,"M-8 8Q-20 0 -13 -12Q-10 -17 -6 -17L0 -6Q1 -4 2 -6L7 -18Q13 -16 15 -8Q20 10 2 12Q-4 12 -8 8Z",paintRed,line,2.1);
            stroke(c,"M-9 -12Q-15 -5 -12 0M10 -12L12 -7","#ffcc8b",3.1);
            stroke(c,"M-4 9Q3 11 8 7","#bf3f29",2.25);
          },big?1.13:.83,big?1.12:.83);
        });
      },side,1);
      paint(c,"M-30 -2C-29 -20 23 -23 29 -6Q33 20 3 21Q-27 23 -30 -2Z",paintRed,line,2);
      paint(c,"M-23 9C-18 2 15 -1 24 9Q19 19 2 19Q-16 20 -23 9","#ffcf89");
      for(const side of [-1,1]){
        const x=side*12, blink=index===6||index===12&&side===1;
        joint(c,x,-13-raised*3*side,0,()=>{
          oval(c,0,-2,9.25,11.4,blush,0,line,1.6);
          oval(c,0,-3,7.05,8.9,milk);
          eye(c,-2*raised,-2-raised,4.38,5.72,blink);
          oval(c,side*7,15,5.4,2.65,"#ff9a79",-.2*side);
          stroke(c,`M${side*6} 15l1 -2M${side*9} 15l1 -2`,milk,1.3);
        });
      }
      if(raised>.5){
        paint(c,"M-6 2Q1 4 7 1Q6 10 1 10Q-4 10 -6 2Z","#753336","#6c352d");
        oval(c,1,7.6,3.25,1.5,"#ff9788");
      }else stroke(c,"M-6 3Q1 10 6 .5M5 .5L7 .9","#642e2e",2.45);
      oval(c,-3,-6,2,1.5,"#ffd994");oval(c,1,-8,1.3,1,"#ffe7b9");
    });
  }

  function turtle(c,index,variant){
    const p=Math.min(7,index)/8*tau, reaching=index>=8;
    const crest=reaching?[.3,.83,1,.56][index-8]:0;
    const dark=variant?"#256771":"#316152", moss=variant?"#48b39c":"#9acb80";
    const aqua=tint(c,4,-16,-4,24,variant?"#b0efd1":"#d5ec94",moss,variant?"#39948e":"#51a786");
    joint(c,-8,1+Math.cos(p)*1.6,0,()=>{
      paint(c,"M-24 -3Q-47 -6 -44 0Q-41 3 -25 5Z",moss,dark,2.2);
      for(const sign of [-1,1])joint(c,0,0,0,()=>{
        joint(c,-23,13,.82+.35*Math.sin(p+.65),()=>{
          paint(c,"M-8 -3Q-13 7 -5 17Q-2 22 4 14Q11 4 8 -4Z",aqua,dark,2);
          oval(c,-3,10,2.4,3.1,"#498979");
        });
        joint(c,18,12,.22+.73*Math.cos(p)-.28*crest,()=>{
          paint(c,"M-7 -3Q-8 24 13 32Q19 34 17 25Q15 11 8 -3Z",aqua,dark,2.2);
          stroke(c,"M14 27Q9 24 5 18","#cced9c",2);
          for(const [x,y] of [[3,11],[8,14],[4,16]])oval(c,x,y,1.55,2.1,"#549b82",-.36);
        });
      },1,sign);
      joint(c,40,-3*crest,crest*-.24,()=>{
        paint(c,"M-22 -11Q-15 -22 1 -21Q17 -21 22 -8Q27 9 13 17Q-4 27 -18 10Z",aqua,dark,2.1);
        paint(c,"M-14 9Q-4 3 3 6Q15 1 21 4Q19 21 -3 18Z","#fff1b3");
        eye(c,-3.45,-4,3.45,4.55,crest<.6,"#224842");
        eye(c,14,-4,2.95,4.1,crest<.6,"#224842");
        oval(c,-6,3,4.25,2.5,"#ff9e79");
        oval(c,17,3,3.1,2.12,"#ff9e79");
        if(index===10)oval(c,6,6,2.45,3.2,"#4e5542");
        else stroke(c,"M1 5Q6 11 11 4","#286054",2.25);
        oval(c,3,-13,2.9,2.35,"#80b572");oval(c,8,-11,1.3,1.5,"#76b873");
      });
      const shell=tint(c,-11,-25,7,28,variant?"#4fbdaf":"#9aaf50",variant?"#278788":"#4c9960",variant?"#15516a":"#246459");
      oval(c,-4,1,34.5,28,"#ffde8e",.04,dark,2);
      oval(c,-4,0,32,25.5,shell,.03,dark,1.6);
      const marks="M-21 0L-12 -11L5 -11L13 0L4 12L-13 12Z M-12 -11L-16 -23M5 -11L10 -22M13 0L28 0M4 12L9 23M-13 12L-18 22M-21 0H-36";
      stroke(c,marks,"#205b59b0",3.9);
      stroke(c,marks,variant?"#92d7c3":"#c7d880",1.9);
      stroke(c,"M-29 -10Q-24 -17 -19 -18M-9 -21L-2 -22M-12 -5L-7 -7","#fff5b9b8",2.7);
      for(const [x,y] of [[-5,17],[18,-6],[-24,8],[-9,3],[12,13]])oval(c,x,y,2,1.75,"#1c524c51");
    });
  }
  function butterfly(c,index,variant){
    const colors=[
      ["#5e3940","#ffae47","#f67b36","#fff3a5"],
      ["#424775","#abddfc","#5d9ee4","#fff8eb"],
      ["#853e5d","#ffc6ca","#ee7393","#ffe6c2"],
    ][variant];
    const [outline,light,deep,dots]=colors;
    const span=.15+.85*(.5+.5*Math.cos(index*tau/10))**.72;
    for(const flip of [1,-1])joint(c,0,-3,.13*(1-span)*flip,()=>{
      const color=tint(c,2,-6,34,7,light,deep);
      paint(c,"M0 -4Q11 -15 30 -1Q47 10 35 20Q40 33 26 32Q28 42 19 38Q2 34 0 -4",outline);
      paint(c,"M3 0Q18 -7 29 3Q37 13 25 20Q21 29 12 20Q6 15 3 0",color);
      stroke(c,"M3 2Q17 9 23 25M13 9L30 13",outline,1.85);
      oval(c,21,31,2.85,3.1,dots);oval(c,30,24,2.45,2.9,dots);
      paint(c,"M0 7C-1 -13 32 -48 46 -41Q56 -38 49 -23Q54 -16 46 -11Q47 -1 35 2Q26 13 0 7Z",outline);
      paint(c,"M3 2Q7 -16 33 -34Q40 -35 36 -26Q35 -17 39 -10Q35 1 3 2",color);
      stroke(c,"M2 1Q23 -12 35 -29M22 -14L41 -13M30 -23L39 -22M5 4L36 -4",outline,1.85);
      for(const [x,y,r] of [[43,-35,3.2],[41,-25,2.2],[44,-17,2.1],[32,0,2.5],[24,3,1.6]])oval(c,x,y,r,r*1.21,dots,.38);
      stroke(c,"M10 -9L16 -17M22 -23L29 -29","#fffbd3a1",2.5);
    },flip*span,1);
    stroke(c,"M-1 -12Q-4 -26 -12 -30M1 -12Q4 -26 12 -30",ink,2.2);
    oval(c,0,4,4.4,17,ink);oval(c,0,-12,6.1,6.4,ink);
    oval(c,-2,-13,1.5,2,milk);oval(c,2,-13,1.5,2,milk);
  }
  function firefly(c,index){
    const glow=.5-.5*Math.cos(index*tau/6);
    const halo=c.createRadialGradient(0,10,1,0,10,53);
    halo.addColorStop(0,"#fffe9f");halo.addColorStop(.45,"#ffee6766");halo.addColorStop(1,"#ffeb6600");
    c.save();c.globalAlpha=glow;oval(c,0,10,53,53,halo);c.restore();
    oval(c,0,8,13,22,"#473743");
    oval(c,0,20,10,12,glow>.6?"#ffffca":"#ffcf58");
    for(const f of [-1,1])joint(c,0,-8,0,()=>{
      stroke(c,"M2 0Q8 -17 15 -18",ink,2.7);
      oval(c,15,-18,3,3,ink);
      oval(c,14,11,9,20,"#ffe8abc9",-glow*.86-.25,ink,1.6);
    },f,1);
    oval(c,0,-10,14,12,ink);oval(c,-5,-9,2.8,3.5,milk);oval(c,5,-9,2.8,3.5,milk);
  }
  // A single seeded paper texture is shared by all poses. It is sampled
  // in local space only once per tile, so fine grain never crawls onscreen.
  let grain;
  function paper(c) {
    if(!grain) {
      const tile=document.createElement("canvas");
      tile.width=tile.height=128;
      const ctx=tile.getContext("2d");
      let seed=0x79852;
      const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
      for(let i=0;i<6800;i++){
        const shade=random()>.5?"#ffe3ad":"#271424";
        ctx.globalAlpha=.25+random()*.67;
        oval(ctx,random()*128,random()*128,.42+random()*1.16,.3+random()*.62,shade,random()*.8-.8);
      }
      grain=ctx.createPattern(tile,"repeat");
    }
    c.globalCompositeOperation="source-atop";
    c.globalAlpha=.135;c.fillStyle=grain;c.fillRect(-64,-64,128,128);
  }
  const painters={rabbits:rabbit,crabs:crab,birds:gull,turtles:turtle,kayaks:kayak,butterflies:butterfly,fireflies:firefly};
  function draw(c,kind,phase,variant=0){
    const index=Math.round(phase*counts[kind]/tau);
    c.save();
    c.lineCap="round";c.lineJoin="round";
    painters[kind](c,(index%counts[kind]+counts[kind])%counts[kind],variant%variants[kind]);
    paper(c);
    c.restore();
  }
  function thumbnail(kind,index=portraits[kind]){
    const key=kind+"/"+index;
    if(!thumbnails.has(key)){
      const tile=document.createElement("canvas");tile.width=tile.height=128;
      const ctx=tile.getContext("2d");ctx.translate(64,64);
      draw(ctx,kind,tau*index/counts[kind]);
      thumbnails.set(key,tile.toDataURL("image/png"));
    }
    return thumbnails.get(key);
  }
  return {counts,portraits,variants,draw,thumbnail,strokePose};
})();
