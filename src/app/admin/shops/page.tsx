import {adminText} from '@/i18n/admin'
import {locale} from '@/i18n/config'
import type {Prisma,ShopStatus} from '@prisma/client'
import {db} from '@/server/db'
import {adminAccess} from '@/server/access'
import {filters,pager,pageSize} from '@/lib/query'
import {label} from '@/lib/print'
import {shopStatuses} from '@/lib/schemas'
import {AdminShops} from '@/components/admin-shops'
import {Pagination} from '@/components/pagination'
export default async function Shops({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const t=adminText(await locale())
 await adminAccess()
 const query=filters.parse(await searchParams),{q,status,sort,page,deleted}=query
 const where:Prisma.ShopWhereInput={deletedAt:deleted==='yes'?{not:null}:null,status:shopStatuses.includes(status as ShopStatus)?status as ShopStatus:undefined,...(q?{OR:[{name:{contains:q,mode:'insensitive'}},{slug:{contains:q,mode:'insensitive'}},{owner:{email:{contains:q,mode:'insensitive'}}}]}:{})}
 const [shops,total]=await Promise.all([
  db.shop.findMany({where,orderBy:sort==='name'?{name:'asc'}:{createdAt:sort==='old'?'asc':'desc'},skip:(page-1)*pageSize,take:pageSize,include:{owner:{select:{email:true}}}}),
  db.shop.count({where}),
 ])
 return <><div className="section-heading"><h1>{t("Shops")}</h1><p>{total} {t("matching shops")}</p></div><form className="card filter-form"><label className="field">{t("Search shops")}<input name="q" defaultValue={q} placeholder={t("Shop name, link or email")}/></label><label className="field">{t("Status")}<select name="status" defaultValue={status}><option value="">{t("All")}</option>{shopStatuses.map(item=><option key={item} value={item}>{t(label(item))}</option>)}</select></label><label className="field">{t("Sort")}<select name="sort" defaultValue={sort}><option value="new">{t("Newest first")}</option><option value="old">{t("Oldest first")}</option><option value="name">{t("Shop name")}</option></select></label><label className="check"><input type="checkbox" name="deleted" value="yes" defaultChecked={deleted==='yes'}/> {t("Deleted shops")}</label><button className="button primary">{t("Filter")}</button></form>
 <AdminShops key={pager('/admin/shops',query,page)} current={pager('/admin/shops',query,1)} shops={shops.map(shop=>({...shop,email:shop.owner.email,createdAt:shop.createdAt.toISOString(),validUntil:shop.validUntil?.toISOString()??null,deletedAt:shop.deletedAt?.toISOString()??null}))}/>
 <Pagination url="/admin/shops" query={query} total={total}/></>
}
