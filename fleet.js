'use strict';
// Share only the vehicle identifier and finish across routes. Explicit
// deep links always win, including on phones with storage disabled.
window.fleet=(()=>{
  const query=new URLSearchParams(location.search);
  const release=new URL(document.currentScript.src).search;
  const onShelf=location.pathname.endsWith('/garage.html');
  const models=['grgt','noah'];
  const catalog={
    noah:[
      ['089','プラチナホワイトパールマイカ','#f3f4f2'],
      ['229','ニュートラルブラック','#212329'],
      ['1K0','メタルストリームメタリック','#9199a5']
    ],
    grgt:[
      ['gunmetal','ガンメタリック','#505868'],
      ['white','ホワイト','#f5f5f4'],
      ['red','メタリックレッド','#cf1925'],
      ['blue','ディープブルー','#16397b'],
      ['silver','シルバー','#acb5be']
    ]
  };
  const stored=key=>{try{return localStorage.getItem(key);}catch{return null;}};
  // Keep the NOAH key used in the first garage release.
  const finishKey=id=>id==='noah'?'fuji.paint':'fuji.grgt.paint';
  const preference=stored('fuji.vehicle');
  const forced=query.get('car');
  const car=models.includes(forced)?forced:query.has('shot')?'grgt':
    models.includes(preference)?preference:onShelf?'noah':'grgt';
  const van=window.noahSelected=car==='noah';
  const name=van?'NOAH':'GR GT';
  const paints=catalog[car];
  function indexOf(vehicle,code){
    return Math.max(0,catalog[vehicle].findIndex(([id],i)=>id===code||String(i)===code));
  }
  window.vehiclePaint=indexOf(car,query.get('paint')||(query.has('shot')?null:stored(finishKey(car))));
  function remember(){
    try{
      localStorage.setItem('fuji.vehicle',car);
      localStorage.setItem(finishKey(car),paints[window.vehiclePaint][0]);
    }catch{}
  }
  if(!query.has('shot')&&(forced===car||onShelf))remember();
  function link(to,vehicle=car){
    const url=new URL(to,location.href);
    url.searchParams.set('car',vehicle);
    const chosen=vehicle===car?window.vehiclePaint:indexOf(vehicle,stored(finishKey(vehicle)));
    url.searchParams.set('paint',catalog[vehicle][chosen][0]);
    return url.pathname.split('/').pop()+url.search+url.hash;
  }
  function finishAt(index){
    if(!paints[index])return;
    window.vehiclePaint=index;
    remember();
    history.replaceState(null,'',link(location.href));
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
