import Link from 'next/link'
import {Pagination} from './pagination'
import {filters,pager,dateLabel} from '@/lib/query'
import {history} from '@/server/history'
import {locale} from '@/i18n/config'
import {ownShopPage} from '@/server/page-access'
export async function HistoryPage({searchParams,admin=false}:{searchParams:Promise<Record<string,string|undefined>>;admin?:boolean}){
 const [raw,lang]=await Promise.all([searchParams,locale()]),hi=lang==='hi'
 if(!admin){const {shop}=await ownShopPage();if(shop.status!=='ACTIVE')return <p>Uploads become available after your shop is approved.</p>}
 const query=filters.parse(raw),{rows,total}=await history(query,admin),url=admin?'/admin/orders':'/dashboard/history'
 return <><div className="row spread wrap"><h1>{hi?'अपलोड इतिहास':'Upload history'}</h1>{!admin&&<a className="button soft" href={pager('/api/history',query,1)}>Export CSV</a>}</div>
 <form className="card filter-form"><label className="field">Search<input name="q" defaultValue={query.q} placeholder={admin?'Shop or upload code':'Name, phone or upload code'}/></label>
 <label className="field">From<input name="from" type="date" defaultValue={query.from}/></label><label className="field">To<input name="to" type="date" defaultValue={query.to}/></label><button className="button primary">Search</button></form>
 <div className="card table-wrap"><table><thead><tr><th>Code</th><th>{admin?'Shop':'Customer'}</th><th>Files</th><th>Date (IST)</th></tr></thead><tbody>
 {rows.map(row=><tr key={row.id}><td>{admin||row.filesPurgedAt?row.code:<Link className="link" href={'/dashboard/orders/'+row.id}>{row.code}</Link>}</td><td>{admin?<Link className="link" href={'/admin/shops/'+row.shop.id}>{row.shop.name}</Link>:row.customerName}</td><td>{row._count.files}</td><td>{dateLabel(row.createdAt)}</td></tr>)}
 {!rows.length&&<tr><td colSpan={4}>No uploads found.</td></tr>}</tbody></table></div><Pagination url={url} query={query} total={total} hi={hi}/></>
}
