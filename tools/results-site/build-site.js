// 建置活動成果網頁：node build-site.js <匯出的試算表.xlsx> <三梯次照片資料夾> <輸出資料夾>
const fs = require('fs'), path = require('path');
const sharp = require('sharp');
const { readWorkbook, records } = require('./xlsx-lite.js');
const [XLSX, PHOTO_DIR, OUT] = process.argv.slice(2);
const assert = (ok, msg) => { if (!ok) throw new Error('檢查未通過：' + msg); };

const SESSIONS = [
  { key: '第一梯次', date: '115/10/17（六）–10/18（日）', short: '10/17–18' },
  { key: '第二梯次', date: '115/11/14（六）–11/15（日）', short: '11/14–15' },
  { key: '第三梯次', date: '115/11/21（六）–11/22（日）', short: '11/21–22' }
];
const STAFF = ['長官', '工作人員', '長官/工作人員'];
const idOf = v => { const s = String(v).trim(); return STAFF.includes(s) ? '長官/工作人員' : (s === '西醫UGY' ? '西醫UGY/醫事職類UGY' : s); };
const IDS = ['臨床教師', '西醫PGY', '醫事職類PGY', '西醫UGY/醫事職類UGY', '長官/工作人員'];
const wb = readWorkbook(XLSX);

// 報名
const reg = records(wb, '活動報名資料');
SESSIONS.forEach(s => { s.comp = Object.fromEntries(IDS.map(k => [k, 0])); });
reg.forEach(r => { const s = SESSIONS.find(x => x.key === String(r['梯次']).trim()); const k = idOf(r['身分']); assert(s && s.comp[k] !== undefined, '未知的梯次或身分 ' + r['梯次'] + '／' + r['身分']); s.comp[k]++; });
SESSIONS.forEach(s => { s.reg = IDS.reduce((n, k) => n + s.comp[k], 0); });

