'use strict';
const $ = id => document.getElementById(id);
const canvas = $('scene'), body=document.body, menu=$('settingsPanel');
const params=new URLSearchParams(location.search);
const tour=window.grgtTour, fleetUI=window.fleetUI, van=window.noahSelected;
// Keep the executable and its packed shaders on the same release, even
// when an earlier visit left a copy of one resource in the HTTP cache.
const releaseQuery=new URL(document.currentScript.src).search;
const releaseFile=name=>name+releaseQuery;
window.shotID=['','studio','rear','straight','braking','sector3','skid','gravel','cockpit','cockpit-bend'].indexOf(params.get('shot')||'');
if(shotID<0)window.shotID=0;
window.shotSamples=Math.max(1,Math.min(16,Number(params.get('samples'))||2));
const shotNames=van?fleetUI.stations:['front','front34','rear','rear34','orbit','profile','top','cockpit','wheel','light','scoop','diffuser','driver','gill'];
const stages=['ガレージ','ホワイト','グラファイト'];
if(!van)stages.push('プレミア');
const initialCamera=shotNames.indexOf(params.get('view'));
window.initialDriveView=Math.max(0,['chase','hood','bumper','tv','orbit','cockpit'].indexOf(params.get('camera')));
window.initialView=initialCamera<0||initialCamera===4?1:initialCamera;
const angle=params.has('angle')?Number(params.get('angle')):NaN;
window.initialAngle=Number.isFinite(angle)?((angle%360)+360)%360:-1;
window.initialStage=van&&!params.has('stage')?2:Math.min(stages.length-1,Math.max(0,['garage','white','graphite','premiere'].indexOf(params.get('stage'))));
window.initialDoors=van?fleetUI.doors:['closed','left','right','both'].indexOf(params.get('doors'));
window.initialSpin=params.get('spin')==='1';
window.startClean=params.get('hud')==='0';
window.startStudio=params.get('mode')==='studio'||((initialCamera>=0||window.initialAngle>=0)&&!params.has('mode'));
if(window.startStudio)document.title=window.fleet.name+' · Showroom';
let active=false,studio=false,hidden=false,paused=false,quality=true;
let holdMenu=false;
let cam=0,light=0,pace=false,tilt=false,tiltSteer=0,zero=null,wake=null,toastHandle;
let touch=params.get('touch')==='1'||(params.get('touch')!=='0'&&matchMedia('(pointer:coarse)').matches);
let points=[],lastPad=[],lastTime=0;
const keys=new Set(), fingers=new Map();
const input={gas:0,brake:0,steer:0,hand:false};
const label=(id,s)=>{if($(id).textContent!==String(s))$(id).textContent=s;};
const icon=(id,key)=>$(id).querySelector('use').setAttribute('href','#'+key);
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
// Exposure belongs to the HDR scene, not a CSS filter on the canvas.
// A shared link may specify EV without writing to the visitor's preferences.
window.forceStandardRange=params.get('display')==='sdr';
const evKey='grgt.exposure.v1';
function applyExposure(value,save=false){
  const stops=Number.isFinite(value)?Math.round(clamp(value,-1.5,2)*10)/10:0;
  const text=(stops>0?'+':'')+stops.toFixed(1)+' EV';
  window.exposureGain=2**stops;
  const slider=$('exposure');
  slider.value=String(stops);
  slider.setAttribute('aria-valuetext',text);
  label('evValue',text);
  if(save){
    try{localStorage.setItem(evKey,String(stops));}catch{}
    if(params.has('ev')){
      const url=new URL(location.href);
      url.searchParams.delete('ev');
      try{history.replaceState(history.state,'',url);params.delete('ev');}catch{}
    }
  }
}
let initialEV=0;
if(params.has('ev'))initialEV=Number(params.get('ev'));
else if(!shotID)try{initialEV=Number(localStorage.getItem(evKey));}catch{}
applyExposure(initialEV);
// Reveal the unfiltered scene while adjusting. Leave the slider exactly
// under the finger, including in a scrolled landscape dialog.
let previewTimer=0;
function meterPreview(hold=false){
  clearTimeout(previewTimer);
  menu.classList.add('metering');
  if(!hold)previewTimer=setTimeout(()=>menu.classList.remove('metering'),850);
}
const meterSlider=$('exposure');
meterSlider.addEventListener('pointerdown',()=>meterPreview(true));
for(const type of ['pointerup','pointercancel','lostpointercapture']){
  window.addEventListener(type,()=>{if(menu.classList.contains('metering'))meterPreview();});
}
window.addEventListener('blur',()=>menu.classList.remove('metering'));
meterSlider.oninput=e=>{
  applyExposure(e.currentTarget.valueAsNumber,true);
  meterPreview(e.currentTarget.matches(':active'));
};
$('evReset').onclick=()=>{applyExposure(0,true);meterPreview();};
const names=['追走','ボンネット','バンパー','コースサイド','自由視点','運転席'];
const nextCamera=[5,2,3,4,0,1];
const views=van?fleetUI.views:['正面','斜め前','後ろ','斜め後ろ','自由視点','側面','上面','室内','ホイール','ヘッドライト','ボンネット','ディフューザー','運転席','フェンダーダクト'];
let backdrop=0, currentSource=-1, nextView=0;
const cameraButtons=Array.from(document.querySelectorAll('[data-cam]'));
function detailRow(show){
  $('whole').hidden=show;
  $('details').hidden=!show;
  $('detailToggle').setAttribute('aria-expanded',String(show));
  icon('detailToggle',show?'fullcar':'magnifier');
  $('detailToggle').querySelector('span').textContent=show?'全体':'細部';
  $('detailToggle').title=show?'全体を見る':'細部を拡大';
}
$('detailToggle').onclick=()=>detailRow($('details').hidden);
for(const button of cameraButtons){
  button.addEventListener('click',()=>command(23,+button.dataset.cam));
}
const weather=['晴れの朝','夕暮れ','雨上がり'];
function toast(s){
  if(shotID)return;
  clearTimeout(toastHandle);
  label('status',s);
  $('status').classList.add('visible');
  toastHandle=setTimeout(()=>$('status').classList.remove('visible'),1450);
}
function showTouch(){
  body.classList.toggle('touch',touch);
  $('touch').lastElementChild.textContent=touch?'オン':'オフ';
}
showTouch();
let preview=false;
const descriptions={
  motosu:'本栖湖から望む富士山とGR GT',
  cockpit:'運転席から見た富士スピードウェイのストレート',
  circuit:'夕方の富士スピードウェイを走るGR GT',studio:'スタジオのGR GT',premiere:'プレミア照明で撮影したGR GT',
  skyline:'富士スピードウェイから望む雪の富士山',wet:'雨上がりのホームストレート'
};
function showView(view){
  if(!Object.hasOwn(descriptions,view))return;
  if(van){
    const key={studio:'color-'+window.vehiclePaint,circuit:'speedway',skyline:'motosu',motosu:'motosu',wet:'driver',cockpit:'cockpit'}[view];
    const color=vehiclePaint&&['motosu','speedway'].includes(key)?'-'+vehiclePaint:'';
    $('cover').src=releaseFile('noah-'+key+color+'.webp');
    $('cover').alt={studio:'ノア S-Z',circuit:'富士スピードウェイを走るノア',skyline:'本栖湖とノア',motosu:'本栖湖とノア',wet:'ノアの車内',cockpit:'ノアの運転席から見たホームストレート'}[view];
  }else{
    const outside=window.vehiclePaint&&['circuit','studio','premiere','motosu'].includes(view);
    const tag=({premiere:'color',studio:'shop',circuit:'race',motosu:'lake'})[view];
    $('cover').src=releaseFile((outside?'grgt-'+tag+'-'+vehiclePaint:view)+'.webp');
    $('cover').alt=descriptions[view];
  }
  $('cover').dataset.view=view;
  for(const b of document.querySelectorAll('[data-view][aria-pressed]')){
    b.setAttribute('aria-pressed',String(b.dataset.view===view));
  }
}
// Select the start image before issuing a request, including on deep links.
if(!window.grgtSound.landing&&!window.grgtInstall.landing)showView(window.startStudio?(window.initialStage===3?'premiere':'studio'):
  tour.enabled?'motosu':window.initialDriveView===5&&innerHeight>innerWidth?'cockpit':'circuit');
