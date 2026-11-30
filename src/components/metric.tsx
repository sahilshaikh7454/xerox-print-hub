export function Metric({label,value,accent=''}:{label:string;value:number;accent?:string}){
 return <article className={'card metric '+accent}><p>{label}</p><strong className="mono">{value.toLocaleString('en-IN')}</strong></article>
}