// 問卷
const QK = ['Q1 飲食文化｜認識臺南飲食文化與生活', 'Q2 飲食文化｜理解飲食與健康的關聯', 'Q3 飲食文化｜照護時留意病人飲食習慣', 'Q4 社區照護｜了解病人在醫院外的生活', 'Q5 社區照護｜家庭與社區資源的重要性', 'Q6 社區照護｜跨職類交流與合作', 'Q7 自我覺察｜覺察自己的情緒與身心', 'Q8 自我覺察｜反思專業價值與初衷', 'Q9 自我覺察｜把體會帶回日常工作', 'Q10 整體滿意度', 'Q11 課程規劃｜適合納入例行課程'];
const QLABEL = ['認識臺南飲食文化與生活', '理解飲食與健康的關聯', '照護時留意病人飲食習慣', '了解病人在醫院外的生活', '家庭與社區資源的重要性', '跨職類交流與合作', '覺察自己的情緒與身心', '反思專業價值與初衷', '把體會帶回日常工作', '整體滿意度', '適合納入例行課程'];
const QTEXT = [
  '透過府城小吃、府城食府與俗女餐桌等在地飲食體驗，我更認識臺南的飲食文化與生活樣貌。',
  '我更能理解飲食習慣、家庭與文化背景，如何影響民眾的健康與疾病。',
  '未來在衛教或照護時，我會更留意病人的飲食文化與生活習慣。',
  '走讀老城巷弄、廟宇、老街與農村聚落，讓我更了解病人在醫院之外的生活情境。',
  '我更能體會家庭、鄰里與社區資源，對民眾健康及連續性照護的重要性。',
  '活動中與不同職類夥伴的交流，有助於我日後的跨職類團隊合作。',
  '活動讓我有機會放慢腳步，覺察自己當下的情緒與身心狀態。',
  '活動促使我反思自己的專業價值、職涯方向與投入醫療的初衷。',
  '我願意把這兩天的體會帶回日常工作，調整與病人、同儕相處的方式。',
  '整體而言，我對本次活動（行程安排、導覽解說、交通與餐食）感到滿意。',
  '我認為類似的走讀體驗活動，適合納入例行的教學課程中。'
];
const resp = [];
SESSIONS.forEach((s, si) => records(wb, s.key + '活動滿意度調查').forEach(r => resp.push({
  si, identity: idOf(r['身分']), q: QK.map(k => { const v = Number(r[k]); return v >= 1 && v <= 5 ? v : null; }),
  story: String(r['最感動的一段話'] || ''), suggest: String(r['其他建議或回饋'] || '').trim(), social: !!String(r['社群媒體截圖'] || '').trim()
})));
SESSIONS.forEach((s, si) => { s.resp = resp.filter(x => x.si === si).length; });
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const vals = (i, list = resp) => list.map(x => x.q[i]).filter(v => v != null);
const qs = QK.map((k, i) => {
  const v = vals(i), dist = [1, 2, 3, 4, 5].map(n => v.filter(x => x === n).length);
  assert(v.length === resp.length, k + ' 有未作答');
  assert(dist[0] === 0 && dist[1] === 0, k + ' 有人選 1 或 2 分（標題寫沒有人選不同意）');
  return { label: QLABEL[i], text: QTEXT[i], mean: mean(v), agree: (dist[3] + dist[4]) / v.length, dist };
});
const facet = (key, name, a, b) => {
  const all = []; resp.forEach(x => x.q.slice(a, b).forEach(y => all.push(y)));
  const bySession = SESSIONS.map((s, si) => { const v = []; resp.filter(x => x.si === si).forEach(x => x.q.slice(a, b).forEach(y => v.push(y))); return mean(v); });
  assert(Math.max(...bySession) - Math.min(...bySession) <= 0.25, name + ' 三梯次差距超過 0.25（說明文字寫 0.25 以內）');
  bySession.forEach((m, si) => assert(m >= 4.6, name + ' ' + SESSIONS[si].key + ' 平均 ' + m.toFixed(2) + ' 低於 4.6（標題寫 4.6 以上）'));
  return { key, name, mean: mean(all), agree: all.filter(y => y >= 4).length / all.length, bySession };
};
const staff = SESSIONS.reduce((n, s) => n + s.comp['長官/工作人員'], 0);
const regTotal = reg.length, learners = regTotal - staff;
const learnerResp = resp.filter(x => x.identity !== '長官/工作人員').length;
const idTotals = IDS.map(k => SESSIONS.reduce((n, s) => n + s.comp[k], 0));
assert(idTotals[0] === Math.max(...idTotals), '臨床教師不是人數最多的身分（標題寫臨床教師最多）');
SESSIONS.forEach(s => assert(reg.some(r => String(r['梯次']).trim() === s.key && String(r['身分']).trim() === '長官'), s.key + ' 沒有長官（標題寫各有長官同行）'));

