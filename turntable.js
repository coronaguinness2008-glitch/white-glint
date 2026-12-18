// Native studio renderings for browsers without WebGPU. Only a few decoded
// frames live at once, including on high-DPI phones.
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const action = (id,name,label) =>
  '<button id="'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(name)+'</button>';

async function load(progress) {
  const response=await fetch('turntable.data');
  if(!response.ok)throw new Error('HTTP '+response.status);
  const size=Number(response.headers.get('content-length'));
  let blob;
  if(response.body&&size>0) {
    const reader=response.body.getReader(),chunks=[];
    let total=0;
    for(;;) {
      const {done,value}=await reader.read();
      if(done)break;
      chunks.push(value);
      total+=value.length;
      progress(Math.min(.97,total/size));
    }
    blob=new Blob(chunks);
  } else blob=await response.blob();
  const head=new DataView(await blob.slice(0,4).arrayBuffer()).getUint32(0,true)+4;
  if(head>8192||head>=blob.size)throw new Error('Invalid frame table');
  const m=JSON.parse(await blob.slice(4,head).text());
  if(m.version!==1||m.spin%4!==0||m.spin<8||m.spin>240||
     m.spin+m.details.length!==m.sizes.length||m.width*m.height>10000000)
    throw new Error('Invalid turntable');
  let offset=head;
  const files=m.sizes.map(n=>{
    if(!Number.isSafeInteger(n)||n<32)throw new Error('Missing frame');
    const image=blob.slice(offset,offset+n,'image/webp');
    offset+=n;
    return image;
  });
  if(offset!==blob.size)throw new Error('Incomplete turntable');
  progress(1);
  return {m,files};
}

