import Link from 'next/link'
import {FileUp,LayoutList,LockKeyhole,Printer,QrCode,Smartphone} from 'lucide-react'
import {Footer,Header} from '@/components/header'
import {locale,copy} from '@/i18n/config'
export default async function Home() {
  const lang=await locale(), t=(en:string,hi:string)=>copy(lang,en,hi)
  const steps=[
    [QrCode,t('Put up your QR','अपना QR लगाएँ'),t('Create your shop link and print the QR poster for your counter.','अपनी दुकान का लिंक बनाएँ और काउंटर के लिए QR पोस्टर प्रिंट करें।')],
    [FileUp,t('Customers send files','ग्राहक फ़ाइलें भेजें'),t('They scan, choose their files and print options, and send the order from their phone.','ग्राहक स्कैन करके फ़ाइलें और प्रिंट विकल्प चुनें और फ़ोन से ऑर्डर भेजें।')],
    [Printer,t('Print and hand it over','प्रिंट करें और दें'),t('Open the order in your live queue, print it and mark it ready for pickup.','कतार में ऑर्डर खोलें, प्रिंट करें और तैयार के रूप में चिह्नित करें।')],
  ] as const
  return <><Header/><main>
    <section className="shell hero">
      <div className="hero-copy"><span className="eyebrow"><span className="cyan-dot"/> {t('Made for neighbourhood print shops','स्थानीय प्रिंट दुकानों के लिए')}</span>
      <h1>{t('Your print shop,','आपकी प्रिंट दुकान,')}<br/><em>{t('made simple.','अब और आसान।')}</em></h1>
      <p>{t('Give customers one QR code to send their documents. Preview, print and manage every job from your shop dashboard.','ग्राहकों को दस्तावेज़ भेजने के लिए एक QR कोड दें। दुकान के डैशबोर्ड से हर ऑर्डर देखें और प्रिंट करें।')}</p>
      <div className="row hero-actions"><Link className="button primary" href="/login">{t('Shopkeeper sign in','दुकानदार लॉगिन')}</Link><Link className="button soft" href="/login?mode=signup">{t('Create your shop','दुकान बनाएँ')}</Link></div><p className="section-help">{t('Here to print? Scan the QR code at your shop or open the link they shared.','प्रिंट करवाना है? दुकान का QR कोड स्कैन करें या उनका भेजा लिंक खोलें।')}</p></div>
      <aside className="intro-panel" aria-label={t('Printing with Print Hub','Print Hub से प्रिंट करें')}><h2>{t('From a phone to your printer','फ़ोन से आपके प्रिंटर तक')}</h2>{steps.map(([Icon,title,body])=><div className="intro-item" key={title}><span><Icon size={22}/></span><div><h3>{title}</h3><p>{body}</p></div></div>)}<p className="intro-note">{t('Customers do not need an account. Payments happen at your shop.','ग्राहकों को खाता नहीं बनाना पड़ता। भुगतान आपकी दुकान पर होता है।')}</p></aside>
    </section>
    <section className="shell section" id="how"><div className="section-heading"><h2>{t('Everything you need at the counter','काउंटर पर ज़रूरत की हर चीज़')}</h2><p>{t('Share your shop link. Receive documents. Open an order and print.','दुकान का लिंक भेजें। दस्तावेज़ पाएँ। ऑर्डर खोलें और प्रिंट करें।')}</p></div></section>
    <section className="shell section" id="features"><div className="feature-grid"><article className="card feature-dark"><LayoutList size={29}/><h2>{t('One live queue','एक लाइव कतार')}</h2><p>{t('See incoming orders, print instructions and pickup status in one place.','नए ऑर्डर, प्रिंट निर्देश और पिकअप स्थिति एक जगह देखें।')}</p></article><article className="card"><Smartphone size={25}/><h3>{t('No customer account','ग्राहक खाते की ज़रूरत नहीं')}</h3><p>{t('Open the shop link and upload directly from any phone.','दुकान का लिंक खोलें और सीधे फ़ोन से अपलोड करें।')}</p></article><article className="card"><LockKeyhole size={25}/><h3>{t('Private documents','निजी दस्तावेज़')}</h3><p>{t('Shopkeepers access their own orders. Documents are deleted on a schedule.','दुकानदार अपने ऑर्डर देख सकते हैं। दस्तावेज़ तय समय पर मिटते हैं।')}</p></article></div></section>
    <section className="shell section faq" id="faq"><div className="section-heading"><h2>{t('Common questions','आम सवाल')}</h2></div>{[
      [t('Which files can customers send?','ग्राहक कौन-सी फ़ाइलें भेज सकते हैं?'),t('Shops can accept PDFs, photos and common Word, PowerPoint and Excel formats. Each shop sets its own upload limits.','दुकानें PDF, फ़ोटो और सामान्य Word, PowerPoint और Excel फ़ाइलें ले सकती हैं। हर दुकान अपनी सीमा तय करती है।')],
      [t('How do customers pay?','ग्राहक भुगतान कैसे करते हैं?'),t('Customers pay at pickup. Shops with a UPI ID can show a payment QR on the tracking page.','ग्राहक प्रिंट लेते समय भुगतान करते हैं। UPI ID वाली दुकानें ट्रैकिंग पेज पर भुगतान QR दिखा सकती हैं।')],
      [t('Can I use my current printer?','क्या मैं अपना मौजूदा प्रिंटर इस्तेमाल कर सकता हूँ?'),t('Yes. Open the print-ready PDF and choose a printer available on your shop computer.','हाँ। प्रिंट के लिए तैयार PDF खोलें और दुकान के कंप्यूटर पर उपलब्ध प्रिंटर चुनें।')],
    ].map(([q,a])=><details className="card" key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
    <section className="shell section"><div className="cta card"><h2>{t('Ready to receive print orders?','प्रिंट ऑर्डर लेने के लिए तैयार?')}</h2><Link href="/login?mode=signup" className="button primary">{t('Create your shop','दुकान बनाएँ')}</Link></div></section>
  </main><Footer/></>
}
