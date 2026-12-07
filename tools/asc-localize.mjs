// Create/refresh an editable App Store version and apply localized store listings
// (subtitle, keywords, promo, description) for multiple App Store locales.
//   node tools/asc-localize.mjs 1.3.0
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';

const KEY_PATH = process.env.ASC_KEY_PATH ?? 'D:/VM Linux 2/PROJECTS/uzmini-cenu/.secrets/AuthKey_VT9T8N85PX.p8';
const KID = process.env.ASC_KEY_ID ?? 'VT9T8N85PX';
const ISS = process.env.ASC_ISSUER_ID ?? '5cb73313-0bc9-4f59-ab41-723263fae956';
const APP = '6818539794';
const SUPPORT = 'https://mortukans.github.io/memory-swipe/support/';
const MARKETING = 'https://mortukans.github.io/memory-swipe/';
const PRIVACY = 'https://mortukans.github.io/memory-swipe/privacy/';

// Per-locale: { subtitle(<=30), keywords(<=100), promotionalText(<=170), description, whatsNew, name? }
// Free-offer wording avoids pricing words in name/subtitle (App Store guideline 2.3.7).
const L = {
 'en-US': {
  subtitle: 'Photo Cleaner & Memories',
  keywords: 'delete,storage,space,declutter,gallery,camera roll,duplicates,cleaner,memories,tidy',
  promotionalText: 'FREE until 1 January 2027! Swipe your camera roll, keep what matters and free up storage. Private, on your iPhone.',
  whatsNew: 'Now in 37 languages.\n• Find duplicates and similar photos.\n• "On this day" memories and a daily reminder.\n• Favourite button that saves to Photos.',
  description: `FREE until 1 January 2027.

Your camera roll is full, and so is your storage. Memory Swipe turns tidying it into a calm ritual: one photo at a time, like flipping through prints.

Swipe right to keep. Swipe left to set aside. Nothing is deleted by a swipe — everything you set aside waits in Review, and deletion only happens after you confirm.

• Duplicates & similar: find near-identical shots and keep the best
• On this day: rediscover photos from today's date in past years
• Favourite button that saves to the Photos app
• By month, by album, short or long videos

Private by design: no account, no uploads, no ads, no analytics. The app makes no network requests; your photos never leave your phone. Available in 37 languages.`,
 },
 'de-DE': {
  subtitle: 'Fotos aufräumen & mehr Platz',
  keywords: 'löschen,speicher,aufräumen,galerie,duplikate,speicherplatz,fotos,reinigen,erinnerungen',
  promotionalText: 'Bis 1. Januar 2027 KOSTENLOS! Wische durch deine Kamerarolle, behalte das Wichtige und schaff Speicher frei. Privat, auf deinem iPhone.',
  whatsNew: 'Jetzt in 37 Sprachen.\n• Duplikate und ähnliche Fotos finden.\n• „An diesem Tag“ und tägliche Erinnerung.\n• Favoriten-Button, der in Fotos speichert.',
  description: `Bis 1. Januar 2027 KOSTENLOS.

Deine Kamerarolle ist voll, dein Speicher auch. Memory Swipe macht das Aufräumen zu einem ruhigen Ritual: ein Foto nach dem anderen, wie beim Durchblättern von Abzügen.

Nach rechts wischen zum Behalten. Nach links zum Zurücklegen. Nichts wird durch Wischen gelöscht – alles Zurückgelegte wartet in „Prüfen“, und gelöscht wird erst nach deiner Bestätigung.

• Duplikate & Ähnliche: fast identische Aufnahmen finden und die beste behalten
• An diesem Tag: Fotos von diesem Datum aus früheren Jahren
• Favoriten-Button, der in der Fotos-App speichert
• Nach Monat, nach Album, kurze oder lange Videos

Privat by design: kein Konto, keine Uploads, keine Werbung, keine Analyse. Die App stellt keine Netzwerkanfragen; deine Fotos verlassen nie dein Telefon. In 37 Sprachen verfügbar.`,
 },
 'fr-FR': {
  subtitle: 'Nettoyer photos & souvenirs',
  keywords: 'supprimer,stockage,nettoyer,galerie,doublons,espace,photos,ménage,souvenirs',
  promotionalText: 'GRATUIT jusqu\u2019au 1er janvier 2027 ! Balaie ta pellicule, garde l\u2019essentiel et libère du stockage. Privé, sur ton iPhone.',
  whatsNew: 'Désormais en 37 langues.\n• Trouve les doublons et photos similaires.\n• « Ce jour-là » et rappel quotidien.\n• Bouton Favori qui enregistre dans Photos.',
  description: `GRATUIT jusqu\u2019au 1er janvier 2027.

Ta pellicule est pleine, ton stockage aussi. Memory Swipe transforme le tri en rituel apaisant : une photo à la fois, comme on feuillette des tirages.

Balaie à droite pour garder. À gauche pour mettre de côté. Rien n\u2019est supprimé d\u2019un balayage — tout ce que tu mets de côté attend dans Revoir, et la suppression n\u2019a lieu qu\u2019après ta confirmation.

• Doublons & similaires : trouve les clichés presque identiques et garde le meilleur
• Ce jour-là : retrouve les photos de cette date les années passées
• Bouton Favori qui enregistre dans l\u2019app Photos
• Par mois, par album, vidéos courtes ou longues

Privé par conception : pas de compte, aucun envoi, pas de pub, pas d\u2019analyse. L\u2019app ne fait aucune requête réseau ; tes photos ne quittent jamais ton téléphone. Disponible en 37 langues.`,
 },
 'es-ES': {
  subtitle: 'Limpia fotos y recuerdos',
  keywords: 'borrar,almacenamiento,limpiar,galería,duplicados,espacio,fotos,memoria,recuerdos,organizar',
  promotionalText: '\u00a1GRATIS hasta el 1 de enero de 2027! Desliza por tu carrete, guarda lo que importa y libera almacenamiento. Privado, en tu iPhone.',
  whatsNew: 'Ahora en 37 idiomas.\n• Encuentra duplicados y fotos similares.\n• «Un día como hoy» y recordatorio diario.\n• Botón de favorito que guarda en Fotos.',
  description: `GRATIS hasta el 1 de enero de 2027.

Tu carrete está lleno, y tu almacenamiento también. Memory Swipe convierte ordenarlo en un ritual tranquilo: una foto a la vez, como pasar un montón de copias.

Desliza a la derecha para guardar. A la izquierda para apartar. Nada se borra con un deslizamiento: todo lo que apartas espera en Revisar, y solo se borra tras tu confirmación.

• Duplicados y similares: encuentra fotos casi idénticas y quédate con la mejor
• Un día como hoy: redescubre fotos de esta fecha en años anteriores
• Botón de favorito que guarda en la app Fotos
• Por mes, por álbum, vídeos cortos o largos

Privado por diseño: sin cuenta, sin subidas, sin anuncios, sin analíticas. La app no hace peticiones de red; tus fotos nunca salen de tu teléfono. Disponible en 37 idiomas.`,
 },
 'pt-BR': {
  subtitle: 'Limpe fotos e memórias',
  keywords: 'apagar,armazenamento,limpar,galeria,duplicadas,espaço,fotos,memória,organizar,limpeza',
  promotionalText: 'GRÁTIS até 1\u00ba de janeiro de 2027! Deslize pelo seu rolo, guarde o que importa e libere espaço. Privado, no seu iPhone.',
  whatsNew: 'Agora em 37 idiomas.\n• Encontre duplicatas e fotos semelhantes.\n• "Neste dia" e lembrete diário.\n• Botão de favorito que salva no Fotos.',
  description: `GRÁTIS até 1\u00ba de janeiro de 2027.

Seu rolo da câmera está cheio, e seu armazenamento também. O Memory Swipe transforma a arrumação em um ritual calmo: uma foto de cada vez, como folhear fotos impressas.

Deslize para a direita para manter. Para a esquerda para separar. Nada é apagado com um deslize — tudo o que você separa espera em Revisar, e a exclusão só acontece após você confirmar.

• Duplicatas e semelhantes: encontre fotos quase idênticas e fique com a melhor
• Neste dia: redescubra fotos desta data em anos anteriores
• Botão de favorito que salva no app Fotos
• Por mês, por álbum, vídeos curtos ou longos

Privado por princípio: sem conta, sem envios, sem anúncios, sem análises. O app não faz requisições de rede; suas fotos nunca saem do seu telefone. Disponível em 37 idiomas.`,
 },
 'it': {
  subtitle: 'Pulisci foto e ricordi',
  keywords: 'eliminare,spazio,pulire,galleria,duplicati,archiviazione,foto,ricordi,ordinare',
  promotionalText: 'GRATIS fino al 1\u00ba gennaio 2027! Scorri il rullino, tieni ciò che conta e libera spazio. Privato, sul tuo iPhone.',
  whatsNew: 'Ora in 37 lingue.\n• Trova duplicati e foto simili.\n• "Questo giorno" e promemoria giornaliero.\n• Pulsante preferiti che salva in Foto.',
  description: `GRATIS fino al 1\u00ba gennaio 2027.

Il tuo rullino è pieno, e anche lo spazio. Memory Swipe trasforma il riordino in un rituale tranquillo: una foto alla volta, come sfogliare delle stampe.

Scorri a destra per tenere. A sinistra per mettere da parte. Niente viene eliminato con uno scorrimento: tutto ciò che metti da parte aspetta in Rivedi, e l\u2019eliminazione avviene solo dopo la tua conferma.

• Duplicati e simili: trova scatti quasi identici e tieni il migliore
• Questo giorno: riscopri le foto di questa data negli anni passati
• Pulsante preferiti che salva nell\u2019app Foto
• Per mese, per album, video brevi o lunghi

Privato per scelta: nessun account, nessun caricamento, nessuna pubblicità, nessuna analisi. L\u2019app non fa richieste di rete; le tue foto non lasciano mai il telefono. Disponibile in 37 lingue.`,
 },
 'ru': {
  subtitle: 'Очистка фото и воспоминания',
  keywords: 'удалить,память,очистка,галерея,дубликаты,место,фото,хранилище,воспоминания',
  promotionalText: 'БЕСПЛАТНО до 1 января 2027! Листай плёнку, оставляй важное и освобождай место. Приватно, на твоём iPhone.',
  whatsNew: 'Теперь на 37 языках.\n• Поиск дубликатов и похожих фото.\n• «В этот день» и ежедневное напоминание.\n• Кнопка избранного с сохранением в Фото.',
  description: `БЕСПЛАТНО до 1 января 2027.

Плёнка переполнена, память тоже. Memory Swipe превращает уборку в спокойный ритуал: по одному фото за раз, как перебирая отпечатки.

Свайп вправо — оставить. Влево — отложить. Свайпом ничего не удаляется: всё отложенное ждёт в «Проверке», а удаление происходит только после твоего подтверждения.

• Дубликаты и похожие: найди почти одинаковые кадры и оставь лучший
• В этот день: заново открой фото этой даты за прошлые годы
• Кнопка избранного с сохранением в приложение Фото
• По месяцам, по альбомам, короткие или длинные видео

Приватно по умолчанию: без аккаунта, без загрузок, без рекламы, без аналитики. Приложение не делает сетевых запросов; фото никогда не покидают телефон. Доступно на 37 языках.`,
 },
 'nl-NL': {
  subtitle: "Foto's opruimen & meer",
  keywords: 'verwijderen,opslag,opruimen,galerij,duplicaten,ruimte,fotos,geheugen,opschonen',
  promotionalText: 'GRATIS tot 1 januari 2027! Veeg door je filmrol, houd wat telt en maak opslag vrij. Privé, op je iPhone.',
  whatsNew: 'Nu in 37 talen.\n• Vind duplicaten en gelijkende foto\u2019s.\n• "Op deze dag" en dagelijkse herinnering.\n• Favorietenknop die opslaat in Foto\u2019s.',
  description: `GRATIS tot 1 januari 2027.

Je filmrol zit vol, je opslag ook. Memory Swipe maakt opruimen tot een rustig ritueel: één foto tegelijk, alsof je door afdrukken bladert.

Veeg naar rechts om te houden. Naar links om apart te leggen. Niets wordt verwijderd door een veeg — alles wat je apart legt wacht in Bekijken, en verwijderen gebeurt pas na je bevestiging.

• Duplicaten & gelijkende: vind bijna identieke foto\u2019s en houd de beste
• Op deze dag: herontdek foto\u2019s van deze datum uit eerdere jaren
• Favorietenknop die opslaat in de Foto\u2019s-app
• Per maand, per album, korte of lange video\u2019s

Privé van opzet: geen account, geen uploads, geen advertenties, geen analyse. De app doet geen netwerkverzoeken; je foto\u2019s verlaten nooit je telefoon. Beschikbaar in 37 talen.`,
 },
 'tr': {
  subtitle: 'Fotoğraf temizleyici',
  keywords: 'sil,depolama,temizle,galeri,yinelenen,alan,fotoğraf,anılar,düzenle',
  promotionalText: '1 Ocak 2027\u2019ye kadar ÜCRETSİZ! Kamera rulonu kaydır, önemli olanı tut ve yer aç. Gizli, iPhone\u2019unda.',
  whatsNew: 'Artık 37 dilde.\n• Yinelenen ve benzer fotoğrafları bul.\n• "Bugün" anıları ve günlük hatırlatıcı.\n• Fotoğraflar\u2019a kaydeden favori düğmesi.',
  description: `1 Ocak 2027\u2019ye kadar ÜCRETSİZ.

Kamera rulon dolu, depolaman da öyle. Memory Swipe düzenlemeyi sakin bir ritüele dönüştürür: her seferinde tek fotoğraf, baskıları karıştırır gibi.

Tutmak için sağa kaydır. Ayırmak için sola. Kaydırmayla hiçbir şey silinmez — ayırdığın her şey Gözden geçir\u2019de bekler ve silme yalnızca sen onayladıktan sonra olur.

• Yinelenenler ve benzerler: neredeyse aynı kareleri bul ve en iyisini tut
• Bugün: geçmiş yılların bu gününe ait fotoğrafları yeniden keşfet
• Fotoğraflar uygulamasına kaydeden favori düğmesi
• Aya göre, albüme göre, kısa veya uzun videolar

Tasarımı gereği gizli: hesap yok, yükleme yok, reklam yok, analiz yok. Uygulama ağ isteği yapmaz; fotoğrafların telefonundan asla çıkmaz. 37 dilde mevcut.`,
 },
 'ja': {
  subtitle: '写真整理とストレージ節約',
  keywords: '写真整理,ストレージ,削除,重複,容量,ギャラリー,思い出,クリーナー,節約',
  promotionalText: '2027年1月1日まで無料！カメラロールをスワイプして、大切なものを残し、ストレージを空けましょう。あなたのiPhoneで、プライベートに。',
  whatsNew: '37言語に対応しました。\n• 重複や似ている写真を見つけます。\n• 「思い出の日」と毎日のリマインダー。\n• 写真に保存するお気に入りボタン。',
  description: `2027年1月1日まで無料。

カメラロールもストレージもいっぱい。Memory Swipe は、片づけを穏やかなひとときに変えます。プリントをめくるように、一枚ずつ。

右にスワイプで残す。左で取り分け。スワイプで削除されることはありません。取り分けたものは「確認」で待ち、削除はあなたが確認してからだけ行われます。

• 重複と類似：ほぼ同じ写真を見つけ、いちばんよいものを残す
• 思い出の日：過去の同じ日付の写真をもう一度
• 写真アプリに保存するお気に入りボタン
• 月ごと、アルバムごと、短い／長いビデオ

はじめからプライベート：アカウントなし、アップロードなし、広告なし、解析なし。ネットワーク通信は一切なく、写真が端末の外に出ることはありません。37言語に対応。`,
 },
 'ko': {
  subtitle: '사진 정리 및 저장공간',
  keywords: '사진정리,저장공간,삭제,중복,용량,갤러리,추억,클리너,정리',
  promotionalText: '2027년 1월 1일까지 무료! 카메라 롤을 넘기며 소중한 것은 남기고 저장공간을 확보하세요. 당신의 iPhone에서, 비공개로.',
  whatsNew: '이제 37개 언어를 지원합니다.\n• 중복과 비슷한 사진을 찾아요.\n• "오늘 같은 날"과 매일 알림.\n• 사진에 저장하는 즐겨찾기 버튼.',
  description: `2027년 1월 1일까지 무료.

카메라 롤도 저장공간도 가득 찼어요. Memory Swipe는 정리를 차분한 의식으로 바꿔요. 인화된 사진을 넘기듯, 한 번에 한 장씩.

오른쪽으로 넘기면 보관, 왼쪽으로 넘기면 따로 두기. 넘기는 것만으로는 아무것도 삭제되지 않아요. 따로 둔 것은 검토에서 기다리고, 삭제는 확인한 뒤에만 일어나요.

• 중복 및 유사: 거의 같은 사진을 찾아 가장 좋은 것을 남겨요
• 오늘 같은 날: 지난 해 오늘의 사진을 다시 발견
• 사진 앱에 저장하는 즐겨찾기 버튼
• 달별, 앨범별, 짧은/긴 비디오

처음부터 비공개: 계정 없음, 업로드 없음, 광고 없음, 분석 없음. 네트워크 요청이 전혀 없어 사진이 기기를 벗어나지 않아요. 37개 언어 지원.`,
 },
 'zh-Hans': {
  subtitle: '照片清理与回忆',
  keywords: '照片清理,存储,删除,重复,空间,相册,回忆,清理,整理',
  promotionalText: '2027年1月1日前免费！滑动相机胶卷，留下重要的，腾出存储空间。在你的 iPhone 上，私密无忧。',
  whatsNew: '现已支持 37 种语言。\n• 查找重复与相似照片。\n• “那年今日”回忆与每日提醒。\n• 收藏按钮，保存到“照片”。',
  description: `2027年1月1日前免费。

相机胶卷满了，存储也满了。Memory Swipe 把整理变成一段平静的仪式：一张一张，像翻看冲印的照片。

向右滑动保留，向左搁置。滑动不会删除任何东西——你搁置的一切都在“检查”中等待，只有在你确认后才会删除。

• 重复与相似：找出几乎相同的照片，留下最好的一张
• 那年今日：重新发现往年今日的照片
• 收藏按钮，保存到“照片”App
• 按月份、按相簿、短视频或长视频

天生私密：无需账户、不上传、无广告、无分析。App 不进行任何网络请求；你的照片永不离开手机。支持 37 种语言。`,
 },
 'zh-Hant': {
  subtitle: '照片清理與回憶',
  keywords: '照片清理,儲存空間,刪除,重複,空間,相簿,回憶,清理,整理',
  promotionalText: '2027年1月1日前免費！滑動相機膠卷，留下重要的，騰出儲存空間。在你的 iPhone 上，私密無憂。',
  whatsNew: '現已支援 37 種語言。\n• 尋找重複與相似照片。\n• 「那年今日」回憶與每日提醒。\n• 收藏按鈕，儲存到「照片」。',
  description: `2027年1月1日前免費。

相機膠卷滿了，儲存空間也滿了。Memory Swipe 把整理變成一段平靜的儀式：一張一張，像翻看沖印的照片。

向右滑動保留，向左擱置。滑動不會刪除任何東西——你擱置的一切都在「檢查」中等待，只有在你確認後才會刪除。

• 重複與相似：找出幾乎相同的照片，留下最好的一張
• 那年今日：重新發現往年今日的照片
• 收藏按鈕，儲存到「照片」App
• 依月份、依相簿、短影片或長影片

天生私密：無需帳號、不上傳、無廣告、無分析。App 不進行任何網路請求；你的照片永不離開手機。支援 37 種語言。`,
 },
};

