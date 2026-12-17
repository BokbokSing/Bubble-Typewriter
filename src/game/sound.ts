/** A short, locally synthesised pop. Audio is unlocked only by a user gesture. */
export class BubblePopSound {
  private context?:AudioContext;
  private voices=new Set<()=>void>();

  play(){
    try{
      const Audio=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
      if(!Audio)return;
      const context=this.context?.state!=='closed'&&this.context?this.context:(this.context=new Audio({latencyHint:'interactive'}));
      if(context.state!=='running')void context.resume().catch(()=>this.stop());
      // Keep rapid tapping soft and prevent a backlog of overlapping sounds.
      if(this.voices.size>=4)this.voices.values().next().value?.();
      const start=context.currentTime,duration=.12;
      const tone=context.createOscillator(),body=context.createGain();
      tone.type='sine';
      tone.frequency.setValueAtTime(780,start);
      tone.frequency.exponentialRampToValueAtTime(190,start+.065);
      tone.frequency.exponentialRampToValueAtTime(120,start+duration);
      body.gain.setValueAtTime(0,start);
      body.gain.linearRampToValueAtTime(.22,start+.003);
      body.gain.exponentialRampToValueAtTime(.0001,start+.11);
      body.gain.linearRampToValueAtTime(0,start+duration);
      tone.connect(body);body.connect(context.destination);

      const burst=context.createBufferSource(),air=context.createGain();
      const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*.014),context.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*(1-i/samples.length)**3;
      burst.buffer=buffer;air.gain.value=.035;
      burst.connect(air);air.connect(context.destination);
      const finish=()=>{
        if(!this.voices.delete(finish))return;
        tone.stop();burst.stop();tone.disconnect();body.disconnect();burst.disconnect();air.disconnect();
      };
      this.voices.add(finish);tone.onended=finish;
      tone.start(start);tone.stop(start+duration);burst.start(start);
    }catch{/* Unsupported or blocked audio must never interrupt popping a bubble. */}
  }

  stop(){for(const finish of [...this.voices])finish();}
  dispose(){this.stop();void this.context?.close().catch(()=>{});this.context=undefined;}
}
