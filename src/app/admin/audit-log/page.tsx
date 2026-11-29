import {adminText} from '@/i18n/admin'
import {locale} from '@/i18n/config'
import {adminAccess} from '@/server/access'
import {db} from '@/server/db'
import {Pagination} from '@/components/pagination'
import {dateLabel,dateStart,dateEnd,filters,pageSize} from '@/lib/query'
import {label} from '@/lib/print'
export default async function AuditLog({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const t=adminText(await locale())
 await adminAccess()
 const query=filters.parse(await searchParams)
 const {q,status,from,to}=query
 const filter={...(q?{OR:[{action:{contains:q,mode:'insensitive' as const}},{entityId:{contains:q}},{actorId:{contains:q}}]}:{}),entity:status||undefined,createdAt:{gte:from?dateStart(from):undefined,lt:to?dateEnd(to):undefined}}
 const [rows,total]=await Promise.all([db.auditLog.findMany({where:filter,skip:(query.page-1)*pageSize,take:pageSize,orderBy:{createdAt:'desc'}}),db.auditLog.count({where:filter})])
 const actors=await db.user.findMany({where:{id:{in:rows.map(row=>row.actorId)}},select:{id:true,email:true}})
 return <><h1>{t("Audit log")}</h1><form className="card filter-form"><label className="field">{t("Search action, actor ID or target")}<input name="q" defaultValue={q}/></label><label className="field">{t("Resource")}<select name="status" defaultValue={status}><option value="">{t("All")}</option>{['shop','admin','announcement','settings','backup'].map(item=><option key={item}>{item}</option>)}</select></label><label className="field">{t("From")}<input name="from" type="date" defaultValue={from}/></label><label className="field">{t("To")}<input name="to" type="date" defaultValue={to}/></label><button className="button primary">{t("Filter")}</button></form>
 <div className="card table-wrap"><table><thead><tr><th>{t("Timestamp (IST)")}</th><th>{t("Actor")}</th><th>{t("Action")}</th><th>{t("Target")}</th><th>{t("Changes")}</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{dateLabel(row.createdAt)}</td><td>{actors.find(actor=>actor.id===row.actorId)?.email??row.actorId}<small>{row.ip}</small></td><td>{label(row.action)}</td><td>{row.entity}<small>{row.entityId}</small></td><td>{(row.before||row.after)&&<details><summary>{t("Before and after")}</summary><pre>{JSON.stringify({before:row.before,after:row.after},null,2)}</pre></details>}</td></tr>)}{!rows.length&&<tr><td colSpan={5}>{t("No matching actions.")}</td></tr>}</tbody></table></div>
 <Pagination total={total} query={query} url="/admin/audit-log"/></>
}