for (const [loc, m] of Object.entries(L)) {
  for (const [k, max] of [['subtitle', 30], ['keywords', 100], ['promotionalText', 170], ['description', 4000], ['whatsNew', 4000]]) {
    if (m[k] && m[k].length > max) throw new Error(`${loc}.${k} is ${m[k].length} chars (max ${max})`);
  }
}

const key = readFileSync(KEY_PATH, 'utf8');
const now = Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const data = `${b64({ alg: 'ES256', kid: KID, typ: 'JWT' })}.${b64({ iss: ISS, iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' })}`;
const token = `${data}.${crypto.sign('SHA256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
async function api(method, p, body) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${p}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(j?.errors?.map((e) => e.detail) ?? j).slice(0, 500)}`);
  return j;
}

const vs = process.argv[2] ?? '1.3.0';
// Find or create the editable version.
let versions = (await api('GET', `/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=10`)).data;
let v = versions.find((x) => x.attributes.versionString === vs);
if (!v) {
  v = (await api('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: vs, releaseType: 'AFTER_APPROVAL', copyright: '2026 Mārtiņš Mortukāns' }, relationships: { app: { data: { type: 'apps', id: APP } } } } })).data;
  console.log('created version', vs);
} else console.log('using version', vs, v.attributes.appStoreState);

const verLocs = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data;
const info = (await api('GET', `/v1/apps/${APP}/appInfos`)).data.find((i) => (i.attributes.appStoreState ?? i.attributes.state) !== 'READY_FOR_SALE') ?? (await api('GET', `/v1/apps/${APP}/appInfos`)).data[0];
const infoLocs = (await api('GET', `/v1/appInfos/${info.id}/appInfoLocalizations`)).data;

for (const [loc, m] of Object.entries(L)) {
  // version localization (description, keywords, promo, whatsNew, urls)
  let vl = verLocs.find((x) => x.attributes.locale === loc);
  const vAttrs = { description: m.description, keywords: m.keywords, promotionalText: m.promotionalText, whatsNew: m.whatsNew, supportUrl: SUPPORT, marketingUrl: MARKETING };
  if (vl) await api('PATCH', `/v1/appStoreVersionLocalizations/${vl.id}`, { data: { type: 'appStoreVersionLocalizations', id: vl.id, attributes: vAttrs } });
  else vl = (await api('POST', '/v1/appStoreVersionLocalizations', { data: { type: 'appStoreVersionLocalizations', attributes: { locale: loc, ...vAttrs }, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } } } })).data;
  // app info localization (subtitle, privacy url). Adding a version localization for a
  // new locale auto-creates the matching appInfoLocalization, so our cached list can be
  // stale — look it up fresh and PATCH; only POST when it genuinely does not exist yet.
  const iAttrs = { name: 'Memory Swipe: Photo Cleanup', subtitle: m.subtitle, privacyPolicyUrl: PRIVACY };
  let il = infoLocs.find((x) => x.attributes.locale === loc)
    ?? (await api('GET', `/v1/appInfos/${info.id}/appInfoLocalizations?limit=200`)).data.find((x) => x.attributes.locale === loc);
  if (il) await api('PATCH', `/v1/appInfoLocalizations/${il.id}`, { data: { type: 'appInfoLocalizations', id: il.id, attributes: { subtitle: m.subtitle, privacyPolicyUrl: PRIVACY } } });
  else { il = (await api('POST', '/v1/appInfoLocalizations', { data: { type: 'appInfoLocalizations', attributes: { locale: loc, ...iAttrs }, relationships: { appInfo: { data: { type: 'appInfos', id: info.id } } } } })).data; infoLocs.push(il); }
  console.log('localized', loc);
}
console.log('done:', Object.keys(L).length, 'locales on version', vs);
