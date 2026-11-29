import {Check,FileText,ScanLine,Printer,QrCode} from 'lucide-react'
export function PrintArt({hi=false}:{hi?:boolean}) {
  return <div className="art" role="img" aria-label={hi?'फ़ोन से दस्तावेज़ प्रिंट होते हैं':'A document travels from a phone to a print shop'}>
    <div className="art-top"><span><i/> {hi?'प्रिंट कतार':'THE PRINT QUEUE'}</span><span className="ink-dots"><b/><b/><b/><b/></span></div>
    <div className="art-cross cross-one"/><div className="art-cross cross-two"/>
    <div className="art-orbit"/>
    <div className="art-poster"><QrCode size={58} strokeWidth={2.25}/><small>{hi?'स्कैन करें':'SCAN TO PRINT'}</small></div>
    <div className="art-paper"><div className="art-paper-head"><FileText size={19}/><span>PDF</span></div><div className="paper-bars"><b/><b/><b/><b/></div><div className="paper-chart"><i/><i/><i/><i/><i/></div></div>
    <div className="art-printer"><div className="roller"/><div className="art-printer-detail"><Printer size={21}/><i/><i/></div></div>
    <div className="art-ticket"><span><Check size={18}/></span><div><strong>{hi?'प्रिंट तैयार':'Ready to collect'}</strong><small>A-1042</small></div></div>
    <div className="art-bottom"><ScanLine size={16}/><span>{hi?'स्कैन से प्रिंट तक':'FROM SCAN TO PRINT'}</span></div>
  </div>
}