// 引言：必須逐字出現在該梯次、該身分學員的回覆中（⋯⋯ 為省略處；句末可補「。」）
const norm = s => String(s).replace(/\s+/g, '').replace(/[『]/g, '「').replace(/[』]/g, '」');
const Q = (text, session, identity, note) => {
  const si = SESSIONS.findIndex(s => s.key === session);
  const parts = text.split('⋯⋯').map(p => norm(p).replace(/。$/, '')).filter(Boolean);
  assert(resp.some(x => x.si === si && x.identity === identity && parts.every(p => (norm(x.story) + '｜' + norm(x.suggest)).includes(p))), '引言與原文不符：' + text);
  return { text, by: session + '｜' + identity + (note ? '（' + note + '）' : '') };
};
const T = '臨床教師', UGY = '西醫UGY/醫事職類UGY';
const quotes = {
  p360: [Q('圓滿的人生要有三百六十度，工作只是其中九十度⋯⋯要朝向360度來填滿我的人生。', '第一梯次', T, '引許文龍董事長語'),
         Q('美食能撫慰人心、大自然能放鬆舒心、文藝能療癒身心。我已經充飽電，可以再回去臨床崗位上努力照護個案了。', '第三梯次', T)],
  food: [Q('看著原本平凡的食材，經過雙手慢慢塑造成一個個紅通通、充滿祝福意涵的紅龜糕，心中有一種單純而踏實的感動。', '第二梯次', T),
         Q('理解到居住地對病人的飲食習慣生活習慣都有明顯的影響，未來在衛教方面可作為有利的參考。', '第三梯次', T)],
  care: [Q('或許可以體會為什麼他們有些時間點無法服用⋯⋯但可以讓我們多點同理心，一起跟病人討論。', '第一梯次', T),
         Q('偏鄉地區常常有高齡化和年輕人不足的問題，若生病時的照護和家庭支持以及往返醫院的問題都是未來在面對病人時需要考量的。', '第一梯次', T),
         Q('如同在照顧病人一樣，各職類的同仁在其專業的領域，共同守護病人安全，讓病人安心，醫療團隊也安心。', '第三梯次', T)],
  self: [Q('坐在四草綠色隧道的竹筏上⋯⋯總是習慣照顧別人，卻忽略了自己的需求⋯⋯唯有先照顧好自己，才能持續守護病人。', '第三梯次', T),
         Q('在興濟宮看到「醫虎咽喉」壁畫⋯⋯我投入醫療的初衷一直都在，就是不論對方是誰，都用心幫助受苦的人。', '第二梯次', T),
         Q('讓我發現自己好久沒有這樣單純的做一個勞作，並且從中獲得純粹的快樂。', '第三梯次', '西醫PGY')]
};
const extra = [
  Q('走進巷弄，體驗廟宇文化，放慢腳步，認識台南。', '第一梯次', T),
  Q('這讓我察覺到生活中處處是美，多晃一晃就會找到', '第三梯次', UGY),
  Q('讓我覺察到每個個案身上一樣都有值得探索的故事', '第二梯次', T),
  Q('能捨才能得，無需先富有才能慷慨，不斤斤計較也能得到滿滿的收穫。', '第二梯次', T),
  Q('讓我察覺到所有在身邊日常常被忽視的點滴都是非常珍貴的。', '第二梯次', UGY),
  Q('發現自己在做手工藝的當下都可以平心靜氣，摒除煩惱', '第一梯次', T),
  Q('這次體驗到的感動，在回到工作崗位時，可以更有耐心、更能理解病人。', '第三梯次', T),
  Q('讓我察覺到對於地區認同能凝聚大家的力量', '第二梯次', '醫事職類PGY')
];

// 建議主題：每則片段逐一確認存在（數量＝片段數）
const sugg = resp.filter(x => x.suggest).map(x => norm(x.suggest));
const theme = (name, desc, snips) => { snips.forEach(s => assert(sugg.some(t => t.includes(norm(s))), '建議原文找不到：' + s)); return { name, desc, count: snips.length }; };
const themes = [
  theme('行程節奏放寬', '用餐、自由活動與景點停留時間再多一些，導覽可以聽得更完整。', ['中午用餐時間希望能更充裕', '希望可以留再多一點購物交流時間', '希望用餐時間可以安排得更充裕一點', '課程感覺被縮短了不少', '希望可以預留更多時間自由活動', '會有種觀光時間比較短', '甚至覺得時間不足', '整體行程時間較為有限']),
  theme('持續辦理、擴大參與', '每年辦理、增加梯次、推薦同仁參加，並擴大宣傳。', ['未來還會想參加', '未來希望可以多多參與類似的活動', '以後有這個活動我會推薦同仁踴躍參加', '未來每年可繼續安排', '希望日後活動可以再有更多宣傳', '可多增加梯次']),
  theme('時段與形式更彈性', '避開正午與炎熱季節、可選不連續日期、一日行程或調換兩天順序。', ['正中午走讀實在是太耗費體力了', '建議改冬天舉辦', '建議報名時可開放選擇不連續的日期', '2天行程是否可以交換', '建議可以改成一日遊的活動即可']),
  theme('深化醫學人文連結', '導覽結合醫學人文，介紹在地就醫狀況，並以當地民眾的視角說故事。', ['導覽可以與醫學人文能結合更佳', '也希望可以多說明一下在地就醫的狀況', '更以當地民眾的視角來介紹'])
];
assert(themes[0].count >= themes[1].count, '主題排序與標題不符');

