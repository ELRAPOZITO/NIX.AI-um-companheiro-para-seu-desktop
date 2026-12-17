// Execute a partir do repositório com Playwright e o Chromium instalados.
const {chromium}=require("playwright");
const assert=require('node:assert/strict'),{pathToFileURL}=require('url'),url=pathToFileURL(require('path').resolve('apps/nsh/duo/index.html')).href;
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
 const errs=[];
 for(const [width,height] of [[393,832],[854,393],[320,640],[720,312]]){
 const p=await b.newPage({viewport:{width,height},offline:true,reducedMotion:'reduce',isMobile:true,hasTouch:true});
 p.on("pageerror",e=>errs.push(e.message));p.setDefaultTimeout(2900);
 await p.addInitScript(()=>{window.actions=[];window.NixMobile={post:j=>actions.push(JSON.parse(j))}});
 const click=s=>p.locator(s).first().click(),back=()=>p.evaluate(()=>duoReceive({type:"back"})),panel=()=>p.locator('[data-panel]:visible').getAttribute('data-panel');
 await p.goto(url);await p.evaluate(()=>duoInsets(0,24,0,16));await click('[data-persona=ai]');await click('[data-go=begin]');
 await click('nav [data-go=chat]');assert(await p.locator('[data-do=search]').isVisible());await p.fill('#chat-form input','Olá');await click('#chat-form button');assert.equal(await p.evaluate(()=>actions.at(-1).action),'local');await p.evaluate(()=>duoReceive({type:'answer',text:'ok',id:actions.at(-1).id,sequence:7}));assert.equal(await p.evaluate(()=>actions.at(-1).sequence),7);await back();
 await click('header [data-go=settings]');await click('[data-go=more]');await click('[data-panel=more] [data-go=links]');await click('[data-panel=links] [data-detail=models]');assert.equal(await p.evaluate(()=>actions.at(-1).page),'models');await back();assert.equal(await panel(),'more');await back();assert.equal(await panel(),'settings');await back();
 await click('nav [data-go=voice]');await click('#mic-record');await p.evaluate(()=>duoReceive({type:'transcript',text:'teste de voz'}));assert.equal(await p.locator('#chat-form input').inputValue(),'teste de voz');await back();
 await click('nav [data-go=agenda]');await click('[data-go=calendar]');await p.fill('#event-title','Evento local');await click('#event-form button');await p.evaluate(()=>duoReceive({type:'events',saved:true,items:[{day:actions.at(-1).day,text:'Evento local',id:1}]}));assert.match(await p.locator("#event-list").innerText(),/Evento local/);await back();assert.equal(await panel(),'agenda');await back();
 await click('.na-brand');await click('[data-persona=amber]');await click('[data-go=begin]');await p.reload();assert.equal(await p.locator('.na-brand b').innerText(),'Amber');
 await click('nav [data-go=chat]');assert(await p.locator('[data-do=today]').isVisible());await click('[data-do=today]');assert.match(await p.locator(".na-thread").innerText(),/passos/);await back();
 const bad=await p.evaluate(()=>{const issues=[];for(const el of document.querySelectorAll('[data-panel]')){document.querySelector(".na-page").hidden=false;el.hidden=false;const box=el.getBoundingClientRect();if(box.left<0||box.right>innerWidth+1||el.scrollWidth>el.clientWidth+2)issues.push([el.dataset.panel,el.clientWidth,el.scrollWidth]);el.hidden=true}return issues});
 assert.deepEqual(bad,[]);console.log(width,height,"OK");await p.close();
 }
 assert.deepEqual(errs,[]);console.log("OK")
 }finally{await b.close()}
})().catch(err=>{console.error(err.stack.slice(0,700));process.exitCode=1});
