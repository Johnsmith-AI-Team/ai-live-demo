// 演示数据（迁自 r2 原型 js/data.js，内容均为虚构）
/** 公共主播都是空手讲：能拿着、穿着商品讲的，只有用用户自己的视频做出来的主播。
    cut 是抠好的立绘，站进直播间场景时用；名字带「·」的是同一个人的另一套造型 */
export const HOSTS = [
  {id:'mia', name:'Mia', img:'assets/pub-mia.jpg', cut:'assets/pub-mia-cut.webp', gender:'F', style:'Warm and conversational', fit:'Home & living', kind:'Public', status:'Ready'},
  {id:'jordan', name:'Jordan', img:'assets/pub-jordan.jpg', cut:'assets/pub-jordan-cut.webp', gender:'M', style:'Clear and energetic', fit:'Electronics', kind:'Public', status:'Ready'},
  {id:'sofia', name:'Sofia', img:'assets/pub-sofia.jpg', cut:'assets/pub-sofia-cut.webp', gender:'F', style:'Calm and expressive', fit:'Beauty', kind:'Public', status:'Ready'},
  {id:'claire', name:'Claire', img:'assets/pub-claire.jpg', cut:'assets/pub-claire-cut.webp', gender:'F', style:'Polished and reassuring', fit:'Beauty', kind:'Public', status:'Ready'},
  {id:'alya', name:'Alya', img:'assets/pub-alya.jpg', cut:'assets/pub-alya-cut.webp', gender:'F', style:'Gentle and patient', fit:'Home & living', kind:'Public', status:'Ready'},
  {id:'adrian', name:'Adrian', img:'assets/pub-adrian.jpg', cut:'assets/pub-adrian-cut.webp', gender:'M', style:'Steady and straightforward', fit:'Electronics', kind:'Public', status:'Ready'},
  {id:'claire-2', name:'Claire · Vanity', img:'assets/pub-claire-2.jpg', cut:'assets/pub-claire-2-cut.webp', gender:'F', style:'Caring and soft-spoken', fit:'Beauty', kind:'Public', status:'Ready'},
  {id:'alya-2', name:'Alya · Dressed up', img:'assets/pub-alya-2.jpg', cut:'assets/pub-alya-2-cut.webp', gender:'F', style:'Sweet and lively', fit:'Beauty', kind:'Public', status:'Ready'},
  {id:'mia-2', name:'Mia · Weekend', img:'assets/pub-mia-2.jpg', cut:'assets/pub-mia-2-cut.webp', gender:'F', style:'Upbeat and playful', fit:'Home & living', kind:'Public', status:'Ready'},
  {id:'adrian-2', name:'Adrian · Evening', img:'assets/pub-adrian-2.jpg', cut:'assets/pub-adrian-2-cut.webp', gender:'M', style:'Warm and down to earth', fit:'Home & living', kind:'Public', status:'Ready'},
  {id:'jordan-2', name:'Jordan · At home', img:'assets/pub-jordan-2.jpg', cut:'assets/pub-jordan-2-cut.webp', gender:'M', style:'Relaxed and friendly', fit:'Home & living', kind:'Public', status:'Ready'},
  {id:'sofia-2', name:'Sofia · In store', img:'assets/pub-sofia-2.jpg', cut:'assets/pub-sofia-2-cut.webp', gender:'F', style:'Polished and confident', fit:'Beauty', kind:'Public', status:'Ready'},
];
export const CUSTOM_HOST = {id:'you', name:'Your avatar', img:null, gender:'F', style:'Trained from your past stream', fit:'Custom', kind:'Custom', status:'Training', progress:62};

