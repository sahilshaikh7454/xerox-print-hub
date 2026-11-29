import {adminText} from '@/i18n/admin'
import {locale} from '@/i18n/config'
import {adminAccess} from '@/server/access'
import {db} from '@/server/db'
import {AdminAccounts} from '@/components/admin-forms'
import {Pagination} from '@/components/pagination'
import {filters,pageSize} from '@/lib/query'
export default async function Admins({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const t=adminText(await locale())
 const admin=await adminAccess(),query=filters.parse(await searchParams),where={role:'SUPER_ADMIN' as const}
 const [accounts,total]=await Promise.all([db.user.findMany({where,orderBy:{createdAt:'desc'},skip:(query.page-1)*pageSize,take:pageSize,select:{name:true,email:true,id:true,disabled:true}}),db.user.count({where})])
 return <><h1>{t("Administrators")}</h1><AdminAccounts accounts={accounts} self={admin.id}/><Pagination url="/admin/admins" query={query} total={total}/></>
}
