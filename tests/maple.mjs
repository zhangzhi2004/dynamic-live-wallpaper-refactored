import assert from "node:assert/strict";

export async function checkMapleWallpaper(context, origin, theme) {
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  try {
    await page.setViewportSize({width:960,height:620});
    await page.addInitScript(()=>{
      window.chrome||={};
      const handlers=[];
      window.deliver=message=>handlers.forEach(fn=>fn({data:JSON.stringify(message)}));
      window.chrome.webview={
        postMessage:message=>{ if(message==="ready") window.mapleReady=true; },
        addEventListener:(_,handler)=>handlers.push(handler),
      };
    });
    await page.goto(origin+"/"+theme.page+"?wallpaper=1");
    await page.waitForFunction(()=>window.mapleReady && MapleTrail.inspect().frames>2);
    const defaults=Object.fromEntries(theme.groups.flatMap(g=>g.params.map(p=>[p.key,p.default])));
    const current=()=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,P[k]])),Object.keys(defaults));
    const send=m=>page.evaluate(message=>window.deliver(message),m);
    assert.deepEqual(await current(),defaults);
    await send({t:"settings",v:{seed:789441}});
    const point=[250,131];
    const value=()=>page.evaluate(([x,y])=>MapleTrail.inspect(x,y),point);
    const group=[[104,98,170,164],[324,98,390,164],[609,70,675,136]];
    const before=await value();
    const shoulder=await page.evaluate(()=>MapleTrail.inspect(139,130).target);
    await send({t:"icons",vis:true,r:group});
    await page.waitForFunction(([x,y])=>MapleTrail.inspect(x,y).distance<0,point);
    const joined=await value();
    assert(joined.links>=1 && joined.target<0 && before.target>20,"Adjacent icon clearings must carve a branch");
    const originalRevision=await page.evaluate(()=>revision);
    await send({t:"icons",vis:true,r:group.slice().reverse()});
    assert.equal(await page.evaluate(()=>revision),originalRevision,"An order change restarted the morph");
    assert(await page.evaluate(()=>MapleTrail.inspect(139,130).target)<shoulder-20,"An icon must clear its local forest");
    await send({t:"icons",vis:true,r:group.map(([l,t,r,b])=>[l,t+173,r,b+173])});
    await page.waitForFunction(([x,y])=>MapleTrail.inspect(x,y).distance>20,point);
    assert(await page.evaluate(()=>MapleTrail.inspect(250,304).target)<0,"The moved group must carve a new branch");
    await send({t:"settings",v:{adaptive:0,lighting:2}});
    assert.equal((await value()).links,0);
    assert.equal(await page.evaluate(()=>MapleTrail.inspect(250,304).target>20),true);
    await page.waitForFunction(()=>MapleTrail.inspect().foxes.length>0);
    const fox=await page.evaluate(()=>MapleTrail.inspect().foxes[0]);
    await page.waitForFunction(({x,y})=>{
      const f=MapleTrail.inspect().foxes[0];
      return f && Math.hypot(f.x-x,f.y-y)>3 && MapleTrail.inspect(f.x,f.y).target<0;
    },fox);
    const tree=await page.evaluate(()=>MapleTrail.inspect().trees
      .find(g=>g.alpha>.99&&g.x>420&&g.x<850&&g.y>90&&g.y<510));
    assert(tree,"A tree must be visible in the open grove");
    await send({t:"settings",v:{adaptive:1}});
    await send({t:"icons",vis:true,r:[[tree.x-33,tree.y-36,tree.x+33,tree.y+36]]});
    await page.waitForFunction(({x,y})=>!MapleTrail.inspect().trees.some(g=>g.x===x&&g.y===y),tree);
    await send({t:"icons",vis:false,r:[]});
    await page.waitForFunction(({x,y})=>MapleTrail.inspect().trees.some(g=>g.x===x&&g.y===y&&g.alpha>.97),tree);
    const signs=await page.evaluate(()=>MapleTrail.inspect().details.filter(g=>g.type==="signpost")
      .map(g=>({...g,bank:MapleTrail.inspect(g.x,g.y).target})));
    assert(signs.length>0 && signs.length<=defaults.signposts);
    assert(signs.every(g=>g.bank>10&&g.bank<32),"Signs must stand on the trail shoulder");
    const sign=signs[0], box=[sign.x-29,sign.y-40,sign.x+29,sign.y+22];
    await send({t:"icons",vis:true,r:[box]});
    assert.equal(await page.evaluate(({x,y})=>MapleTrail.inspect().details.some(g=>g.x===x&&g.y===y),sign),false);
    await send({t:"icons",vis:false,r:[]});
    assert(await page.evaluate(()=>MapleTrail.inspect().details.some(g=>g.type==="pinecone")));
    await send({t:"settings",v:{pinecones:0,signposts:0}});
    assert.deepEqual(await page.evaluate(()=>MapleTrail.inspect().details),[]);
    await send({t:"settings",v:{foxes:0}});
    await page.waitForFunction(()=>MapleTrail.inspect().foxes.length===0);
    await send({t:"pause",v:true});
    const frames=(await value()).frames;
    await page.waitForTimeout(170);
    assert.equal((await value()).frames,frames);
    const entrance=await page.evaluate(()=>{
      // Use a point within reach but clear of the existing trail and banks.
      for(let x=80;x<W-80;x+=40)for(let y=80;y<H-80;y+=40){
        const d=sample(base,x,y);
        if(d<130||d>165)continue;
        deliver({t:"icons",vis:true,r:[[x-28,y-30,x+28,y+30]]});
        const path=junctions[0];
        if(!path)continue;
        return {count:MapleTrail.inspect().entrances,
          connected:path.every(([px,py])=>sample(to,px,py)<0),
          meetsTrail:sample(base,...path.at(-1))<=0};
      }
    });
    assert.deepEqual(entrance,{count:1,connected:true,meetsTrail:true});
    await send({t:"icons",vis:false,r:[]});
    assert.equal((await value()).entrances,0);
    const light=await page.evaluate(()=>{
      const state=[dusk,night], result=[];
      ctx.save();
      for([dusk,night] of [[0,1],[1,0],[.4,.6],[.12,.34]]){
        const passes=[];
        let alpha=0;
        paintInLight(.6,i=>{
          passes.push(i);
          alpha=ctx.globalAlpha+alpha*(1-ctx.globalAlpha);
        });
        result.push({passes,opacity:Math.round(alpha*100)});
      }
      ctx.restore();
      [dusk,night]=state;
      return result;
    });
    assert.deepEqual(light.map(r=>r.passes),[[2],[1],[1,2],[0,1,2]]);
    assert(light.every(r=>r.opacity===60),"Lighting changed the opacity of a fading sprite");
    await send({t:"reset"});
    assert.deepEqual(await current(),defaults);
    const frozen=await value();
    assert.equal(frozen.foxes.length,1);
    await send({t:"settings",v:{lighting:2,wind:1.15,fallingLeaves:33}});
    assert.deepEqual((await value()).foxes,frozen.foxes,"Paused changes must not advance the fox");
    const resting=frozen.foxes[0];
    await send({t:"icons",vis:true,r:[[resting.x-28,resting.y-31,resting.x+28,resting.y+24]]});
    assert(await page.evaluate(()=>animals.every(f=>!f.breath||walkable(f.x,f.y))),"A covered fox must move off the icon");
    await send({t:"icons",vis:false,r:[]});
    await send({t:"reset"});
    assert.equal((await value()).frames,frames);
    await send({t:"pause",v:false});
    await page.waitForFunction(n=>MapleTrail.inspect().frames>n,frames);
    const image=await page.evaluate(()=>{
      const c=desklandSnapshot(.5).canvas,d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
      const colors=new Set();
      for(let i=0;i<d.length;i+=229*4)colors.add((d[i]>>4)*256+(d[i+1]>>4)*16+(d[i+2]>>4));
      return [c.width,c.height,colors.size];
    });
    assert.deepEqual(image.slice(0,2),[480,310]);
    assert(image[2]>35,"The snapshot must contain the painted wallpaper");
    // Advance the real simulation deterministically, independently of GPU
    // throughput and the browser's wall clock.
    await page.setViewportSize({width:960,height:600});
    const story=await page.evaluate(()=>{
      resize();clock=windClock=0;paused=false;
      settings({seed:21892,lighting:0},true);
      const visited=new Set();
      let apex=0,landed=false,visitedByLight=false,slept=false;
      for(let i=0;i<1020;i++){
        if(i===480)settings({lighting:2});
        clock+=1/30;
        updateAnimals(1/30);
        const f=animals[0];
        if(!f)continue;
        visited.add(f.activity);
        if(f.leap){
          apex=Math.max(apex,-f.bob);
          if(-f.bob>foxSize()*.23&&P.fallingLeaves)settings({fallingLeaves:0});
          if(apex>0&&f.pose===23&&Math.abs(f.bob)<.001)landed=true;
        }
        if(f.pose===7&&f.activity==='sleep'){
          slept=true;night=1;
          const light=fireflyAt(0,1);
          if(light?.visiting&&light.alpha>.35&&Math.abs(f.x-light.x)<foxSize()*.62)visitedByLight=true;
        }
      }
      return {sniff:visited.has('sniff'),jump:apex>foxSize()*.30,landed,slept,visitedByLight};
    });
    for(const [key,ok] of Object.entries(story))assert(ok,'Maple Trail '+key+' '+JSON.stringify(story));
    assert.deepEqual(errors,[]);
  } finally {
    await page.close();
  }
}