export const VOICES = [
  {id:'samantha', name:'Warm Storyteller', gender:'F', accent:'English (US)', tone:'Warm', file:'assets/voice-0.mp3', synth:'Samantha'},
  {id:'daniel', name:'Crisp Presenter', gender:'M', accent:'English (UK)', tone:'Crisp', file:'assets/voice-1.mp3', synth:'Daniel'},
  {id:'karen', name:'Bright Seller', gender:'F', accent:'English (AU)', tone:'Bright', file:'assets/voice-2.mp3', synth:'Karen'},
  {id:'calm', name:'Calm Guide', gender:'F', accent:'English (US)', tone:'Calm', file:'assets/vo-calm.mp3', synth:'Samantha'},
  {id:'upbeat', name:'Upbeat Host', gender:'M', accent:'English (US)', tone:'Upbeat', file:'assets/vo-upbeat.mp3', synth:'Daniel'},
  {id:'soft', name:'Soft Advisor', gender:'F', accent:'English (UK)', tone:'Soft', file:'assets/vo-soft.mp3', synth:'Karen'},
  {id:'deep', name:'Deep Narrator', gender:'M', accent:'English (US)', tone:'Deep', file:'assets/vo-deep.mp3', synth:'Daniel'},
  {id:'lively', name:'Lively Promoter', gender:'F', accent:'English (US)', tone:'Lively', file:'assets/vo-lively.mp3', synth:'Samantha'},
  {id:'friendly', name:'Friendly Expert', gender:'M', accent:'English (AU)', tone:'Friendly', file:'assets/vo-friendly.mp3', synth:'Daniel'},
  {id:'smooth', name:'Smooth Closer', gender:'M', accent:'English (UK)', tone:'Smooth', file:'assets/vo-smooth.mp3', synth:'Daniel'},
  {id:'gentle', name:'Gentle Coach', gender:'F', accent:'English (AU)', tone:'Gentle', file:'assets/vo-gentle.mp3', synth:'Karen'},
  {id:'cheerful', name:'Cheerful Neighbor', gender:'F', accent:'English (IE)', tone:'Cheerful', file:'assets/vo-cheerful.mp3', synth:'Samantha'},
  {id:'anchor', name:'News Anchor', gender:'F', accent:'English (US)', tone:'Confident', file:'assets/vo-anchor.mp3', synth:'Samantha'},
  {id:'easygoing', name:'Easygoing Buddy', gender:'M', accent:'English (US)', tone:'Relaxed', file:'assets/vo-easygoing.mp3', synth:'Daniel'},
  {id:'stylist', name:'Confident Stylist', gender:'F', accent:'English (ZA)', tone:'Confident', file:'assets/vo-stylist.mp3', synth:'Samantha'},
  {id:'teacher', name:'Patient Teacher', gender:'M', accent:'English (IN)', tone:'Patient', file:'assets/vo-teacher.mp3', synth:'Daniel'},
  {id:'playful', name:'Playful Friend', gender:'F', accent:'English (ZA)', tone:'Playful', file:'assets/vo-playful.mp3', synth:'Samantha'},
  {id:'steady', name:'Steady Advisor', gender:'M', accent:'English (IN)', tone:'Steady', file:'assets/vo-steady.mp3', synth:'Daniel'},
  {id:'sg_f', name:'Corner Shop', gender:'F', accent:'English (SG)', tone:'Friendly', file:'assets/vo-sg_f.mp3', synth:'Samantha'},
  {id:'ph_f', name:'Sunny Helper', gender:'F', accent:'English (PH)', tone:'Bright', file:'assets/vo-ph_f.mp3', synth:'Samantha'},
];
/** 每位主播默认配的声音（创建、编辑、开播检查共用） */
export const PAIR: Record<string, string> = {
  mia: 'samantha', jordan: 'daniel', sofia: 'karen', you: 'samantha', alex: 'calm',
  claire: 'anchor', alya: 'gentle', adrian: 'teacher',
  'claire-2': 'soft', 'alya-2': 'playful', 'adrian-2': 'steady', 'mia-2': 'lively', 'jordan-2': 'easygoing', 'sofia-2': 'stylist',
};