if(params.get('gallery')!=='1'&&!shotID&&!window.grgtInstall?.landing){
  $('quickView').hidden=false;
  if(van||vehiclePaint){
    $('quickView').href=$('loadFleet').href;
    $('quickView').lastChild.nodeValue='車両ギャラリー';
  }
  if(!van&&window.startStudio&&window.initialStage>=2)$('quickView').href+='&stage='+params.get('stage');
  if(window.startStudio&&window.initialAngle>=0)$('quickView').href+='&angle='+window.initialAngle;
  if(window.startStudio&&params.get('doors')==='both')$('quickView').href+='&doors=both';
  if(window.startStudio&&initialCamera>=0)$('quickView').href+='&view='+shotNames[initialCamera];
}
if(tour.enabled&&!window.startStudio){
  $('loading').classList.add('tour');
  document.querySelector('#loading h1').textContent=tour.selected.name;
  label('loadState','本栖湖と白糸ノ滝の周遊マップを準備中');
}
if(window.startStudio){
  $('loading').dataset.mode='studio';
  document.querySelector('#loading h1').textContent='SHOWROOM';
  label('loadState',window.fleet.name+'を読み込んでいます');
}
for(const b of document.querySelectorAll('#previewControls button')){
  b.onclick=()=>showView(b.dataset.view);
}
function loadStep(s,w){
  if(preview)return;
  label('loadState',s);
  document.querySelector('#loading .line i').style.width=w+'%';
}
function failure(s,software=false){
  if(preview)return;
  active=false;
  preview=true;
  $('quickView').hidden=true;
  menu.close();
  $('hud').inert=true;
  $('previewControls').hidden=false;
  $('loading').classList.add('preview');
  $('loading').classList.remove('done');
  label('loadState',s);
  if((van||vehiclePaint)&&window.startStudio){
    const dest=new URL($('quickView').href);
    dest.searchParams.set('preview','1');
    location.replace(dest);
  }else if(window.startStudio){
    const forced=software||params.get('gallery')==='1';
    const loading=$('loading');
    $('previewControls').hidden=true;
    loading.classList.remove('preview');
    label('loadState','GR GTの360°ビューを準備しています');
    const bar=document.querySelector('#loading .line i');
    bar.style.width='8%';
    const launch=()=>import('./turntable.js').then(({start})=>start({
      params,shotNames,views,forced,
      progress:x=>{bar.style.width=(8+92*x)+'%';}
    })).then(()=>{
      loading.classList.add('done');
      loading.inert=true;
    }).catch(()=>{
      loading.classList.add('preview');
      $('previewControls').hidden=false;
      $('showSpin').hidden=true;
      $('retry').href=location.href;
      label('retry','再読み込み');
      label('loadState','360°ビューを読み込めなかったため、静止画を表示しています。');
    });
    launch();
  }
}
const unavailable='この環境では画像を表示しています。走行にはWebGPU対応のChromeをご利用ください。';
const loadError='ゲームを読み込めませんでした。接続を確認して再度お試しください。';
if(params.get('gallery')==='1'){
  failure('ゲーム内ギャラリー');
}else{
  $('retry').href=location.href;
  label('retry','もう一度試す');
}
window.Module={
  canvas,
  locateFile:(path,prefix)=>(prefix||'')+releaseFile(path),
  setStatus(s){
    if(!navigator.gpu)return;
    const match=s.match(/(\d+)\s*\/\s*(\d+)/);
    if(match)loadStep('車両とコースを読み込み中',5+Math.min(1,+match[1]/+match[2])*67);
  },
  onRuntimeInitialized(){loadStep('ライティングと描画を準備中',79);},
  onAbort(){failure('起動に失敗しました。ブラウザを更新して再度お試しください。');},
  printErr(s){
    if(/^(WebGPU|Device lost|Device|Adapter):/.test(s))failure(unavailable);
    console.error(s);
  }
};
window.reveal=()=>{
  if(active||preview)return;
  active=true;
  $('hud').inert=false;
  $('loading').classList.add('done');
  window.grgtInstall?.gameReady();
};
function command(id,a=0,b=0){
  if(!window.running||!Module._command)return;
  if([1,5,11,13,20].includes(id)||id===2&&!studio&&nextCamera[cam]===4)resetInput();
  Module._command(id,a,b);
  if(id===21){
    window.grgtSound.setMuted(!window.driveMuted);
    if(!menu.open)toast(window.driveMuted?'サウンド オフ':'サウンド オン');
  }
  if(id===2&&tour.vista)toast('運転に戻ります');
  else if(id===2)toast(studio?views[nextView]:names[nextCamera[cam]]);
  if(id===29&&!studio)toast(names[a]);
  if(id===3||id===22)toast(studio?stages[(backdrop+1)%stages.length]:weather[(light+1)%3]);
  if(id===4)toast(quality?'パフォーマンス · 60 FPS 目標':'Ultra · 最高画質');
  if(id===5){toast(studio||tour.vista?'初期視点に戻しました':'走行位置をリセットしました');if(studio)detailRow(false);}
  if(id===12)toast(pace?'手動走行':'自動走行');
  if(id===20||id===5)holdMenu=false;
  if(id===11||id===20||id===5)menu.close();
  if(id===11){hidden=!hidden;body.classList.toggle('hide',hidden);}
}
function resetInput(){
  keys.clear();fingers.clear();
  Object.assign(input,{gas:0,brake:0,steer:0,hand:false});
  for(const release of releaseControls)release();
  releaseSteering();
  for(const s of ['throttle','brake'])$(s).style.removeProperty('--pressure');
  $('hand').classList.remove('active');
  if(window.running)Module._pedals?.(0,0,0,0);
}
function showMenu(){
  resetInput();holdMenu=!studio&&!paused;
  menu.classList.remove('metering');
  if(holdMenu)command(13);
  window.grgtSound.viewpoint(!studio&&cam===5);
  menu.showModal();menu.scrollTop=0;
}
menu.onclose=()=>{if(holdMenu)command(13);holdMenu=false;};
function driverView(){
  if(studio)return;
  command(29,cam===5?0:5);
  if(menu.open)menu.close();
}
$('driveView').onclick=driverView;
$('menuOpen').onclick=showMenu;
$('menuClose').onclick=()=>menu.close();
menu.onclick=e=>{if(e.target===menu&&e.clientX<menu.getBoundingClientRect().left)menu.close();};
document.querySelectorAll('[data-act]').forEach(el=>el.onclick=()=>{
  command(Number(el.dataset.act));
});
$('touch').onclick=()=>{touch=!touch;showTouch();resetInput();};
$('screen').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else{
      await document.documentElement.requestFullscreen({navigationUI:'hide'});
      try{await screen.orientation.lock('landscape');}catch{}
    }
  }catch{toast('全画面に変更できませんでした');}
};
async function setWake(){
  try{
    if(!navigator.wakeLock)throw new Error();
    wake=await navigator.wakeLock.request('screen');
    $('wake').lastElementChild.textContent='オン';
    wake.addEventListener('release',()=>{wake=null;$('wake').lastElementChild.textContent='オフ';});
  }catch{$('wake').lastElementChild.textContent='使用不可';}
}
$('wake').onclick=()=>wake?wake.release():setWake();
$('tilt').onclick=async()=>{
  try{
    if(!window.DeviceOrientationEvent)throw new Error();
    if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')throw new Error();
    tilt=!tilt;zero=null;tiltSteer=0;
    $('tilt').lastElementChild.textContent=tilt?'オン':'オフ';
  }catch{$('tilt').lastElementChild.textContent='使用不可';}
};
window.addEventListener('deviceorientation',e=>{
  if(!tilt||e.gamma==null||e.beta==null)return;
  const direction=screen.orientation?.angle||0;
  const value=direction===90?e.beta:direction===270?-e.beta:e.gamma;
  if(zero===null)zero=value;
  tiltSteer=clamp((value-zero)/29,-1,1);
});
const bindings={Tab:1,KeyC:2,KeyL:3,KeyG:4,KeyR:5,KeyQ:6,KeyE:7,KeyB:8,KeyT:9,KeyM:10,
  KeyH:11,KeyN:12,KeyP:13,Digit1:14,Digit2:15,Digit3:16,Digit4:17,Home:20,KeyV:21};
