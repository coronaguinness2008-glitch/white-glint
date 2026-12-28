'use strict';
// Share only the vehicle identifier and finish across routes. Explicit
// deep links always win, including on phones with storage disabled.
window.fleet=(()=>{
  const query=new URLSearchParams(location.search);
  const release=new URL(document.currentScript.src).search;
  const onShelf=location.pathname.endsWith('/garage.html');
  const models=['grgt','noah'];
  const paints=[
    ['089','プラチナホワイトパールマイカ','#f3f4f2'],
    ['229','ニュートラルブラック','#212329'],
    ['1K0','メタルストリームメタリック','#9199a5']
  ];
  let preference='',finish='';
  try{
    preference=localStorage.getItem('fuji.vehicle')||'';
    finish=localStorage.getItem('fuji.paint')||'';
  }catch{}
  const forced=query.get('car');
  const car=models.includes(forced)?forced:query.has('shot')?'grgt':
    models.includes(preference)?preference:onShelf?'noah':'grgt';
  const van=window.noahSelected=car==='noah';
  const name=van?'NOAH':'GR GT';
  const paintIndex=code=>paints.findIndex(([id],i)=>id===code||String(i)===code);
  window.vehiclePaint=van?Math.max(0,paintIndex(query.get('paint')||finish)):0;
  function remember(){
    try{
      localStorage.setItem('fuji.vehicle',car);
      if(van)localStorage.setItem('fuji.paint',paints[window.vehiclePaint][0]);
    }catch{}
  }
  if(!query.has('shot')&&(forced===car||onShelf))remember();
  function link(to,vehicle=car){
    const url=new URL(to,location.href);
    url.searchParams.set('car',vehicle);
    if(vehicle==='noah')url.searchParams.set('paint',paints[van?window.vehiclePaint:Math.max(0,paintIndex(finish))][0]);
    else url.searchParams.delete('paint');
    return url.pathname.split('/').pop()+url.search+url.hash;
  }
  function finishAt(index){
    if(!van||!paints[index])return;
    window.vehiclePaint=index;remember();
    const url=new URL(location.href);
    url.searchParams.set('paint',paints[index][0]);
    url.searchParams.set('car',car);
    history.replaceState(null,'',url);
  }
  // Separately compressed, same packed mesh as the native renderer. Unpack
  // into MEMFS before the C++ renderer starts, without a second WASM copy.
  async function prepare(module,loadStep){
    loadStep(name+'の車両データを読み込み中',3);
    const response=await fetch(car+'.data'+release);
    if(!response.ok)throw Error('Vehicle data '+response.status);
    const raw=await response.arrayBuffer();
    const head=new DataView(raw);
    if(head.getUint32(0,false)!==(van?0x535a3031:0x47543031))throw Error('Vehicle format');
    const mesh=head.getUint32(4,true),sign=head.getUint32(8,true);
    if(!mesh||mesh>32*1024*1024||sign>4*1024*1024||!!sign!==van)throw Error('Vehicle size');
    const stream=new Blob([new Uint8Array(raw,12)]).stream().pipeThrough(new DecompressionStream('gzip'));
    let bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    if(bytes.byteLength!==mesh+sign)throw Error('Incomplete vehicle');
    (module.preRun||=[]).push(()=>{
      module.FS.writeFile(van?'/noah.bin':'/car.bin',bytes.subarray(0,mesh),{canOwn:true});
      if(sign){
        module.FS.mkdirTree('/data');
        module.FS.writeFile('/data/noah.png',bytes.subarray(mesh),{canOwn:true});
      }
      bytes=null;
    });
  }
  document.body.classList.toggle('noah',van);
  if(van){
    document.title=document.title.replace('GR GT','NOAH');
    document.querySelectorAll('.badge,.brand').forEach(el=>{
      el.textContent='NOAH';el.setAttribute('aria-label','NOAH');
    });
  }
  return {van,name,car,paints,link,prepare,finishAt,release,remember};
})();