export const SCENES = [
  {id:'kitchen', name:'Morning kitchen', tint:'#f3e3cf', banner:'Fresh picks for slow mornings'},
  {id:'slate', name:'Slate studio', tint:'#cfd8ea', banner:'Tech week · Free shipping'},
  {id:'rose', name:'Rose counter', tint:'#f3d6d6', banner:'Glow week · Gift with purchase'},
  {id:'holiday', name:'Holiday red', tint:'#efc3c0', banner:'Holiday gifting · Up to 30% off'},
  {id:'mono', name:'Clean white', tint:'#ececea', banner:'Today only · Live exclusive prices'},
  {id:'sage', name:'Sage spa', tint:'#d8e3d3', banner:'Clean skincare · New arrivals'},
];

export const PRODUCTS = [
  {id:'p1', img:'assets/prod-p1.jpg', name:'Stoneware mug', variant:'Oat glaze · 350 ml', price:24, stock:312, icon:'mug', theme:'Home & living', sku:'JH-1042'},
  {id:'p2', img:'assets/prod-p2.jpg', name:'Pour-over kettle', variant:'Matte black · 0.9 L', price:58, stock:86, icon:'kettle', theme:'Home & living', sku:'JH-1107'},
  {id:'p3', img:'assets/prod-p3.jpg', name:'Linen tea towels', variant:'Set of 3 · Natural', price:19, stock:0, icon:'towel', theme:'Home & living', sku:'JH-1220'},
  {id:'p4', img:'assets/prod-p4.jpg', name:'Ceramic bowl set', variant:'4 pieces · Sand', price:42, stock:128, icon:'bowl', theme:'Home & living', sku:'JH-1301'},
  {id:'p5', img:'assets/prod-p5.jpg', name:'Studio headphones', variant:'Noise cancelling · Black', price:89, stock:204, icon:'headphones', theme:'Electronics', sku:'JE-2010'},
  {id:'p6', img:'assets/prod-p6.jpg', name:'Wireless earbuds', variant:'Charging case · White', price:49, stock:410, icon:'earbuds', theme:'Electronics', sku:'JE-2044'},
  {id:'p7', img:'assets/prod-p7.jpg', name:'Desk speaker', variant:'Bluetooth 5.3 · Slate', price:65, stock:97, icon:'speaker', theme:'Electronics', sku:'JE-2102'},
  {id:'p8', img:'assets/prod-p8.jpg', name:'Daily face cream', variant:'50 ml · All skin types', price:32, stock:268, icon:'jar', theme:'Beauty', sku:'JB-3005'},
  {id:'p9', img:'assets/prod-p9.jpg', name:'Hydrating serum', variant:'30 ml · Hyaluronic', price:38, stock:190, icon:'bottle', theme:'Beauty', sku:'JB-3019'},
  {id:'p10', img:'assets/prod-p10.jpg', name:'Gentle cleanser', variant:'150 ml · Fragrance free', price:21, stock:355, icon:'tube', theme:'Beauty', sku:'JB-3033'},
  {id:'p11', img:'assets/prod-p11.jpg', name:'Glass storage jars', variant:'Set of 3 · Bamboo lids', price:29, stock:220, icon:'jar', theme:'Home & living', sku:'JH-1340'},
  {id:'p12', img:'assets/prod-p12.jpg', name:'Ceramic pour-over dripper', variant:'Size 02 · White', price:22, stock:175, icon:'mug', theme:'Home & living', sku:'JH-1112'},
  {id:'p13', img:'assets/prod-p13.jpg', name:'Oak serving board', variant:'40 cm · Natural oil', price:36, stock:96, icon:'towel', theme:'Home & living', sku:'JH-1405'},
  {id:'p14', img:'assets/prod-p14.jpg', name:'Stoneware dinner plates', variant:'Set of 4 · Oat', price:48, stock:140, icon:'bowl', theme:'Home & living', sku:'JH-1302'},
  {id:'p15', img:'assets/prod-p15.jpg', name:'Linen apron', variant:'One size · Sage', price:34, stock:210, icon:'towel', theme:'Home & living', sku:'JH-1225'},
  {id:'p16', img:'assets/prod-p16.jpg', name:'Olive oil bottle', variant:'500 ml · Amber glass', price:18, stock:330, icon:'bottle', theme:'Home & living', sku:'JH-1418'},
  {id:'p17', img:'assets/prod-p17.jpg', name:'Hand-thrown teapot', variant:'800 ml · Speckled', price:54, stock:64, icon:'kettle', theme:'Home & living', sku:'JH-1120'},
  {id:'p18', img:'assets/prod-p18.jpg', name:'Coffee canister', variant:'1 L · Matte black', price:26, stock:188, icon:'jar', theme:'Home & living', sku:'JH-1345'},
];

