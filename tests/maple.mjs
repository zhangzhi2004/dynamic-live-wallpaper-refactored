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
    await send({t:"reset"});
    assert.deepEqual(await current(),defaults);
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
  await foxes.fill('0');
  await foxes.press('Enter');
  await onPreview(()=>document.querySelector('#preview').contentWindow.eval('P.foxes')===0);
  await page.reload();
  await page.waitForSelector('html.ready');
  assert.equal(await foxes.inputValue(),'0');
  await page.locator('[data-extras="restore"]').click();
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
