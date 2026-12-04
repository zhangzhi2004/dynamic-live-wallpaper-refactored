"use strict";

window.MapleGround = function createMapleGround(canvas) {
  const gl = canvas.getContext("webgl2", {alpha:false, antialias:false, depth:false, stencil:false, powerPreference:"low-power"});
  if (!gl) throw new Error("Maple Trail requires WebGL 2.");
  const program=gl.createProgram();
  const compile=(type, source)=>{
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source); gl.compileShader(shader);
    if(!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader); gl.deleteShader(shader);
  };
  compile(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}");
  compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform highp sampler2D uField;
    uniform sampler2D uPaper;
    uniform vec2 uSize,uPixels,uGrid,uPalette;
    uniform float uBlend,uGridStep,uTime,uSeed;
    out vec4 outColor;

    float heightAt(ivec2 p){
      vec2 height=texelFetch(uField,p,0).rg;
      return mix(height.x,height.y,uBlend);
    }
    // One grid lookup provides both the distance and its slope. The slope
    // gives the low grassy lip a lit side and a shaded side.
    vec3 terrainAt(vec2 p) {
      vec2 xy=clamp(p/uGridStep,vec2(0),uGrid-1.001);
      ivec2 a=ivec2(xy); vec2 f=fract(xy);
      float tl=heightAt(a), tr=heightAt(a+ivec2(1,0));
      float bl=heightAt(a+ivec2(0,1)), br=heightAt(a+ivec2(1,1));
      return vec3(mix(mix(tl,tr,f.x),mix(bl,br,f.x),f.y),
        mix(tr-tl,br-bl,f.y)/uGridStep,mix(bl-tl,br-tr,f.x)/uGridStep);
    }

    vec4 pigment(vec2 p,float scale){
      return texture(uPaper,p/scale+vec2(uSeed*.073,uSeed*.049));
    }
    float grain(vec2 p) {
      vec3 h=fract(vec3(p.xyx)*.1031);
      h+=dot(h,h.yzx+33.33);
      return fract((h.x+h.y)*h.z);
    }
    vec3 lightAt(vec3 day,vec3 evening,vec3 moon) {
      return day*(1.-uPalette.x-uPalette.y)+evening*uPalette.x+moon*uPalette.y;
    }
    void main() {
      vec2 uv=vec2(gl_FragCoord.x/uPixels.x,1.-gl_FragCoord.y/uPixels.y);
      vec2 p=uv*uSize;
      vec4 broad=pigment(p,1460.);
      vec4 medium=pigment(p+vec2(137.,81.),468.);
      vec4 tooth=pigment(p,114.);
      vec4 dryBrush=pigment(vec2(p.x*.61+p.y*.34,p.y*1.33),205.);
      vec2 wind=vec2(1.5,-.8)*uTime;
      float breeze=pigment(p*.73+wind,970.).r;
      vec3 relief=terrainAt(p);
      float d=relief.x+13.*(medium.g-.5)+7.*(tooth.b-.5);
      float facing=.5+.5*dot(normalize(relief.yz+vec2(.0001)),vec2(-.62,-.78));
      float soft=max(1.,uSize.x/uPixels.x);
      float lawnMask=smoothstep(-2.-soft,7.+soft,d);
      float shoulders=smoothstep(-7.,5.,d)*(1.-smoothstep(5.,26.,d));
      float lit=smoothstep(.18,.85,.44*broad.r+.32*broad.g+.24*medium.b);
      // Broad bands of light share the direction of the tree shadows. Small
      // changes to the wash along each band keep the patches soft and uneven.
      vec2 rays=vec2(p.x*.155-p.y*.47,p.x*.63+p.y*.62);
      vec4 canopyBreak=pigment(rays+wind*.32+vec2(108.,331.),615.);
      float patchLight=smoothstep(.43,.74,.58*canopyBreak.r+.24*broad.g+.18*medium.b);
      float moonWash=smoothstep(.35,.77,.57*broad.b+.43*canopyBreak.g);
      float distanceFade=smoothstep(.0,.46,uv.y);
      float lowWash=smoothstep(.42,.78,broad.b)*smoothstep(.30,.72,medium.r);
      float leafWash=smoothstep(.48,.80,medium.g*broad.g*1.53);
      vec3 meadow=lightAt(
        mix(vec3(.578,.682,.432),vec3(.775,.803,.578),lit),
        mix(vec3(.435,.471,.335),vec3(.763,.684,.455),lit),
        mix(vec3(.095,.197,.243),vec3(.226,.371,.394),lit));
      vec3 moss=lightAt(vec3(.385,.571,.423),vec3(.42,.476,.326),vec3(.103,.24,.29));
      meadow=mix(meadow,moss,lowWash*.53);
      vec3 mossTips=lightAt(vec3(.725,.777,.501),vec3(.751,.665,.435),vec3(.308,.415,.367));
      float mossIslands=smoothstep(.43,.76,.56*dryBrush.r+.27*medium.g+.17*broad.g);
      meadow=mix(meadow,mossTips,mossIslands*.19);
      meadow=mix(meadow,meadow*vec3(.905,.953,.992),lawnMask*.55*smoothstep(.29,.65,broad.g));
      vec3 fallenLeaves=lightAt(vec3(.758,.676,.470),vec3(.777,.565,.383),vec3(.255,.326,.330));
      meadow=mix(meadow,fallenLeaves,leafWash*.55);
      meadow+=vec3(.047,.053,.028)*(breeze-.5);

      float footpathWash=.27*broad.b+.54*medium.r+.19*tooth.g;
      vec3 path=lightAt(
        mix(vec3(.835,.759,.595),vec3(.960,.889,.719),footpathWash),
        mix(vec3(.708,.562,.452),vec3(.951,.746,.568),footpathWash),
        mix(vec3(.217,.302,.355),vec3(.384,.487,.533),footpathWash));
      float inner=smoothstep(-12.,1.,d)*(1.-smoothstep(1.,7.,d));
      vec3 berm=lightAt(vec3(.747,.678,.466),vec3(.700,.526,.368),vec3(.259,.341,.325));
      vec3 color=mix(path,meadow,lawnMask);
      color=mix(color,berm,shoulders*(.28+.30*medium.b));
      color=mix(color,mix(path,berm,.36),inner*(.18+.20*medium.r));
      float lip=smoothstep(-2.,4.,d)*(1.-smoothstep(7.,15.,d));
      float barkInk=smoothstep(.26,.70,.60*dryBrush.g+.40*tooth.r);
      color=mix(color,moss,lip*facing*barkInk*.26);
      color=mix(color,mossTips,lip*(1.-facing)*barkInk*.23);
      // Dry pigment settles in little patches beside the trail. The
      // middle of each clearing stays easy to read under desktop labels.
      float bankDust=smoothstep(-31.,-11.,d)*(1.-smoothstep(-7.,10.,d));
      float granulate=smoothstep(.49,.77,.68*dryBrush.b+.32*medium.r);
      color=mix(color,berm,bankDust*granulate*.46);
      color+=(1.-lawnMask)*(dryBrush.r-.5)*vec3(.021,.018,.014);
      // Sparse short pencil strokes. Their fine scale reads as paper and
      // grasses in a full desktop and recedes in a thumbnail.
      vec2 cell=floor(p/vec2(8.,7.));
      float marks=grain(cell+.377);
      vec2 q=fract(p/vec2(8.,7.))-.50;
      q+=vec2(grain(cell+1.23)-.5,grain(cell+7.53)-.5)*.35;
      float gust=sin(uTime*1.09-dot(p,vec2(.022,.015)));
      float lean=mix(.15,.52,breeze)+.16*gust;
      float blade=(1.-smoothstep(.020,.083,abs(q.x-q.y*lean)))*
                  (1.-smoothstep(.06,.31,abs(q.y)));
      float sibling=(1.-smoothstep(.018,.070,abs(q.x+.13+q.y*.46)))*
                    (1.-smoothstep(.04,.22,abs(q.y+.088)));
      float cluster=smoothstep(.27,.73,dryBrush.g);
      float grassLine=max(blade,sibling*cluster)*smoothstep(.49,.82,marks)*
        lawnMask*(.05+.19*medium.g+.17*shoulders)*cluster;
      color=mix(color,moss,grassLine);
      color=mix(color,mossTips,blade*step(q.y,-.064)*grassLine*.60);
      float grit=grain(cell+13.43);
      float fleck=(1.-smoothstep(.018,.13,length(q*vec2(1.,1.55))))*smoothstep(.76,.95,grit);
      color=mix(color,berm,fleck*(.16+.23*shoulders)*(1.-lawnMask*.65));
      float lightVeil=smoothstep(.52,.80,.39*broad.r+.28*medium.r+.33*breeze);
      vec3 relight=lightAt(vec3(.075,.074,.043),vec3(.130,.080,.034),vec3(.037,.062,.077));
      color+=(.56*lightVeil+.65*patchLight)*relight*(.59+.41*lawnMask);
      vec3 air=lightAt(vec3(.760,.784,.628),vec3(.845,.689,.579),vec3(.234,.359,.442));
      color=mix(color,air,(1.-distanceFade)*(.084+.064*patchLight));
      color+=uPalette.y*vec3(.028,.053,.067)*moonWash*(1.-lawnMask)*.66;
      color+=vec3(.014,.014,.010)*(tooth.b-.5);
      color*=1.+(grain(floor(gl_FragCoord.xy))-.5)*.018;
      color*=1.025-.088*dot(uv-.45,uv-.45);
      outColor=vec4(clamp(color,0.,1.),1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u={};
  for(const k of ["Field","Paper","Size","Pixels","Grid","Palette","Blend","GridStep","Time","Seed"]) u[k]=gl.getUniformLocation(program,"u"+k);
  const tex=(n,mode,filter)=>{
    const value=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+n); gl.bindTexture(gl.TEXTURE_2D,value);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,mode);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,mode);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    return value;
  };
  const field=tex(0,gl.CLAMP_TO_EDGE,gl.NEAREST);
  gl.uniform1i(u.Field,0);
  gl.uniform1i(u.Paper,1);
  tex(1,gl.REPEAT,gl.LINEAR);
  // Generate a small, periodic wash texture once. Animated light reads the
  // same texture as the still ground, with a slow offset for a soft breeze.
  const size=128, tile=new Uint8Array(size*size*4), layers=[4,8,19];
  function hash(x,y,ch){
    let h=Math.imul(x+113,1597334677)^Math.imul(y+181,3812015801)^Math.imul(ch+44,22695477);
    h=Math.imul(h^(h>>>16),0x45d9f3b);
    return ((h^(h>>>15))>>>0)/4294967296;
  }
  function noise(x,y,n,ch){
    const gx=x*n,gy=y*n,lx=Math.floor(gx),ly=Math.floor(gy);
    const sx=(gx-lx)**2*(3-2*(gx-lx)),sy=(gy-ly)**2*(3-2*(gy-ly));
    const blend=(a,b,t)=>a+(b-a)*t, rx=(lx+1)%n, ry=(ly+1)%n;
    return blend(blend(hash(lx,ly,ch),hash(rx,ly,ch),sx),
                 blend(hash(lx,ry,ch),hash(rx,ry,ch),sx),sy);
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    for(let ch=0;ch<3;ch++){
      const value=layers.reduce((sum,n,k)=>sum+noise(x/size,y/size,n,ch+k*5)*[.57,.29,.14][k],0);
      tile[i+ch]=Math.round(Math.min(1,Math.max(0,.5+(value-.5)*1.5))*255);
    }
    tile[i+3]=255;
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,tile);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  let packed, gridX=0,gridY=0;
  return {
    relief(a,b,cols,rows) {
      if(!packed || packed.length!==a.length*2) packed=new Float32Array(a.length*2);
      for(let i=0;i<a.length;i++){packed[2*i]=a[i];packed[2*i+1]=b[i];}
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,field);
      if(cols===gridX && rows===gridY)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,cols,rows,gl.RG,gl.FLOAT,packed);
      else {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,cols,rows,0,gl.RG,gl.FLOAT,packed);
        gridX=cols;gridY=rows;
      }
    },
    draw(width,height,step,mix,clock,dusk,night,seed) {
      gl.viewport(0,0,canvas.width,canvas.height); gl.useProgram(program);
      gl.uniform2f(u.Size,width,height); gl.uniform2f(u.Pixels,canvas.width,canvas.height);
      gl.uniform2f(u.Grid,gridX,gridY); gl.uniform2f(u.Palette,dusk,night);
      gl.uniform1f(u.Blend,mix); gl.uniform1f(u.GridStep,step);
      gl.uniform1f(u.Time,clock); gl.uniform1f(u.Seed,seed%97);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
  };
};