window.addEventListener('keydown',e=>{
  if(!active||e.ctrlKey||e.altKey||e.metaKey||menu.open||tour.open)return;
  if(tour.enabled&&!studio&&!e.repeat&&tour.key(e.code)){e.preventDefault();return;}
  if(e.code==='Escape'){showMenu();return;}
  if(e.code==='KeyF'&&!e.repeat){driverView();return;}
  if(e.code in bindings||e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault();
  keys.add(e.code);
  if(!e.repeat&&bindings[e.code])command(bindings[e.code]);
  if(!e.repeat&&studio){
    const local={KeyO:24,KeyI:25,KeyU:26};
    if(van)Object.assign(local,{BracketLeft:32,BracketRight:33,Backslash:34,KeyX:36});
    if(local[e.code])command(local[e.code]);
    if(/^Digit[5-9]$/.test(e.code))command(23,Number(e.code.slice(-1)));
    if(e.code==='Equal'||e.code==='NumpadAdd')command(19,-.16);
    if(e.code==='Minus'||e.code==='NumpadSubtract')command(19,.16);
  }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){resetInput();if(active&&!paused&&!studio&&!menu.open)command(13);}
});
// Each control owns one pointer. Lifting a pedal must not recenter the steering.
const releaseControls=[];
function dragControl(id,move,release){
  const el=$(id);
  let owner=null;
  function finish(event){
    if(owner===null||event&&event.pointerId!==owner)return;
    const pointer=owner;
    owner=null;
    if(el.hasPointerCapture(pointer))el.releasePointerCapture(pointer);
    el.classList.remove('held');
    release(el);
  }
  releaseControls.push(finish);
  el.onpointerdown=e=>{
    if(owner!==null||e.button!==0)return;
    e.preventDefault();
    owner=e.pointerId;
    el.setPointerCapture(owner);
    el.classList.add('held');
    move(e,el,el.getBoundingClientRect(),true);
  };
  el.onpointermove=e=>{
    if(owner!==e.pointerId)return;
    const rect=el.getBoundingClientRect(),samples=e.getCoalescedEvents?.();
    if(samples?.length)for(const point of samples)move(point,el,rect,false);
    else move(e,el,rect,false);
  };
  el.onlostpointercapture=el.onpointerup=el.onpointercancel=finish;
  el.oncontextmenu=e=>e.preventDefault();
}
const wheel=$('steer'),ring=$('wheelRing'),slider=$('steerSlider'),indicator=slider.querySelector('i');
const styleKey='grgt.steering.v1',lockDegrees=135;
let useSlider=false,dragging=false,lastDegrees=NaN;
try{useSlider=localStorage.getItem(styleKey)==='slider';}catch{}
function steeringStyle(){
  body.classList.toggle('sliderSteering',useSlider);
  $('steeringStyle').lastElementChild.textContent=useSlider?'スライダー':'ハンドル';
}
steeringStyle();
$('steeringStyle').onclick=()=>{
  resetInput();
  useSlider=!useSlider;lastDegrees=NaN;paintSteering(0);
  steeringStyle();
  touch=true;showTouch();
  try{localStorage.setItem(styleKey,useSlider?'slider':'wheel');}catch{}
};
function paintSteering(value){
  const angle=Math.round(clamp(value,-1,1)*lockDegrees*10)/10;
  if(angle===lastDegrees)return;
  lastDegrees=angle;
  ring.style.transform='rotate('+angle+'deg)';
  indicator.style.left=(50+angle/lockDegrees*36.2)+'%';
  const control=useSlider?slider:wheel;
  control.setAttribute('aria-valuenow',String(Math.round(angle)));
  control.setAttribute('aria-valuetext',Math.round(angle)===0?'中央':(angle>0?'右':'左')+Math.abs(Math.round(angle))+'度');
}
function steer(value){
  dragging=true;
  input.steer=clamp(value,-1,1);
  paintSteering(input.steer);
}
function releaseSteering(){
  dragging=false;input.steer=0;paintSteering(0);
}
let prevRim=null,centerDrag=false,startX=0;
dragControl('steer',(e,el,r,start)=>{
  const x=(e.clientX-r.left)*2/r.width-1,y=(e.clientY-r.top)*2/r.height-1;
  const radius=Math.hypot(x,y);
  if(start){
    // Grab anywhere on the rim without jumping to the angle of the finger.
    startX=x;centerDrag=radius<.36;prevRim=null;
    steer(0);
  }
  if(centerDrag)return steer((x-startX)/.86);
  if(radius<.23){prevRim=null;return;}
  if(prevRim){
    // The signed turn between successive radial vectors crosses ±π smoothly.
    const cross=prevRim.x*y-prevRim.y*x,dot=prevRim.x*x+prevRim.y*y;
    const delta=Math.atan2(cross,dot);
    // A stroke straight through the hub has no unambiguous rotation.
    const chord=Math.hypot(x-prevRim.x,y-prevRim.y);
    if(dot>=0||Math.abs(cross)>.23*chord)steer(input.steer+delta*180/Math.PI/lockDegrees);
  }
  prevRim={x,y};
},releaseSteering);
dragControl('steerSlider',(e,el,r)=>steer((e.clientX-r.left-r.width*.5)/(r.width*.392)),releaseSteering);
dragControl('hand',(e,el)=>{input.hand=true;el.classList.add('active');},el=>{input.hand=false;el.classList.remove('active');});
for(const id of ['throttle','brake']){
  const name=id==='throttle'?'gas':'brake';
  dragControl(id,(e,el,r)=>{
    const f=clamp((r.bottom-e.clientY)/r.height*1.38+.09);
    input[name]=f;el.style.setProperty('--pressure',(f*100)+'%');
  },el=>{input[name]=0;el.style.removeProperty('--pressure');});
}
window.addEventListener('orientationchange',resetInput);
window.addEventListener('pagehide',resetInput);
function pinch(){
  const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y);
}
let tap=null;
canvas.onpointerdown=e=>{
  tap=hidden&&fingers.size===0?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
  if(!hidden&&!studio&&cam!==4&&!tour.vista)return;
  canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
};
canvas.onpointermove=e=>{
  const last=fingers.get(e.pointerId);
  if(!last)return;
  if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>6)tap=null;
  if(!studio&&cam!==4&&!tour.vista)return;
  const two=fingers.size===2,old=two?pinch():0;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(two)command(19,Math.log(Math.max(5,old)/Math.max(5,pinch())));
  if(studio&&(two||e.buttons===2||e.shiftKey)){
    const scale=two?1:2;
    command(27,scale*(e.clientX-last.x)/innerWidth,scale*(last.y-e.clientY)/innerHeight);
  }else if(two)return;
  else command(18,(last.x-e.clientX)*5/innerWidth,(e.clientY-last.y)*2/innerHeight);
};
canvas.onpointerup=e=>{
  if(hidden&&tap&&tap.id===e.pointerId)command(11);
  tap=null;
};
canvas.onlostpointercapture=e=>fingers.delete(e.pointerId);
canvas.onwheel=e=>{if(studio||cam===4||tour.vista)command(19,clamp(.001*e.deltaY,-.25,.25));};
canvas.oncontextmenu=e=>e.preventDefault();
window.pollControls=()=>{
  if(tour.open||tour.vista){Module._pedals(0,0,0,0);return;}
  const key=(a,b)=>Number(keys.has(a)||keys.has(b));
  let steer=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+input.steer+(tilt?tiltSteer:0);
  let gas=Math.max(input.gas,key('KeyW','ArrowUp'));
  let brake=Math.max(input.brake,key('KeyS','ArrowDown'));
  let hand=keys.has('Space')||input.hand;
  const gp=navigator.getGamepads?.()?.find?.(p=>p&&p.connected);
  if(gp){
    const axis=gp.axes[0]||0;
    if(Math.abs(axis)>.084)steer+=axis;
    gas=Math.max(gas,gp.buttons[7]?.value||0);
    brake=Math.max(brake,gp.buttons[6]?.value||0);
    hand=hand||gp.buttons[0]?.pressed;
    for(const [j,cmd] of [[4,6],[5,7],[3,2],[1,5],[9,13],[8,1],[2,3]]){
      const down=!!gp.buttons[j]?.pressed;
      if(down&&!lastPad[j])command(cmd);
      lastPad[j]=down;
    }
  }
  if(!dragging&&!pace&&touch)paintSteering(steer);
  Module._pedals(clamp(steer,-1,1),gas,brake,Number(hand));
};
function toMap(t,d){
  const a=points[t];
  const b=points[(t+1)%4563];
  return [a[0]+(b[1]-a[1])*d,a[1]-(b[0]-a[0])*d];
}
window.attachMap=data=>{
  loadStep('最初のフレームを描画しています',93);
  if(tour.enabled)return tour.attach(data);
  const heading=Math.atan2(data[9]-data[1],data[8]-data[0]);
  const co=Math.cos(heading),si=Math.sin(heading);
  for(let i=0;i<4563;i++){
    const x=data[i*8]-data[0],z=data[i*8+1]-data[1];
    points.push([19+(x*co+z*si)*.142,24+(x*si-z*co)*.142]);
  }
  let main=[],pit=[];
  for(let k=0;k<4563;k+=8){
    main.push(points[k]);
    if(k>=200&&k<=1498)pit.push(toMap(k,-data[k*8+6]));
  }
  const path=pts=>'M'+pts.map(p=>p.map(a=>a.toFixed(2)).join(' ')).join('L');
  for(const id of ['route','routeBase'])$(id).setAttribute('d',path(main)+'Z');
  $('pitPath').setAttribute('d',path(pit));
  $('line').setAttribute('d',path([toMap(822,-39),toMap(822,39)]));
};
const sectors=[[1480,'Main Straight'],[1635,'TGR Corner'],[1880,'Turn 2'],[2200,'Coca-Cola Corner'],
 [2660,'100R'],[2975,'ADVAN Corner'],[3510,'300R'],[3800,'Dunlop Corner'],[4050,'2317 Corner'],
 [4310,'GR GT Corner'],[4564,'Panasonic Automotive']];