export async function checkMapleSettings(page){
  await page.locator('[data-id="maple"]').click();
  const onPreview=(fn,arg)=>page.waitForFunction(fn,arg);
  await onPreview(()=>document.querySelector('#preview').contentWindow.MapleTrail?.inspect().frames>2);
  await page.locator('#tab-elements').click();
  assert.equal(await page.locator('#panel-elements [data-count]').count(),8);
  for(const key of ["pinecones","signposts"]){
    const control=page.locator('[data-count="'+key+'"]');
    assert(await control.isVisible());
    const row=control.locator('xpath=ancestor::div[contains(@class,"param")]').first();
    await row.locator('img').evaluate(img=>img.decode());
  }
  const foxes=page.locator('[data-count="foxes"]');
  const portrait=page.locator('[data-watch="foxes"]');
  await portrait.click();
  await onPreview(()=>document.querySelector('#preview').contentWindow.SceneCamera.view.zoom>1.5);
  await foxes.fill('0');
  await foxes.press('Enter');
  await onPreview(()=>document.querySelector('#preview').contentWindow.eval('P.foxes')===0);
  assert(await portrait.isDisabled());
  await onPreview(()=>!document.querySelector('[data-watch="foxes"][aria-pressed="true"]'));
  await page.locator('#overview').click();
  await page.reload();
  await page.waitForSelector('html.ready');
  assert.equal(await foxes.inputValue(),'0');
  await page.locator('[data-extras="restore"]').click();
  await page.waitForSelector('[data-watch="foxes"]:enabled');
  await page.locator('[data-watch="fireflies"]').click();
  await onPreview(()=>document.querySelector('#previewFoot').textContent.includes("萤火月夜")&&
    !document.querySelector('#preview').contentWindow.SceneCamera.active);
  await page.locator('#tab-environment').click();
  await page.locator('.opts[data-key="lighting"] [data-opt="2"]').click();
  await onPreview(()=>document.querySelector('#preview').contentWindow.eval('P.lighting')===2);
  await page.locator('#lang').selectOption('en');
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  assert.match(await page.locator('[data-id="maple"] .name').textContent(),/Maple Trail/);
  await page.setViewportSize({width:390,height:830});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1440,height:900});
}
