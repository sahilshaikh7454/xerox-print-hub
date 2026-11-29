import {adminText} from '@/i18n/admin'
import {locale} from '@/i18n/config'
import {adminAccess} from '@/server/access'
import {db} from '@/server/db'
import {AnnouncementForm} from '@/components/admin-forms'
import {Pagination} from '@/components/pagination'
import {filters,pageSize} from '@/lib/query'
export default async function Announcements({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const t=adminText(await locale())
 await adminAccess()
 const query=filters.parse(await searchParams)
 const [shops,items,total]=await Promise.all([db.shop.findMany({where:{deletedAt:null},select:{id:true,name:true,slug:true},orderBy:{name:'asc'},take:150}),db.announcement.findMany({orderBy:{createdAt:'desc'},skip:(query.page-1)*pageSize,take:pageSize}),db.announcement.count()])
 return <><h1>{t("Announcements")}</h1><AnnouncementForm shops={shops} items={items}/><Pagination url="/admin/announcements" query={query} total={total}/></>
}
