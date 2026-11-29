import Link from 'next/link'
import {Pagination} from '@/components/pagination'
import {filters,pager,dateLabel} from '@/lib/query'
import {statuses} from '@/lib/schemas'
import {history} from '@/server/history'
import {label,money} from '@/lib/print'
import {locale,copy} from '@/i18n/config'
import {ownShopPage} from '@/server/page-access'
export async function HistoryPage({searchParams,admin=false}:{searchParams:Promise<Record<string,string|undefined>>;admin?:boolean}){
 const [raw,lang]=await Promise.all([searchParams,locale()])
 const t=(en:string,hi:string)=>copy(lang,en,hi)
 if(!admin){const {shop}=await ownShopPage();if(shop.status!=='ACTIVE')return <section className="card stack"><h1>{t('Order history','ऑर्डर इतिहास')}</h1><p>{t('Order history becomes available when your shop is approved.','दुकान स्वीकृत होने पर ऑर्डर इतिहास उपलब्ध होगा।')}</p></section>}
 const query=filters.parse(raw),{rows,total}=await history(query,admin),url=admin?'/admin/orders':'/dashboard/history'
 const names=lang==='hi'?['मिला','प्रिंट हो रहा है','तैयार','ले लिया','रद्द']:statuses.map(label)
 return <><div className="row spread wrap"><div className="section-heading"><h1>{admin?'Orders':t('Order history','ऑर्डर इतिहास')}</h1><p>{total} {t('matching orders','मेल खाते ऑर्डर')}</p></div>{!admin&&<a className="button soft" href={pager('/api/history',query,1)}>{t('Export CSV','CSV डाउनलोड करें')}</a>}</div>
 <form className="card filter-form"><label className="field">{t('Search','खोजें')}<input name="q" defaultValue={query.q} placeholder={admin?'Shop name or order code':t('Name, phone or order code','नाम, फ़ोन या ऑर्डर कोड')}/></label>
 <label className="field">{t('Status','स्थिति')}<select name="status" defaultValue={query.status}><option value="">{t('All','सभी')}</option>{statuses.map((s,i)=><option key={s} value={s}>{names[i]}</option>)}</select></label><label className="field">{t('Payment','भुगतान')}<select name="payment" defaultValue={query.payment}><option value="">{t('All','सभी')}</option><option value="paid">{t('Paid','भुगतान हुआ')}</option><option value="unpaid">{t('Unpaid','भुगतान बाकी')}</option></select></label>
 <label className="field">{t('From','से')}<input name="from" type="date" defaultValue={query.from}/></label><label className="field">{t('To','तक')}<input name="to" type="date" defaultValue={query.to}/></label><button className="button primary">{t('Filter','फ़िल्टर')}</button></form>
 <div className="card table-wrap"><table><thead><tr><th>{t('Order','ऑर्डर')}</th><th>{admin?'Shop':t('Customer','ग्राहक')}</th><th>{t('Status','स्थिति')}</th><th>{t('Sides','साइड')}</th><th>{t('Total','कुल')}</th><th>{t('Payment','भुगतान')}</th><th>{t('Date (IST)','तिथि (IST)')}</th></tr></thead><tbody>
 {rows.map(row=><tr key={row.id}><td className="mono">{admin?row.code:<Link className="link" href={'/dashboard/orders/'+row.id}>{row.code}</Link>}</td><td>{admin?<Link className="link" href={'/admin/shops/'+row.shop.id}>{row.shop.name}</Link>:row.customerName}</td><td><span className={'pill '+row.status.toLowerCase()}>{names[statuses.indexOf(row.status)]}</span></td><td>{row.totalPages}</td><td className="mono">{money(row.amount)}</td><td>{row.paidAt?label(row.paymentMethod||'paid'):t('Unpaid','भुगतान बाकी')}</td><td>{dateLabel(row.createdAt)}</td></tr>)}
 {!rows.length&&<tr><td colSpan={7}>{t('No orders match these filters.','इन फ़िल्टर से कोई ऑर्डर नहीं मिला।')}</td></tr>}</tbody></table></div><Pagination url={url} query={query} total={total} hi={lang==='hi'}/></>
}
