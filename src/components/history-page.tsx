import Link from 'next/link'
import {Pagination} from './pagination'
import {filters,pager,dateLabel} from '@/lib/query'
import {history} from '@/server/history'
import {locale} from '@/i18n/config'
import {ownShopPage} from '@/server/page-access'
export async function HistoryPage({searchParams,admin=false}:{searchParams:Promise<Record<string,string|undefined>>;admin?:boolean}){
 const [raw,lang]=await Promise.all([searchParams,locale()]),hi=lang==='hi'
 const t=(en:string,hindi:string)=>hi?hindi:en
 if(!admin){const {shop}=await ownShopPage();if(shop.status!=='ACTIVE')return <section className="card"><p>{t('Uploads become available after your shop is approved.','दुकान स्वीकृत होने के बाद अपलोड उपलब्ध होंगे।')}</p></section>}
 const query=filters.parse(raw),{rows,total}=await history(query,admin),url=admin?'/admin/orders':'/dashboard/history'
 return <><div className="row spread wrap"><h1>{t('Upload history','अपलोड इतिहास')}</h1>{!admin&&<a className="button soft" href={pager('/api/history',query,1)}>{t('Export CSV','CSV निर्यात करें')}</a>}</div>
 <form className="card filter-form"><label className="field">{t('Search','खोजें')}<input name="q" defaultValue={query.q} placeholder={admin?t('Shop or upload code','दुकान या अपलोड कोड'):t('Name, phone or upload code','नाम, फ़ोन या अपलोड कोड')}/></label>
 <label className="field">{t('From','से')}<input name="from" type="date" defaultValue={query.from}/></label><label className="field">{t('To','तक')}<input name="to" type="date" defaultValue={query.to}/></label><button className="button primary">{t('Search','खोजें')}</button></form>
 <div className="card table-wrap"><table><thead><tr><th>{t('Code','कोड')}</th><th>{admin?t('Shop','दुकान'):t('Customer','ग्राहक')}</th><th>{t('Files','फ़ाइलें')}</th><th>{t('Date (IST)','दिनांक (IST)')}</th></tr></thead><tbody>
 {rows.map(row=><tr key={row.id}><td>{admin||row.filesPurgedAt?<span className="mono">{row.code}</span>:<Link className="link mono" href={'/dashboard/orders/'+row.id}>{row.code}</Link>}</td><td>{admin?<Link className="link" href={'/admin/shops/'+row.shop.id}>{row.shop.name}</Link>:row.customerName}</td><td>{row._count.files}</td><td>{dateLabel(row.createdAt)}</td></tr>)}
 {!rows.length&&<tr><td colSpan={4}>{t('No uploads found.','कोई अपलोड नहीं मिला।')}</td></tr>}</tbody></table></div><Pagination url={url} query={query} total={total} hi={hi}/></>
}
