'use strict';
let audio,processor;
window.grgtSound=(()=>{
  const hybrid=window.noahSelected;
  const file=name=>name+release;
  const release=new URL(document.currentScript.src).search;
  const byId=id=>document.getElementById(id);
  const landing=!window.grgtInstall?.landing&&new URL(location.href).searchParams.get('sound')==='1';
  const keys=['masterLevel','engineLevel','roadLevel'];
  const defaults=[82,100,94];
  const storage='grgt.mix.v1';
  const latest=new Float32Array(40);
  let values=defaults.slice(),muted=false,loading,loaded=false,wasm,trace,previewId=0;
  let preview=false,cabin=false,failed=false,hidden=document.hidden;
  try{
    const saved=JSON.parse(localStorage.getItem(storage));
    if(saved?.values?.length===3&&saved.values.every(v=>Number.isInteger(v)&&v>=0&&v<=100)){
      values=saved.values;
      muted=saved.muted===true;
    }
  }catch{}
  window.driveMuted=muted;
  function save(){
    try{localStorage.setItem(storage,JSON.stringify({values,muted}));}catch{}
  }
  function levels(){return values.map(v=>v/100);}
  function apply(){
    keys.forEach((key,k)=>{
      const slider=byId(key),text=values[k]+'%';
      slider.value=values[k];
      slider.setAttribute('aria-valuetext',text);
      slider.style.setProperty('--level',text);
      byId(key+'Value').textContent=text;
    });
    processor?.port.postMessage({mix:levels()});
  }
  function status(){
    byId('soundLabel').textContent=muted?'オフ':failed?'再試行':'オン';
    byId('soundToggle').setAttribute('aria-pressed',String(!muted));
    byId('soundToggle').classList.toggle('off',muted);
    byId('samplePlay').setAttribute('aria-pressed',String(preview));
    byId('sampleText').textContent=preview?'停止':muted?'オンにして試聴':failed?'再試行':landing?'再生':'試聴';
  }
  function note(message=''){
    byId('soundHelp').textContent=message;
    byId('soundHelp').hidden=!message;
  }
  keys.forEach((key,k)=>{
    byId(key).oninput=event=>{
      values[k]=event.target.valueAsNumber;
      apply();save();
    };
  });
  byId('mixReset').onclick=()=>{values=defaults.slice();apply();save();};
  function sendLive(){
    if(processor&&!preview){
      if(muted||hidden)processor.port.postMessage({stop:true});
      else processor.port.postMessage(latest);
    }
  }
  // Copy only this small packet. Passing a subarray of the game heap to
  // postMessage would clone the entire WebAssembly heap on each frame.
  window.updateSound=data=>{
    if(data.length!==latest.length)return;
    latest.set(data);
    if(!muted&&!hidden)sendLive();
  };
  function readout(frame){
    const t=frame/60,at=frame*latest.length;
    const rpm=trace?Math.round(trace[at]):hybrid?0:935;
    byId('sampleProgress').style.setProperty('--progress',(100*t/16)+'%');
    byId('sampleTime').textContent='0:'+String(Math.floor(t)).padStart(2,'0');
    if(!landing)return;
    byId('sampleSpeed').textContent=trace?Math.round(trace[at+3]*3.6):0;
    byId('sampleRev').textContent=rpm;
    byId('sampleGear').textContent=hybrid?'D':trace?trace[at+4]:1;
    byId('revBand').style.setProperty('--rpm',Math.min(100,rpm/(hybrid?52:80))+'%');
    byId('sampleStage').textContent=preview?hybrid?(
      t<.48?'発進準備':t<3.6?'EV走行':t<9.74?'ハイブリッド加速':t<10.35?'アクセルオフ':
      trace[at+3]>.4?'回生ブレーキ':'停車'):(t<1.6?'アイドリング':t<9.3?'フル加速':
      t<9.68?'アクセルオフ':t<12.13?'ブレーキング':t<13.28?'後輪スキッド':t<14.3?'減速':'停車'):'メインストレート';
  }
  function stop(){
    if(!preview)return;
    preview=false;previewId++;
    processor?.port.postMessage({stop:true});
    status();readout(0);sendLive();
  }
  function fault(){
    failed=true;
    stop();
    processor?.disconnect();
    processor=null;
    note('音を再生できませんでした。接続を確認し、もう一度お試しください。');
    status();
  }
  async function download(name){
    const r=await fetch(file(name));
    if(!r.ok)throw Error('Sound data unavailable');
    return r.arrayBuffer();
  }
  async function init(ctx){
    if(!ctx.audioWorklet)throw Error('AudioWorklet unavailable');
    const [bytes]=await Promise.all([
      wasm||download('sound.wasm'),loaded||ctx.audioWorklet.addModule(file('v8.js')).then(()=>{loaded=true;})
    ]);
    wasm=bytes;
    const module=await WebAssembly.compile(bytes);
    const create=options=>new AudioWorkletNode(ctx,'grgt-v8',{numberOfInputs:0,numberOfOutputs:1,
      outputChannelCount:[2],processorOptions:{...options,mix:levels()}});
    let node;
    try{node=create({module});}
    catch(e){
      if(e.name!=='DataCloneError')throw e;
      node=create({bytes});
    }
    node.onprocessorerror=fault;
    await new Promise((resolve,reject)=>{
      const error=()=>{clearTimeout(timer);node.disconnect();reject(Error('Audio processor did not start'));};
      const timer=setTimeout(error,12000);
      node.onprocessorerror=error;
      node.port.onmessage=({data})=>{
        if(data.ready){
          if(data.ready!==latest.length){error();return;}
          clearTimeout(timer);
          node.onprocessorerror=fault;
          node.info=data;
          resolve();
        }else if(data.id===previewId&&preview){
          if(data.done)stop();else readout(data.frame);
        }
      };
      node.connect(ctx.destination);
    });
    processor=node;
    failed=false;note();apply();status();sendLive();
    return node;
  }
  async function unlock(){
    if(muted||hidden)return;
    try{
      if(!audio||audio.state==='closed'){
        audio=new AudioContext({latencyHint:'interactive'});
        loaded=false;processor=null;
      }
      // Mobile Chrome and Safari require resume() inside a user gesture.
      const resumed=audio.state==='running'?null:audio.resume();
      if(!processor&&!loading)loading=init(audio).finally(()=>{loading=null;});
      await Promise.all([resumed,loading]);
      return processor;
    }catch{fault();}
  }
  function setMuted(value){
    muted=!!value;
    window.driveMuted=muted;
    save();status();
    if(muted){stop();sendLive();}
    else{unlock();sendLive();}
  }
  async function play(){
    if(preview){stop();return;}
    if(muted){
      if(landing)setMuted(false);
      else byId('soundToggle').click();
    }
    if(muted)return;
    if(!values[0]||(!values[1]&&!values[2])){
      note('試聴するには音量を上げてください。');return;
    }
    note();
    const id=++previewId;
    preview=true;status();readout(0);
    try{
      const [node,recording]=await Promise.all([unlock(),trace||
        download(window.noahSelected?'hybrid.bin':'launch.bin').then(buffer=>new Float32Array(buffer))]);
      if(id!==previewId)return;
      if(!node||recording.length!==latest.length*60*16)throw Error('Incomplete recording');
      trace=recording;
      node.port.postMessage({play:trace,id,cabin});
    }catch{
      if(id===previewId){
        stop();note('試聴データを読み込めませんでした。もう一度お試しください。');
      }
    }
  }
  function viewpoint(inside){
    cabin=inside;
    for(const option of document.querySelectorAll('[data-listener]'))
      option.setAttribute('aria-pressed',String((option.dataset.listener==='inside')===inside));
    processor?.port.postMessage({cabin});
  }
  for(const option of document.querySelectorAll('[data-listener]'))
    option.onclick=()=>viewpoint(option.dataset.listener==='inside');
  byId('samplePlay').onclick=play;
  function hide(){
    hidden=true;
    if(landing)byId('runVideo').pause();
    stop();
    if(audio){
      processor?.port.postMessage({stop:true});
      audio.suspend().catch(()=>{});
    }
  }
  function show(){hidden=document.hidden;}
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',show);
  document.addEventListener('visibilitychange',()=>document.hidden?hide():show());
  if(landing){
    document.title=hybrid?'NOAH · ハイブリッドサウンド':'GR GT · V8 サウンド';
    byId('scene').hidden=byId('hud').hidden=byId('loading').hidden=true;
    byId('soundLanding').hidden=false;
    byId('sampleConsole').append(byId('mixPanel'));
    byId('mixOptions').open=innerHeight>850||(innerHeight>735&&innerWidth>1100);
    viewpoint(false);
    // This optional in-engine capture includes its own stereo mix.
    // Leave it out of the startup and installation downloads.
    const dialog=byId('runPlayer'),movie=byId('runVideo'),issue=byId('runIssue');
    function movieError(){
      if(!dialog.open)return;
      movie.hidden=true;
      issue.hidden=false;
      issue.textContent=navigator.onLine?
        '映像を読み込めませんでした。画面を閉じてもう一度お試しください。':
        '走行映像の再生には通信が必要です。音だけの試聴はオフラインでも楽しめます。';
    }
    movie.addEventListener('error',movieError);
    byId('watchRun').onclick=()=>{
      stop();
      issue.hidden=true;movie.hidden=false;
      dialog.showModal();
      if(!navigator.onLine){movieError();return;}
      movie.muted=muted||!values[0];
      movie.volume=values[0]/100;
      movie.src=file('grgt-v8-run.mp4');
      movie.play().catch(e=>{
        // On devices with a playback restriction, leave native Play enabled.
        if(e.name==='NotSupportedError')movieError();
      });
    };
    byId('closeRun').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
    dialog.addEventListener('close',()=>{
      movie.pause();
      movie.removeAttribute('src');
      movie.load();
    });
  }else if(!window.grgtInstall?.landing){
    const gesture=()=>{
      if(!muted&&(!processor||audio?.state!=='running')&&!failed)unlock();
    };
    for(const name of ['pointerdown','pointerup','touchend','keydown'])
      window.addEventListener(name,gesture,{passive:true});
    byId('settingsPanel').addEventListener('close',stop);
  }
  readout(0);apply();status();
  return {landing,stop,setMuted,unlock,viewpoint};
})();
