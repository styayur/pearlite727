// Procedural cues. Pitch and amplitude convey material family and event intensity.
export function createSound(scene) {
  let audio, lastContact = -Infinity;
  function unlock() {
    if (scene().muted !== false || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch { /* Sound is optional. */ }
  }
  function play(event, item, strength = .45) {
    if (!audio || audio.state !== 'running' || scene().muted !== false) return;
    const now = audio.currentTime;
    if (event === 'contact' && now - lastContact < .15) return;
    if (['contact','hammer','punch'].includes(event)) lastContact = now;
    const frequency = {hammer:225,punch:345,contact:165,assemble:470,disassemble:390,
      replace:440,store:310,retrieve:545,supply:545,take:485}[event];
    if (!frequency) return;
    const pitch = frequency * (item?.recipe?.id === 'copper' ? .83 : 1);
    const tone = audio.createOscillator(), gain = audio.createGain();
    const end = now + (event === 'hammer' ? .19 : .115);
    tone.frequency.setValueAtTime(pitch,now);
    tone.frequency.exponentialRampToValueAtTime(pitch * .62,end);
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(.008 + .033 * Math.min(1,Math.max(0,strength)),now + .005);
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    tone.connect(gain).connect(audio.destination);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
    tone.start(now); tone.stop(end);
  }
  return {unlock,play};
}
