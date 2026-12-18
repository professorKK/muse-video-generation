// @ts-nocheck
// 原版工作台脚本（用户上传 HTML 提取，补丁见 DATA-PLAN.md），原样封装为函数。
export function startWorkbench() {

'use strict';
const $=id=>document.getElementById(id),Q=(sel,root=document)=>[...root.querySelectorAll(sel)];
const icons={
 sliders:'M3 6h6m4 0h8M3 18h10m4 0h4M3 12h2m4 0h12M9 4h4v4H9zM5 10h4v4H5zM13 16h4v4h-4z',
 palette:'M12 3a9 9 0 0 0 0 18c2.1 0 2.7-1.5 1.7-3.3S14 14 16 14h2a3.5 3.5 0 0 0 3-4C20 5 16 3 12 3ZM7 11h.3m2-4h.3m4.5-.1h.2m3 3h.3',
 mountain:'M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3ZM3 17l6-6 6 6m-2-2 3-3 5 5M15 8h.3',
 people:'M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 .01 0M16 4a4 4 0 0 1 0 7.5M17 15a4 4 0 0 1 4 4v2',
 film:'M3 9h18v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3ZM3 9 2 5l17-3 1 4-17 3ZM7 4l3 3m3-4 3 3',
 audio:'M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4',
 block:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM5.6 5.6l12.8 12.8',
 bulb:'M9 18h6M10 21h4M9 15c0-3-4-3-4-7a7 7 0 0 1 14 0c0 4-4 5-4 7',
 text:'M4 5h16M4 10h10M4 15h16M4 20h8',file:'M6 2h8l5 5v14H5V2ZM14 2v6h5M9 12h6m-6 4h6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01',
 undo:'M9 4 3 10l6 6M3 10h11a7 7 0 0 1 7 7v2',redo:'M15 4l6 6-6 6m6-6H10a7 7 0 0 0-7 7v2',
 save:'M5 3h11l5 5v13H3V3zM8 3v6h7V3M7 21v-7h10v7',folder:'M3 7V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v2M3 7v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2l2-9H7l-3 9',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',check:'m4 12 5 5L20 6',
 checked:'M21 12a9 9 0 1 1-9-9c2 0 3 .2 4.5.9M8 12l3 3L21 5',
 expand:'M9 4H4v5M15 4h5v5M4 15v5h5m11-5v5h-5',
 copy:'M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM4 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
 magic:'M11 2c.7 6.5 2 8.3 8 9-6 1-7 2.7-8 9-.9-6-2-8-8-9 6-.9 7-2 8-9ZM19 2v5m-2.5-2.5h5M19 16v6m-3-3h6',
 upload:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
 play:'M6 3.6Q6 2.5 7 3l14 8.4q1 .6 0 1.2L7 21q-1 .5-1-.6Z',pause:'M7 4h3v16H7zM14 4h3v16h-3z',cc:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M10 10a2.6 2.6 0 1 0 0 4m8-4a2.6 2.6 0 1 0 0 4',
 layers:'m12 2 10 5-10 5L2 7Zm10 10-10 5L2 12m20 5-10 5-10-5',close:'M5 5l14 14M19 5 5 19',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 dice:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM8 8h.4M12 12h.4M16 16h.4',
 list:'M3 6h.3M3 12h.3M3 18h.3M8 6h13M8 12h13M8 18h13'
};
function ic(n){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path '+(n==='play'||n==='pause'?'fill="currentColor" stroke="none" ':'')+'d="'+icons[n]+'"/></svg>'}
Q('[data-i]').forEach(x=>x.innerHTML=ic(x.dataset.i));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0'),round=n=>Math.round(n*10)/10,clamp=(n,l,h)=>Math.min(h,Math.max(l,n));
const titles=['基础参数','画面风格','场景环境','人物设定','分镜脚本','声音设计','负向提示词','核心创意'], symbols=['sliders','palette','mountain','people','film','audio','block','bulb'];
const desc=['先写下想拍的故事。其他设置可以随时调整。','选择一个视觉方向，或直接描述你想要的画面。','交代故事发生的时空、光线与空间层次。','为每个角色保留固定特征，方便跨镜头保持一致。','按顺序描述每个镜头。修改时长后，后续时间码自动衔接。','分别安排人声、现场声音与音乐，台词可在分镜里填写。','选中想避免的问题，可以补充自己的限制条件。','写下想让观众记住的画面、情绪或观点。'];
const sections={
 1:[['style','艺术风格','例如，复古胶片质感的公路电影'],['color','色彩搭配','琥珀色高光，深蓝色阴影'],['texture','视觉质感','柔和颗粒，低对比度'],['motion','动态表现','动作自然，节奏由慢到快'],['mood','整体氛围','安静、辽阔，略带怀旧']],
 2:[['time','时间','秋季的黄昏'],['place','地点','海边小镇的车站'],['weather','天气','雨后初晴，薄雾未散'],['light','光照','暖色逆光，侧面补光'],['front','前景','被风吹动的芒草'],['middle','中景','站台和停靠的列车'],['back','远景','海面和远处的群山'],['layout','空间布局','站台位于左侧，铁轨延伸至地平线'],['world','环境动态','远处海鸟飞过，雨水沿着棚顶滴落']],
 5:[['voice','人物声音','音色、语速、情绪和角色区别'],['narration','旁白','填写旁白内容与说话方式，没有可留空'],['ambient','环境音','海浪声，远处的风声'],['sound','动作音效','脚步、衣料摩擦、关门声'],['music','背景音乐','钢琴轻奏，结尾渐弱'],['space','声音空间','汽笛声从右侧传来'],['sync','音画同步','列车驶出画面时，只剩风声']],
 7:[['message','故事主题','这段故事真正想讲什么？'],['feeling','情绪基调','期待、犹豫、释然'],['conflict','剧情冲突','什么阻止了主角实现目标？'],['purpose','核心表达','希望观众在看完后有什么感受？'],['ending','结尾寓意','最后一个镜头如何回应开头？']]
};
const personDefs=[['name','角色名','旅人 A'],['look','外貌与体型','年龄、身材、发型、五官'],['clothes','服装与配饰','外套、背包、鞋子'],['nature','性格特征','沉稳、少言'],['signature','标志性特征 / 动作','红色围巾，紧张时会攥住衣角']];
const shotDefs=[['title','镜头名','例如，第一次相遇'],['size','景别',''],['angle','拍摄角度',''],['move','镜头运动',''],['action','人物动作 / 画面内容','谁在做什么？写出动作先后和速度。'],['face','面部表情','视线从远处移向镜头，轻轻微笑'],['change','环境变化','云层散开，光线逐渐变暖'],['lines','对白与音效','角色说的话、画外音、动作声'],['cut','转场方式',''],['note','其他镜头要求','焦距、构图、运镜速度等']];
const opt={size:['大远景','远景','全景','中远景','中景','中近景','近景','特写','大特写'],angle:['平视','仰视','俯视','鸟瞰','侧视','过肩','背面','第一人称'],move:['固定镜头','缓慢推进','缓慢拉远','向右平移','向左平移','向上摇镜','向下摇镜','跟随拍摄','环绕运镜','手持镜头'],cut:['直接切换','淡入淡出','叠化','跟随转场','匹配剪辑','一镜到底','黑场收尾']};
const negatives=[['人物',['人物外貌变化','服装变化','人物数量变化','多余肢体','面部变形','手指畸形']],['画面',['画面闪烁','画质模糊','过度曝光','过度运动模糊','动作僵硬','物体变形']],['镜头与场景',['镜头跳切','镜头剧烈抖动','场景突变','道具凭空消失','背景穿帮']],['文字与声音',['字幕','水印','文字说明','多余对白','背景音乐','无关音效']]];
const moods=['电影写实','二维漫画','复古胶片','水墨画','科幻未来','黑白影像'];
const filters=['none','saturate(1.7) contrast(1.1) hue-rotate(-16deg)','sepia(.45) contrast(.9) brightness(1.12)','grayscale(1) contrast(.63) brightness(1.46)','hue-rotate(188deg) saturate(1.25)','grayscale(1) contrast(1.21)'];
const ratios=['16:9','9:16','1:1','4:3','3:5','5:3','4:5','3:4','21:9'];
const options={resolution:['720P','1080P','2K','4K'],fps:[24,25,30,50,60],ratio:ratios};
const frame=(d=20)=>Object.assign(Object.fromEntries(shotDefs.map(([k])=>[k,''])),{len:d,image:''});
const character=()=>Object.fromEntries(personDefs.map(([k])=>[k,'']));
function blank(){return {version:1,theme:'',ratio:'16:9',resolution:'1080P',fps:30,people:[],shots:[frame()],consistency:'',exclude:[],avoid:'',...Object.fromEntries(Object.values(sections).flat().map(([k])=>[k,'']))}}
function dimensions(d){
 const [x,y]=d.ratio.split(':').map(Number),short={ '720P':720,'1080P':1080,'2K':1440,'4K':2160}[d.resolution],a=short/Math.min(x,y);return [Math.round(x*a/2)*2,Math.round(y*a/2)*2]
}
const total=d=>round(d.shots.reduce((n,s)=>n+s.len,0)),start=(d,k)=>round(d.shots.slice(0,k).reduce((n,s)=>n+s.len,0)),tcode=n=>pad(Math.floor(n/60))+':'+pad(Math.floor(n%60))+(n%1>.001?'.'+Math.round(n%1*10):'');
const spanText=(d,i)=>tcode(start(d,i))+' – '+tcode(start(d,i+1));
const nonempty=s=>typeof s==='string'&&s.trim().length>0;
function describe(obj,keys){return keys.flatMap(([k,n])=>nonempty(obj[k])?[n+'：'+obj[k].trim()]:[])}
function compose(d,which=0){
 const lines=[],add=(title,body,kind=1)=>{if(body.length)lines.push([kind,title],...body.map(t=>Array.isArray(t)?t:[0,t]))};
 if(which!==2){
  if(nonempty(d.theme))lines.push([2,'视频主题 · '+d.theme.trim()]);
  if(which===0)lines.push([1,'正向提示词']);
  const [w,h]=dimensions(d);
  add('【基础参数】',['生成一段 '+total(d)+' 秒的'+(w===h?'方形':w>h?'横屏':'竖屏')+'视频，画幅 '+d.ratio+'，分辨率 '+d.resolution+'（'+w+' × '+h+'），帧率 '+d.fps+' FPS。'],2);
  for(let k of [1,2])add('【'+titles[k]+'】',describe(d,sections[k]),2);
  const cast=d.people.filter(p=>Object.values(p).some(nonempty)),castlines=[];
  const humans=cast.filter(p=>!String(p.name||'').startsWith('视觉主体')).length;
  if(cast.length)castlines.push(humans?'人物数量：'+humans+' 人':'人物数量：0 人（无人物出镜）');
  cast.forEach((p,i)=>castlines.push((String(p.name||'').startsWith('视觉主体')?p.name:'人物 '+(i+1)+(p.name?' · '+p.name:''))+'\n'+describe(p,personDefs.slice(1)).join('\n')));
  if(nonempty(d.consistency))castlines.push('一致性要求：'+d.consistency.trim());
  add('【人物设定】',castlines,2);
  const shots=[];
  d.shots.forEach((s,i)=>{const arr=describe(s,shotDefs.slice(1));
   if(d.shots.length>1||arr.length||nonempty(s.title)||s.image)shots.push([2,'镜头 '+pad(i+1)+'（'+start(d,i)+'–'+start(d,i+1)+' 秒）'+(s.title?' · '+s.title.trim():'')],...arr,...(s.image?['画面参考：使用镜头 '+pad(i+1)+' 的参考图。']:[]))});
  add('【分镜脚本】',shots,2);add('【声音设计】',describe(d,sections[5]),2);
 }
 if(which!==1)add('负向提示词',[...(d.exclude.length?['避免出现'+d.exclude.join('、')+'。']:[]),...(nonempty(d.avoid)?[d.avoid.trim()]:[])]);
 if(which!==2)add('核心创意',describe(d,sections[7]));
 return lines
}
const txt=(d,which=0)=>compose(d,which).map(([k,t],i)=>(k&&i?'\n':'')+t).join('\n');
const safeObj=(tmpl,o)=>{if(!o||typeof o!=='object')throw Error('项目格式不正确');for(let k of Object.keys(tmpl))if(typeof tmpl[k]==='string'&&typeof o[k]==='string')tmpl[k]=o[k].slice(0,k==='image'?2800000:25000);return tmpl};
function normalize(obj){
 if(!obj||obj.version!==1||!Array.isArray(obj.shots)||!obj.shots.length||!Array.isArray(obj.people))throw Error('请选择映序导出的 JSON 项目文件');
 let d=safeObj(blank(),obj);
 for(let [k,a] of Object.entries(options))d[k]=a.includes(obj[k])?obj[k]:blank()[k];
 d.exclude=Array.isArray(obj.exclude)?obj.exclude.filter(k=>negatives.some(([,list])=>list.includes(k))):[];
 d.people=obj.people.slice(0,100).map(p=>safeObj(character(),p));
 d.shots=obj.shots.slice(0,200).map(s=>{let item=safeObj(frame(),s);item.len=clamp(round(Number(s.len)||1),.1,3600);
 if(!/^data:image\/(jpeg|webp|png);base64,[\w+\/=]+$/.test(item.image))item.image='';return item});if(total(d)>3600.001)throw Error('项目时长超出限制');return d
}
function resizeTotal(d,n){
 let count=d.shots.length,target=clamp(Math.round(n*10),count,36000),old=total(d)*10,unit=0,sum=0;
 d.shots.forEach((s,i)=>{sum+=s.len*10;let next=i===count-1?target:clamp(Math.round(target*sum/old),unit+1,target-count+i+1);s.len=(next-unit)/10;unit=next})
}
function sample(n){
 let d=blank();
 if(n===1){
 Object.assign(d,{theme:'原始人膜拜 AI。六个原始人每听到一个新名字，就抛下正在膜拜的篝火，冲向右边的下一堆火。',style:'二维漫画',color:'蓝紫色夜景，篝火橙黄色暖光',texture:'欧美夸张漫画，粗黑描边，大头小身体',motion:'节奏紧凑，表情和动作富有弹性',time:'夜晚',place:'史前部落',front:'石块、低矮的灌木',middle:'四堆篝火从左向右依次排列，标志在火焰上方旋转',back:'星空、圆月、山脉、原始森林和兽皮帐篷',world:'火星上浮，标志随光晕缓缓转动',consistency:'六人始终赤脚，佩戴骨头项链，三人一侧。外貌、服装、数量不变。',voice:'六个音色不同的声音齐喊，狂热、滑稽',narration:'低沉男声，带空间混响。后三次从画面右侧传来。',ambient:'持续的木柴噼啪声，夜晚虫鸣',sound:'转头时的弹簧声、密集脚步声、滑跪声',music:'部落鼓点随每次转场逐渐加快',exclude:['人物外貌变化','字幕','水印','多余对白','镜头跳切','场景突变','多余肢体'],avoid:'四个标志不能融合或替换，旧的篝火必须继续燃烧。',message:'无脑跟风AI，别人说什么就信什么',purpose:'极度虔诚，瞬间叛变，再次极度虔诚。用重复的动作讽刺盲目追捧 AI 的现象。',ending:'全景中四堆火依旧燃烧，只有最右边的火堆挤满了人。'});
 d.people=['红发大胡子|黄色豹纹兽皮','黑发青色头带|蓝绿色兽皮','丸子头插白骨|红色豹纹兽皮','爆炸头，金色耳环|红色条纹兽皮','尖刺头戴羽毛|黄色兽皮','白发长须|紫色豹纹兽皮'].map((t,i)=>Object.assign(character(),{name:'族人 '+(i+1),look:t.split('|')[0],clothes:t.split('|')[1]}));
 d.shots=['Claude','Gemini','Grok','ChatGPT'].map((t,i)=>Object.assign(frame([4,5,5,6][i]),{title:t,size:i===3?'远景':'中远景',angle:'平视',move:['固定镜头','向右平移','向右平移','缓慢拉远'][i],action:['众人仰视第一堆火上方的橙色 Claude 放射状标志，举手欢呼，整齐磕头。','众人停住、转头，4.75 秒起身向右跑，6.55 秒在紫蓝色四角星前滑跪。','众人立即转头，9.59 秒向右飞奔，11.38 秒向银白的 Grok 标志跪拜。','14.58 秒飞奔，16.36 秒在白色 ChatGPT 标志前集体滑跪，18.12 秒镜头拉远，露出全部四堆火。'][i],face:i?'惊喜瞪眼，张嘴狂热呼喊':'双眼闪光，神情虔诚',lines:[.45,4,9,14][i]+' 秒旁白喊「'+t+'！」，'+[1.5,6.93,11.75,16.76][i]+' 秒众人齐喊「'+t+'！」',cut:i===3?'黑场收尾':'跟随转场'}));
 }else if(n===2){
 Object.assign(d,{theme:'火车窗外·出隧道。镜头坐在火车车厢里、火车前进方向的右手边，侧着拍右侧车窗，透过干净通透的车窗往外看：开头 0–4 秒窗外是幽暗的隧道内部，岩壁与隧道灯飞速掠过；第 4 秒火车冲出隧道，4–8 秒阳光涌入、视野豁然打开；8–20 秒整整 12 秒留给窗外空旷漂亮的野生世界——原始森林、远山、碧绿河流与云雾层层后退，充分展示。',ratio:'3:5',resolution:'1080P',fps:30,style:'电影写实',color:'隧道内冷灰与墨黑，出洞后转为通透的翡翠绿、晨光金与天空蓝，明暗反差强烈但不过曝',texture:'真实电影摄影质感；车窗玻璃非常干净、通透，没有污渍、水渍与倒影，窗外树冠、岩石与水面细节看得清清楚楚，轻微胶片颗粒',motion:'机位固定在车厢内右侧座位旁，只随车身轻微晃动；窗外景物飞速后退，0–4 秒隧道内压迫紧凑，第 4 秒出洞瞬间豁然打开，4–8 秒森林峡谷展开，8–20 秒舒展辽阔、充分展示原始森林全景',mood:'从压抑幽暗到豁然开朗，震撼、自由、治愈',time:'清晨，太阳刚升起',place:'行驶中的火车车厢内，右侧座位旁的车窗边；窗外先是群山深处的隧道（只停留开头 4 秒），第 4 秒冲出后是无人原始森林峡谷，8–20 秒持续展示森林、远山、河流与云雾',weather:'雨后初晴，薄雾与云海在林间缓缓流动，空气湿润通透',light:'0–4 秒隧道内只有间隔掠过的隧道灯与前方洞口的天光；第 4 秒出洞瞬间金色晨光涌入车窗，丁达尔光束穿过雾气与树冠；8–20 秒晨光持续洒满林海、远山与河面',front:'画面边缘的车窗框与一小段窗台、座椅靠背一角，始终稳定在画面边缘，提示这是车内视角；窗外近处先是隧道岩壁，出洞后是湿润的松枝与树冠从窗边掠过',middle:'干净通透的右侧车窗玻璃本身——无倒影、无污渍，窗外景色清晰锐利；隧道内是飞速后退的岩壁与一盏盏隧道灯拉成的光带',back:'8–20 秒层层叠叠望不到边的原始森林、远山、蜿蜒的碧绿河流与远处一道瀑布，天空开阔',layout:'竖屏构图：车窗占据画面绝大部分，窗框只在边缘露出一圈；窗外景物从画面前方（火车前进方向）涌来、向后方飞速退去，森林与远山铺满窗外',world:'云雾在林海上流动，飞鸟被火车惊起成群掠过窗外，河面反射晨光，树冠随风起伏如绿色海浪',consistency:'时间分配严格为 0–4 秒隧道内、4–8 秒冲出隧道、8–20 秒窗外原始森林全景，隧道内只给 4 秒，森林展示占大头；无主要人物，不出现任何人物面孔或身体；全程固定为车厢内、火车前进方向右手边的视角，侧着拍右侧车窗、透过车窗往外看，绝不切到车外；车窗框位置与形状全程稳定，玻璃始终干净通透、无倒影无污渍，窗外景色始终清晰。',voice:'无人物对白，无人声呼喊',narration:'无旁白，只用画面与环境声讲故事',ambient:'0–4 秒车厢内低沉的闷响与隧道回声；第 4 秒出洞后回声消失，4–20 秒风声、林海涛声、远处鸟鸣与隐约水声透过车窗涌入，8–20 秒森林环境声持续展开',sound:'车轮碾过钢轨的节奏声与车厢轻微晃动的细响，0–4 秒在隧道内被放大回荡，第 4 秒出洞瞬间回声骤然消失、空间打开',music:'0–4 秒低沉弦乐与鼓点在隧道内快速收紧，第 4 秒出洞瞬间转为开阔明亮的弦乐与钢琴，如阳光打开，8–20 秒保持开阔明亮',space:'0–4 秒声音是隧道内的狭窄混响，第 4 秒过渡到出洞后的开阔立体声场，8–20 秒鸟鸣分布在窗外远处、森林声场持续展开',sync:'0–4 秒洞口亮光在窗外前方变大时音乐与轰鸣同步收紧；第 4 秒冲出隧道的同一帧回声消失、音乐打开、鸟鸣进入；8–20 秒音画保持开阔舒展',exclude:['人物数量变化','面部变形','画面闪烁','画质模糊','过度曝光','过度运动模糊','物体变形','镜头跳切','镜头剧烈抖动','场景突变','道具凭空消失','背景穿帮','字幕','水印','文字说明','多余对白','无关音效'],avoid:'禁止车外视角、整列火车外观、鸟瞰航拍、跟随火车外景；禁止人物出镜或人物特写；禁止车窗玻璃脏污、水渍、雾气、倒影与反光遮挡窗外景色，禁止窗框变形或消失；禁止城市建筑、现代公路、桥梁高架、电线杆群；出洞瞬间允许短暂明亮，但禁止整屏过曝变白；禁止文字、字幕、标志与水印。',message:'穿过黑暗之后，世界豁然开朗',feeling:'压抑、期待、震撼、自由、释然',conflict:'开头仅 4 秒的幽暗隧道把窗外视野与声音都压缩到只剩前方一团越来越大的亮光，与洞外 8–20 秒辽阔明亮的原始森林全景形成极端反差',purpose:'让观众像坐在车窗边一样，在第 4 秒冲出隧道的一瞬间真切感到呼吸被打开：原来黑暗只是短短 4 秒的通道，8–20 秒出口外是望不到边的森林与自由。',ending:'8–20 秒镜头仍留在车窗边，窗外原始森林、河流与远山持续后退展开，画面停在云雾与无边林海上，余韵辽远。'});
 d.people=[Object.assign(character(),{name:'视觉主体：右侧车窗与窗外世界（无主要人物）',look:'画面中不出现任何人物；主体是车厢右侧一扇干净通透的车窗，窗框只在画面边缘露出一圈，窗外景色清晰锐利',clothes:'深色车窗框与一小段窗台、座椅靠背一角，全程位置稳定不变',nature:'安静的旁观者视角，像乘客靠在窗边看世界扑面而来',signature:'干净通透无倒影的玻璃、飞速后退的隧道灯光带、出洞瞬间涌入的晨光'})];
 d.shots=[Object.assign(frame(4),{title:'隧道内·窗外黑暗',size:'中景',angle:'侧视',move:'固定镜头',action:'0–4 秒只给隧道内 4 秒：镜头固定在车厢内右侧座位旁，侧着拍右侧车窗：窗外是幽暗的隧道内部，潮湿岩壁与一盏盏隧道灯拉成光带飞速向后掠过，车窗玻璃干净通透、没有倒影；前方洞口的亮光在窗外前方越来越大，亮得让人睁不开眼。',face:'无人物出镜，压迫感由黑暗、速度与逼近的亮光传递',change:'0–4 秒内洞口亮光快速由小变大，第 4 秒抵达洞口，隧道岩壁逐渐被洞外天光勾出轮廓',lines:'0–4 秒车厢闷响与钢轨节奏声在隧道里回荡，音乐快速收紧，第 4 秒准备打开',cut:'一镜到底',note:'一镜到底不切镜；机位始终在车内右侧，只随车身轻微晃动；隧道内只占开头 0–4 秒并保持真实昏暗，不要提前露出洞外风景，也不要把隧道段拖长，玻璃保持干净通透。'}),Object.assign(frame(4),{title:'冲出隧道瞬间',size:'全景',angle:'侧视',move:'缓慢推进',action:'4–8 秒：火车在第 4 秒冲出隧道的同一瞬间，阳光透过车窗涌入，窗外视野豁然开朗：镜头在车内缓慢推近车窗，薄雾与近处松枝从窗边掠过，辽阔的原始森林峡谷在窗外猛地展开，远山、河流与云海一下子铺满整扇窗。',face:'无人物出镜，震撼感由曝光打开与空间骤然变大传递',change:'窗外由墨黑转为通透的翡翠绿与晨光金，云雾与丁达尔光束显现，飞鸟成群惊起掠过窗外',lines:'第 4 秒隧道回声骤然消失，4–8 秒风声与鸟鸣涌入，音乐在这一帧打开',cut:'一镜到底',note:'4–8 秒的出洞展开是全片高潮，第 4 秒必须冲出隧道：允许短暂明亮，但禁止整屏过曝变白，窗外森林细节要立刻清晰可辨；不许切到车外。'}),Object.assign(frame(12),{title:'窗外原始森林全景',size:'大远景',angle:'侧视',move:'固定镜头',action:'8–20 秒整整 12 秒把时间都留给窗外原始森林：镜头仍留在车窗边，窗外空旷漂亮的野生世界持续后退展开：层层叠叠的原始森林、碧绿河流蜿蜒、远处瀑布垂落、云海在林间流动、远山连绵到天边，景色透过干净通透的玻璃看得清清楚楚，画面空旷壮丽、安静自由。',face:'无人物出镜，情绪落在辽阔与释然上',change:'8–20 秒晨光持续洒满林海，河面闪光，飞鸟远去，云雾缓缓漂移，森林、远山与河流层层展开',lines:'8–20 秒车轮声渐稳，只剩风声、鸟鸣与开阔的弦乐',cut:'淡入淡出',note:'这 12 秒充分展示森林、远山、河流与云雾，结尾停在窗外无边森林与远山上，窗框仍只在画面边缘；不要出现任何建筑、道路与人物，玻璃始终干净通透无倒影。'})];
 }else{
 Object.assign(d,{theme:'最后一束光。旅人赶在日落前登上山巅，在翻涌的云海中静静看着太阳落下。',style:'电影写实',color:'橙金色夕阳与深青阴影',time:'日落前',place:'薄雾笼罩的山谷',light:'逆光，温暖的轮廓光',front:'碎石、迎风摆动的小草',back:'层层山峦与太阳',consistency:'同一件红围巾贯穿全片',ambient:'山谷中的风声，偶有鸟鸣',music:'低音弦乐渐弱',purpose:'用一次停步表现释然。',exclude:['字幕','水印','画面闪烁','人物外貌变化']});
 d.people=[{...character(),name:'旅人',look:'短发，身材高瘦',clothes:'深色风衣，红围巾'}];
 d.shots=[{...frame(6),title:'入山',action:'暮色中，旅人来到山谷边缘。',size:'远景',angle:'平视',move:'缓慢推进',cut:'叠化'},{...frame(5),title:'停步',action:'风吹起红色的围巾，旅人停下脚步。',size:'中景',angle:'背面',move:'向右平移',lines:'布料被风扬起的声音',cut:'叠化'},{...frame(9),title:'最后一束光',action:'一群飞鸟划过山谷，太阳缓缓沉下。',size:'全景',move:'缓慢拉远',cut:'黑场收尾'}]
 }return d
}
const key='yingxu.deck.v1',reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let d=sample(2),step=0,which=0,si=0,pi=0,snapshots=[],forward=[],lastEdit='',lastTime=0,tid,stimer,dirty=false;
try{let saved=JSON.parse(localStorage.getItem(key));if(saved){d=normalize(saved.d);step=clamp(saved.step|0,0,7);si=clamp(saved.si|0,0,d.shots.length-1);pi=clamp(saved.pi|0,0,Math.max(0,d.people.length-1));if(/^火车出隧道/.test(d.theme)){d=sample(2);step=0;si=0;pi=0}else if(/^火车窗外·出隧道/.test(d.theme)&&d.shots.length===3&&d.shots.map(s=>s.len).join(',')==='7,6,7'){const fix=o=>{for(let k in o){if(typeof o[k]==='string')o[k]=o[k].replaceAll('过了一会儿火车冲出隧道','第 4 秒火车冲出隧道').replaceAll('漫长幽暗的隧道','开头仅 4 秒的幽暗隧道').replaceAll('群山深处的长隧道','群山深处的隧道（只停留开头 4 秒）').replaceAll('前半段压迫紧凑，出洞瞬间豁然打开，后半段舒展辽阔','0–4 秒隧道内压迫紧凑，第 4 秒出洞瞬间豁然打开，4–8 秒森林峡谷展开，8–20 秒舒展辽阔、充分展示原始森林全景');else if(o[k]&&typeof o[k]==='object')fix(o[k])}};fix(d);d.shots.forEach((s,i)=>s.len=[4,4,12][i]);if(d.shots[2].title==='窗外原始森林')d.shots[2].title='窗外原始森林全景'}}}catch{}
const ideas=['一位旅人在日落前登上山巅，风吹起红围巾，飞鸟掠过暮色中的山谷。','一只夜班送信的猫，穿过霓虹小巷，把一封迟到十年的信交到收件人手中。','六个原始人围着篝火膜拜旋转的 AI 标志，每次听到新名字便集体跑向右侧。','一场夏末的阵雨让两位老朋友在旧车站重逢。','一颗咖啡豆从高山庄园出发，最后变成清晨窗边的一杯热咖啡。'];
// AI 自动补全（v1.8.0）：按钮在「找灵感」右手边，补全中禁用并改文案；
// 弹窗与服务端调用在 React 壳，经 window.__museAiFill 桥接。
let aiFillBusy=false;
function toast(t,undo=false){clearTimeout(tid);$('toast').innerHTML=esc(t)+(undo?'<button data-act="undo">撤销</button>':'');$('toast').classList.add('show');tid=setTimeout(()=>$('toast').classList.remove('show'),undo?4100:2800)}
function savedStatus(t,err=false){for(let id of ['saveStatus','savemob']){$(id).classList.toggle('error',err);$(id).innerHTML=t?ic(err?'help':'checked')+esc(t):''}}
// 撤销快照（v1.11.0）：手动参考图是不可变 data URL 字符串，快照间共享引用，
// 不再每份深拷贝一份图片；整栈按估算字节封顶（图片按唯一字符串计一次），
// 带图草稿时不再 55 份整草稿成倍占内存。
function snapshot(){const c=structuredClone({...d,shots:d.shots.map(s=>({...s,image:''}))});c.shots.forEach((s,i)=>s.image=d.shots[i].image);return {d:c,si,pi,step}}
function approxBytes(v){let n=0;const stack=[v];while(stack.length){const x=stack.pop();if(typeof x==='string')n+=x.length;else if(Array.isArray(x))for(const y of x)stack.push(y);else if(x&&typeof x==='object')for(const k in x){if(k!=='image')stack.push(x[k])}}return n}
function trimHistory(){const MAX=24*1024*1024;let imgs=new Set(),total=0;for(const snap of [...snapshots,...forward]){total+=approxBytes(snap.d);for(const sh of snap.d.shots)if(sh.image&&!imgs.has(sh.image)){imgs.add(sh.image);total+=sh.image.length}}while(total>MAX&&(snapshots.length>1||forward.length>1)){const drop=snapshots.length>1?snapshots.shift():forward.shift();total-=approxBytes(drop.d)}}
function persist(){clearTimeout(stimer);try{localStorage.setItem(key,JSON.stringify({d,si,pi,step}));dirty=false}catch{dirty=true;savedStatus('本机缓存失败',true)}}
let deckVersion=0;
function notifyDeck(){deckVersion++;if(window.__museDeckChanged)window.__museDeckChanged(deckVersion)}
function saveLater(){dirty=true;clearTimeout(stimer);stimer=setTimeout(persist,380);notifyDeck()}
window.addEventListener('pagehide',()=>{if(dirty)persist()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)persist()});
window.addEventListener('beforeunload',e=>{if(dirty)persist();if(dirty||rec){e.preventDefault();e.returnValue=''}});
function remember(k=''){
 const now=Date.now();
 if(!k||k!==lastEdit||now-lastTime>1000){
  snapshots.push(snapshot());if(snapshots.length>55)snapshots.shift();trimHistory()
 }
 lastEdit=k;lastTime=now;forward=[];historyButtons()
}
function historyButtons(){Q('[data-act=undo]').forEach(b=>b.disabled=!snapshots.length);Q('[data-act=redo]').forEach(b=>b.disabled=!forward.length)}
function restore(back=true){
 const from=back?snapshots:forward,to=back?forward:snapshots;if(!from.length)return;
 to.push(snapshot());trimHistory();({d,si,pi,step}=from.pop());lastEdit='';closeDialog();$('toast').classList.remove('show');clearPreview();paintAll();saveLater()
}
function go(n){step=clamp(n,0,7);lastEdit='';closeDialog();renderNav();renderForm(true);if(which===2&&step!==6)which=0;updatePrompt();followStep();saveLater();scrollToForm()}
function scrollToForm(){if($('form').getBoundingClientRect().top<65||window.innerWidth<=860)window.scrollTo({top:0,behavior:reduce?'instant':'smooth'})}
const btn=(a,n,t,c='btn',v='',extra='')=>'<button class="'+c+'" data-act="'+a+'" data-v="'+esc(v)+'" '+extra+'>'+(n?ic(n):'')+esc(t)+'</button>',iconBtn=(act,n,label,v='',disable=false)=>btn(act,n,'','icon',v,'title="'+esc(label)+'" aria-label="'+esc(label)+'" '+(disable?'disabled':''));
const selected=(act,k,t,y)=>btn(act,'',t,'choice'+(y?' sel':''),k,'aria-pressed="'+y+'"');
function navHTML(){
 return titles.map((title,i)=>((i===4||i===6)?'<div class="groupcut"></div>':'')+'<button data-act="go" data-v="'+i+'" class="'+(i===step?'on':'')+'" '+(i===step?'aria-current="step"':'')+'>'+ic(symbols[i])+title+'<span class="order">'+pad(i+1)+'</span></button>').join('')
}
function renderNav(){
 $('stepCount').textContent=pad(step+1)+' / 08';$('railList').innerHTML=navHTML();$('stepsBtn').innerHTML=ic('list')+pad(step+1)+' / 08';
 $('foot').innerHTML=(step?btn('go','','上一步','btn outline prev',step-1):'')+'<div class="grow"></div>'+(step!==4&&step!==7?btn('go','film','编排分镜','btn ghost',4,'id="footExtra"'):'')+(step===7?btn('fullPrompt','text','查看完整提示词','btn light'):btn('go','','下一步 · '+titles[step+1],'btn light',step+1))
}
function value(path){return path.split('.').reduce((o,k)=>o[k],d)}
function setValue(path,v){let bits=path.split('.'),end=bits.pop();bits.reduce((o,k)=>o[k],d)[end]=v}
function field([k,n,ph],prefix='',type='text'){
 const path=prefix+k,v=value(path),attrs='data-path="'+path+'" placeholder="'+esc(ph)+'"';
 let ctrl=type==='long'?'<textarea rows="3" '+attrs+'>'+esc(v)+'</textarea>':'<input type="text" '+attrs+' value="'+esc(v)+'">';
 return '<label class="field"><span>'+esc(n)+'</span>'+ctrl+'</label>'
}
function selectF(path,n,opts,suffix='',optional=false){
 let v=value(path),list=optional?['',...opts]:opts;
 if(v&&!list.includes(v))list.push(v);
 return '<label class="field"><span>'+esc(n)+'</span><select data-path="'+path+'">'+list.map(a=>'<option value="'+esc(a)+'" '+(v===a?'selected':'')+'>'+esc(a?a+suffix:'未指定')+'</option>').join('')+'</select></label>'
}
function stepper(v,kind,txt){return '<div class="stepper">'+iconBtn('amount','minus','减少时长',kind+'-')+'<input type="number" aria-label="'+txt+'" data-time="'+kind+'" min="0.1" max="3600" step=".1" value="'+v+'"><small>秒</small>'+iconBtn('amount','plus','增加时长',kind+'+')+'</div>'}
const wrap=(t,cls='stack')=>'<div class="'+cls+'">'+t+'</div>';
const pair=(x,y)=>wrap(x+y,'grid2');
function param(){
 let ars=ratios.slice(0,4).concat(ratios.indexOf(d.ratio)<4?['3:5']:[d.ratio]);
 const aspect=ars.map(a=>{let [x,y]=a.split(':').map(Number),s=Math.min(35/x,27/y);return '<button class="ratio '+(d.ratio===a?'sel':'')+'" aria-pressed="'+(d.ratio===a)+'" data-act="ratio" data-v="'+a+'"><i><b style="width:'+Math.round(x*s)+'px;height:'+Math.round(y*s)+'px"></b></i>'+a+'</button>'}).join('');
 return '<div class="field"><label for="theme">视频主题</label><div class="topicbox"><textarea rows="3" id="theme" maxlength="3000" data-path="theme" placeholder="用一句话描述你想拍的故事，例如：一位旅人在日落前登上山巅，望向金色的云海……">'+esc(d.theme)+'</textarea><div class="spread topicfoot"><div class="row" style="gap:8px">'+btn('idea','dice','找灵感','')+btn('aiFill','magic',aiFillBusy?'AI 补全中…':'AI 自动补全','btn hot compact','',aiFillBusy?'disabled':'')+'</div><span id="count" class="mono">'+d.theme.length+' / 3000</span></div></div></div>'+
 '<div class="field"><div class="spread"><span class="label">画面比例 <small>'+((a)=>a[0]===a[1]?'方形':a[0]>a[1]?'横屏':'竖屏')(dimensions(d))+'</small></span>'+btn('ratioMore','','更多比例','hyper')+'</div><div class="aspects">'+aspect+'</div></div>'+
 '<div class="field"><div class="spread"><span class="label">视频时长</span>'+(d.shots.length>1?'<small>按比例调整 '+d.shots.length+' 个镜头</small>':'')+'</div><div class="durations">'+[5,10,15,20,30].map(n=>selected('duration',n,n+' 秒',total(d)===n)).join('')+stepper(total(d),'all','视频总时长（秒）')+'</div></div>'+
 pair(selectF('resolution','分辨率',options.resolution),selectF('fps','帧率',options.fps,' FPS'))+
 '<div class="reminder">'+ic('bulb')+'<span>可以直接编排分镜，也可以逐步完善画面、人物和声音。</span></div>'
}
function styles(){
 ensureArtThumb();
 const s=sections[1];return '<div class="field"><span>风格参考</span><div class="grid3">'+moods.map((t,i)=>'<button data-act="style" data-v="'+i+'" aria-pressed="'+(d.style===t)+'" class="preset '+(d.style===t?'sel':'')+'" style="--filter:'+filters[i]+'"><b>'+t+'</b>'+(d.style===t?ic('check'):'')+'</button>').join('')+'</div></div>'+field(s[0])+pair(field(s[1]),field(s[2]))+field(s[3])+field(s[4])
}
function environment(){const v=sections[2];return pair(field(v[0]),field(v[1]))+pair(field(v[2]),field(v[3]))+wrap(v.slice(4,7).map(t=>field(t)).join(''),'grid3')+field(v[7],'','long')+field(v[8],'','long')}
function people(){
 let a='<div class="spread"><h3>角色列表 <small>（'+d.people.length+'）</small></h3>'+btn('addPerson','plus','添加角色','btn compact')+'</div>';
 if(!d.people.length)a+='<div class="ready"><h3>有谁出现在画面里？</h3><p class="subtle">按角色分别记录外貌和服饰。风景片或纯产品视频可以直接跳过。</p>'+btn('addPerson','people','添加第一个角色','btn outline')+'</div>';
 else{
 let prefix='people.'+pi+'.',v=personDefs;
 a+='<div class="chips small">'+d.people.map((p,i)=>selected('pickPerson',i,p.name.trim().slice(0,13)||'角色 '+pad(i+1),i===pi)).join('')+'</div>'+
 '<div class="block"><div class="spread blockHead"><h3>角色 '+pad(pi+1)+'</h3><div class="row tiny">'+iconBtn('clonePerson','copy','复制角色')+iconBtn('removePerson','trash','删除角色')+'</div></div>'+wrap(field(v[0],prefix)+field(v[1],prefix,'long')+pair(field(v[2],prefix),field(v[3],prefix))+field(v[4],prefix),'blockBody stack')+'</div>'
 }
 return a+field(['consistency','一致性要求','例如，全片保持人物发型、服装、体型和道具位置一致。'],'','long')
}
function storyboard(){
 let s=d.shots[si],prefix='shots.'+si+'.',v=shotDefs;
 let labels=d.shots.map((a,i)=>'<button data-act="pickShot" data-v="'+i+'" class="'+(i===si?'sel':'')+'" aria-pressed="'+(i===si)+'"><b>'+esc(a.title.trim().slice(0,7)||'镜头 '+pad(i+1))+'</b><span class="mono">'+spanText(d,i)+'</span></button>').join('');
 return '<div class="spread"><h3>'+d.shots.length+' 个镜头 <small>· 共 '+total(d)+' 秒</small></h3><div class="row tiny">'+btn('equal','','均分时长','btn ghost compact')+btn('addShot','plus','加镜头','btn compact')+'</div></div>'+
 '<div class="strip" id="shotStrip">'+labels+iconBtn('addShot','plus','在当前镜头后新增')+'</div>'+
 '<div class="block"><div class="spread blockHead"><div class="row"><h3>镜头 '+pad(si+1)+'</h3></div><div class="row tiny">'+iconBtn('shift','up','前移镜头',-1,!si)+iconBtn('shift','down','后移镜头',1,si===d.shots.length-1)+iconBtn('cloneShot','copy','复制镜头')+iconBtn('removeShot','trash','删除镜头')+'</div></div>'+
 wrap('<div class="row" style="align-items:end"><div class="grow" style="min-width:0">'+field(v[0],prefix)+'</div><div class="field"><span>时长</span>'+stepper(s.len,'shot','镜头时长（秒）')+'</div></div>'+
 '<div class="photo" id="photo">'+(s.image?'<img src="'+esc(s.image)+'" alt="参考图">':'')+btn('image','mountain',s.image?'更换参考图':'添加参考图（可选）','')+(s.image?btn('removePhoto','trash','移除',''):'')+'</div>'+
 wrap(['size','angle','move'].map((k,i)=>selectF(prefix+k,v[i+1][1],opt[k],'',true)).join(''),'grid3')+
 field(v[4],prefix,'long')+pair(field(v[5],prefix),field(v[6],prefix))+field(v[7],prefix,'long')+selectF(prefix+'cut','转场方式',opt.cut,'',true)+field(v[9],prefix),'blockBody stack')+'</div>'+
 '<div class="spread">'+btn('playHere','play','从这里预演','btn outline')+btn('addShot','plus','添加下个镜头','btn')+'</div><div class="reminder">'+ic('help')+'新增或复制镜头会平分当前镜头的时长。可手动修改秒数，总时长随之更新。</div>'
}
function sound(){const v=sections[5];return field(v[0])+field(v[1],'','long')+pair(field(v[2]),field(v[3]))+field(v[4])+field(v[5])+field(v[6])}
function negative(){return '<div class="spread"><h3>已选 '+d.exclude.length+' 项</h3><div class="row">'+btn('usual','','常用限制','hyper')+btn('clearNeg','','清空选择','btn ghost compact')+'</div></div>'+negatives.map(([n,arr])=>'<div class="field"><span>'+n+'</span><div class="chips small">'+arr.map(a=>selected('neg',a,a,d.exclude.includes(a))).join('')+'</div></div>').join('')+field(['avoid','其他限制','例如，禁止不同标志相互变形，禁止出现无关人物。'],'','long')}
function intent(){const v=sections[7];return field(v[0])+pair(field(v[1]),field(v[2]))+field(v[3],'','long')+field(v[4],'','long')+'<div class="ready"><h3>检查并使用提示词</h3><p class="subtle">空白项会自动略过。复制后可粘贴到视频模型，或先在这里查看分镜节奏。</p><div class="actions">'+btn('copyAll','copy','复制完整提示词','btn')+btn('txt','download','导出 TXT','btn outline')+'</div></div>'}
function renderForm(animate=false){
 $('form').innerHTML='<div class="stepHead"><div class="spread"><div class="titleLine"><span class="stepNum">'+pad(step+1)+'</span><h1>'+titles[step]+'</h1></div>'+btn('samples','layers','载入示例','btn compact')+'</div><p>'+desc[step]+'</p></div><div class="stack">'+[param,styles,environment,people,storyboard,sound,negative,intent][step]()+'</div>';
 if(animate&&!reduce)$('form').animate([{opacity:.12,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],{duration:225,easing:'ease-out'});
 const strip=$('shotStrip');if(strip){let el=strip.querySelector('.sel');strip.scrollLeft=Math.max(0,el.offsetLeft-strip.clientWidth/2+el.offsetWidth/2)}
}
const tabNames=['完整','正向','负向'];
function formatPrompt(tab){
 let a=compose(d,tab);
 return a.length?a.map(([k,t])=>'<span class="'+['copyline','hd','sub'][k]+'">'+esc(t)+'</span>').join(''):'<span class="note">还没有负向提示词。可以在第 7 步选择想要避免的内容。</span>'
}
function tabsHTML(tab,charCount){
 return tabNames.map((t,i)=>btn('tab','',t,i===tab?'active':'',i,'aria-pressed="'+(i===tab)+'"')).join('')+'<span class="nchar">'+(charCount??txt(d,tab).length)+' 字</span>'
}
function followStep(){
 const el=$('prompt');
 if(step===0||which===2){el.scrollTop=0;return}
 const find=step===4?'镜头 '+pad(si+1)+'（':(step===6?'负向提示词':titles[step]);
 const match=Q('.sub,.hd',el).find(node=>node.textContent.includes(find));
 if(match){el.scrollTop+=match.getBoundingClientRect().top-el.getBoundingClientRect().top-10}
}
function updatePrompt(flash=false){
 const parts=compose(d,which);
 const html=parts.length?parts.map(([k,t])=>'<span class="'+['copyline','hd','sub'][k]+'">'+esc(t)+'</span>').join(''):'<span class="note">还没有负向提示词。可以在第 7 步选择想要避免的内容。</span>';
 const charCount=parts.map(([k,t],i)=>(k&&i?'\n':'')+t).join('\n').length;
 $('tabs').innerHTML=tabsHTML(which,charCount);$('prompt').innerHTML=html;
 if(flash)followStep();
 if(flash&&!reduce){$('pt').classList.remove('changed');void $('pt').offsetWidth;$('pt').classList.add('changed')}
 if($('bigPrompt')){$('bigTabs').innerHTML=tabsHTML(which,charCount);$('bigPrompt').innerHTML=html}
}
// 输入时每敲一字全量重组提示词 innerHTML + 重绘画布很费（v1.11.0）：
// 合并到下一帧统一更新，连续输入只做一次。
let promptQueued=false,drawQueued=false;
function updatePromptSoon(){if(promptQueued)return;promptQueued=true;requestAnimationFrame(()=>{promptQueued=false;updatePrompt(true)})}
function drawSoon(){if(drawQueued||videoURL)return;drawQueued=true;requestAnimationFrame(()=>{drawQueued=false;if(!videoURL)draw()})}
function paintAll(){renderNav();renderForm();historyButtons();updatePrompt();updatePlayer()}
function changed(full=false){saveLater();historyButtons();updatePrompt(true);if(full)renderForm();updatePlayer()}
function edit(fn,msg='',full=true){remember();fn();changed(full);if(msg)toast(msg,true)}
function adjust(kind,n){
 if((kind==='all'?total(d):d.shots[si].len)===n)return;
 if(!isFinite(n)||n<=0||n>3600){toast('请输入 0.1 至 3600 秒');renderForm();return}
 n=Math.max(.1,round(n));
 if(kind==='all'&&n<d.shots.length*.1-.00001){toast('每个镜头至少需要 0.1 秒');renderForm();return}
 if(kind==='shot'&&total(d)-d.shots[si].len+n>3600.001){toast('总时长最多 3600 秒');renderForm();return}
 edit(()=>{if(kind==='all')resizeTotal(d,n);else d.shots[si].len=n})
}
function addShot(dup=false){
 if(d.shots.length>=200)return toast('当前项目已达到 200 个镜头');
 edit(()=>{const current=d.shots[si],n=Math.max(.1,Math.floor(current.len*5)/10),next=dup?{...current}:frame();current.len=Math.max(.1,round(current.len-n));next.len=n;d.shots.splice(++si,0,next)},dup?'已复制镜头':'已添加镜头');
 seek(start(d,si));if(!dup)$('form').querySelector('input[data-path$=".title"]').focus({preventScroll:true});
}
// 日落示例图（v1.11.0 性能优化）：原先 617KB base64 内嵌在 JS 里，每次打开
// 都要解析、常驻，哪怕默认火车示例用不到。现抽成独立 webp 资源，URL 由
// React 壳经 window.__museArtUrl/__museArtThumbUrl 传入，只在进「画面风格」
// 步骤（预设卡片背景用小图）或载入「最后一束光」示例（预演用全图）时才下载。
let artThumbSet=false;
function ensureArtThumb(){if(artThumbSet||!window.__museArtThumbUrl)return;artThumbSet=true;document.documentElement.style.setProperty('--art','url("'+window.__museArtThumbUrl+'")')}
function ensureArt(){if(!land.src&&window.__museArtUrl)land.src=window.__museArtUrl}
const canvas=$('screen'),ctx=canvas.getContext('2d'),land=new Image(),cache=new Map();
let pos=0,playing=false,prev=0,showText=true,generated=false,videoURL='',rec=null,recStream=null,recCancelled=false,recTimer=0,lastDraw=-1000,elapsed=0,lastItem='',isVisible=true;
function imageFor(s){
 if(!s.image)return land;
 if(!cache.has(s.image)){const im=new Image();im.onload=()=>draw();im.onerror=()=>{cache.delete(s.image);toast('有参考图无法读取，暂时使用占位画面');draw()};im.src=s.image;cache.set(s.image,im)}
 return cache.get(s.image)
}
// 分镜图：shot_key 由项目+镜头内容哈希生成，内容改了 key 就变，旧图自动失效。
function shotKey(i){const s=d.shots[i];const raw=JSON.stringify([d.theme,d.ratio,d.style,d.color,d.texture,d.time,d.place,d.weather,d.light,d.front,d.middle,d.back,d.layout,s.title,s.size,s.angle,s.move,s.action,s.face,s.change,s.note]);let h1=0x811c9dc5,h2=0x01000193;for(let k=0;k<raw.length;k++){h1=Math.imul(h1^raw.charCodeAt(k),0x01000193);h2=Math.imul(h2+raw.charCodeAt(k),0x85ebca6b)}return 'sb-'+(h1>>>0).toString(36)+'-'+(h2>>>0).toString(36)}
const urlCache=new Map();
function urlImage(url){if(!urlCache.has(url)){const im=new Image();im.onload=()=>draw();im.onerror=()=>urlCache.delete(url);im.src=url;urlCache.set(url,im)}return urlCache.get(url)}
// 预演画面来源优先级：手动参考图 > 已生成分镜图 > 火车示例内置分镜图 > 日落示例图 > 中性占位。
function frameFor(i,s){
 if(s.image)return{im:imageFor(s),kind:'参考图'};
 const gen=(window.__museStoryboardImages||{})[shotKey(i)];
 if(gen)return{im:urlImage(gen),kind:'分镜图'};
 if(/^火车窗外/.test(d.theme)&&window.__museBuiltinFrames&&window.__museBuiltinFrames[i])return{im:urlImage(window.__museBuiltinFrames[i]),kind:'分镜图'};
 if(/^最后一束光/.test(d.theme)){ensureArt();return{im:land,kind:'示例画面'}}
 return null
}
window.__museGetProject=()=>JSON.parse(JSON.stringify(d));
window.__museShotKeys=()=>d.shots.map((s,i)=>shotKey(i));
// AI 自动补全：React 壳同步补全中状态到按钮；补全结果经 normalize 校验后
// 作为一步填入（replace 先 remember，撤销可恢复补全前的草稿）。
window.__museSetAiFillBusy=b=>{aiFillBusy=!!b;const el=document.querySelector('[data-act=aiFill]');if(el){el.disabled=aiFillBusy;el.innerHTML=ic('magic')+(aiFillBusy?'AI 补全中…':'AI 自动补全')}};
window.__museApplyProject=proj=>{try{replace(normalize({...proj,version:1}),'AI 已补全八个步骤，可在此基础上修改');return true}catch{toast('补全结果格式不对，没有填入，当前草稿未改动');return false}};
window.__museRefreshPreview=()=>{lastItem='';draw()};
// 多项目库（v1.9.0）：React 壳经这些桥读写整份草稿 deck（{d,si,pi,step}，
// 与本机缓存/JSON 文件同一格式）。切换项目时清掉撤销栈，避免撤销把上一个
// 项目的内容带进当前项目并被自动保存覆盖；项目内编辑的撤销不受影响。
window.__musePeekDeck=()=>({d,si,pi,step,version:deckVersion});
window.__museGetDeck=()=>JSON.parse(JSON.stringify({d,si,pi,step}));
window.__museBlankDeck=()=>({d:blank(),si:0,pi:0,step:0});
window.__museLoadDeck=deck=>{try{d=normalize(deck.d);step=clamp(deck.step|0,0,7);si=clamp(deck.si|0,0,d.shots.length-1);pi=clamp(deck.pi|0,0,Math.max(0,d.people.length-1));snapshots=[];forward=[];lastEdit='';which=0;closeDialog();clearPreview();paintAll();persist();notifyDeck();scrollToForm();return true}catch{return false}};
window.__museSetSaveStatus=(t,err)=>savedStatus(t,!!err);
window.__museToast=t=>toast(t);
function fit(){
 let [w,h]=dimensions(d),scale=Math.min(1,1280/Math.max(w,h));w=Math.round(w*scale/2)*2;h=Math.round(h*scale/2)*2;
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 $('stage').style.aspectRatio=w+'/'+h
}
function clearPreview(){
 if(rec)return;
 pausePlay();pos=0;generated=false;cache.clear();lastItem='';clearVideo()
}
function clearVideo(){
 if(videoURL){$('local').pause();$('local').removeAttribute('src');$('local').load();URL.revokeObjectURL(videoURL);videoURL=''}
 $('local').hidden=true;canvas.hidden=false;$('controls').hidden=false;$('ptag').hidden=false;$('resetPlayer').hidden=true;$('record').hidden=false;
}
function updatePlayer(){
 if(videoURL)return;
 fit();pos=clamp(pos,0,total(d));
 $('scrub').max=total(d);$('runtime').textContent=tcode(total(d));$('timeline').hidden=d.shots.length<2;
 $('timeline').innerHTML=d.shots.map((s,i)=>'<button data-act="seekShot" data-v="'+i+'" style="flex:'+s.len+'" title="'+esc((s.title||'镜头 '+pad(i+1))+' · '+spanText(d,i))+'">'+pad(i+1)+'</button>').join('');
 $('captions').style.color=showText?'#fff':'#999';
 const active=new Set(d.shots.map(s=>s.image));for(let url of cache.keys())if(!active.has(url))cache.delete(url);
 for(const s of d.shots)if(s.image)imageFor(s);
 lastItem='';draw();playIcons()
}
function frameAt(t){
 let i=0,at=0;
 while(i<d.shots.length-1&&round(at+d.shots[i].len)<=t){at=round(at+d.shots[i].len);i++}
 return [i,clamp((t-at)/d.shots[i].len,0,1),at]
}
function paintPlaceholder(i,p,phase,alpha){
 const s=d.shots[i],w=canvas.width,h=canvas.height,m=Math.min(w,h);
 ctx.save();ctx.globalAlpha=alpha;
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#232329');g.addColorStop(1,'#141417');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 ctx.strokeStyle='rgba(255,255,255,.14)';ctx.lineWidth=Math.max(1,m*.004);ctx.strokeRect(m*.07,m*.07,w-m*.14,h-m*.14);
 ctx.beginPath();ctx.moveTo(m*.07,m*.07);ctx.lineTo(w-m*.07,h-m*.07);ctx.moveTo(w-m*.07,m*.07);ctx.lineTo(m*.07,h-m*.07);ctx.strokeStyle='rgba(255,255,255,.05)';ctx.stroke();
 const font='"PingFang SC","Microsoft YaHei",sans-serif';
 ctx.textAlign='center';
 ctx.fillStyle='rgba(255,144,105,.9)';ctx.font='bold '+(m*.11)+'px monospace';ctx.fillText(pad(i+1),w/2,h*.40);
 ctx.fillStyle='rgba(255,255,255,.92)';ctx.font='600 '+(m*.052)+'px '+font;
 writeLines(s.title||'镜头 '+pad(i+1),w/2,h*.50,w*.72,1,m*.052);
 ctx.fillStyle='rgba(255,255,255,.55)';ctx.font=(m*.04)+'px '+font;
 const meta=[s.size,s.angle,s.move].filter(Boolean).join(' · ');
 if(meta)ctx.fillText(meta,w/2,h*.585,w*.8);
 ctx.fillStyle='rgba(255,255,255,.38)';ctx.font=(m*.034)+'px '+font;
 ctx.fillText('点「生成分镜图」生成这一镜的画面',w/2,h*.655,w*.85);
 ctx.textAlign='left';ctx.restore()
}
function paintScene(i,p,phase,alpha=1){
 const s=d.shots[i],w=canvas.width,h=canvas.height,frame=frameFor(i,s);
 if(!frame)return paintPlaceholder(i,p,phase,alpha);
 const im=frame.im;
 if(!im.naturalWidth||im.complete===false)return paintPlaceholder(i,p,phase,alpha);
 const sky=frame.kind==='示例画面';
 let scale=Math.max(w/im.naturalWidth,h/im.naturalHeight),t=p*p*(3-2*p);
 const movement=s.move||(!generated?'缓慢推进':'');
 let dx=0,dy=0,zoom=1;
 if(movement==='缓慢拉远')zoom+=.22*(1-t);
 else if(movement==='缓慢推进')zoom+=.209*t;
 else if(['向右平移','向左平移','跟随拍摄'].includes(movement)){zoom=1.246;dx=(.5-t)*w*.225*(movement==='向左平移'?-1:1)}
 else if(movement==='向上摇镜'||movement==='向下摇镜'){zoom=1.215;dy=(.5-t)*h*.195*(movement==='向上摇镜'?-1:1)}
 else if(movement==='手持镜头'){zoom=1.04;dx=w*.012*Math.sin(phase*8.61);dy=h*.011*Math.sin(phase*12)}
 else if(movement==='环绕运镜'){zoom=1.193;dx=w*.089*Math.sin(t*6.28);dy=h*.05*Math.cos(t*6.28)}
 if(!generated&&!playing)zoom=1.035;
 const crop=sky?(({'中远景':1.08,'中景':1.22,'中近景':1.37,'近景':1.62,'特写':1.91,'大特写':2.22})[s.size]||1):1;
 if(frame.kind==='分镜图'){zoom*=1.09;dx+=(.5-p)*w*.045}
 const wi=im.naturalWidth*scale*zoom*crop,hi=im.naturalHeight*scale*zoom*crop;
 let x=(w-wi)*(sky?(w/h<1?.34:crop>1.1?.275:.48):.5)+dx,y=(h-hi)*(sky?.54:.50)+dy;
 x=clamp(x,w-wi,0);y=clamp(y,h-hi,0);
 ctx.save();ctx.globalAlpha=alpha;
 let fx=moods.indexOf(d.style);
 if(sky&&fx>0)ctx.filter=filters[fx];
 ctx.drawImage(im,x,y,wi,hi);ctx.filter='none';
 if(sky){
  ctx.lineCap='round';ctx.lineJoin='round';
  for(let j=0;j<7;j++){
   let bj=phase*.023+j*.026,xx=x+wi*(.357+(bj%1)),yy=y+hi*(.267-Math.sin(j*.51)*.084+.008*Math.sin(phase*.78+j));
   let size=wi*(.006+.003*(Math.sin(j*3.9)+1)),lift=Math.cos(phase*4.6+j*.65)*size*.63;
   ctx.strokeStyle='rgba(35,26,31,.74)';ctx.lineWidth=wi*.00158;
   ctx.beginPath();ctx.moveTo(xx-size,yy-lift);ctx.quadraticCurveTo(xx-size*.4,yy-lift-1,xx,yy);ctx.quadraticCurveTo(xx+.5*size,yy-lift-1,xx+size,yy-lift);ctx.stroke();
  }
  for(let j=1;j<29;j++){let b=(phase*.055+j*.313)%1;ctx.fillStyle='rgba(255,208,126,'+(.5*Math.sin(Math.PI*b))+')';ctx.beginPath();ctx.arc(((j*117.46+w*.037*b)%w),h*(.92-.48*b),Math.max(.8,w*.0016),0,Math.PI*2);ctx.fill()}
 }
 ctx.restore()
}
function writeLines(str,x,y,maxW,count,size){
 let arr=[],line='';
 for(const ch of [...str].slice(0,220)){
  if(ch==='\n'||(ctx.measureText(line+ch).width>maxW&&line)){arr.push(line);line='';if(arr.length===count)break}
  if(ch!=='\n')line+=ch;
 }
 if(line&&arr.length<count)arr.push(line);
 if(arr.join('').length<str.replace(/\n/g,'').length&&arr.length)arr[arr.length-1]=arr.at(-1).slice(0,-1)+'…';
 arr.forEach((a,k)=>ctx.fillText(a,x,y+k*size*1.47,maxW))
}
function draw(){
 if(videoURL)return;
 let [i,p,at]=frameAt(pos),s=d.shots[i],w=canvas.width,h=canvas.height,t=playing||generated?pos:elapsed;
 ctx.fillStyle='#17171b';ctx.fillRect(0,0,w,h);paintScene(i,p,t);
 let fade=Math.min(.38,s.len*.23),q=clamp((pos-at)/fade,0,1);
 if(generated&&i>0&&q<1&&d.shots[i-1].cut==='叠化')paintScene(i-1,1,t,1-q);
 let a=0;if(i>0&&d.shots[i-1].cut==='淡入淡出')a=1-q;
 if(['黑场收尾','淡入淡出'].includes(s.cut))a=Math.max(a,clamp(1-(1-p)*s.len/fade,0,1));
 if(a&&generated){ctx.fillStyle='rgba(0,0,0,'+a+')';ctx.fillRect(0,0,w,h)}
 if(generated&&showText){
  const m=Math.min(w,h),fs=m*.055,xx=w*.062,base=h*(w>h?.60:.655),font='"PingFang SC","Microsoft YaHei",sans-serif';
  const g=ctx.createLinearGradient(0,base-fs*2,0,h);g.addColorStop(0,'rgba(6,8,15,0)');g.addColorStop(1,'rgba(2,3,8,.88)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  ctx.save();ctx.translate(0,reduce?0:(1-q)*fs*.33);
  ctx.fillStyle='#ffb083';ctx.font='bold '+(fs*.67)+'px monospace';ctx.fillText('SHOT '+pad(i+1)+'   /   '+tcode(at),xx,base);
  ctx.fillStyle='white';ctx.font='600 '+fs+'px '+font;
  const small=s.title||s.action||d.theme||'镜头 '+pad(i+1),secondary=s.title&&s.action?s.action:s.lines||[s.size,s.angle,s.move].filter(Boolean).join('  ·  ');
  writeLines(small,xx,base+fs*1.35,w-2*xx,secondary?1:2,fs);
  if(secondary){ctx.font=(fs*.81)+'px '+font;ctx.fillStyle='#fffc';writeLines(secondary,xx,base+fs*2.66,w-2*xx,1,fs*.81)}
  ctx.restore()
 }
 const frame=frameFor(i,s),kind=frame?frame.kind:'分镜占位';
 const state=i+'/'+generated+'/'+kind;
 if(state!==lastItem){
  $('ptag').textContent=kind+(generated?' · 镜头 '+pad(i+1):'');
  $('previewNote').textContent=kind==='分镜图'?'本地分镜预演 · 分镜图运镜，不是 AI 成片。':kind==='参考图'?'本地分镜预演 · 使用你的参考图，不是 AI 成片。':kind==='示例画面'?'本地分镜预演 · 示例画面，不是 AI 成片。':'本地分镜预演 · 还没有分镜图，点「生成分镜图」生成。';
  lastItem=state
 }
 $('scrub').value=pos;$('scrub').style.setProperty('--pos',100*pos/total(d)+'%');$('clock').textContent=tcode(Math.floor(pos));
 Q('button',$('timeline')).forEach((el,j)=>{el.classList.toggle('now',j===i);el.style.setProperty('--progress',(j<i?100:j===i?p*100:0)+'%')})
}
// 预演画布（v1.11.0）：空闲时不再常驻 rAF 每 47ms 重绘呼吸动画（费电发热），
// 只在播放/导出时跑循环；状态变化时静态 draw() 一次。播放中画布离屏或页面
// 隐藏时只推进进度不绘制（导出录制除外，必须逐帧画）。
let rafId=0;
function ensureLoop(){if(!rafId&&playing)rafId=requestAnimationFrame(loop)}
function loop(now){
 rafId=0;
 let dt=prev?(now-prev)/1000:0;prev=now;
 if(!playing||videoURL)return;
 pos=clamp(pos+dt,0,total(d));
 if(rec||(isVisible&&!document.hidden))draw();
 if(pos>=total(d)){pausePlay();if(rec)stopCapture(false);return}
 rafId=requestAnimationFrame(loop)
}
function playIcons(){$('playbig').hidden=playing||!!videoURL;$('play').innerHTML=ic(playing?'pause':'play')}
function pausePlay(){playing=false;playIcons()}
function seek(t){pos=clamp(t,0,total(d));draw()}
function playState(){if(videoURL)return;if(playing)return pausePlay();if(pos>=total(d))pos=0;generated=true;playing=true;prev=0;playIcons();draw();ensureLoop()}
function preview(at=0){
 if(!d.theme.trim()&&!d.shots.some(s=>s.title||s.action||s.image)){go(0);$('theme').focus();toast('先输入视频主题，或添加分镜内容');return}
 clearVideo();updatePlayer();pausePlay();seek(at);playState();$('videoPreview').scrollIntoView({behavior:reduce?'instant':'smooth',block:'nearest'});toast('正在播放本地分镜预演，未调用 AI')
}
function showVideo(file){
 if(!file)return;
 pausePlay();clearVideo();videoURL=URL.createObjectURL(file);$('local').src=videoURL;
 $('local').hidden=false;canvas.hidden=true;$('controls').hidden=true;$('ptag').hidden=true;$('resetPlayer').hidden=false;$('playbig').hidden=true;$('record').hidden=true;
 $('previewNote').textContent='本地视频 · '+file.name.slice(0,30);$('stage').scrollIntoView({behavior:reduce?'instant':'smooth',block:'nearest'})
}
$('local').onloadedmetadata=()=>{if(videoURL)$('stage').style.aspectRatio=$('local').videoWidth+'/'+$('local').videoHeight};
$('local').onerror=()=>{if(videoURL){clearVideo();updatePlayer();toast('浏览器无法解码此视频，请尝试 MP4 或 WebM')}};
function download(blob,name){let a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function filename(){return d.theme.trim().split(/[，。！？\n]/)[0].replace(/[\\/:*?"<>|]/g,'').slice(0,28)||'映序分镜'}
function saveJSON(){download(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}),filename()+'.json')}
function exportTXT(){download(new Blob(['\ufeff'+txt(d)],{type:'text/plain;charset=utf-8'}),filename()+'-提示词.txt')}
function beginCapture(){
 if(!window.MediaRecorder||!canvas.captureStream){closeDialog();toast('当前浏览器不支持导出预演，请使用新版 Chrome 或 Edge');return}
 if(!d.theme.trim()&&!d.shots.some(s=>s.title||s.action||s.image)){closeDialog();toast('请先填写主题或分镜');return}
 const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm','video/mp4'].find(x=>MediaRecorder.isTypeSupported(x));
 if(!mime){closeDialog();toast('此设备没有可用的视频编码器');return}
 closeDialog();clearVideo();updatePlayer();pausePlay();generated=true;seek(0);
 let chunks=[];recCancelled=false;
 try{
  recStream=canvas.captureStream(Math.min(30,d.fps));rec=new MediaRecorder(recStream,{mimeType:mime,videoBitsPerSecond:4000000});
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onstop=()=>{if(!recCancelled&&chunks.length){download(new Blob(chunks,{type:mime}),filename()+'-分镜预演.'+(mime.includes('mp4')?'mp4':'webm'));toast('分镜预演已导出')}release()};
  rec.onerror=()=>{stopCapture(true);toast('当前设备无法录制分镜')};
  rec.start(500);playState();
  openDialog('正在导出预演','<p class="subtle">请保持当前页面可见，导出按实际时长进行。</p><p class="mono" id="recordTime" style="margin:18px 0"></p>'+btn('cancelRecord','','取消导出','btn outline'));
  recTimer=setInterval(()=>{if($('recordTime'))$('recordTime').textContent=tcode(Math.floor(pos))+' / '+tcode(total(d))},180)
 }catch(e){release();toast('导出失败，请检查浏览器的录制支持')}
}
function release(){clearInterval(recTimer);recStream?.getTracks().forEach(tr=>tr.stop());recStream=null;rec=null;closeDialog();pausePlay()}
function stopCapture(cancel=true){recCancelled=cancel;if(rec&&rec.state!=='inactive')rec.stop();else release()}
function openDialog(title,body,wide=false){
 let dialog=$('dialog');dialog.classList.toggle('wide',wide);dialog.innerHTML='<div class="spread dhead"><h2>'+esc(title)+'</h2>'+iconBtn('close','close','关闭')+'</div>'+body;
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0
}
function closeDialog(){if($('dialog').open)$('dialog').close();$('dialog').innerHTML=''}
function fullPrompt(){which=0;updatePrompt();openDialog('完整提示词','<div class="ptbox"><div class="tabs" id="bigTabs">'+tabsHTML(which)+'</div><div id="bigPrompt" tabindex="0" class="promptBody">'+formatPrompt(which)+'</div></div><div class="row rowEnd">'+btn('txt','download','导出完整 TXT','btn outline')+btn('copy','copy','复制当前内容','btn hot')+'</div>',true)}
async function copyText(all=false){
 let v=txt(d,all?0:which);
 if(!v)return toast('当前内容为空');
 try{await navigator.clipboard.writeText(v);toast('已复制'+tabNames[all?0:which]+'提示词')}catch{
  let ta=document.createElement('textarea');ta.value=v;ta.style.cssText='position:fixed;opacity:0;top:0;left:0';($('dialog').open?$('dialog'):document.body).append(ta);ta.select();let ok=false;try{ok=document.execCommand('copy')}catch{}ta.remove();
  if(ok)toast('提示词已复制');else{openDialog('手动复制','<p class="subtle">浏览器禁止访问剪贴板。请按 Ctrl / ⌘ C 复制。</p><textarea rows="10" id="manual" readonly>'+esc(v)+'</textarea>',true);$('manual').select()}
 }
}
function samples(){openDialog('载入示例','<div class="stack"><p class="subtle">示例会载入当前项目并替换当前草稿（自动保存到这个项目）。可随时撤销，或先新建一个项目再载入。</p>'+btnSample('pickSample',0,'mountain','最后一束光','20 秒 · 3 个镜头 · 旅人、山谷与日落')+btnSample('pickSample',1,'film','原始人膜拜 AI','20 秒 · 4 个镜头 · 6 位角色 · 讽刺漫画')+btnSample('pickSample',2,'mountain','火车窗外·出隧道','20 秒 · 3:5 竖屏 · 默认示例 · 车内右侧车窗、隧道与原始森林')+'</div><div class="row rowEnd">'+btn('exportProject','download','先导出当前项目','btn outline')+'</div>')}
function btnSample(a,v,ico,n,t){return '<button class="sample" data-act="'+a+'" data-v="'+v+'">'+ic(ico)+'<span><strong>'+esc(n)+'</strong><small>'+esc(t)+'</small></span></button>'}
function replace(next,msg){remember();d=next;step=0;si=0;pi=0;which=0;closeDialog();clearPreview();paintAll();saveLater();scrollToForm();toast(msg,true)}
function help(){openDialog('使用指南',wrap('<h3>只需一句话就能开始</h3><p class="subtle">填写主题后即可复制提示词。步骤可跳过，空白字段不会出现在结果中。也可以载入示例再修改。</p><h3>按镜头安排时间</h3><p class="subtle">第 5 步可以添加、复制和排序镜头。添加时平分当前时长，删除时把时间并入相邻镜头。修改总时长会按比例调整所有镜头。</p><h3>预演与成片</h3><p class="subtle">「生成分镜图」按每个镜头的分镜脚本生成真实 AI 分镜图并保存；「本地分镜预演」用分镜图（或你上传的参考图）加运镜在本机播放，不是 AI 成片。没有分镜图的镜头显示中性占位。实际成片可直接拖入预览区，视频仅在当前会话中保留。</p><h3>项目库与保存</h3><p class="subtle">顶栏「项目」打开项目库：可新建、切换、重命名、删除多个项目，编辑会自动保存到当前项目（顶栏显示已保存状态），切换/新建前也会先保存当前草稿；删除项目只删草稿，不删 AI 成片。「导出项目」把整个项目（八步内容、参考图与分镜图）导出成一个文件，在另一个 Muse 的这个空间点「导入项目」选这个文件即可完整还原成一个新项目，不覆盖现有项目。Ctrl / ⌘ Enter 预演，Ctrl / ⌘ S 导出项目，Ctrl / ⌘ Z 撤销，空格控制播放，Esc 关闭浮窗。</p>'))}
async function readPhoto(file){
 if(!file)return;let target=d.shots[si];const src=URL.createObjectURL(file);
 try{let im=new Image();im.src=src;await im.decode();let ratio=Math.min(1,1450/Math.max(im.width,im.height)),buf=document.createElement('canvas');buf.width=Math.max(1,Math.round(im.width*ratio));buf.height=Math.max(1,Math.round(im.height*ratio));buf.getContext('2d').drawImage(im,0,0,buf.width,buf.height);
  let data=buf.toDataURL('image/webp',.84);
  if(data.length>2800000)throw Error();if(!d.shots.includes(target))return;
  edit(()=>target.image=data,'已加入镜头参考图');clearVideo();updatePlayer();pausePlay();seek(start(d,si))
 }catch{toast('图片读取失败，请选择较小的 JPG、PNG 或 WebP 图片')}finally{URL.revokeObjectURL(src)}
}
let pending=null;
$('open').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{pending=normalize(JSON.parse(await file.text()));openDialog('打开项目','<p class="subtle">载入「'+esc((pending.theme||file.name).slice(0,55))+'」将替换当前草稿。可使用撤销恢复。</p><div class="row rowEnd">'+btn('close','','取消','btn ghost')+btn('confirmOpen','folder','打开项目','btn light')+'</div>')}
 catch{toast('无法读取，请选择从本页面保存的 JSON 项目')}
});
$('img').onchange=e=>{readPhoto(e.target.files[0]);e.target.value=''};
$('videoFile').onchange=e=>{showVideo(e.target.files[0]);e.target.value=''};
$('scrub').oninput=e=>{generated=true;seek(+e.target.value)};
$('form').addEventListener('input',e=>{
 let el=e.target,path=el.dataset.path;if(!path||el.tagName==='SELECT')return;
 if(el.value===value(path))return;
 remember(path);setValue(path,el.value);
 if(path==='theme')$('count').textContent=d.theme.length+' / 3000';
 if(path.endsWith('.title'))$('shotStrip').querySelector('.sel b').textContent=el.value.trim().slice(0,7)||'镜头 '+pad(si+1);
 if(path.endsWith('.name'))$('form').querySelector('.chips .sel').textContent=el.value.trim().slice(0,13)||'角色 '+pad(pi+1);
 if(path==='style')Q('.preset').forEach((btn,i)=>{btn.classList.toggle('sel',el.value===moods[i]);btn.setAttribute('aria-pressed',String(el.value===moods[i]));btn.innerHTML='<b>'+moods[i]+'</b>'+(el.value===moods[i]?ic('check'):'')});
 updatePromptSoon();saveLater();drawSoon()
});
$('form').addEventListener('change',e=>{
 let el=e.target,path=el.dataset.path;
 if(el.dataset.time){if(el.value===''||!Number.isFinite(+el.value)){renderForm();return}adjust(el.dataset.time,Number(el.value));return}
 if(el.tagName!=='SELECT'||!path)return;
 edit(()=>setValue(path,path==='fps'?Number(el.value):el.value),'',false);
});
$('form').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.time)e.target.blur()});
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();if(e.target.closest('#stage'))$('stage').classList.add('drop')}});
$('stage').addEventListener('dragleave',()=>$('stage').classList.remove('drop'));
document.addEventListener('drop',e=>{
 if(!e.dataTransfer.files.length)return;e.preventDefault();$('stage').classList.remove('drop');
 if(rec||$('dialog').open)return;let f=e.dataTransfer.files[0];
 if(f.type.startsWith('video/'))showVideo(f);else if(e.target.closest('#photo,#stage')&&f.type.startsWith('image/'))readPhoto(f);else toast('请拖入本地视频，或在分镜中添加参考图')
});
function toggleMenu(v){$('menu').hidden=!v;$('fileButton').setAttribute('aria-expanded',String(v))}
const actions={
 go:n=>go(+n),steps:()=>openDialog('选择创作步骤','<div class="navlist">'+navHTML()+'</div><div class="row rowEnd">'+btn('help','help','使用指南','btn ghost')+btn('jump','text','查看提示词','btn')+'</div>'),
 new:()=>{if(window.__museNewProject)window.__museNewProject();else openDialog('新建项目','<p class="subtle">将开始一个空白项目。当前草稿可先保存为文件，也可以稍后撤销。</p><div class="row rowEnd">'+btn('exportProject','download','导出当前项目','btn outline')+btn('confirmNew','plus','新建空白项目','btn light')+'</div>')},
 confirmNew:()=>replace(blank(),'已新建项目'),menu:()=>toggleMenu($('menu').hidden),save:saveJSON,open:()=>$('open').click(),importProject:()=>{if(window.__museImportProject)window.__museImportProject();else toast('导入项目还没准备好，稍后再试')},exportProject:()=>{if(window.__museExportProject)window.__museExportProject();else saveJSON()},confirmOpen:()=>{if(pending)replace(pending,'已打开项目');pending=null},txt:exportTXT,undo:()=>restore(true),redo:()=>restore(false),close:()=>rec?stopCapture(true):closeDialog(),help,samples,pickSample:n=>replace(sample(+n),'示例已载入'),
 aiFill:()=>{if(aiFillBusy)return;if(window.__museAiFill)window.__museAiFill();else toast('AI 自动补全还没准备好，稍后再试')},
 idea:()=>{openDialog('选一个故事起点',wrap('<p class="subtle">点击填入视频主题，其他设置不变。</p>'+ideas.map((text,i)=>btn('pickIdea','bulb',text,'sample',i)).join('')))},pickIdea:i=>{closeDialog();edit(()=>d.theme=ideas[+i],'主题已填入')},
 ratio:r=>{closeDialog();edit(()=>d.ratio=r)},ratioMore:()=>openDialog('选择画面比例','<div class="chips">'+ratios.map(r=>selected('ratio',r,r,r===d.ratio)).join('')+'</div>'),
 duration:n=>adjust('all',+n),amount:v=>{const k=v.slice(0,-1);adjust(k,Math.max(.1,(k==='all'?total(d):d.shots[si].len)+(v.endsWith('+')?1:-1)))},
 style:i=>edit(()=>d.style=d.style===moods[i]?'':moods[i]),
 addPerson:()=>{if(d.people.length>=100)return toast('当前项目已有 100 名角色');edit(()=>{d.people.push(character());pi=d.people.length-1});$('form').querySelector('input[data-path$=".name"]').focus()},
 pickPerson:i=>{pi=+i;renderForm(true);saveLater()},clonePerson:()=>{if(d.people.length>=100)return toast('当前项目已有 100 名角色');edit(()=>{const p=d.people[pi];d.people.splice(++pi,0,{...p,name:p.name?p.name+'（副本）':''})},'角色已复制')},
 removePerson:()=>edit(()=>{d.people.splice(pi,1);pi=Math.max(0,pi-1)},'已删除角色'),
 pickShot:n=>{si=+n;renderForm(true);followStep();saveLater();if(!videoURL){pausePlay();seek(start(d,si))}},
 addShot:()=>addShot(),cloneShot:()=>addShot(true),
 shift:v=>{let j=si+(+v);if(j<0||j>=d.shots.length)return;edit(()=>{[d.shots[si],d.shots[j]]=[d.shots[j],d.shots[si]];si=j});seek(start(d,si))},
 removeShot:()=>edit(()=>{let n=d.shots[si].len;if(d.shots.length===1)d.shots=[frame(n)];else{d.shots.splice(si,1);si=Math.min(si,d.shots.length-1);d.shots[si].len=round(d.shots[si].len+n)}},'镜头已移除'),
 equal:()=>edit(()=>{let n=total(d);d.shots.forEach(s=>s.len=1);resizeTotal(d,n)},'时长已均分'),
 image:()=>$('img').click(),removePhoto:()=>edit(()=>d.shots[si].image='','已移除参考图'),
 neg:n=>edit(()=>d.exclude=d.exclude.includes(n)?d.exclude.filter(e=>e!==n):[...d.exclude,n]),usual:()=>edit(()=>d.exclude=Array.from(new Set([...d.exclude,'多余肢体','面部变形','画面闪烁','水印','多余对白'])),'已加入常用限制'),clearNeg:()=>edit(()=>d.exclude=[],'已清空选择'),
 tab:n=>{which=+n;updatePrompt();$('prompt').scrollTop=0;if($('bigPrompt'))$('bigPrompt').scrollTop=0},copy:()=>copyText(),copyAll:()=>copyText(true),fullPrompt,
 jump:()=>{closeDialog();$('out').scrollIntoView({behavior:reduce?'instant':'smooth'})},
 generate:()=>{if(!d.theme.trim()&&!d.shots.some(s=>s.title||s.action||s.image)){go(0);$('theme').focus();toast('提示词是空的：先写视频主题或载入示例，再点生成视频');return}if(window.__museGenerateVideo)window.__museGenerateVideo(txt(d,0),d.ratio,total(d));else toast('生成服务还没准备好，请稍后再试')},localPreview:()=>preview(),play:playState,playHere:()=>preview(start(d,si)),loadVideo:()=>$('videoFile').click(),resetPlayer:()=>{clearVideo();updatePlayer()},seekShot:n=>{generated=true;seek(start(d,+n));if(step===4){si=+n;renderForm(true);followStep();saveLater()}},
 subtitles:()=>{showText=!showText;generated=true;updatePlayer();toast(showText?'已显示分镜文字':'已隐藏分镜文字')},
 fullscreen:async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('stage').requestFullscreen()}catch{toast('当前浏览器不支持全屏')}},record:()=>openDialog('导出分镜预演','<p class="subtle">导出参考图与镜头运动组成的无声视频，使用当前分镜文字开关。预演规格为 '+canvas.width+' × '+canvas.height+'，最长边 1280 像素。预计耗时 '+total(d)+' 秒。</p><div class="row rowEnd">'+btn('close','','取消','btn ghost')+btn('capture','download','开始导出','btn hot')+'</div>'),
 capture:beginCapture,cancelRecord:()=>stopCapture(true)
};
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-act]');if(!e.target.closest('.menu')||b?.dataset.act!=='menu')toggleMenu(false);
 if(b&&!b.disabled){const fn=actions[b.dataset.act];if(fn)fn(b.dataset.v);return}
 if(e.target.closest('#stage')&&!e.target.closest('.controls')&&!videoURL)playState();
 if(e.target===$('dialog')){const r=$('dialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)actions.close()}
});
$('dialog').addEventListener('cancel',e=>{e.preventDefault();actions.close()});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')toggleMenu(false);if($('dialog').open||e.isComposing||rec)return;
 const mod=e.metaKey||e.ctrlKey,tag=e.target.tagName.toLowerCase(),typing=['textarea','input','select'].includes(tag);
 if(mod&&e.key==='Enter'){e.preventDefault();preview();return}
 if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();if(window.__museExportProject)window.__museExportProject();else saveJSON();return}
 if(mod&&['z','y'].includes(e.key.toLowerCase())&&!typing){e.preventDefault();restore(!e.shiftKey&&e.key.toLowerCase()==='z');return}
 if(typing)return;
 if(e.key==='?'){e.preventDefault();help()}
 if(e.code==='Space'&&!['button','video'].includes(tag)&&!videoURL){e.preventDefault();playState()}
});
if('IntersectionObserver' in window)new IntersectionObserver(es=>isVisible=es[0].isIntersecting).observe(canvas);
land.onload=()=>draw();
paintAll();persist();notifyDeck()

}
