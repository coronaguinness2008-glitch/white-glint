class TwinTurbo extends AudioWorkletProcessor{
  constructor(){
    super();
    this.x=[900,0,0,0,0,0,0,0,0];
    this.port.onmessage=e=>this.x=e.data;
    this.crank=this.turbo=this.drift=this.exhaust=this.wind=this.scrub=this.rpm=this.gain=0;
  }
  process(_,outputs){
    const [rpm,load,boost,v,slip,rumble,loose,shift,enabled]=this.x;
    const o=outputs[0],s=Math.sin,pi=Math.PI*2;
    for(let i=0;i<o[0].length;i++){
      const noise=2*Math.random()-1;
      this.gain+=(Number(enabled)-this.gain)*.003;
      this.rpm+=(rpm-this.rpm)*.002;
      this.crank=(this.crank+this.rpm/120/sampleRate)%1;
      this.turbo=(this.turbo+(1703+boost*2740+this.rpm*.09)/sampleRate)%1;
      this.drift=(this.drift+(903+v*6+noise*64)/sampleRate)%1;
      const a=this.crank*pi;
      const exhaust=.32*s(a*3)+.41*s(a*4)+.52*s(a*8)+.162*s(a*16);
      const pulse=.163*s(12*a)+.127*s(24*a)+.065*s(32*a);
      const crack=shift>.047?(noise+.67)*Math.max(0,s(3*a))**12:0;
      this.exhaust+=.112*((.281+.61*load)*exhaust+load*pulse+crack-this.exhaust);
      this.wind+=.064*(noise-this.wind);
      const tyres=Math.min(1,Math.max(0,(slip-.111)*2.1))*(.124*s(this.drift*pi)+noise*.11);
      const value=this.exhaust+boost*boost*.027*s(pi*this.turbo)+this.wind*v*.009+tyres+loose*.18*noise+rumble*.17*s(3*a);
      o[0][i]=o[1][i]=Math.tanh(value)*this.gain;
    }
    return true;
  }
}
registerProcessor('grgt-v8',TwinTurbo);
