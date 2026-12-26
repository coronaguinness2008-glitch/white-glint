'use strict';
// The same engine as the native miniaudio callback. A short simulation
// trace can drive it without starting the GPU or preloading the circuit.
class TwinTurbo extends AudioWorkletProcessor {
  constructor({processorOptions:opt}) {
    super();
    const module=opt.module || new WebAssembly.Module(opt.bytes);
    const dsp=new WebAssembly.Instance(module).exports;
    dsp._initialize();
    this.dsp=dsp;
    this.stride=dsp.sound_count();
    this.params=new Float32Array(dsp.memory.buffer,dsp.sound_begin(sampleRate),this.stride);
    this.pcm=new Float32Array(dsp.memory.buffer);
    this.mix=opt.mix;
    this.trace=null;
    this.cabin=false;
    this.id=0;
    this.port.onmessage=({data})=>{
      if(data instanceof Float32Array){
        if(!this.trace&&data.length===this.stride)this.params.set(data);
      }else if(data.mix){
        this.mix=data.mix;
      }else if(data.play){
        if(data.play.length%this.stride || !data.play.length)throw Error('Invalid controls');
        this.id=data.id;
        this.trace=data.play;
        this.cabin=data.cabin;
        this.frame=this.samples=this.next=0;
      }else if(data.stop){
        this.trace=null;
        this.params[15]=0;
      }else if('cabin' in data){
        this.cabin=data.cabin;
      }
    };
    this.port.postMessage({ready:this.stride,rate:sampleRate,bytes:dsp.memory.buffer.byteLength});
  }
  advance() {
    const at=this.frame*this.stride;
    if(at>=this.trace.length){
      this.trace=null;
      this.params[15]=0;
      this.port.postMessage({id:this.id,done:true});
      return;
    }
    for(let j=0;j<this.stride;j++)this.params[j]=this.trace[at+j];
    this.params[10]=+this.cabin;
    if(this.frame%3===0)this.port.postMessage({id:this.id,frame:this.frame});
    this.next=Math.round(++this.frame*sampleRate/60);
  }
  process(_,outputs) {
    const left=outputs[0][0],right=outputs[0][1];
    if(!left)return true;
    let offset=0;
    while(offset<left.length){
      if(this.trace&&this.samples===this.next)this.advance();
      let n=Math.min(left.length-offset,512);
      if(this.trace)n=Math.min(n,this.next-this.samples);
      const m=this.mix;
      let j=this.dsp.sound_render(n,m[0],m[1],m[2])>>>2;
      for(let i=0;i<n;i++){
        const a=this.pcm[j++],b=this.pcm[j++];
        left[offset+i]=right?a:(a+b)*.5;
        if(right)right[offset+i]=b;
      }
      if(this.trace)this.samples+=n;
      offset+=n;
    }
    return true;
  }
}
registerProcessor('grgt-v8',TwinTurbo);
