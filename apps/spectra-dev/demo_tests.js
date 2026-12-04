async function demoTests(){const out={};
  for(const tr of SPECTRA.TRACKS){const t0=performance.now();const o=await SPECTRA.renderTrackOffline(tr);const ms=performance.now()-t0;
    let pk=0,fin=true,s=0;const n=o.L.length;const win=Math.floor(o.sr*0.5);let silentWins=0,lastLoud=0;
    for(let i=0;i<n;i++){const a=o.L[i],b=o.R[i];if(!isFinite(a)||!isFinite(b))fin=false;pk=Math.max(pk,Math.abs(a),Math.abs(b));s+=a*a+b*b;}
    // gaps: 0.5 s windows below -60 dBFS before the final tail
    const body=n-Math.floor(o.sr*2.5);const firstOn=Math.floor(SPECTRA.trackEvents(tr).parts.reduce((m,p)=>Math.min(m,p.ev[0].t),99)*o.sr);for(let w=firstOn;w+win<body;w+=win){let e=0;for(let i=w;i<w+win;i++)e+=o.L[i]*o.L[i];if(Math.sqrt(e/win)<1e-3)silentWins++;}
    out[tr.id]={pass:fin&&pk<=1&&silentWins===0,seconds:+(n/o.sr).toFixed(1),peak_dB:+(20*Math.log10(pk)).toFixed(1),rms_dB:+(10*Math.log10(s/(2*n))).toFixed(1),silentHalfSeconds:silentWins,parts:o.parts,desktopRealtimeX:+((n/o.sr)/(ms/1000)).toFixed(2)};}
  // Debussy check: the first sounding notes are the F4/Ab4 third (MIDI 65, 68)
  const T=SPECTRA.trackEvents(SPECTRA.TRACKS[0]);const first=T.parts[0].ev.filter(e=>e.type==='on').slice(0,2).map(e=>e.note).sort();
  out.clair_first_notes={pass:JSON.stringify(first)==='[65,68]',first};
  return out;}