function timer(s){
  const ms=Math.round(s*1000);
  return Math.floor(ms/60000)+':'+(ms%60000/1000).toFixed(3).padStart(6,'0');
}
const ticks=[];
for(let i=0;i<32;i++){
  const node=document.createElementNS('http://www.w3.org/2000/svg','path');
  node.setAttribute('d','M'+(i*8+3)+' 1h6l-3 10H'+(i*8)+'Z');
  $('revTicks').append(node);ticks.push(node);
}
const toggle=(id,v)=>label(id,v?'オン':'オフ');
window.dashboard=d=>{
  studio=!!d[13];quality=!!d[14];cam=studio?d[29]:d[15];light=d[16];pace=!!d[21];
  paused=!!d[22];hidden=!d[20];
  body.classList.toggle('studio',studio);body.classList.toggle('hide',hidden);
  body.classList.toggle('orbit',!studio&&cam===4);
  const driver=!studio&&cam===5;
  body.classList.toggle('cockpit',driver);
  if(!studio){
    $('driveView').setAttribute('aria-pressed',String(driver));
    $('driveView').lastElementChild.textContent=driver?'オン':'オフ';
    $('cameraCycle').setAttribute('aria-label','視点切替　現在は'+names[cam]+'、次は'+names[nextCamera[cam]]);
    if(pace&&!dragging&&touch&&Number.isFinite(d[50]))paintSteering(d[50]*180/Math.PI/lockDegrees);
  }
  if(!tour.enabled||studio){
  label('venue',studio?'SHOWROOM':'FUJI SPEEDWAY');
  label('place',studio?views[cam]:sectors.find(p=>d[8]<p[0])?.[1]||'Main Straight');
  }
  if(tour.enabled)tour.update(d);
  $('mode').querySelector('span').textContent=studio?'走行':'Studio';
  icon('mode',studio?'drive':'studio');icon('weather',['sun','sunset','cloud'][light]);icon('pauseButton',paused?'play':'pause');
  $('paused').hidden=!paused||studio;
  document.querySelector('nav .quality').textContent=quality?'Ultra':'60 FPS';
  label('speed',Math.round(d[0]));
  fleetUI.reflect(d);
  if(van){
    label('gear',d[66]?'B':'D');
    label('trans',d[64]<-1?'CHG':d[65]?'HEV':'EV');
    $('trans').classList.toggle('recovery',d[64]<-1);
    $('trans').classList.toggle('electric',!d[65]&&d[64]>=-1);
    $('gauge').title='駆動用電池 '+Math.round(d[63]*100)+'%   '+d[64].toFixed(1)+' kW';
  }else{label('gear',d[1]);label('trans',d[17]?'MT':'AT');}
  label('time',timer(d[3]));label('lap','LAP '+String(d[4]+1).padStart(2,'0'));
  label('best',d[32]?'BEST  '+timer(d[32]):pace?'AUTODRIVE':'');
  document.querySelectorAll('.splits span').forEach((el,i)=>{
    el.classList.toggle('current',i===d[30]);
    let t=d[5+i]||d[38+i];
    el.querySelector('i').textContent=t?t.toFixed(2):'—';
  });
  label('rpm',Math.round(d[2])+' RPM');
  $('abs').classList.toggle('off',!d[18]);$('tcs').classList.toggle('off',!d[19]);
  $('inPit').hidden=!d[36];
  $('inPit').classList.toggle('fast',d[0]>60.05);
  const tickCount=Math.round(d[2]/244);
  if(van){
    const regen=Math.round(clamp(-d[64]/23)*8);
    const drive=Math.round(clamp(d[10]*.58+Math.max(0,d[64])*.012+d[2]/29000)*24);
    ticks.forEach((node,i)=>node.setAttribute('fill',i<8?i>=8-regen?'#53e9bd':'#60dbad4b':
      i<8+drive?i>26?'#ffd086':d[65]?'#fff':'#83d8ff':'#ffffff55'));
    $('revStrip').setAttribute('aria-label','回生と駆動出力');
  }else ticks.forEach((node,i)=>node.setAttribute('fill',i<tickCount?(i>26?'#ff2845':'#fafbfc'):'#ffffff55'));
  const s=Math.floor(d[8]);
  if(points.length){
    const [x,y]=toMap(s,-d[9]),next=points[(s+4)%points.length];
    const deg=Math.atan2(next[1]-points[s][1],next[0]-points[s][0])*180/Math.PI+90;
    $('pin').setAttribute('transform','translate('+x+' '+y+')rotate('+deg+')');
  }
  if(studio){
    backdrop=d[41]; nextView=d[49];
    if(currentSource!==d[45])detailRow(d[45]>=7);
    currentSource=d[45];
    label('stageName',stages[backdrop]);
    body.classList.toggle('highKey',backdrop===1);
    for(const button of cameraButtons){
      const chosen=cam===Number(button.dataset.cam);
      button.classList.toggle('active',chosen);
      button.setAttribute('aria-pressed',String(chosen));
    }
    for(let i=0;i<3;i++){
      const b=document.querySelector('[data-act="'+(24+i)+'"]');
      b.setAttribute('aria-pressed',String(!!d[42+i]));
    }
  }else{
    currentSource=-1;
    body.classList.remove('highKey');
  }
  toggle('absLabel',d[18]);toggle('tcsLabel',d[19]);toggle('autoLabel',pace);
  label('qualityLabel',quality?'Ultra · 最高画質':'軽量 · 60 FPS');
  label('lightLabel',studio?stages[backdrop]:weather[light]);label('gearLabel',van?(d[66]?'B · 強い減速':'D · 通常'):d[17]?'手動':'自動');
  label('hardware','WebGPU  /  '+canvas.width+' × '+canvas.height+'  /  '+d[37].toFixed(1)+' fps  /  '+(window.displayProfile||'sRGB'));
  window.lastFrame=Array.from(d);
};

