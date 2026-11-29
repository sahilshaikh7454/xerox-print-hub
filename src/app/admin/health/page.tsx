import {adminText} from '@/i18n/admin'
import {locale} from '@/i18n/config'
import {systemHealth} from '@/server/health'
import {dateLabel} from '@/lib/query'
import {BackupControls} from '@/components/admin-forms'
const mb=(bytes:number)=>(bytes/1048576).toLocaleString('en-IN',{maximumFractionDigits:1})+' MB'
export default async function Health(){
 const t=adminText(await locale())
 const s=await systemHealth()
 return <><h1>{t("System health")}</h1>{(!s.deep.ok||!s.schedulerOk||s.drive.used>=.8)&&<p className="notice error" role="status">{t("One or more system checks need attention.")}</p>}
 <section className="card stack"><h2>{t("Services")}</h2><div className="two">{[
  [t("Application"),true],[t("Database"),s.deep.database],[t("Upload volume"),s.deep.writable],[t("Conversion worker"),s.deep.worker],[t("Scheduler"),s.schedulerOk],
 ].map(([name,ok])=><div className="row spread" key={String(name)}><span>{name}</span><span className={'pill '+(ok?'active':'inactive')}>{ok?t("Healthy"):t("Check service")}</span></div>)}</div>
 <p>App version {s.version} · Up {Math.floor(s.uptime/60)} min · HTTPS certificate expiry {s.expires?dateLabel(s.expires):t("unavailable")}</p>
 <p>Google sign-in {s.google?t("configured"):t("unavailable")} · SMTP {s.smtp?t("configured"):t("unavailable")}</p></section>
 <section className="card stack"><h2>{t("Resources")}</h2><p>Disk {Math.round(s.drive.used*100)}% used · {mb(s.drive.free)} available · RAM {mb(s.ramUsed)} of {mb(s.ramTotal)}</p><p>{t("Database")} {mb(s.bytes)} · {s.connections} connections · {s.queue} queued or processing · {s.failures} conversion failures in 24 hours</p></section>
 <section className="card stack"><h2>{t("Database backups")}</h2><p>{s.latest?'Latest '+dateLabel(s.latest.time)+' · '+mb(s.latest.size):t("No scheduled backup has completed yet.")}</p><BackupControls canDownload={Boolean(s.latest)}/></section>
 <section className="card stack"><h2>{t("Recent jobs")}</h2><div className="table-wrap"><table><thead><tr><th>{t("Job")}</th><th>{t("Status")}</th><th>{t("Finished (IST)")}</th><th>{t("Detail")}</th></tr></thead><tbody>{s.runs.map(row=><tr key={row.id}><td>{row.name}</td><td><span className={'pill '+(row.ok?'active':'inactive')}>{row.ok?t("Passed"):t("Failed")}</span></td><td>{dateLabel(row.finishedAt)}</td><td>{row.detail}</td></tr>)}{!s.runs.length&&<tr><td colSpan={4}>{t("No jobs have run yet.")}</td></tr>}</tbody></table></div></section></>
}