export const SCRIPTS = {
  p1:{open:'Good morning everyone, and welcome in! Let me show you the mug I reach for every single day.', points:'It holds a full 350 ml, the handle fits three fingers, and the oat glaze has a soft satin finish that feels lovely in your hands.', use:'Dishwasher and microwave safe. Pair it with our pour-over kettle for a slow morning ritual.'},
  p2:{open:'If you make coffee at home, you are going to love this one.', points:'The gooseneck spout gives you a slow, even pour, and the matte finish stays fingerprint free.', use:'Fill it to the line, heat it on any stovetop, and pour in small circles.'},
  p3:{open:'Here is a small upgrade that makes your kitchen feel finished.', points:'Pure linen dries fast, softens with every wash and does not leave lint on glassware.', use:'Machine wash warm and tumble dry low.'},
  p4:{open:'Let us talk about the bowls you will use for everything.', points:'Four stackable bowls in a warm sand glaze, sized for cereal, soup and salads.', use:'Oven safe up to 200 degrees and dishwasher safe.'},
  p5:{open:'Take a close look at these studio headphones.', points:'Active noise cancelling, forty hours of battery, and cushions that stay comfortable all afternoon. It is the best ever sound at this price.', use:'Hold the side button for two seconds to pair with your phone.'},
  p6:{open:'Small, light and ready in your pocket.', points:'Six hours per charge, twenty four with the case, and a snug fit for your commute or workout.', use:'Open the case near your phone and tap connect.'},
  p7:{open:'This speaker fills a room without taking up your desk.', points:'Clear vocals, a deep low end, and a fabric finish in slate.', use:'Pair two speakers for stereo sound.'},
  p8:{open:'Let us look at the texture of our daily face cream.', points:'It is light, absorbs in seconds and keeps skin comfortable all day with ceramides and squalane.', use:'Warm a pea-sized amount between your fingers and press it gently onto clean skin.'},
  p9:{open:'If your skin feels tight by midday, this one is for you.', points:'A lightweight hyaluronic serum that layers under any moisturiser.', use:'Apply three drops morning and night before your cream.'},
  p10:{open:'Every routine starts with a good cleanser.', points:'Fragrance free, low foam and gentle enough for twice-daily use.', use:'Massage onto damp skin for thirty seconds, then rinse.'},
  p11:{open:'Let us tidy up that pantry shelf.', points:'Three airtight glass jars with bamboo lids, sized for oats, rice and coffee beans.', use:'Hand wash the lids and keep them away from the dishwasher.'},
  p12:{open:'This is the easiest way to start brewing by hand.', points:'A ceramic dripper that holds heat evenly and fits most mugs.', use:'Rinse your filter with hot water first, then pour slowly.'},
  p13:{open:'Every table needs one good board.', points:'Solid oak, oiled by hand, big enough for a full cheese spread.', use:'Wipe clean and re-oil once a month.'},
  p14:{open:'Here are the plates to match our bowls.', points:'Four stoneware plates in the same oat glaze, chip resistant and stackable.', use:'Dishwasher and microwave safe.'},
  p15:{open:'Keep your clothes clean while you cook.', points:'Soft washed linen with two deep pockets and an adjustable neck strap.', use:'Machine wash cold and line dry.'},
  p16:{open:'A bottle that looks good on the counter.', points:'Amber glass keeps light out, and the spout pours without drips.', use:'Fill through the wide neck and keep away from the stove.'},
  p17:{open:'This teapot is made by hand, so each one is a little different.', points:'Speckled glaze, a built-in strainer and room for four cups.', use:'Warm it with hot water before you brew.'},
  p18:{open:'Keep your coffee fresh for longer.', points:'An airtight lid with a one-way valve and a date dial on top.', use:'Store beans whole and grind just before brewing.'},
};
export const FLAG_WORDS = ['best ever','guaranteed','100%','cure'];

