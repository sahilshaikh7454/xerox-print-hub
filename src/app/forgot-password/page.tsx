import {RecoveryPage} from '@/components/recovery-page'
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default function Page({searchParams}:{searchParams:Promise<{token?:string}>}){return <RecoveryPage mode="forgot" searchParams={searchParams}/>}
