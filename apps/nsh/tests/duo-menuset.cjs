const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try {
 for(const [w,h] of [[384,823],[823,384],[320,640],[390,800]])for(const persona of ['amber','ai']){
 const p=await b.newPage({viewport:{width:w,height:h},offline:true,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
 await p.addInitScript(()=>{window.actions=[];window.NixMobile={post:j=>actions.push(JSON.parse(j))}});
 p.setDefaultTimeout(2000);
 await p.goto(require('url').pathToFileURL(require('path').resolve('duo/index.html')).href);
 await p.evaluate(()=>duoInsets(0,32,0,0));
 const tap=async sel=>p.locator(sel).first().tap();
 await tap('[data-persona='+persona+']');await tap('[data-go=begin]');
 const face=p.locator('.na-face'),box=await face.boundingBox(),pose=await face.getAttribute('data-expr');
 await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
 assert.notEqual(await face.getAttribute('data-expr'),pose);
 await tap('.na-brand');assert.equal(await p.locator('.na-brand b').innerText(),persona==='ai'?'Amber':'NIX');
 await tap('.na-brand');assert.equal(await p.locator('.na-brand b').innerText(),persona==='ai'?'NIX':'Amber');
 const panels=new Set(),links=new Set();
 async function check(name){
 let pan=p.locator('[data-panel='+name+']');
 assert(await pan.isVisible(),name);
 let info=await pan.evaluate(e=>[e.scrollWidth,e.clientWidth]);assert(info[0]<=info[1]+2,name+' '+info);
 panels.add(name);
 const targets=pan.locator('[data-detail]');
 for(let i=0;i<await targets.count();i++){
 let t=targets.nth(i);if(!await t.isVisible())continue;
 let key=await t.getAttribute('data-detail'), group=await t.getAttribute('data-group')||'';
 await t.tap();let msg=await p.evaluate(()=>actions.findLast(a=>a.action==='detail'));
 assert.equal(msg.page,key);assert.equal(msg.group,group);links.add(key+group);
 }
 }
 async function visit(name,selector,sub=[]){
 await tap(selector+' [data-go='+name+']');await check(name);
 if(name==='gemini') {
   await p.evaluate(()=>duoReceive({type:'gemState',configured:false,active:false}));
   await p.fill('#gem-secret','fixture-only');
   assert(await p.locator('[data-do=gemSave]').isEnabled());
   await tap('[data-do=gemSave]');
   assert.equal(await p.inputValue('#gem-secret'),'');
   assert(!await p.evaluate(()=>localStorage.getItem('nix.duo.v1').includes('fixture-only')));
   await p.evaluate(()=>duoReceive({type:'gemState',configured:true,active:true,model:'teste'}));
   await tap('[data-do=gemDelete]'); await tap('[data-do=gemCancel]');
   assert.equal(await p.evaluate(()=>actions.some(a=>a.action==='gemRemove')),false);
 }
 for(let child of sub){await visit(child,'[data-panel='+name+']',child==='more'?['links','support']:child==='links'?['gemini']:[])}
 await tap('.na-pagebar [data-go=home]');
 }
 for(let n of ['chat','agenda','house','faces','voice'])await visit(n,'nav',n==='agenda'?['wellness','calendar']:[]);
 await visit('engine','.na-app header');await visit('settings','.na-app header',['more']);
 await tap('.na-app header [data-go=menu]');await visit('help','.na-drawer');
 console.log(w,h,persona,panels.size,links.size);assert.equal(panels.size,14);await p.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
