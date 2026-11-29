import {HistoryPage} from '@/components/history-page'
export default function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){return <HistoryPage admin searchParams={searchParams}/>}