// 照片（依梯次）；g＝放大用、t＝3D 照片環材質（4:3）
const photos = [
  ['s1-sicao', '2026-10-17-奇美360度醫學人生_5.jpg', '第一梯次｜四草綠色隧道', '第一梯次學員戴斗笠坐在竹筏上，穿過四草綠色隧道'],
  ['s1-redturtle', '2026-10-18-奇美360度醫學人生_4.jpg', '第一梯次｜菁寮手作紅龜粿', '學員穿著圍裙，在菁寮製作紅龜粿後合照'],
  ['s1-daqi', '2026-10-18-奇美360度醫學人生_7.jpg', '第一梯次｜大崎古瓦杯墊 DIY', '學員在大崎村落創藝基地前展示古瓦杯墊'],
  ['s2-temple', 'Image 1.jpg', '第二梯次｜鎮北坊散步導覽', '第二梯次學員在府城廟宇前合照'],
  ['s2-food', 'IMG_4821.JPG', '第二梯次｜府城食府', '學員在府城食府門口合照'],
  ['s2-daqi', 'IMG_4999.JPG', '第二梯次｜大崎古瓦杯墊 DIY', '學員在大崎聚落拿著古瓦杯墊合照'],
  ['s3-temple', '360°醫學人生｜走進臺南，走進生活3.JPG', '第三梯次｜鎮北坊散步導覽', '第三梯次學員在廟宇前的階梯合照'],
  ['s3-jingliao', 'LINE_ALBUM_島內散步day2_261123_86.jpg', '第三梯次｜菁寮老街', '學員戴斗笠在菁寮老街的百年古厝前合照'],
  ['s3-jingliao2', 'LINE_ALBUM_島內散步day2_261123_97.jpg', '第三梯次｜菁寮聚落', '學員戴斗笠在菁寮聚落的竹篩旁合照'],
  ['s3-mango', 'IMG_5185.JPG', '第三梯次｜大崎芒果樹下', '第三梯次學員在大崎聚落的芒果樹下合照']
].map(([id, src, cap, alt]) => ({ id, src, cap, alt, file: 'img/g-' + id + '.jpg', tex: 'img/t-' + id + '.jpg' }));

const facets = [
  { key: 'p360', name: '360°醫學人生', desc: '臺南，一座讓人更懂生活的城市。走出醫院兩天，在專業之外補上生活、文化與自己的那幾度。', photos: ['s2-temple', 's3-temple'], quotes: quotes.p360,
    points: ['三個週末、同一條路線：Day 1 府城老城・四草・安平，Day 2 菁寮・大崎聚落', '跟著島內散步的在地嚮導，走過廟宇、市場與老餅舖', '臨床教師與 UGY、PGY 學員同行，長官與工作人員一路陪伴'] },
  { key: 'food', name: '飲食文化', desc: '走讀街巷、市場與聚落，從在地飲食認識生活型態。', photos: ['s2-food', 's1-redturtle'], quotes: quotes.food,
    points: ['府城食府午宴：翡翠蚵羹、魷魚螺肉蒜、台南擔仔麵與虱目魚料理', '鎮北坊散步路線經過舊來發餅舖等老店與市場', '菁寮手作紅龜粿、碾米體驗；午宴「俗女餐桌」由在地媽媽烹調', '營養師在活動中分享日常飲食與三高的關聯'] },
  { key: 'care', name: '社區照護', desc: '連結生活情境與連續性照護，培養全人照護與跨職類合作。', photos: ['s3-jingliao', 's3-jingliao2', 's1-daqi'], quotes: quotes.care,
    points: ['菁寮百年聚落：中藥行、碾米廠與天主堂，看見高齡化的農村日常', '大崎聚落：藝農團隊以「村落遊戲島」為概念，把廢墟改造成創意聚落', '不同職類的學員分組同行，一起完成手作與挑戰'] },
  { key: 'self', name: '自我覺察', desc: '透過正念練習與人生反思，探索專業、職涯、價值與使命。', photos: ['s1-sicao', 's2-daqi', 's3-mango'], quotes: quotes.self,
    points: ['四草綠色隧道搭竹筏，穿過百年紅樹林交織的綠廊', '大崎古瓦杯墊、紅瓦綠蕨 DIY，在手作中放慢腳步', '在廟宇壁畫與老街故事裡，回望投入醫療的初衷'] }
];
facets.forEach(f => f.photos.forEach(id => assert(photos.some(p => p.id === id), '找不到照片 ' + id)));