async function startEngine(){
  if(preview)return;
  if(!window.isSecureContext||!navigator.gpu)return failure(unavailable);
  try{
    const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
    if(!adapter)return failure(unavailable);
    // CPU backends can advertise WebGPU and still take minutes for one
    // frame. On those devices start the lightweight showroom immediately.
    const cpu=adapter.info?.isFallbackAdapter===true||adapter.isFallbackAdapter===true||
      /swiftshader|llvmpipe|lavapipe/i.test(adapter.info?.architecture||'');
    if(cpu&&window.startStudio&&!shotID&&params.get('gpu')!=='1'&&
       !params.has('ev')&&!params.has('doors')&&(!params.has('stage')||window.initialStage>=2)){
      return failure('360°ビューを開きます',true);
    }
  }catch{return failure(unavailable);}
  await window.grgtInstall?.control;
  try{
    await window.fleet.prepare(Module,loadStep);
  }catch(e){
    console.error(e);return failure('車両を準備できませんでした。通信環境とブラウザのバージョンをご確認ください。');
  }
  if(tour.enabled){
    try{await tour.prepare(Module,loadStep);}catch(e){
      console.error(e);return failure('周遊マップを読み込めませんでした。通信環境とChromeのバージョンをご確認ください。');
    }
  }
  const engine=document.createElement('script');
  engine.src=releaseFile('engine.js');
  engine.onerror=()=>failure(loadError);
  window.addEventListener('unhandledrejection',event=>{
    if(!active&&/engine\.(data|wasm)|network|failed to fetch/i.test(String(event.reason)))failure(loadError);
  });
  document.body.appendChild(engine);
}
if(tour.enabled)tour.connect(command,resetInput);
if(!window.grgtInstall?.landing&&!window.grgtSound.landing)startEngine();
