'use client'
import {useId} from 'react'
import {papers,type PrintOptions} from '@/lib/schemas'

export function PrintOptionsFields({value,onChange,hi,advanced=false}:{value:PrintOptions;onChange:(patch:Partial<PrintOptions>)=>void;hi:boolean;advanced?:boolean}){
 const t=(en:string,hindi:string)=>hi?hindi:en
 const rangeId=useId()
 return <>
  <div className="print-settings-grid">
   <label className="field">{t('Copies','प्रतियाँ')}<input type="number" min={1} max={99} value={value.copies} onChange={e=>onChange({copies:Math.min(99,Math.max(1,Number(e.target.value)))})}/></label>
   <label className="field">{t('Colour','रंग')}<select aria-label={t('Colour','रंग')} value={value.color} onChange={e=>onChange({color:e.target.value as PrintOptions['color']})}><option value="bw">{t('Black & white','काला और सफ़ेद')}</option><option value="color">{t('Colour','रंगीन')}</option></select></label>
   <label className="field">{t('Print on','किस तरफ़ प्रिंट करें')}<select aria-label={t('Print on','किस तरफ़ प्रिंट करें')} value={value.sides} onChange={e=>onChange({sides:e.target.value as PrintOptions['sides']})}><option value="single">{t('One side','एक तरफ़')}</option><option value="double">{t('Both sides','दोनों तरफ़')}</option></select></label>
   <label className="field">{t('Paper size','कागज़ का आकार')}<select aria-label={t('Paper size','कागज़ का आकार')} value={value.paper} onChange={e=>onChange({paper:e.target.value as PrintOptions['paper']})}>{papers.map(paper=><option key={paper}>{paper}</option>)}</select></label>
  </div>
  {advanced&&<details className="advanced-options"><summary>{t('More options','और विकल्प')}</summary><div className="stack">
   <div className="field"><label htmlFor={rangeId}>{t('Page range','पृष्ठ सीमा')}</label><input id={rangeId} aria-describedby={rangeId+'-help'} placeholder={t('All pages, or e.g. 1-3,5','सभी पृष्ठ या जैसे 1-3,5')} maxLength={300} value={value.range} onChange={e=>onChange({range:e.target.value})}/><small id={rangeId+'-help'}>{t('Leave blank to print every page.','सभी पृष्ठ प्रिंट करने के लिए खाली छोड़ें।')}</small></div>
   <div className="two"><label className="field">{t('Orientation','दिशा')}<select aria-label={t('Orientation','दिशा')} value={value.orientation} onChange={e=>onChange({orientation:e.target.value as PrintOptions['orientation']})}><option value="portrait">{t('Portrait','लंबवत')}</option><option value="landscape">{t('Landscape','क्षैतिज')}</option></select></label>
   <label className="field">{t('Pages per sheet','प्रति शीट पृष्ठ')}<select aria-label={t('Pages per sheet','प्रति शीट पृष्ठ')} value={value.perSheet} onChange={e=>onChange({perSheet:Number(e.target.value) as PrintOptions['perSheet']})}><option>1</option><option>2</option><option>4</option></select></label></div>
   <label className="field">{t('Note to shopkeeper','दुकानदार के लिए संदेश')}<textarea maxLength={500} value={value.note} onChange={e=>onChange({note:e.target.value})}/></label>
  </div></details>}
 </>
}