const itinerary = {
  day1: [{ name: '城市經典｜鎮北坊散步導覽', note: '百年廟宇、經典小吃與神明的個性派故事' },
         { name: '午宴：府城食府 新仁店', note: '翡翠蚵羹、魷魚螺肉蒜、擔仔麵與虱目魚料理', meal: true },
         { name: '四草綠色隧道巡河之旅', note: '搭竹筏駛入「台版亞馬遜」百年紅樹林' },
         { name: '安平徒步導覽', note: '全台第一條街道，尋找守護家宅的劍獅' }],
  day2: [{ name: '菁寮老街百年聚落導覽', note: '百年中藥行、碾米廠與天主堂；手作紅龜粿' },
         { name: '午宴：俗女餐桌 Buffet', note: '在地媽媽烹調、在地食材入菜', meal: true },
         { name: '大崎聚落散策＋村落特色 DIY', note: '跳格子、彈弓；紅瓦綠蕨或百年古瓦杯墊二擇一' }]
};

const DATA = {
  sessions: SESSIONS.map(s => ({ key: s.key, date: s.date, short: s.short, reg: s.reg, resp: s.resp, comp: s.comp })),
  identities: IDS, itinerary, facets: facets.map(f => ({ ...f })),
  photos: photos.map(({ id, cap, alt, file, tex }) => ({ id, cap, alt, file, tex })),
  jiaoPool: [].concat(quotes.p360, quotes.food, quotes.care, quotes.self, extra),
  survey: {
    regTotal, learners, staff, responses: resp.length, learnerResp, social: resp.filter(x => x.social).length,
    overall: { mean: qs[9].mean, agree: qs[9].agree }, course: { mean: qs[10].mean, agree: qs[10].agree },
    facets: [facet('food', '飲食文化', 0, 3), facet('care', '社區照護', 3, 6), facet('self', '自我覺察', 6, 9)],
    groups: [{ key: 'food', name: '飲食文化', questions: qs.slice(0, 3) }, { key: 'care', name: '社區照護', questions: qs.slice(3, 6) },
             { key: 'self', name: '自我覺察', questions: qs.slice(6, 9) }, { key: 'p360', name: '360°｜整體滿意度與課程規劃', questions: qs.slice(9, 11) }],
    themes, suggestTotal: sugg.length
  }
};
assert(DATA.survey.course.agree === 1, '課程規劃不是 100% 同意（標題寫全數認同）');

(async () => {
  fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
  let bytes = 0;
  for (const p of photos) {
    const src = path.join(PHOTO_DIR, p.src);
    await sharp(src).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(OUT, p.file));
    await sharp(src).rotate().resize(768, 576, { fit: 'cover' }).jpeg({ quality: 76, mozjpeg: true }).toFile(path.join(OUT, p.tex));
    bytes += fs.statSync(path.join(OUT, p.file)).size + fs.statSync(path.join(OUT, p.tex)).size;
  }
  const tpl = fs.readFileSync(path.join(__dirname, 'site-template.html'), 'utf8');
  const json = JSON.stringify(DATA).replace(/</g, '\\u003c');
  assert(tpl.includes('/*__DATA__*/'), '範本缺少資料位置');
  fs.writeFileSync(path.join(OUT, 'index.html'), tpl.replace('/*__DATA__*/', json));
  console.log('完成：照片 ' + photos.length + ' 張（' + (bytes / 1048576).toFixed(1) + ' MB）、引言 ' + DATA.jiaoPool.length + ' 則、index.html ' + (fs.statSync(path.join(OUT, 'index.html')).size / 1024).toFixed(0) + ' KB');
  console.log('報名 ' + regTotal + '（學員 ' + learners + '、長官及工作人員 ' + staff + '）｜問卷 ' + resp.length + '（學員 ' + learnerResp + '）｜整體 ' + qs[9].mean.toFixed(2) + '｜課程 ' + Math.round(qs[10].agree * 100) + '%｜面向 ' + DATA.survey.facets.map(f => f.name + ' ' + f.mean.toFixed(2) + '（' + f.bySession.map(m => m.toFixed(2)).join('/') + '）').join('、') + '｜主題 ' + themes.map(t => t.count).join('/'));
})().catch(e => { console.error(e.message || e); process.exit(1); });