export const PRESETS = [
  {id:'kitchen', name:'Slow morning kitchen', theme:'Home & living', host:'mia', voice:'samantha', scene:'kitchen', products:['p1','p2'], interaction:'qa_ai', layout:'Product card · Bottom', note:'Friendly, relaxed pacing. Product card at the bottom.'},
  {id:'tech', name:'Tech spotlight', theme:'Electronics', host:'jordan', voice:'daniel', scene:'slate', products:['p5','p6'], interaction:'qa_ai', layout:'Product card · Bottom', note:'Fast demos and spec call-outs. Q&A first.'},
  {id:'beauty', name:'Beauty counter', theme:'Beauty', host:'sofia', voice:'karen', scene:'rose', products:['p8','p9'], interaction:'qa_ai', layout:'Product card · Bottom', note:'Texture close-ups and routine tips.'},
  {id:'holiday', name:'Holiday gifting', theme:'Home & living', host:'mia', voice:'samantha', scene:'holiday', products:['p4','p3'], interaction:'qa', layout:'Product card · Bottom', note:'Gift bundles and limited-time offers.'},
  {id:'flash', name:'Weekend flash sale', theme:'Electronics', host:'jordan', voice:'daniel', scene:'mono', products:['p7','p6'], interaction:'ai', layout:'Product card · Bottom', note:'Countdown banner and quick product switching.'},
  {id:'spa', name:'Clean skincare', theme:'Beauty', host:'sofia', voice:'karen', scene:'sage', products:['p10','p8'], interaction:'qa_ai', layout:'Product card · Bottom', note:'Calm tone with ingredient explainers.'},
];

export const INTERACTION_MODES = [
  {id:'off', name:'Off', desc:'The host presents products and does not reply to comments.'},
  {id:'qa', name:'Matched Q&A', desc:'Replies only when a comment matches a question you have prepared.'},
  {id:'qa_ai', name:'Matched Q&A + AI', desc:'Uses your prepared answers first, then AI answers from your product knowledge.', rec:true},
  {id:'ai', name:'AI for everything', desc:'AI answers every relevant comment from your product knowledge.'},
];

export const STEPS = [
  {id:'platform', name:'Platform & shop', short:'Platform'},
  {id:'products', name:'Products', short:'Products'},
  {id:'avatar', name:'Avatar & voice', short:'Avatar'},
  {id:'visuals', name:'Visuals', short:'Visuals'},
  {id:'script', name:'Product scripts', short:'Scripts'},
  {id:'interact', name:'Interactions', short:'Interactions'},
  {id:'review', name:'Review & preview', short:'Review'},
  {id:'launch', name:'Go live', short:'Go live'},
];

export const SHOP_OPTIONS = {
  Shopee:[{shop:'Juniper Home · Singapore', region:'Singapore', lang:'English'},{shop:'Juniper Home · Malaysia', region:'Malaysia', lang:'English'},{shop:'Juniper Home · Philippines', region:'Philippines', lang:'English'}],
  TikTok:[{shop:'Juniper Home US', region:'United States', lang:'English'},{shop:'Juniper Home UK', region:'United Kingdom', lang:'English'}],
};
/** 授权时还能新关联的店铺（同一个卖家账号下其他站点） */
export const MORE_SHOPS = {
  Shopee:[{shop:'Juniper Home · Thailand', region:'Thailand', lang:'English'},{shop:'Juniper Home · Vietnam', region:'Vietnam', lang:'English'}],
  TikTok:[{shop:'Juniper Home MY', region:'Malaysia', lang:'English'}],
};