export async function start({params,shotNames,views,forced,progress}) {
  const {m,files}=await load(progress);
  const wrap=i=>((i%m.spin)+m.spin)%m.spin;
  const angles={front:0,front34:41.25,profile:90,rear34:142.5,rear:180};
  const frameAt=angle=>wrap(Math.round(angle*m.spin/360));
  const rotationCount=m.spin;
  const groupNames=[['front','front34','profile','rear34','rear','top','doors'],
                    ['cockpit','driver','wheel','gill','light','scoop','diffuser']];
  const title=key=>key==='doors'?'ドア開':views[shotNames.indexOf(key)];
  const picker=i=>groupNames[i].map(key=>
    '<button data-pose="'+key+'" aria-pressed="false">'+title(key)+'</button>').join('');
  const initial=params.get('view');
  const pose=groupNames.flat().includes(initial)?initial:
    params.get('doors')==='both'?'doors':'front34';
  const frameFor=key=>Object.hasOwn(angles,key)?frameAt(angles[key]):m.spin+m.details.indexOf(key);
  if(!groupNames.flat().every(k=>Object.hasOwn(angles,k)||m.details.includes(k)))
    throw new Error('Missing camera');

  const root=document.createElement('section');
  root.id='stillStudio';
  root.lang='ja';
  root.setAttribute('aria-label','GR GT 360°ビュー');
  root.innerHTML='<canvas aria-label="左右にドラッグして回転。ピンチまたはホイールで拡大" tabindex="0"></canvas>'+
    '<div id="stillHud"><header><div class="stillId">'+
    '<div class="badge" aria-label="GR GT"><b>G</b><b>R</b><i>GT</i></div>'+
    '<span>360° <b>画像ビュー</b></span></div><div class="stillBar" id="stillTools">'+
    action('stillPlay','play','自動回転')+action('stillZoom','magnifier','拡大')+
    action('stillReset','reset','リセット')+action('stillFull','fullscreen','全画面')+
    action('stillHide','hide','表示を隠す')+
    '<a id="stillBack" href="?gallery=1" title="画像一覧に戻る">一覧</a></div></header>'+
    '<div class="stillFoot"><div id="turnGuide">'+
    '<span id="stillAngle"></span><input type="range" id="turnTrack" min="0" step="1" max="'+(m.spin-1)+'" aria-label="車体の角度">'+
    '<span id="stillHelp">左右にドラッグ</span></div>'+
    '<div id="stillViews" class="stillBar"><div id="stillWhole">'+picker(0)+'</div>'+
    '<div id="stillParts" hidden>'+picker(1)+'</div>'+
    '<button id="stillMore" aria-expanded="false" aria-controls="stillParts"></button></div></div></div>';
  const $=key=>root.querySelector('#'+key);
  const stage=root.querySelector('canvas');
  const ctx=stage.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('No canvas');
  const buttons=Array.from(root.querySelectorAll('button[data-pose]'));
  if(forced&&navigator.gpu){
    $('stillBack').href='?mode=studio';
    $('stillBack').textContent='3D';
    $('stillBack').title='WebGPUで開く';
  }
  if(!document.fullscreenEnabled)$('stillFull').hidden=true;
  const cache=new Map();
  const pending=new Map(),failed=new Set();
  const adjacent=(a,b)=>Math.min(Math.abs(a-b),rotationCount-Math.abs(a-b));
  let position=frameAt(angles.front34);
  let wanted=frameFor(pose),shown=-1;
  let zoom=1,dx=0,dy=0,playing=false;
  let last=0,timer=0;
  let imageWidth=0,imageHeight=0;
  const touches=new Map();
  function retain(k) {
    return k===shown||k===wanted||(wanted<m.spin&&k<m.spin&&adjacent(k,wanted)<=2);
  }
  function prune() {
    for(const [k,img] of cache)if(!retain(k)){
      img.close?.();
      cache.delete(k);
    }
  }
  async function decode(k) {
    const file=files[k];
    if(typeof createImageBitmap==='function'){
      try{return await createImageBitmap(file);}catch{/* use an image element */}
    }
    const url=URL.createObjectURL(file);
    const img=new Image();
    try{
      img.src=url;
      await img.decode();
      return img;
    }finally{URL.revokeObjectURL(url);}
  }
  function render() {
    const image=cache.get(shown);
    if(!image)return;
    const w=stage.width,h=stage.height;
    const detail=shown>=m.spin;
    // Extend only the background into wide side margins. The body keeps
    // its optical aspect ratio at every device size and magnification.
    const scale=zoom*Math.min(w/m.width*(detail?1:1.024),h/m.height);
    imageWidth=m.width*scale;
    imageHeight=m.height*scale;
    const gapX=(w-imageWidth)*.5,gapY=(h-imageHeight)*.5;
    dx=clamp(dx,Math.min(0,gapX),Math.max(0,-gapX));
    dy=clamp(dy,Math.min(0,gapY),Math.max(0,-gapY));
    const x=gapX+dx,y=gapY+dy;
    ctx.fillStyle='#090c12';
    ctx.fillRect(0,0,w,h);
    if(!detail&&gapX>0){
      ctx.drawImage(image,0,0,1,m.height,0,y,gapX+1,imageHeight);
      ctx.drawImage(image,m.width-1,0,1,m.height,w-gapX-1,y,gapX+1,imageHeight);
    }
    ctx.drawImage(image,x,y,imageWidth,imageHeight);
    if(gapY>0){
      const g=ctx.createLinearGradient(0,y+imageHeight*.91,0,y+imageHeight);
      g.addColorStop(0,'rgba(9,12,18,0)');
      g.addColorStop(1,'#090c12');
      if(!detail){
        ctx.fillStyle=g;
        ctx.fillRect(0,y+imageHeight*.91,w,imageHeight*.09+1);
      }
    }
    root.dataset.frame=String(shown);
    root.dataset.zoom=zoom.toFixed(3);
  }
  function refresh() {
    if(!cache.has(wanted)||shown===wanted)return;
    shown=wanted;
    render();
    prune();
    const whole=shown<m.spin;
    $('turnGuide').hidden=!whole;
    for(const b of buttons)b.setAttribute('aria-pressed',String(frameFor(b.dataset.pose)===shown));
    if(whole){
      const degrees=Math.round(shown*360/m.spin)+'°';
      $('stillAngle').textContent=degrees;
      $('turnTrack').value=shown;
      $('turnTrack').setAttribute('aria-valuetext',degrees);
      root.dataset.pose='spin';
    }else root.dataset.pose=m.details[shown-m.spin];
    stage.classList.toggle('canPan',!whole||zoom>1.01);
  }
  function fetchFrame(k) {
    if(cache.has(k)||pending.has(k)||failed.has(k)||pending.size>=3)return;
    const job=decode(k).then(image=>{
      if(retain(k))cache.set(k,image);
      else image.close?.();
    }).catch(()=>{
      failed.add(k);
      if(wanted===k){
        play(false);
        wanted=shown;
        $('stillHelp').textContent='画像の読み込みに失敗しました';
      }
    }).finally(()=>{
      pending.delete(k);
      refresh();
      warm();
    });
    pending.set(k,job);
  }
  function warm() {
    if(!cache.has(wanted)){
      fetchFrame(wanted);
      return;
    }
    if(wanted<m.spin)for(const delta of [1,-1,2,-2])fetchFrame(wrap(wanted+delta));
  }
  function request(k) {
    if(failed.has(k)){
      play(false);
      $('stillHelp').textContent='別の角度をお試しください';
      return;
    }
    wanted=k;
    if(k<m.spin)position=k;
    refresh();
    warm();
  }
  function resize() {
    const dpr=Math.min(2.5,devicePixelRatio||1,3072/Math.max(innerWidth,innerHeight));
    stage.width=Math.max(1,Math.round(innerWidth*dpr));
    stage.height=Math.max(1,Math.round(innerHeight*dpr));
    ctx.imageSmoothingQuality='high';
    render();
  }
  function group(details) {
    $('stillParts').hidden=!details;
    $('stillWhole').hidden=details;
    $('stillMore').setAttribute('aria-expanded',String(details));
    $('stillMore').innerHTML=details?icon('fullcar')+'全体':icon('magnifier')+'細部';
  }
  function tick(t){
    if(!playing)return;
    if(t-last>=1000*10.5/m.spin&&shown===wanted){
      request(wrap(position+1));
      last=t;
    }
    timer=requestAnimationFrame(tick);
  }
  function play(on){
    playing=on;
    cancelAnimationFrame(timer);
    $('stillPlay').innerHTML=icon(on?'pause':'play');
    $('stillPlay').setAttribute('aria-pressed',String(on));
    if(on){
      if(wanted>=m.spin){
        group(false);
        resetZoom();
        request(position);
      }
      timer=requestAnimationFrame(tick);
    }
  }
  function resetZoom(){
    zoom=1; dx=dy=0;
    render();
    stage.classList.remove('canPan');
    $('stillZoom').setAttribute('aria-pressed','false');
  }
  function select(key){
    play(false);
    resetZoom();
    group(groupNames[1].includes(key));
    request(frameFor(key));
  }
  function showButtons(show){
    $('stillHud').hidden=!show;
    if(!show)stage.focus({preventScroll:true});
  }
  function magnify(to,x=innerWidth/2,y=innerHeight/2) {
    play(false);
    const old=zoom;
    zoom=clamp(to,1,4.5);
    const f=zoom/old,pixel=stage.width/innerWidth;
    dx=dx*f+(1-f)*(x-innerWidth/2)*pixel;
    dy=dy*f+(1-f)*(y-innerHeight/2)*pixel;
    render();
    stage.classList.toggle('canPan',zoom>1.01);
    $('stillZoom').setAttribute('aria-pressed',String(zoom>1.01));
  }
  for(const b of buttons)b.onclick=()=>select(b.dataset.pose);
  $('stillMore').onclick=()=>group($('stillParts').hidden);
  $('stillReset').onclick=()=>select('front34');
  $('stillFull').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{/* A browser may restrict fullscreen in an embedded player. */}
  };
  $('stillHide').onclick=()=>showButtons(false);
  $('stillZoom').onclick=()=>magnify(zoom>1.01?1:1.8);
  $('stillPlay').onclick=()=>play(!playing);
  $('turnTrack').oninput=event=>{play(false);request(+event.target.value);};
  stage.addEventListener('wheel',e=>{
    e.preventDefault();
    magnify(zoom*Math.exp(-clamp(e.deltaY,-400,400)*.00179),e.clientX,e.clientY);
  },{passive:false});
  stage.ondblclick=e=>magnify(zoom>1.01?1:2,e.clientX,e.clientY);
  let origin=null;
  function pointer(){
    const [a,b]=touches.values();
    if(!a)return null;
    if(!b)return {...a,span:0};
    return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,span:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function capture() {
    origin={...pointer(),frame:position,zoom,dx,dy,dragged:touches.size>1};
  }
  stage.onpointerdown=e=>{
    if(e.button!==0||touches.size>=2)return;
    play(false);
    stage.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    capture();
  };
  stage.onpointermove=e=>{
    if(!touches.has(e.pointerId))return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const now=pointer(),mx=now.x-origin.x,my=now.y-origin.y;
    if(Math.hypot(mx,my)>4)origin.dragged=true;
    if(now.span&&origin.span){
      const ratio=clamp(origin.zoom*now.span/origin.span,1,4.5);
      zoom=origin.zoom;dx=origin.dx;dy=origin.dy;
      magnify(ratio,origin.x,origin.y);
      dx+=mx*stage.width/innerWidth;dy+=my*stage.height/innerHeight;
      render();
    }else if(zoom>1.01){
      dx=origin.dx+mx*stage.width/innerWidth;
      dy=origin.dy+my*stage.height/innerHeight;
      render();
    }else if(wanted<m.spin){
      request(wrap(origin.frame-Math.round(mx*m.spin/(.972*innerWidth))));
    }
  };
  function release(e) {
    if(!touches.delete(e.pointerId))return;
    if(touches.size){capture();origin.dragged=true;}
    else if(!origin.dragged&&e.type==='pointerup'&&$('stillHud').hidden)showButtons(true);
  }
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=release;
  function keyboard(e) {
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.target.tagName==='INPUT'&&e.code.startsWith('Arrow'))return;
    if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
      play(false);
      group(false);
      request(wrap(position+(e.code==='ArrowLeft'?-1:1)));
    }else if(e.code==='KeyR')select('front34');
    else if(e.code==='KeyU')play(!playing);
    else if(e.code==='KeyH')showButtons($('stillHud').hidden);
    else if(e.code==='Escape')showButtons(true);
    else if(e.code==='Equal'||e.code==='NumpadAdd')magnify(zoom*1.25);
    else if(e.code==='Minus'||e.code==='NumpadSubtract')magnify(zoom/1.25);
    else return;
    e.preventDefault();
  }
  cache.set(wanted,await decode(wanted));
  document.body.appendChild(root);
  if(wanted<m.spin)position=wanted;
  document.title='GR GT · 360°';
  group(groupNames[1].includes(pose));
  showButtons(params.get('hud')!=='0');
  resize();
  refresh();
  play(params.get('spin')==='1');
  warm();
  addEventListener('resize',resize);
  addEventListener('keydown',keyboard);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false);});
}
