'use strict';
(()=>{
  const id=name=>document.getElementById(name);
  const release=new URL(document.currentScript.src).searchParams.get('v');
  const landing=new URL(location.href).searchParams.get('install')==='1';
  const tour=new URL(location.href).searchParams.get('map')==='motosu';
  const include=[window.fleet.car,...(tour?['motosu']:[])];
  const standalone=matchMedia('(display-mode: standalone)');
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const android=/Android/i.test(navigator.userAgent);
  const button=id('installApp'),title=id('installTitle'),status=id('installStatus'),hint=id('installHint');
  const saveButton=id('saveDrive'),saveStatus=id('saveStatus');
  let pending,installed=standalone.matches||!!navigator.standalone;
  let activeWorker,stored=false,saving=false,acknowledged=false;
  const guide=ios?'Safariで開き、共有メニューから「ホーム画面に追加」を選びます。「Webアプリとして開く」が表示されたらオンにして「追加」をタップしてください。':
    android?'Chromeで開き、右上の︙から「ホーム画面に追加」→「インストール」を選びます。アプリ内で開いている場合は、先に︙からChromeで開いてください。':
    'AndroidはChromeの︙から「ホーム画面に追加」、iPhoneはSafariの共有メニューから「ホーム画面に追加」を選びます。';
  function explain(text,show=true){
    hint.textContent=text;
    hint.hidden=!show;
    button.setAttribute('aria-expanded',String(show));
  }
  function refresh(){
    title.textContent=installed?'インストール済み':acknowledged?'インストールをリクエストしました':
      pending?'アプリをインストール':'スマホにインストール';
    status.textContent=installed?'✓':acknowledged?'':pending?'':'手順';
    button.classList.toggle('available',!!pending&&!installed);
    if(installed)explain('ホーム画面のGR GTアイコンから起動できます。',landing||!hint.hidden);
    else if(acknowledged)explain('ブラウザでインストールが完了すると、アプリ一覧から開けます。');
    else if(pending)explain('ホーム画面のアイコンから、横画面で直接ドライブを始められます。',landing);
    else explain(guide,landing||!hint.hidden);
    if(stored||installed||landing)saveButton.hidden=!activeWorker;
  }
  if(landing){
    document.title=window.fleet.name+' · インストール';
    id('installActions').append(id('installBox'));
    id('hud').hidden=id('loading').hidden=id('scene').hidden=true;
    id('installLanding').hidden=false;
    if(!window.isSecureContext||!navigator.gpu){
      id('installNote').textContent='このブラウザではギャラリーを楽しめます。走行にはWebGPU対応のChromeなどが必要です。';
    }
  }
  refresh();
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    pending=event;acknowledged=false;refresh();
  });
  window.addEventListener('appinstalled',()=>{
    installed=true;pending=null;refresh();
    saveDrive();
  });
  standalone.addEventListener?.('change',event=>{
    if(event.matches){installed=true;refresh();}
  });
  button.onclick=async()=>{
    if(installed||acknowledged||!pending){
      explain(hint.textContent,hint.hidden);
      if(!hint.hidden&&!landing)hint.scrollIntoView({block:'nearest'});
      return;
    }
    // The native install UI must be opened directly from this touch.
    const event=pending;
    pending=null;
    button.disabled=true;
    try{
      await event.prompt();
      acknowledged=(await event.userChoice).outcome==='accepted';
    }catch{acknowledged=false;}
    finally{button.disabled=false;refresh();}
    if(!acknowledged&&!installed)explain(guide);
  };
  async function request(type){
    if(!activeWorker)return false;
    const channel=new MessageChannel();
    return new Promise(resolve=>{
      const finish=result=>{
        clearTimeout(timer);channel.port1.close();resolve(result);
      };
      const timer=setTimeout(()=>finish(false),type==='save-drive'?240000:5000);
      channel.port1.onmessage=event=>{
        const current=event.data?.version?.startsWith(release+'-');
        finish(current?!!event.data.saved:null);
      };
      try{activeWorker.postMessage({type,include},[channel.port2]);}catch{finish(false);}
    });
  }
  function saveState(){
    saveButton.hidden=!activeWorker||(!landing&&!installed&&stored);
    saveButton.disabled=stored||saving;
    saveButton.firstElementChild.textContent=stored?'オフライン走行':saving?'走行データを保存中':'走行データを保存';
    saveStatus.textContent=stored?'保存済み ✓':saving?'…':tour?'約39 MB':'約28 MB';
  }
  async function saveDrive(){
    if(!activeWorker||saving||stored)return;
    saving=true;saveState();
    stored=await request('save-drive');
    saving=false;saveState();
    if(!stored){
      saveStatus.textContent='再試行';
      explain('走行データの保存に失敗しました。接続と端末の空き容量をご確認ください。');
    }
  }
  saveButton.onclick=saveDrive;
  const sw=navigator.serviceWorker;
  async function useWorker(worker){
    if(!worker)return;
    activeWorker=worker;
    const status=await request('drive-status');
    if(activeWorker!==worker)return;
    // An older worker may still be running while this one verifies its shell.
    if(status===null){activeWorker=null;return;}
    stored=status;
    saveState();
    if(installed&&!stored)saveDrive();
  }
  sw?.addEventListener('controllerchange',()=>useWorker(sw.controller));
  async function prepare(){
    if(!window.isSecureContext||!sw||location.protocol==='file:')return;
    try{
      await sw.register('./sw.js',{scope:'./',updateViaCache:'none'});
      const registration=await sw.ready;
      await useWorker(registration.active);
    }catch{
      // Embedded browsers and private sessions can disable storage.
      // Keep driving and the platform's manual installation instructions available.
    }
  }
  const ready=prepare();
  // Give the first navigation a chance to come under worker control, but
  // never hold the game hostage to service worker support or storage quota.
  const control=Promise.race([
    ready,new Promise(resolve=>setTimeout(resolve,1400))
  ]);
  window.grgtInstall={landing,control,async gameReady(){
    await ready;
    if(activeWorker&&!saving){
      stored=await request('drive-status');
      saveState();
      // When registration finished after loading the WASM, reuse the browser
      // HTTP cache for those files, verifying the build hashes.
      if(!stored)saveDrive();
    }
  }};
})();
