import { companionName } from './companion-name';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getPashoCue, getPashoJourneyCue, type PashoJourneyStage, type PashoHelpTopic, type PashoRoute } from './pasho-state';
import './pasho-preview.css';
import { Pasho3D } from './Pasho3D';
import { PashoJourneyContext } from './pasho-journey-context';
import { resolvePashoDock, type PashoPlacement } from './pasho-motion';
import { usePashoScrollProgress } from './use-pasho-scroll';

const HelpContext = createContext<(topic: PashoHelpTopic) => void>(() => {});
export const usePashoHelp = () => useContext(HelpContext);

/** Explicit opt-in synthetic preview only. Never observes inputs, profile data or global clicks. */
export function PashoPreviewFrame(props: { pathname: PashoRoute; children: React.ReactNode }) {
  // Defense in depth: no student companion or reserved rail in management.
  return props.pathname==='/demo/admin'?<>{props.children}</>:<StudentPashoFrame {...props}/>;
}
function StudentPashoFrame({ pathname, children }: { pathname: PashoRoute; children: React.ReactNode }) {
  const [topic, setTopic] = useState<PashoHelpTopic>();
  const [journey, setJourney] = useState<PashoJourneyStage>();
  const [hidden, setHidden] = useState(false);
  const [paused, setPaused] = useState(false);
  const [visit, setVisit] = useState(0);
  const [placement,setPlacement]=useState<PashoPlacement>('follow');
  const progress=usePashoScrollProgress(!hidden&&placement==='follow');
  useEffect(() => { setTopic(undefined); setVisit(v => v + 1); }, [pathname]);
  const onHelp = useCallback((next: PashoHelpTopic) => {
    if (pathname === '/help') setTopic(next);
  }, [pathname]);
  const onJourney=useCallback((stage:PashoJourneyStage|undefined)=>{
    if(pathname==='/demo/student')setJourney(stage);
  },[pathname]);
  const cue = getPashoJourneyCue(pathname,journey) ?? getPashoCue(pathname, topic);
  const dock=resolvePashoDock(placement,cue.mood,progress);
  return <HelpContext.Provider value={onHelp}><PashoJourneyContext.Provider value={onJourney}>
    <div className={hidden ? 'pasho-preview pasho-preview--hidden' : 'pasho-preview'}>
      <div className="pasho-content">{children}</div>
      <aside className="pasho-companion" data-dock={dock} data-paused={paused} aria-label={companionName.fa+"، همراه آزمایشی دانشجو"}>
        <div className="pasho-controls">
          <strong>{companionName.fa} · نمونه آزمایشی</strong>
          <button type="button" onClick={() => setHidden(v => !v)} aria-pressed={hidden}>{hidden ? 'نمایش '+companionName.fa : 'پنهان کردن '+companionName.fa}</button>
          {!hidden && <button type="button" onClick={() => setPaused(v => !v)} aria-pressed={paused}>{paused ? 'فعال‌کردن حرکت' : 'توقف حرکت'}</button>}
          {!hidden && <label className="pasho-placement">جای {companionName.fa}<select value={placement} onChange={event=>{const value=event.currentTarget.value;if(value==='follow'||value==='start'||value==='end')setPlacement(value);}}><option value="follow">همراه من</option><option value="start">بالای صفحه</option><option value="end">پایین صفحه</option></select></label>}
        </div>
        {!hidden && <>
          <div className="pasho-stage" data-mood={cue.mood} >
            <Pasho3D mood={cue.mood} paused={paused} visit={visit} cueKey={cue.message} dock={dock} fallback={<div className="pasho-actor"><svg viewBox="0 0 320 280" aria-hidden="true" focusable="false"><ellipse cx="160" cy="254" rx="79" ry="12" fill="#0b2523" opacity=".45"/><circle cx="160" cy="135" r="106" fill="#d8f56a" opacity=".09"/><circle cx="160" cy="135" r="83" fill="none" stroke="#d8f56a" strokeDasharray="3 9" opacity=".35"/><g className="body"><path d="M104 162Q82 157 80 192V222Q81 238 106 233L119 174Z" fill="#f5a46d" stroke="#122d2b" strokeWidth="5"/><path d="M132 222L126 245M184 222L194 245" fill="none" stroke="#162b2a" strokeWidth="15" strokeLinecap="round"/><path d="M113 247H138M187 247H210" stroke="#f8f6e8" strokeWidth="13" strokeLinecap="round"/><path d="M115 153Q95 170 107 220Q160 239 213 220Q225 170 205 153Z" fill="#d8f56a" stroke="#162b2a" strokeWidth="5"/><path d="M118 165L129 210M201 165L190 210" stroke="#163d38" strokeWidth="7" strokeLinecap="round"/><path d="M142 177L160 190L178 177M160 190V208" fill="none" stroke="#163d38" strokeWidth="4" strokeLinecap="round"/><path d="M110 174Q84 194 104 207" fill="none" stroke="#f8deb4" strokeWidth="14" strokeLinecap="round"/><g className="arm"><path d="M208 174Q236 178 240 152" fill="none" stroke="#f8deb4" strokeWidth="14" strokeLinecap="round"/><circle cx="240" cy="147" r="11" fill="#f8deb4"/></g><path d="M105 99L79 37Q77 25 90 30L141 76M179 76L230 30Q243 25 241 37L215 99" fill="#f5a46d" stroke="#162b2a" strokeWidth="5" strokeLinejoin="round"/><path d="M100 55L120 81L111 85ZM220 55L200 81L209 85Z" fill="#f8deb4"/><path d="M100 87Q160 52 220 87Q240 116 218 150Q160 187 102 150Q80 116 100 87Z" fill="#f8deb4" stroke="#162b2a" strokeWidth="5"/><path d="M101 90Q127 67 160 72Q193 67 219 90L209 105Q188 90 160 95Q132 90 111 105Z" fill="#f5a46d"/><g className="eyes" fill="#162b2a"><ellipse cx="136" cy="121" rx="7" ry="10"/><ellipse cx="184" cy="121" rx="7" ry="10"/><circle cx="134" cy="118" r="2" fill="#fff"/><circle cx="182" cy="118" r="2" fill="#fff"/></g><g className="brow" stroke="#162b2a" strokeWidth="3" strokeLinecap="round"><path d="M126 109L142 105M178 105L194 109"/></g><path d="M154 134Q160 130 166 134Q160 142 154 134Z" fill="#162b2a"/><path className="mouth" d="M148 144Q160 157 172 144" fill="none" stroke="#162b2a" strokeWidth="3" strokeLinecap="round"/><circle cx="117" cy="136" r="6" fill="#e69f88" opacity=".65"/><circle cx="203" cy="136" r="6" fill="#e69f88" opacity=".65"/><path d="M100 94Q160 48 220 94" fill="none" stroke="#163d38" strokeWidth="8" strokeLinecap="round"/><rect x="88" y="99" width="17" height="30" rx="8" fill="#163d38"/><rect x="215" y="99" width="17" height="30" rx="8" fill="#163d38"/></g></svg></div>}/>
          </div>
          <p role="status" aria-live="polite" className="pasho-message">{cue.message}</p>
        </>}
      </aside>
    </div>
  </PashoJourneyContext.Provider></HelpContext.Provider>;
}