export const SAMPLE_COMMENTS = [
  {u:'amelia_k', q:'Is the mug dishwasher safe?', a:'Yes! It is dishwasher and microwave safe.'},
  {u:'theo.r', q:'How long does shipping take?', a:'Usually 3 to 5 working days.'},
  {u:'nina', q:'Does the kettle work on induction?', a:'It works on gas, electric and induction stovetops.'},
  {u:'marcus', q:'Any bundle deal today?', a:'Add any two items and you get 15% off at checkout.'},
  {u:'jules_', q:'What colour is the glaze in real life?', a:'A warm oat with soft speckles, close to what you see on screen.'},
];

/* 示例问答按这场直播的商品类别出：护肤品直播里不会问「杯子能不能进洗碗机」。
   顺序和含义固定：0 商品问题（挂第一个商品）、1 物流、2 商品问题（挂第二个商品）、3 优惠、4 外观或用量 */
type QaSeed = { c: typeof SAMPLE_COMMENTS; sim: string[][]; qp: string[] };
const QA_BEAUTY: QaSeed = {
  c: [
    {u:'amelia_k', q:'Is the face cream okay for sensitive skin?', a:'Yes! It is fragrance free and gentle enough for every day.'},
    SAMPLE_COMMENTS[1]!,
    {u:'nina', q:'Can I use the serum with retinol?', a:'Yes. Put the serum on first, then your retinol at night.'},
    SAMPLE_COMMENTS[3]!,
    {u:'jules_', q:'How long does one jar last?', a:'About two months if you use it morning and night.'},
  ],
  sim: [["Good for sensitive skin?", "Is it fragrance free?"], ["How many days to ship?"], ["Serum with retinol ok?"], ["Any discount today?", "Is there a bundle?"], ["How long will it last?"]],
  qp: ["p8", "", "p9", "", "p8"],
};
const QA_TECH: QaSeed = {
  c: [
    {u:'amelia_k', q:'How long does the battery last?', a:'Up to 40 hours on one charge, and 10 minutes of charging gives you 4 more.'},
    SAMPLE_COMMENTS[1]!,
    {u:'nina', q:'Do the earbuds work with Android?', a:'Yes, they pair with any phone over Bluetooth.'},
    SAMPLE_COMMENTS[3]!,
    {u:'jules_', q:'Is there a warranty?', a:'Every item comes with a one-year warranty.'},
  ],
  sim: [["Battery life?", "How many hours per charge?"], ["How many days to ship?"], ["Work with iPhone?", "Android ok?"], ["Any discount today?", "Is there a bundle?"], ["Warranty?"]],
  qp: ["p5", "", "p6", "", ""],
};
const QA_HOME: QaSeed = {
  c: SAMPLE_COMMENTS,
  sim: [["Can it go in the dishwasher?", "Dishwasher ok?"], ["How many days to ship?"], ["Induction ok?", "Can I use it on induction?"], ["Any discount today?", "Is there a bundle?"], ["Real colour?"]],
  qp: ["p1", "", "p2", "", "p1"],
};
/** 按商品清单里占多数的类别选一套示例问答（没有商品时用家居） */
export function qaSeed(pids: readonly string[] = []): QaSeed {
  const n: Record<string, number> = {};
  pids.forEach((id) => { const t = PRODUCTS.find((p) => p.id === id)?.theme; if (t) n[t] = (n[t] || 0) + 1; });
  const top = Object.keys(n).sort((a, b) => n[b]! - n[a]!)[0];
  return top === "Beauty" ? QA_BEAUTY : top === "Electronics" ? QA_TECH : QA_HOME;
}
export const samplesOf = (pids?: readonly string[]) => qaSeed(pids).c;
