(() => {
  "use strict";
  const root=document.getElementById("nix-welcome");
  const q=s=>root.querySelector(s), all=s=>[...root.querySelectorAll(s)];
  const phone=q(".na-phone"), face=q(".na-face"), page=q(".na-page"), thread=q(".na-thread");
  const bridge=window.NixMobile;
  const native=!!bridge;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const key="nix.duo.v1";
  const titles={calendar:"Agenda",support:"Sistema e suporte",voice:"Voz e microfone",links:"Conexões e serviços",chat:"Conversa",agenda:"Meu dia",wellness:"Movimento",settings:"Configurações",engine:"Inteligência",faces:"Expressões",house:"Minha casa",more:"Conta e ajustes",menu:"NIX & Amber"};
  const poses={neutra:"",feliz:"Que bom te ver!",piscada:"Pode deixar comigo.",timida:"Ah, que carinho!",risada:"Essa foi boa!",curiosa:"Me conta mais?"};
  const names={ai:"NIX",amber:"Amber"};
  const profiles={ai:{tint:"#9c83ff",glow:66,size:100},amber:{tint:"#277aff",glow:66,size:100}};
  let confirmed=null, agent="amber", choosing=true, orientation="vertical", theme="rose", engine="Local", panel="home", pose="neutra";
  const conversations={ai:[],amber:[]};
  let timer, busy=null, seq=Date.now(), installed="", hardware="", backend="", tracking=false;
  const dayKey=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join("-")};
  const fresh=()=>({day:dayKey(),steps:0,goal:5000,minutes:0,water:0,tasks:[]});
  const trail=[];
  let day=fresh(), events=[], calendar=[], editing=false, recording=false, processing=false, clock=false;
  const today=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,"0")).join("-")};
  window.duoInsets=(l,t,r,b)=>{
    [l,t,r,b].forEach((n,i)=>root.style.setProperty("--safe-"+["l","t","r","b"][i],Math.max(0,n)+"px"));
  };
  function clockTick(){
    q("#duo-clock").hidden=!clock||choosing||panel!=="home";
    if(clock)q("#duo-clock").textContent=new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  }
  function details(page,group=""){
    if((recording||processing)&&panel==="voice"){notify("Termine a gravação antes de abrir os ajustes.");return}
    send("detail",{page,group,agent,tint:profiles[agent].tint,alt:agent==="ai"?!!profiles.ai.blue:theme==="gold"});
  }
  function setEditing(value){
    editing=value;
    all("#event-form input,#event-form button,#event-list button").forEach(el=>el.disabled=value);
  }
  function renderEvents(){
    const date=q("#event-day");if(!date.value)date.value=today();
    const list=q("#event-list");list.replaceChildren();
    const matching=calendar.filter(x=>x.day===date.value);
    const heading=document.createElement("strong");
    heading.textContent=matching.length?"Compromissos deste dia":"Nenhum compromisso nesta data";
    list.append(heading);
    for(const item of matching){
      const row=document.createElement("div"),title=document.createElement("span"),del=document.createElement("button");
      row.className="duo-event";title.textContent=item.text+(item.linked?" · Google":"");
      del.type="button";del.textContent="Remover";del.disabled=editing;
      del.onclick=()=>{
        if(editing||!native)return;
        if(confirm(item.linked?"Remover este compromisso do celular e do Google Agenda?":"Remover este compromisso do celular?")){
          setEditing(true);send("removeEvent",{id:item.id});
        }
      };
      row.append(title,del);list.append(row);
    }
    const dates=[...new Set(calendar.map(x=>x.day).filter(x=>x&&x!==date.value))].sort();
    if(dates.length){
      const other=document.createElement("details"),summary=document.createElement("summary");
      summary.textContent="Outras datas com compromissos";other.append(summary);
      for(const d of dates){
        const btn=document.createElement("button");btn.type="button";btn.textContent=d.split("-").reverse().join("/");
        btn.onclick=()=>{if(!editing){date.value=d;renderEvents()}};other.append(btn);
      }
      list.append(other);
    }
  }
  q("#event-day").onchange=renderEvents;
  q("#event-form").onsubmit=e=>{
    e.preventDefault();
    const title=q("#event-title").value.trim();
    if(!title||editing)return;
    if(native)setEditing(true);
    send("schedule",{day:q("#event-day").value,title});
  };
  function renderMic(){
    q("#mic-title").textContent=recording?"Ouvindo…":processing?"Transcrevendo…":"Mensagem de voz";
    q("#mic-record span").textContent=recording?"Terminar":processing?"Aguarde":"Falar agora";
    q("#mic-record").disabled=processing;
    q("#mic-record").setAttribute("aria-pressed",String(recording));
  }
  const fields=["steps","goal","minutes","water"];
  function notify(text){
    const box=q("#notice");box.textContent=text;box.hidden=false;
    clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,4600);
  }
  function send(action,details={}){
    if(native)bridge.post(JSON.stringify({action,...details}));
    else notify("Esta opção usa os serviços do aplicativo Android.");
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify({confirmed,profiles,theme,engine,orientation,day}))}
    catch{notify("Não foi possível salvar neste dispositivo.")}
  }
  function restore(){
    try{
      const data=JSON.parse(localStorage.getItem(key)||"{}");
      if(Object.hasOwn(names,data.confirmed)&&location.hash!=="#boas-vindas"){
        agent=confirmed=data.confirmed;choosing=false;
      }
      for(const id of Object.keys(names)){
        const old=data.profiles?.[id],p=profiles[id];
        if(!old)continue;
        if(id==="ai"&&old.blue)p.blue=true;
        if(/^#[a-f0-9]{6}$/i.test(old.tint))p.tint=old.tint;
        if(Number.isFinite(old.glow))p.glow=Math.min(100,Math.max(0,old.glow));
        if(Number.isFinite(old.size))p.size=Math.min(120,Math.max(75,old.size));
      }
      if(data.theme==="gold")theme="gold";
      if(data.engine==="Ultra")engine="Ultra";
      if(data.orientation==="horizontal")orientation="horizontal";
      if(data.day?.goal>0)day.goal=data.day.goal;
      if(data.day?.day===day.day&&Array.isArray(data.day.tasks)&&fields.every(k=>Number.isFinite(data.day[k])))day=data.day;
    }catch{notify("Iniciei com as preferências padrão.")}
  }
  function checkDate(){
    if(day.day===dayKey())return;
    if(q("#event-day").value && !editing && !q("#event-title").value)q("#event-day").value=today();
    day={...fresh(),goal:day.goal};events=[];save();sendCalendar();
    if(panel==="agenda"||panel==="wellness")renderDay();
  }
  function sendCalendar(){if(native)send("events")}
  function allTasks(){return [...day.tasks,...events.map(item=>({...item,done:!!day.calendar?.[item.id]}))]}
  function summary(){
    const rows=allTasks(),next=rows.find(x=>!x.done);
    const plan=!rows.length?"Que tal anotar a primeira tarefa?":next?
      rows.filter(x=>x.done).length+" de "+rows.length+" concluídas. Próxima tarefa: "+next.text:"Tudo feito por hoje!";
    return plan+" "+day.steps.toLocaleString("pt-BR")+" passos, "+day.minutes+" min de atividade e "+day.water+" copos de água registrados.";
  }
  function renderDay(){
    q("#day-label").textContent=new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"});
    q("#day-insight").textContent=summary();
    const list=q("#task-list");list.replaceChildren();
    allTasks().forEach(task=>{
      const row=document.createElement("label"),check=document.createElement("input"),txt=document.createElement("span");
      check.type="checkbox";check.checked=task.done;txt.textContent=task.text;
      check.onchange=()=>{
        if(task.id!=null){day.calendar??={};day.calendar[task.id]=check.checked}
        else task.done=check.checked;
        save();renderDay();if(check.checked){pose="feliz";paint()}
      };
      row.append(check,txt);
      if(task.id==null){
        const del=document.createElement("button");del.type="button";del.textContent="×";del.setAttribute("aria-label","Remover "+task.text);
        del.onclick=e=>{e.preventDefault();day.tasks=day.tasks.filter(t=>t!==task);save();renderDay()};row.append(del);
      }
      list.append(row);
    });
    q("#move-label").textContent=Math.round(day.steps/day.goal*100)+"% da meta de passos";
    q("#move-detail").textContent="Registros de hoje neste aparelho. O contador soma passos com esta tela do app ativa.";
    fields.forEach(k=>q("#"+k).value=day[k]);
    q("#step-state").textContent=tracking?"Pausar":"Ativar";
  }
  function say(who,cls,text){
    const history=conversations[who];const turn={cls,text};history.push(turn);if(history.length>60)history.shift();
    if(who===agent&&panel==="chat")renderChat();
    return turn;
  }
  function renderChat(){
    thread.replaceChildren();
    const history=conversations[agent];
    for(const item of history.length?history:[{cls:"hers",text:agent==="amber"?"Oi! Vamos organizar o seu dia?":"Oi! Sobre o que vamos conversar ou pesquisar?"}]){
      const bubble=document.createElement("div");bubble.className=item.cls;bubble.textContent=item.text;thread.append(bubble);
    }
    if(busy?.agent===agent){
      const pending=document.createElement("div");pending.className="hers";pending.textContent="Pensando…";thread.append(pending);
    }
    thread.scrollTop=thread.scrollHeight;
  }
  function paint(){
    const ai=agent==="ai",p=profiles[agent],name=names[agent];
    const covered=choosing||panel!=="home";
    phone.toggleAttribute("data-covered",covered);
    phone.dataset.direction=native?(innerWidth>innerHeight?"horizontal":"vertical"):orientation;
    phone.dataset.theme=ai?"ai":theme;
    phone.setAttribute("aria-label",choosing?"Escolha de assistente":name);
    phone.style.setProperty("--light-color",p.tint);
    phone.style.setProperty("--na-glow",p.glow/100);phone.style.setProperty("--na-scale",p.size/100);
    q(".na-app").hidden=choosing&&!confirmed;
    all(".na-app > header,.na-app > nav,.na-body").forEach(el=>el.inert=covered);
    q(".na-welcome").hidden=!choosing;q("[data-go=cancel]").hidden=!confirmed;
    q("#nix-greeting").textContent=confirmed?"Seu assistente":"Que bom te ver!";
    q("[data-go=begin] span").textContent=(confirmed?"Continuar com ":"Começar com ")+(ai?"o NIX":"a Amber");
    q(".na-brand b").textContent=name;q(".na-brand").setAttribute("aria-label",name+", trocar assistente");
    q("[data-go=choose] small").textContent=name;
    phone.toggleAttribute("data-blue",ai&&!!p.blue);
    q(".na-themes").setAttribute("aria-label","Tema de "+name);
    all("[data-palette]").forEach(b=>{
      const second=b.dataset.palette==="gold";
      b.lastChild.textContent=ai?(second?"Azul":"Lilás"):(second?"Dourado":"Rosé");
    });
    q(".na-engine span").textContent=engine;
    q(".na-face>svg").setAttribute("aria-label","Rosto de "+name);
    face.dataset.expr=pose;face.setAttribute("aria-label",name+", trocar expressão");
    q(".na-status").textContent=poses[pose]||(ai?"O que vamos descobrir?":"Vamos cuidar do seu dia?");
    q("nav").setAttribute("aria-label","Atalhos de "+name);
    q("#chat-form input").placeholder="Mensagem para "+(ai?"o NIX":"a Amber");
    q(".duo-quick").hidden=panel!=="chat";
    q("[data-do=today]").hidden=ai;q("[data-do=search]").hidden=!ai;
    q("#na-glow").value=p.glow;q("#na-size").value=p.size;
    if(q("#na-tint").value!==p.tint)q("#na-tint").value=p.tint;
    q(".na-custom").classList.toggle("custom-active",!q('[data-tint="'+p.tint+'"]'));
    for(const [prop,val] of Object.entries({persona:agent,orient:orientation,palette:ai?(p.blue?"gold":"rose"):theme,engine,pose,tint:p.tint})){
      all("[data-"+prop+"]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset[prop]===val)));
    }
    q("#hardware-state").textContent=backend?"Em uso · "+backend:hardware||"Aceleração automática no Android";
    q("#hardware-state").hidden=engine!=="Local";
    q("#model-state").textContent=engine==="Ultra"?"NVIDIA recebe as mensagens enviadas neste modo. A rotina não é anexada.":(installed||"Importe um GGUF para conversar sem internet.");
    q("#step-state").textContent=tracking?"Pausar":"Ativar";clockTick();
  }
  function show(next){
    if(panel==="voice"&&next!=="voice"&&(recording||processing))send("stopMic");
    if(next==="home")trail.length=0;
    if(panel!==next&&document.activeElement?.matches("input"))document.activeElement.blur();
    panel=next;page.hidden=panel==="home";q("#notice").hidden=true;
    all("[data-panel]").forEach(el=>el.hidden=el.dataset.panel!==panel);
    q(".na-pagebar strong").textContent=titles[panel]||"";
    if(panel==="calendar"){sendCalendar();renderEvents()}
    if(panel==="voice")renderMic();
    if(panel==="agenda"){sendCalendar();renderDay()}
    if(panel==="wellness")renderDay();
    if(panel==="chat")renderChat();
    if(panel==="engine"&&native)send("model");
    paint();
    if(!choosing)(page.hidden?face:q(".na-pagebar button")).focus({preventScroll:true});
    q(".na-content").scrollTop=0;
  }
  function back(){
    if(choosing){if(!confirmed)return false;agent=confirmed;choosing=false;show("home");return true}
    if(panel==="home")return false;
    show(trail.pop()||"home");return true;
  }
  function bounce(){if(!reduced.matches)face.animate([{translate:"0 0"},{translate:"0 -6px"},{translate:"0 0"}],{duration:440})}
  function search(text){
    if(!text){notify("Digite o assunto da pesquisa no campo de mensagem.");q("#chat-form input").focus();return}
    if(native)send("search",{text});else window.open("https://www.google.com/search?q="+encodeURIComponent(text),"_blank","noopener,noreferrer");
  }
  function ask(text){
    if(busy){notify("Aguarde a resposta em andamento.");return}
    const who=agent;
    const history=conversations[who].filter(x=>x.model===engine).slice(-6).map(x=>({role:x.cls==="mine"?"user":"assistant",content:x.text.slice(0,1200)}));
    const question=say(who,"mine",text);q("#chat-form input").value="";
    if(who==="amber"&&/resumo do dia|o que (eu )?tenho hoje|minha agenda|minhas tarefas|quantos passos/i.test(text)){
      say(who,"hers",summary());return;
    }
    if(!native){say(who,"hers","Esta é a prévia HTML. Use o aplicativo Android para conversar com o modelo.");return}
    const id=++seq;
    busy={agent:who,id,engine,question};renderChat();
    send(engine==="Ultra"?"ultra":"local",{id,agent:who,text,history});
    setTimeout(()=>{if(busy?.id===id){busy=null;say(who,"hers","Tempo de resposta excedido. Confira o motor selecionado.")}},135000);
  }
  const avatar=q("#profile img");
  avatar.onerror=()=>{avatar.hidden=true};
  avatar.onload=()=>{avatar.hidden=false};
  window.duoReceive=packet=>{
    try{receive(packet)}
    finally{if(packet.sequence&&native)send("ack",{sequence:packet.sequence})}
  };
  function receive(packet){
    if(packet.type==="route"||packet.type==="newChat"){
      if(packet.type==="newChat"){conversations[agent]=[];q("#chat-form input").value=""}
      if(!choosing){trail.length=0;show(packet.page||"chat")}return;
    }
    if(packet.type==="motion"){
      if(!reduced.matches)q(".na-face>svg").style.translate=(packet.x*10)+"px "+(packet.y*7)+"px";
      return;
    }
    if(packet.type==="clock"){clock=packet.enabled;clockTick();return}
    if(packet.type==="mic"){recording=packet.recording;processing=packet.processing;renderMic();return}
    if(packet.type==="transcript"){
      if(panel!=="voice"||choosing)return;
      recording=processing=false;
      show("chat");
      const input=q("#chat-form input");
      input.value=[input.value.trim(),packet.text].filter(Boolean).join(" ").slice(0,input.maxLength);
      notify("Revise a mensagem antes de enviar.");return;
    }
    if(packet.type==="hardware"){
      hardware=packet.htp?"Automático · NPU Hexagon v73 com alternativa em CPU":"Automático · CPU ARM64";
      paint();return;
    }
    if(packet.type==="profile"){
      avatar.hidden=true;
      avatar.removeAttribute("src");
      if(packet.photo)avatar.src="profile.jpg?rev="+Number(packet.revision);
      return;
    }
    if(packet.type==="back"){if(!back())send("minimize");return}
    if(packet.type==="events"){
      calendar=packet.items||[];events=calendar.filter(item=>!item.day||item.day===today());
      if(packet.saved!==undefined){setEditing(false);if(packet.saved)q("#event-title").value=""}
      if(panel==="calendar")renderEvents();
      if(panel==="agenda")renderDay();
      if(packet.message)notify(packet.message);
      return;
    }
    if(packet.type==="model"){installed=packet.name;backend=packet.backend||"";paint();return}
    if(packet.type==="step"){
      checkDate();tracking=packet.active;
      if(packet.delta>0){day.steps+=packet.delta;save();if(panel==="wellness"){q("#steps").value=day.steps;q("#move-label").textContent=Math.round(day.steps/day.goal*100)+"% da meta de passos"}if(panel==="agenda")q("#day-insight").textContent=summary()}
      q("#step-state").textContent=tracking?"Pausar":"Ativar";
    }
    if(packet.type==="answer"&&busy?.id===packet.id){
      const {agent:who,engine:used,question}=busy;busy=null;
      const answer=say(who,"hers",packet.text||"Não recebi uma resposta.");
      if(!packet.error)question.model=answer.model=used;
    }
    if(packet.type==="ultraReady"){engine="Ultra";save();paint()}
    if(packet.type==="ultraOff"){engine="Local";save();paint()}
    if(packet.message)notify(packet.message);
  };
  root.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    const d=b.dataset;
    if(d.persona){agent=d.persona;paint();return}
    if(d.go==="choose"){choosing=true;show("home");q("[data-persona][aria-pressed=true]").focus({preventScroll:true});return}
    if(d.go==="cancel"){back();return}
    if(d.go==="begin"){
      if(confirmed!==agent){pose="neutra";q("#chat-form input").value=""}
      confirmed=agent;choosing=false;save();show("home");bounce();sendCalendar();return;
    }
    if(d.go==="next"){const keys=Object.keys(poses);pose=keys[(keys.indexOf(pose)+1)%keys.length];paint();bounce();return}
    if(d.detail){details(d.detail,d.group);return}
    if(d.go==="home"){back();return}
    if(d.go){
      if(trail[trail.length-1]===d.go)trail.pop();else if(d.go!==panel)trail.push(panel);
      show(d.go);return;
    }
    if(d.do==="mic"){send("mic");return}
    if(d.pose){pose=d.pose;show("home");bounce();return}
    if(d.palette){if(agent==="ai")profiles.ai.blue=d.palette==="gold";else theme=d.palette}
    if(d.tint)profiles[agent].tint=d.tint;
    if(d.orient)orientation=d.orient;
    if(d.engine==="Ultra"&&native){send("key");return}
    if(d.engine)engine=d.engine;
    if(d.do==="search"){search(q("#chat-form input").value.trim());return}
    if(d.do==="today"){say("amber","hers",summary());return}
    if(d.do==="clear"){
      if(confirm("Apagar os registros de rotina deste aparelho? Os eventos da agenda serão mantidos.")){day=fresh();if(tracking)send("sensor",{enable:false});notify("Registros de rotina apagados.")}
      else return;
    }else if(d.do){send(d.do,{enable:!tracking});return}
    paint();save();
  });
  q("#chat-form").onsubmit=e=>{e.preventDefault();const value=q("#chat-form input").value.trim();if(value)ask(value)};
  q("#task-form").onsubmit=e=>{
    e.preventDefault();checkDate();const input=q("#task-form input"),text=input.value.trim();
    if(!text)return;
    day.tasks.push({text,done:false});input.value="";save();renderDay();
    q("#task-list").scrollTop=q("#task-list").scrollHeight;
  };
  q("#move-form").onsubmit=e=>{
    e.preventDefault();fields.forEach(k=>day[k]=Number(q("#"+k).value));pose="feliz";save();if(trail[trail.length-1]==="agenda")trail.pop();show("agenda");notify("Registros de hoje salvos.");
  };
  q("[data-panel=settings]").oninput=e=>{
    const p=profiles[agent];p.glow=Number(q("#na-glow").value);p.size=Number(q("#na-size").value);
    if(e.target.id==="na-tint")p.tint=e.target.value;paint();save();
  };
  all("[data-tint]").forEach(b=>b.style.setProperty("--sample",b.dataset.tint));
  root.addEventListener("keydown",e=>{if(e.key==="Escape")back()});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){checkDate();sendCalendar();clockTick()}else if(recording||processing)send("stopMic")});
  window.addEventListener("resize",()=>{if(native)paint()});
  setInterval(()=>{checkDate();clockTick()},15000);
  root.classList.toggle("device",native);
  restore();show("home");if(native)send("ready");
})();
